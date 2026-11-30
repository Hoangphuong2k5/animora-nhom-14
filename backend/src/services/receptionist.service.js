// Author: ToanNgoDev & Animora Team (Group 14)
import dayjs from 'dayjs';
import bcrypt from 'bcryptjs';
import ApiError from '../utils/ApiError.js';
import { receptionistRepository } from '../repositories/receptionist.repository.js';
import { bookingRepository } from '../repositories/booking.repository.js';
import { ROLES } from '../utils/constants.js';
import { payosProvider } from '../providers/payos.provider.js';
import { env } from '../config/environment.js';

class ReceptionistService {
  constructor(receptionRepo = receptionistRepository, bookingRepo = bookingRepository) {
    this.receptionRepo = receptionRepo;
    this.bookingRepo = bookingRepo;
  }

  // 1. Tra cứu khách hàng theo SĐT (chống trùng, xem lịch sử & vi phạm)
  async lookupCustomer(phone) {
    if (!phone) {
      throw new ApiError(400, 'Vui lòng cung cấp số điện thoại cần tra cứu', 'MISSING_PHONE');
    }
    const customer = await this.receptionRepo.findCustomerByPhone(phone);
    if (!customer) {
      return {
        found: false,
        message: 'Không tìm thấy hồ sơ khách hàng với số điện thoại này',
        data: null,
      };
    }

    return {
      found: true,
      data: {
        customerId: customer.customer_id,
        userId: customer.user_id,
        userCode: customer.user_code,
        fullName: customer.full_name,
        phoneNumber: customer.phone_number,
        email: customer.email,
        isWalkIn: Boolean(customer.is_walk_in),
        isPostpaidLocked: Boolean(customer.is_postpaid_locked),
        postpaidLockReason: customer.postpaid_lock_reason,
        violationResetAt: customer.violation_reset_at,
        noShowCount: Number(customer.no_show_count || 0),
        totalAppointments: Number(customer.total_appointments || 0),
        pets: (customer.pets || []).map((p) => ({
          petId: p.pet_id,
          petCode: p.pet_code,
          petName: p.pet_name,
          speciesId: p.species_id,
          speciesCode: p.species_code,
          speciesName: p.species_name,
          breedId: p.breed_id,
          breedName: p.breed_name,
          customBreedName: p.custom_breed_name,
          gender: p.gender,
          weightKg: Number(p.weight_kg),
          medicalLocked: Boolean(p.medical_locked),
        })),
      },
    };
  }

  // 2. Tiếp nhận khách vãng lai (Tên + 10 số ĐT, không cần mật khẩu)
  async createWalkInCustomer(currentUser, payload) {
    const existing = await this.receptionRepo.findCustomerByPhone(payload.phoneNumber);
    if (existing) {
      throw new ApiError(409, `Số điện thoại ${payload.phoneNumber} đã được đăng ký trên hệ thống`, 'PHONE_ALREADY_EXISTS');
    }

    const created = await this.receptionRepo.createWalkInCustomer({
      ...payload,
      createdByUserId: currentUser.id || currentUser.user_id,
    });

    await this.receptionRepo.logAudit({
      actorUserId: currentUser.id || currentUser.user_id,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'PROFILE',
      actionType: 'CREATE_WALK_IN_CUSTOMER',
      entityName: 'CUSTOMER',
      entityId: created.customer_id,
      newValues: created,
      reason: 'Tiếp nhận khách vãng lai tại quầy',
    });

    return created;
  }

  // 3. Tạo nhanh Thú cưng cho khách ("do khách khai")
  async quickCreatePet(currentUser, payload) {
    const customer = await this.receptionRepo.findCustomerById(payload.customerId);
    if (!customer) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
    }

    // Xác định loài (chỉ thuộc 4 loài chuẩn)
    let species = null;
    if (payload.speciesId) {
      species = await this.receptionRepo.resolveSpecies(payload.speciesId);
    } else if (payload.speciesCode) {
      species = await this.receptionRepo.resolveSpecies(payload.speciesCode);
    }
    if (!species || !['DOG', 'CAT', 'RODENT', 'RABBIT'].includes(String(species.species_code).toUpperCase())) {
      throw new ApiError(400, 'Loài thú cưng phải thuộc 4 loài: Chó (DOG), Mèo (CAT), Gặm nhấm (RODENT), Thỏ (RABBIT)', 'INVALID_PET_SPECIES');
    }

    const pet = await this.receptionRepo.quickCreatePet({
      ...payload,
      speciesId: species.species_id,
      createdByUserId: currentUser.id || currentUser.user_id,
    });

    await this.receptionRepo.logAudit({
      actorUserId: currentUser.id || currentUser.user_id,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'PROFILE',
      actionType: 'QUICK_CREATE_PET',
      entityName: 'PET',
      entityId: pet.pet_id,
      newValues: pet,
      reason: 'Lễ tân tạo thú cưng nhanh tại quầy do khách khai',
    });

    return pet;
  }

  // 4. Tạo Lịch hẹn tại quầy (POS): "Làm ngay" (WALK_IN_NOW) vs "Hẹn giờ" (SCHEDULED)
  async createCounterBooking(currentUser, payload) {
    const customer = await this.receptionRepo.findCustomerById(payload.customerId);
    if (!customer) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
    }

    const pet = await this.bookingRepo.findPetById(payload.petId);
    if (!pet) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ thú cưng', 'PET_NOT_FOUND');
    }

    const mode = payload.counterMode === 'SCHEDULED' ? 'SCHEDULED' : 'WALK_IN_NOW';
    const isWalkInNow = mode === 'WALK_IN_NOW';

    // Thời gian đặt lịch
    let scheduledDate = payload.scheduledDate;
    let startTime = payload.startTime;

    if (isWalkInNow) {
      // Khách làm ngay tại quầy: Bỏ giới hạn 3h
      scheduledDate = payload.scheduledDate || dayjs().format('YYYY-MM-DD');
      if (payload.startTime) {
        startTime = payload.startTime;
      } else {
        const nowHour = dayjs().hour();
        if (nowHour >= 8 && nowHour < 12) {
          startTime = dayjs().format('HH:mm:ss');
        } else if (nowHour >= 13 && nowHour < 17) {
          startTime = dayjs().format('HH:mm:ss');
        } else {
          // Ngoài khung giờ làm việc phòng khám (08:00-12:00, 13:00-17:00), mặc định ca sáng 09:00:00
          startTime = '09:00:00';
        }
      }
    } else {
      if (!scheduledDate || !startTime) {
        throw new ApiError(400, 'Đặt lịch hẹn trước tại quầy phải có ngày (scheduledDate) và giờ (startTime)', 'MISSING_DATETIME');
      }
    }

    const scheduledAt = dayjs(`${scheduledDate} ${startTime}`);

    // Xử lý các dịch vụ nối tiếp
    const serviceIds = payload.services.map((s) => s.serviceId);
    const serviceRows = await this.bookingRepo.findServicesByIds(serviceIds);
    if (serviceRows.length !== serviceIds.length) {
      throw new ApiError(404, 'Một hoặc nhiều dịch vụ không tồn tại hoặc đã ngưng hoạt động', 'SERVICE_NOT_FOUND');
    }

    const serviceMap = new Map(serviceRows.map((s) => [Number(s.service_id ?? s.ServiceID), s]));
    const petWeight = Number(pet.weight_kg ?? pet.WeightKg ?? 5);
    const speciesId = Number(pet.species_id ?? pet.SpeciesID);

    let currentStepTime = scheduledAt;
    let totalDuration = 0;
    let subtotalAmount = 0;
    let preferredSurchargeTotal = 0;
    const itemsToCreate = [];

    for (let i = 0; i < payload.services.length; i++) {
      const itemInput = payload.services[i];
      const srv = serviceMap.get(Number(itemInput.serviceId));
      const duration = Number(srv.duration_minutes || 30);
      const stepStart = currentStepTime;
      const stepEnd = currentStepTime.add(duration, 'minute');

      // Tính giá dịch vụ theo hạng cân
      const priceAndTier = await this.bookingRepo.getServicePriceAndTier(
        srv.service_id,
        speciesId,
        petWeight,
        Boolean(srv.is_weight_based)
      );
      const unitPrice = Number(priceAndTier.price || 0);

      // Phụ thu chọn chuyên viên đích danh (+10%)
      let surcharge = 0;
      if (itemInput.isPreferredStaff) {
        surcharge = Math.round(unitPrice * 0.1);
      }

      const lineTotal = unitPrice + surcharge;
      subtotalAmount += unitPrice;
      preferredSurchargeTotal += surcharge;
      totalDuration += duration;

      // Phân công nhân sự theo chuyên môn
      const requiredRole = srv.service_kind === 'medical' ? ROLES.BS : ROLES.NVCS;
      let assignedStaffId = itemInput.preferredStaffUserId;

      if (!assignedStaffId) {
        const availableStaff = await this.receptionRepo.findAvailableStaffForService(
          requiredRole,
          scheduledDate,
          stepStart.format('HH:mm:ss'),
          stepEnd.format('HH:mm:ss')
        );
        if (availableStaff && availableStaff.length > 0) {
          assignedStaffId = Number(availableStaff[0].user_id ?? availableStaff[0].UserID);
        }
      }

      itemsToCreate.push({
        sequence_order: i + 1,
        step_order: i + 1,
        service_id: srv.service_id,
        booked_weight_tier_id: priceAndTier.weight_tier_id || null,
        weight_tier_id: priceAndTier.weight_tier_id || null,
        is_preferred_staff: Boolean(itemInput.isPreferredStaff),
        preferred_staff_user_id: itemInput.isPreferredStaff ? assignedStaffId : null,
        assigned_staff_user_id: assignedStaffId || 20,
        preferred_staff_surcharge: surcharge,
        is_preferred_surcharge_waived: false,
        emergency_discount_amount: 0,
        base_price_snapshot: unitPrice,
        unit_price: unitPrice,
        line_final_amount: lineTotal,
        line_total: lineTotal,
        item_start_time: stepStart.format('HH:mm:ss'),
        item_end_time: stepEnd.format('HH:mm:ss'),
        start_time: stepStart.format('HH:mm:ss'),
        end_time: stepEnd.format('HH:mm:ss'),
        duration_minutes: duration,
        step_duration_minutes: duration,
        item_status: 'WAITING',
        care_step_stage: (srv.service_kind || '').toUpperCase() === 'CARE' ? 1 : null,
      });

      currentStepTime = stepEnd;
    }

    const endAt = currentStepTime;
    const finalTotalAmount = subtotalAmount + preferredSurchargeTotal;

    // Trạng thái ban đầu
    // WALK_IN_NOW: 'CHECKED_IN' (khách đã có mặt tại quầy)
    // SCHEDULED: 'CONFIRMED' (quầy đặt là xác nhận luôn, không giữ chỗ 10p)
    const initialStatus = isWalkInNow ? 'CHECKED_IN' : 'CONFIRMED';
    const receptionistId = currentUser.id || currentUser.user_id;

    const appointmentData = {
      customer_id: customer.customer_id,
      pet_id: pet.pet_id,
      booking_channel: 'COUNTER',
      counter_mode: mode,
      created_by_user_id: receptionistId,
      scheduled_date: scheduledDate,
      start_time: scheduledAt.format('HH:mm:ss'),
      end_time: endAt.format('HH:mm:ss'),
      scheduled_at: scheduledAt.toDate(),
      end_at: endAt.toDate(),
      total_duration_minutes: totalDuration,
      appointment_status: initialStatus,
      payment_timing: 'POSTPAID',
      payment_status: 'UNPAID',
      booked_weight_kg: petWeight,
      subtotal_amount: subtotalAmount,
      preferred_surcharge_total: preferredSurchargeTotal,
      final_total_amount: finalTotalAmount,
      customer_note: payload.customerNote || null,
      internal_note: payload.internalNote || (isWalkInNow ? 'Khách làm ngay tại quầy POS' : 'Khách đặt hẹn trước tại quầy POS'),
    };

    const createdAppointment = await this.bookingRepo.createAppointmentAggregate({
      appointment: appointmentData,
      items: itemsToCreate,
    });

    // Nếu làm ngay tại quầy, cập nhật checked_in_at
    if (isWalkInNow) {
      await this.receptionRepo.checkInAppointment(createdAppointment.appointment_id, receptionistId);
    }

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: isWalkInNow ? 'CREATE_WALK_IN_NOW' : 'CREATE_SCHEDULED_COUNTER',
      entityName: 'APPOINTMENT',
      entityId: createdAppointment.appointment_id,
      newValues: {
        appointment_code: createdAppointment.appointment_code,
        counter_mode: mode,
        status: initialStatus,
        final_total: finalTotalAmount,
      },
      reason: isWalkInNow ? 'Lễ tân tạo ca làm ngay tại quầy' : 'Lễ tân đặt lịch hẹn quầy',
    });

    return createdAppointment;
  }

  // 5. Check-in khách đặt online tại quầy
  async checkInOnlineBooking(currentUser, appointmentId) {
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const currentStatus = String(appointment.appointment_status).toUpperCase();
    if (currentStatus === 'CHECKED_IN') {
      return { success: true, message: 'Khách hàng đã được check-in trước đó', appointment };
    }
    if (currentStatus !== 'CONFIRMED') {
      throw new ApiError(400, `Không thể check-in lịch hẹn đang ở trạng thái "${currentStatus}"`, 'INVALID_STATUS');
    }

    const receptionistId = currentUser.id || currentUser.user_id;
    await this.receptionRepo.checkInAppointment(appointmentId, receptionistId);

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: 'CHECK_IN_COUNTER',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      oldValues: { status: currentStatus },
      newValues: { status: 'CHECKED_IN', checked_in_at: new Date() },
      reason: 'Lễ tân check-in khách đến quầy',
    });

    return {
      success: true,
      message: 'Check-in tại quầy thành công',
      appointmentId,
      status: 'CHECKED_IN',
    };
  }

  // 6. Dời 30 phút tại quầy (tối đa 1 lần, trong 15p ân hạn, chặn tràn 12-13h & 17h)
  async delay30Minutes(currentUser, appointmentId, payload = {}) {
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    // 1. Kiểm tra giới hạn 1 lần
    if (Number(appointment.delayed_30m_count || 0) >= 1) {
      throw new ApiError(400, 'Lịch hẹn này đã dời 30 phút một lần, không thể dời thêm', 'DELAY_LIMIT_REACHED');
    }

    // 2. Kiểm tra trạng thái hợp lệ
    const status = String(appointment.appointment_status).toUpperCase();
    if (!['CONFIRMED', 'CHECKED_IN'].includes(status)) {
      throw new ApiError(400, `Không thể dời 30 phút cho lịch hẹn ở trạng thái "${status}"`, 'INVALID_STATUS');
    }

    // 3. Kiểm tra trong 15 phút ân hạn (từ scheduled_at đến scheduled_at + 15 phút)
    const scheduledTime = dayjs(appointment.scheduled_at);
    const now = payload.currentTime ? dayjs(payload.currentTime) : dayjs();
    const diffMinutes = now.diff(scheduledTime, 'minute');

    // Cho phép dời từ trước giờ hẹn cho tới trễ tối đa 15 phút
    if (diffMinutes > 15) {
      throw new ApiError(400, `Đã quá thời gian ân hạn 15 phút (trễ ${diffMinutes} phút). Vui lòng xử lý Không đến (NO_SHOW)`, 'GRACE_PERIOD_EXPIRED');
    }

    // 4. Tính toán thời gian mới (+30 phút)
    const newScheduledAt = scheduledTime.add(30, 'minute');
    const newEndAt = dayjs(appointment.end_at).add(30, 'minute');

    // Chặn tràn nghỉ trưa: nếu ca kết thúc sau 12:00 và bắt đầu trước 13:00
    const newStartHour = newScheduledAt.hour() + newScheduledAt.minute() / 60;
    const newEndHour = newEndAt.hour() + newEndAt.minute() / 60;

    if ((newStartHour < 13 && newEndHour > 12) && !(newStartHour < 12 && newEndHour <= 12)) {
      throw new ApiError(400, 'Thời gian sau khi dời bị tràn vào giờ nghỉ trưa (12:00 - 13:00)', 'LUNCH_BREAK_CONFLICT');
    }

    // Chặn vượt quá 17:00
    if (newEndHour > 17) {
      throw new ApiError(400, 'Thời gian sau khi dời vượt quá giờ đóng cửa phòng khám (17:00)', 'CLOSING_TIME_EXCEEDED');
    }

    // 5. Cập nhật từng item và kiểm tra trùng ca nhân sự
    const assignedStaffUpdates = [];
    let currentStepTime = newScheduledAt;

    for (const item of appointment.items || []) {
      const stepDuration = Number(item.step_duration_minutes || 30);
      const stepStart = currentStepTime;
      const stepEnd = currentStepTime.add(stepDuration, 'minute');

      let assignedStaffId = item.assigned_staff_user_id;
      // Nếu nhân sự trùng ca, tìm người rảnh ít ca nhất cùng chuyên môn
      const requiredRole = item.service_kind === 'medical' ? ROLES.BS : ROLES.NVCS;
      const availableStaff = await this.receptionRepo.findAvailableStaffForService(
        requiredRole,
        appointment.scheduled_date,
        stepStart.format('HH:mm:ss'),
        stepEnd.format('HH:mm:ss')
      );

      if (availableStaff && availableStaff.length > 0) {
        // Ưu tiên giữ nguyên nhân sự nếu rảnh, nếu bận thì lấy người rảnh ít ca nhất
        const isCurrentStaffFree = availableStaff.some((st) => Number(st.user_id) === Number(assignedStaffId));
        if (!isCurrentStaffFree) {
          assignedStaffId = Number(availableStaff[0].user_id);
        }
      }

      assignedStaffUpdates.push({
        appointment_item_id: item.appointment_item_id,
        start_time: stepStart.format('HH:mm:ss'),
        end_time: stepEnd.format('HH:mm:ss'),
        assigned_staff_user_id: assignedStaffId,
      });

      currentStepTime = stepEnd;
    }

    const receptionistId = currentUser.id || currentUser.user_id;
    await this.receptionRepo.delay30m(appointmentId, {
      newStartTime: newScheduledAt.format('HH:mm:ss'),
      newEndTime: newEndAt.format('HH:mm:ss'),
      newScheduledAt: newScheduledAt.toDate(),
      newEndAt: newEndAt.toDate(),
      receptionistUserId: receptionistId,
      assignedStaffUpdates,
    });

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: 'DELAY_30_MINUTES',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      oldValues: { scheduled_at: appointment.scheduled_at, end_at: appointment.end_at },
      newValues: { scheduled_at: newScheduledAt.toDate(), end_at: newEndAt.toDate() },
      reason: payload.reason || 'Khách báo trễ, Lễ tân dời 30 phút tại quầy',
    });

    return {
      success: true,
      message: 'Dời lịch hẹn 30 phút thành công',
      newStartTime: newScheduledAt.format('HH:mm:ss'),
      newEndTime: newEndAt.format('HH:mm:ss'),
    };
  }

  // 7. Đánh dấu Không đến (NO_SHOW)
  async markNoShow(currentUser, appointmentId, payload = {}) {
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    // Không áp dụng cho đơn "Làm ngay tại quầy" (walk_in_now)
    if (appointment.counter_mode === 'WALK_IN_NOW') {
      throw new ApiError(400, 'Không áp dụng Không đến cho đơn "Làm ngay tại quầy"', 'CANNOT_NO_SHOW_WALK_IN');
    }

    const status = String(appointment.appointment_status).toUpperCase();
    if (['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(status)) {
      throw new ApiError(400, `Lịch hẹn đã ở trạng thái "${status}"`, 'INVALID_STATUS');
    }

    const receptionistId = currentUser.id || currentUser.user_id;
    const reason = payload.reason || 'Khách không đến quầy sau thời gian ân hạn';

    await this.receptionRepo.markNoShow(appointmentId, receptionistId, reason);

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: 'MARK_NO_SHOW',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      oldValues: { status },
      newValues: { status: 'NO_SHOW' },
      reason,
    });

    return {
      success: true,
      message: 'Đã đánh dấu khách Không đến (NO_SHOW)',
      appointmentId,
    };
  }

  // 8. Hoàn tác Không đến (bắt buộc lý do + Audit log + khôi phục slot/tiền)
  async revertNoShow(currentUser, appointmentId, payload = {}) {
    const { reason } = payload;
    if (!reason || reason.trim().length < 3) {
      throw new ApiError(400, 'Bắt buộc nhập lý do hoàn tác trạng thái Không đến (tối thiểu 3 ký tự)', 'MISSING_REVERT_REASON');
    }

    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const status = String(appointment.appointment_status).toUpperCase();
    if (status !== 'NO_SHOW') {
      throw new ApiError(400, `Chỉ có thể hoàn tác lịch hẹn đang ở trạng thái NO_SHOW (hiện tại: "${status}")`, 'NOT_NO_SHOW');
    }

    const isPrepaid = appointment.payment_timing === 'PREPAID' || Number(appointment.paid_amount || 0) > 0;
    const receptionistId = currentUser.id || currentUser.user_id;

    await this.receptionRepo.revertNoShow(appointmentId, receptionistId, reason.trim(), isPrepaid);

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: 'REVERT_NO_SHOW',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      oldValues: { status: 'NO_SHOW' },
      newValues: { status: 'CONFIRMED', payment_status: isPrepaid ? 'PAID' : appointment.payment_status },
      reason: reason.trim(),
    });

    return {
      success: true,
      message: 'Hoàn tác trạng thái Không đến thành công. Lịch hẹn đã khôi phục CONFIRMED.',
      appointmentId,
      status: 'CONFIRMED',
    };
  }

  // 9. Ma trận Điều chỉnh giá theo cân nặng thực tế tại quầy
  async adjustWeightAndPrices(currentUser, appointmentId, payload) {
    const { counterActualWeightKg, customerAccepted, rejectedServiceIds = [], reason } = payload;
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const oldWeight = Number(appointment.booked_weight_kg || appointment.pet_current_weight || 0);
    const newWeight = Number(counterActualWeightKg);
    const speciesId = Number(appointment.species_id);
    const receptionistId = currentUser.id || currentUser.user_id;

    // Tính toán lại giá cho các dịch vụ phụ thuộc cân nặng
    let newSubtotal = 0;
    let newSurcharge = Number(appointment.preferred_surcharge_total || 0);
    const updatedItems = [];
    let cancelledItemRefundTotal = 0;

    for (const item of appointment.items || []) {
      const isWeightBased = Boolean(item.is_weight_based);
      let unitPrice = Number(item.unit_price);
      let weightTierId = item.weight_tier_id;

      if (isWeightBased) {
        const priceInfo = await this.bookingRepo.getServicePriceAndTier(
          item.service_id,
          speciesId,
          newWeight,
          true
        );
        unitPrice = Number(priceInfo.price || unitPrice);
        weightTierId = priceInfo.weight_tier_id || weightTierId;
      }

      const itemSurcharge = Number(item.preferred_surcharge || 0);
      const lineTotal = unitPrice + itemSurcharge;

      // Kiểm tra nếu khách KHÔNG đồng ý giá mới và dòng này bị từ chối
      if (!customerAccepted && (rejectedServiceIds.includes(Number(item.service_id)) || rejectedServiceIds.includes(Number(item.appointment_item_id)))) {
        cancelledItemRefundTotal += Number(item.line_total);
        await this.receptionRepo.cancelAppointmentItem(appointmentId, item.appointment_item_id, {
          refundDelta: Number(item.line_total),
          newSubtotal: Math.max(0, Number(appointment.subtotal_amount) - unitPrice),
          newTotal: Math.max(0, Number(appointment.final_total_amount) - Number(item.line_total)),
          receptionistUserId: receptionistId,
          reason: 'Khách không đồng ý giá cân mới, hủy riêng dòng dịch vụ',
        });
      } else {
        newSubtotal += unitPrice;
        updatedItems.push({
          appointment_item_id: item.appointment_item_id,
          weight_tier_id: weightTierId,
          unit_price: unitPrice,
          preferred_surcharge: itemSurcharge,
          line_total: lineTotal,
        });
      }
    }

    if (customerAccepted) {
      const newTotal = newSubtotal + newSurcharge;
      const oldTotal = Number(appointment.final_total_amount);
      const delta = newTotal - oldTotal;

      await this.receptionRepo.adjustWeightAndPrices(appointmentId, appointment.pet_id, {
        counterActualWeightKg: newWeight,
        newSubtotal,
        newTotal,
        delta,
        receptionistUserId: receptionistId,
        updatedItems,
      });

      await this.receptionRepo.logAudit({
        actorUserId: receptionistId,
        actorRole: currentUser.role_code || currentUser.role || 'LT',
        auditGroup: 'BOOKING_POS',
        actionType: 'ADJUST_WEIGHT_ACCEPTED',
        entityName: 'APPOINTMENT',
        entityId: appointmentId,
        oldValues: { weight_kg: oldWeight, total_amount: oldTotal },
        newValues: { weight_kg: newWeight, total_amount: newTotal, delta },
        reason: reason || `Cân lại tại quầy: ${oldWeight}kg -> ${newWeight}kg, chênh lệch: ${delta}đ`,
      });

      return {
        success: true,
        customerAccepted: true,
        oldWeight,
        newWeight,
        oldTotal,
        newTotal,
        delta,
        actionRequired: delta > 0 ? 'COLLECT_DELTA' : delta < 0 ? 'REFUND_DELTA' : 'NONE',
        message: delta > 0
          ? `Cân tăng: Cần thu bù thêm ${delta.toLocaleString('vi-VN')} VNĐ`
          : delta < 0
          ? `Cân giảm: Cần hoàn lại ${Math.abs(delta).toLocaleString('vi-VN')} VNĐ`
          : 'Cân nặng cùng khung giá, không đổi số tiền',
      };
    } else {
      // Khách không đồng ý: Hủy miễn phí dòng dịch vụ đó, hoàn 100% nếu đã trả trước
      await this.receptionRepo.logAudit({
        actorUserId: receptionistId,
        actorRole: currentUser.role_code || currentUser.role || 'LT',
        auditGroup: 'BOOKING_POS',
        actionType: 'ADJUST_WEIGHT_REJECTED',
        entityName: 'APPOINTMENT',
        entityId: appointmentId,
        oldValues: { weight_kg: oldWeight },
        newValues: { weight_kg: newWeight, cancelled_refund: cancelledItemRefundTotal },
        reason: reason || 'Khách không đồng ý giá mới, hủy riêng dòng dịch vụ 0đ phạt, hoàn 100%',
      });

      return {
        success: true,
        customerAccepted: false,
        message: 'Khách không đồng ý giá mới: Đã hủy riêng dòng dịch vụ với 0đ phạt, hoàn 100% nếu đã trả trước',
        refundAmount: cancelledItemRefundTotal,
      };
    }
  }

  // 10. Thu tiền mặt tại quầy (Dịch vụ + Đơn thuốc BS vừa kê)
  async collectCashPayment(currentUser, appointmentId, payload = {}) {
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const receptionistId = currentUser.id || currentUser.user_id;
    const serviceTotal = Number(appointment.final_total_amount);

    let prescriptionTotal = 0;
    let prescription = null;

    if (payload.includePrescription && appointment.prescription) {
      prescription = appointment.prescription;
      for (const pItem of prescription.items || []) {
        const itemPrice = Number(pItem.unit_price_snapshot || pItem.selling_price || 0);
        prescriptionTotal += itemPrice * Number(pItem.quantity);
      }
    }

    const grandTotal = serviceTotal + prescriptionTotal;

    const result = await this.receptionRepo.collectCashPayment({
      appointmentId,
      customerId: appointment.customer_id,
      serviceTotal,
      prescriptionTotal,
      discountTotal: 0,
      grandTotal,
      paymentMethod: payload.paymentMethod || 'CASH',
      operatorUserId: receptionistId,
      notes: payload.notes || 'Thu ngân tại quầy Lễ tân',
      prescription,
    });

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: 'COLLECT_CASH_PAYMENT',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      newValues: result,
      reason: `Thu tiền thành công tại quầy: ${grandTotal.toLocaleString('vi-VN')} VNĐ (Dịch vụ: ${serviceTotal}đ, Đơn thuốc: ${prescriptionTotal}đ)`,
    });

    return {
      success: true,
      message: 'Thu tiền và xuất hóa đơn quầy thành công',
      ...result,
      serviceTotal,
      prescriptionTotal,
    };
  }

  // 10b. Tạo mã QR chuyển khoản PayOS VietQR tại quầy (POS)
  async createCounterPayosLink(currentUser, appointmentId, payload = {}) {
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const serviceTotal = Number(appointment.final_total_amount || 0);
    let prescriptionTotal = 0;
    const items = [];

    for (const item of appointment.items || []) {
      items.push({
        name: String(item.service_name || 'Dịch vụ Animora').slice(0, 50),
        quantity: 1,
        price: Number(item.line_final_amount || item.line_total || 0),
      });
    }

    if (payload.includePrescription && appointment.prescription) {
      for (const pItem of appointment.prescription.items || []) {
        const pPrice = Number(pItem.unit_price_snapshot || pItem.selling_price || 0);
        const pQty = Number(pItem.quantity || 1);
        prescriptionTotal += pPrice * pQty;
        items.push({
          name: String(pItem.product_name || 'Thuốc theo đơn').slice(0, 50),
          quantity: pQty,
          price: pPrice,
        });
      }
    }

    const grandTotal = Math.max(1000, serviceTotal + prescriptionTotal);
    const orderCode = Number(`${Math.floor(Date.now() / 1000)}${appointmentId % 1000}`);

    const payosResponse = await payosProvider.createPaymentLink({
      orderCode,
      amount: grandTotal,
      description: `POS BKG ${appointment.appointment_code || appointmentId}`.slice(0, 25),
      cancelUrl: `${env.CLIENT_URL}/receptionist/pos/cancel`,
      returnUrl: `${env.CLIENT_URL}/receptionist/pos/success`,
      items,
    });

    // Lưu bản ghi thanh toán PENDING để Webhook tự động khớp khi tiền về
    await this.receptionRepo.createPayosCounterPaymentRecord({
      appointmentId,
      prescriptionId: appointment.prescription?.prescription_id,
      amount: grandTotal,
      orderCode,
      operatorUserId: currentUser.id || currentUser.user_id,
    });

    await this.receptionRepo.logAudit({
      actorUserId: currentUser.id || currentUser.user_id,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: 'CREATE_COUNTER_PAYOS_QR',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      newValues: { orderCode, grandTotal, checkoutUrl: payosResponse.checkoutUrl },
      reason: `Lễ tân sinh mã VietQR PayOS tại quầy: ${grandTotal.toLocaleString('vi-VN')} VNĐ`,
    });

    return {
      success: true,
      message: 'Tạo mã VietQR PayOS tại quầy thành công',
      orderCode,
      grandTotal,
      serviceTotal,
      prescriptionTotal,
      checkoutUrl: payosResponse.checkoutUrl,
      qrCode: payosResponse.qrCode,
      accountName: payosResponse.accountName,
      accountNumber: payosResponse.accountNumber,
    };
  }

  // 11. Nâng cấp khách vãng lai lên tài khoản Web
  async upgradeCustomerToWeb(currentUser, customerId, payload) {
    const customer = await this.receptionRepo.findCustomerById(customerId);
    if (!customer) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
    }

    if (!customer.is_walk_in && customer.email) {
      throw new ApiError(400, 'Khách hàng này đã có tài khoản Web đầy đủ', 'ALREADY_WEB_ACCOUNT');
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);
    const receptionistId = currentUser.id || currentUser.user_id;

    await this.receptionRepo.upgradeCustomerToWeb(customerId, payload.email, passwordHash);

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'PROFILE',
      actionType: 'UPGRADE_CUSTOMER_TO_WEB',
      entityName: 'CUSTOMER',
      entityId: customerId,
      newValues: { email: payload.email, is_walk_in: false },
      reason: 'Lễ tân nâng cấp khách vãng lai lên tài khoản Web (giữ 100% thú cưng và lịch sử)',
    });

    return {
      success: true,
      message: 'Nâng cấp tài khoản Web thành công. Khách có thể dùng email và mật khẩu này để đăng nhập.',
      customerId,
      email: payload.email,
    };
  }

  // 12. Xin nghỉ phép Lễ tân (4 ngày/tháng, chặn Chủ Nhật & quá khứ, không khóa slot khách)
  async requestReceptionistLeave(currentUser, payload) {
    const staffUserId = currentUser.id || currentUser.user_id;
    const leaveDate = dayjs(payload.leaveDate);

    // Chặn ngày quá khứ
    if (leaveDate.isBefore(dayjs().startOf('day'))) {
      throw new ApiError(400, 'Không thể xin nghỉ phép cho ngày trong quá khứ', 'PAST_DATE_NOT_ALLOWED');
    }

    // Chặn Chủ Nhật (phòng khám đóng cửa Chủ Nhật)
    if (leaveDate.day() === 0) {
      throw new ApiError(400, 'Chủ Nhật phòng khám nghỉ cố định, không cần gửi đơn nghỉ phép', 'SUNDAY_NOT_ALLOWED');
    }

    // Kiểm tra quỹ nghỉ 4 ngày/tháng
    const usedLeaves = await this.receptionRepo.countReceptionistLeavesThisMonth(staffUserId, payload.leaveDate);
    if (usedLeaves >= 4) {
      throw new ApiError(400, 'Bạn đã dùng hết hạn mức 4 ngày nghỉ phép trong tháng', 'LEAVE_QUOTA_EXCEEDED');
    }

    const leaveRequestId = await this.receptionRepo.createReceptionistLeave({
      staffUserId,
      leaveDate: payload.leaveDate,
      leaveReasonGroup: payload.leaveReasonGroup,
      reasonDetail: payload.reasonDetail,
      createdByUserId: staffUserId,
    });

    await this.receptionRepo.logAudit({
      actorUserId: staffUserId,
      actorRole: 'LT',
      auditGroup: 'HR_ADMIN',
      actionType: 'REQUEST_RECEPTIONIST_LEAVE',
      entityName: 'LEAVE_REQUEST',
      entityId: leaveRequestId,
      newValues: { leaveDate: payload.leaveDate, quotaUsed: usedLeaves + 1 },
      reason: 'Lễ tân gửi đơn xin nghỉ phép gọn nhẹ (báo trống quầy cho Quản lý)',
    });

    return {
      success: true,
      message: 'Gửi đơn xin nghỉ phép thành công. Hệ thống đã cảnh báo Quản lý bố trí người trực thay.',
      leaveRequestId,
      status: 'PENDING',
    };
  }

  // 13. Tự hủy đơn nghỉ phép Lễ tân khi còn Chờ duyệt
  async cancelReceptionistLeave(currentUser, leaveRequestId) {
    const leave = await this.receptionRepo.findLeaveRequestById(leaveRequestId);
    if (!leave) {
      throw new ApiError(404, 'Không tìm thấy đơn xin nghỉ phép', 'LEAVE_NOT_FOUND');
    }

    const staffUserId = currentUser.id || currentUser.user_id;
    if (Number(leave.staff_user_id) !== Number(staffUserId) && !['QL', 'AD'].includes(currentUser.role_code)) {
      throw new ApiError(403, 'Bạn chỉ có thể hủy đơn nghỉ phép của chính mình', 'FORBIDDEN');
    }

    if (leave.leave_status !== 'PENDING') {
      throw new ApiError(400, `Không thể hủy đơn nghỉ phép đang ở trạng thái "${leave.leave_status}"`, 'INVALID_STATUS');
    }

    await this.receptionRepo.cancelLeaveRequest(leaveRequestId);

    return {
      success: true,
      message: 'Đã hủy đơn xin nghỉ phép thành công',
      leaveRequestId,
    };
  }
}

export { ReceptionistService };
export const receptionistService = new ReceptionistService();
export default receptionistService;
