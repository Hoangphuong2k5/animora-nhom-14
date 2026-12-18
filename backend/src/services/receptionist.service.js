// Author: ToanNgoDev & Animora Team (Group 14)
import dayjs from 'dayjs';
import bcrypt from 'bcryptjs';
import ApiError from '../utils/ApiError.js';
import { receptionistRepository } from '../repositories/receptionist.repository.js';
import { bookingRepository } from '../repositories/booking.repository.js';
import notificationRepository from '../repositories/notification.repository.js';
import defaultVoucherService from './voucher.service.js';
import { ROLES } from '../utils/constants.js';
import { payosProvider } from '../providers/payos.provider.js';
import defaultPaymentService from './payment.service.js';
import { env } from '../config/environment.js';
import {
  isMonthlyQuotaChargedGroup,
  normalizeLeaveReasonGroup,
  parseCalendarDate,
} from '../repositories/staff-leave.repository.js';
import { toUtc7DateKey } from '../utils/reorderEngine.js';
import settingsCacheService, { getVnTodayDateString } from './settings-cache.service.js';

const PAYOS_PENDING_RECONCILE_TTL_MS = 15 * 1000;
const PAYOS_TERMINAL_COOLDOWN_TTL_MS = 10 * 60 * 1000;
const payosReconcileCooldownUntil = new Map();

class ReceptionistService {
  constructor(
    receptionRepo = receptionistRepository,
    bookingRepo = bookingRepository,
    voucherService = defaultVoucherService,
    paymentService = defaultPaymentService
  ) {
    this.receptionRepo = receptionRepo;
    this.bookingRepo = bookingRepo;
    this.voucherService = voucherService;
    this.paymentService = paymentService;
  }

  /**
   * Tự động đối soát các giao dịch PayOS tại quầy đang PENDING (trong 24h gần nhất)
   * khi tải danh sách quầy — đảm bảo đồng bộ ngay cả khi webhook không tới localhost
   * hoặc lễ tân đóng tab checkout trước khi redirect về /payment-result.
   */
  async syncPendingCounterPayosTransactions() {
    if (
      typeof this.receptionRepo?.listRecentPendingPayosOrderCodes !== 'function' ||
      typeof this.paymentService?.getPayosPaymentStatus !== 'function'
    ) {
      return;
    }

    try {
      const orderCodes = await this.receptionRepo.listRecentPendingPayosOrderCodes(5);
      const now = Date.now();
      const dueCodes = (orderCodes || []).filter((code) => {
        const nextAllowedAt = payosReconcileCooldownUntil.get(String(code)) || 0;
        return now >= nextAllowedAt;
      });
      if (dueCodes.length === 0) return;

      await Promise.all(
        dueCodes.map(async (orderCode) => {
          const key = String(orderCode);
          payosReconcileCooldownUntil.set(key, Date.now() + PAYOS_PENDING_RECONCILE_TTL_MS);
          try {
            const info = await this.paymentService.getPayosPaymentStatus(orderCode);
            const normalized = String(info?.status || '').toUpperCase();
            if (normalized === 'PAID' || normalized === 'CANCELLED' || normalized === 'EXPIRED') {
              payosReconcileCooldownUntil.set(key, Date.now() + PAYOS_TERMINAL_COOLDOWN_TTL_MS);
            }
          } catch {
            // Bỏ qua lỗi mạng/sandbox PayOS để không làm gián đoạn tải màn hình lễ tân
          }
        })
      );
    } catch {
      // Không chặn luồng chính nếu truy vấn danh sách chờ đối soát gặp lỗi
    }
  }

  // 0. Danh sách vận hành quầy (SQL Server live)
  async listCounterAppointments(query = {}) {
    await this.syncPendingCounterPayosTransactions();
    return await this.receptionRepo.listAppointments(query);
  }

  async listCustomers(query = {}) {
    return await this.receptionRepo.listCustomers(query);
  }

  async listMyLeaves(currentUser) {
    const staffUserId = currentUser.id || currentUser.user_id;
    return await this.receptionRepo.listLeavesByStaff(staffUserId);
  }

  async listInvoices(query = {}) {
    return await this.receptionRepo.listInvoices(query);
  }

  async listManualLedgers(query = {}) {
    return await this.receptionRepo.listManualLedgers(query);
  }

  async createManualLedger(currentUser, payload) {
    const receptionistId = currentUser.id || currentUser.user_id;
    const rawDirection = String(payload.direction || '').toUpperCase();
    const isRefund = rawDirection === 'REFUND';
    const transactionRef = payload.transactionRef ? String(payload.transactionRef).trim() : null;
    const reason = String(payload.reason || '').trim();
    const created = await this.receptionRepo.createManualLedger({
      appointmentId: Number(payload.appointmentId),
      direction: isRefund ? 'REFUND' : 'SURCHARGE',
      amount: Number(payload.amount),
      paymentMethod: payload.paymentMethod || 'CASH',
      transactionRef,
      reason,
      operatorUserId: receptionistId,
    });

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: isRefund ? 'MANUAL_LEDGER_REFUND' : 'MANUAL_LEDGER_SURCHARGE',
      entityName: 'APPOINTMENT',
      entityId: payload.appointmentId,
      newValues: {
        payment_id: created?.payment_id,
        payment_code: created?.payment_code,
        direction: isRefund ? 'REFUND' : 'WEIGHT_TOPUP',
        amount: Number(payload.amount),
        payment_method: created?.payment_method,
        ...(transactionRef ? { transaction_ref: transactionRef } : {}),
      },
      reason,
    });

    if (
      isRefund &&
      created?.customer_id &&
      typeof notificationRepository?.notifyCustomerSafe === 'function'
    ) {
      await notificationRepository.notifyCustomerSafe({
        customerId: Number(created.customer_id),
        type: 'APPOINTMENT_REFUND_COMPLETED',
        title: `Đã hoàn ${Math.round(Number(payload.amount)).toLocaleString('vi-VN')}đ cho lịch hẹn ${created.appointment_code}`,
        content: `Lễ tân đã xác nhận hoàn ${Math.round(Number(payload.amount)).toLocaleString('vi-VN')}đ (${created.payment_method}). Lý do: ${reason}.`,
        refType: 'APPOINTMENT',
        refId: created.appointment_code,
      });
    }

    return created;
  }

  async listAuditLogs(query = {}) {
    return await this.receptionRepo.listAuditLogs(query);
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
    if (Boolean(pet.is_hidden)) {
      throw new ApiError(400, 'Không thể tạo lịch hẹn cho thú cưng đã bị ẩn', 'PET_IS_HIDDEN');
    }
    if (
      pet.customer_id !== undefined &&
      pet.customer_id !== null &&
      Number(pet.customer_id) !== Number(customer.customer_id)
    ) {
      throw new ApiError(400, 'Thú cưng không thuộc sở hữu của khách hàng đã chọn', 'PET_OWNER_MISMATCH');
    }

    const settings = await settingsCacheService.getSystemSettings();
    const mode = payload.counterMode === 'SCHEDULED' ? 'SCHEDULED' : 'WALK_IN_NOW';
    const isWalkInNow = mode === 'WALK_IN_NOW';

    // Thời gian đặt lịch
    let scheduledDate = payload.scheduledDate;
    let startTime = payload.startTime;

    if (isWalkInNow) {
      // Khách làm ngay tại quầy: Bỏ giới hạn 3h
      scheduledDate = payload.scheduledDate || getVnTodayDateString();
      if (payload.startTime) {
        startTime = payload.startTime;
      } else {
        const nowMin = dayjs().hour() * 60 + dayjs().minute();
        if (
          (nowMin >= settings.clinicWorkStartMin && nowMin < settings.clinicLunchStartMin) ||
          (nowMin >= settings.clinicLunchEndMin && nowMin < settings.clinicWorkEndMin)
        ) {
          startTime = dayjs().format('HH:mm:ss');
        } else {
          // Ngoài khung giờ làm việc phòng khám, mặc định ca sáng 09:00:00
          startTime = '09:00:00';
        }
      }
    } else {
      if (!scheduledDate || !startTime) {
        throw new ApiError(400, 'Đặt lịch hẹn trước tại quầy phải có ngày (scheduledDate) và giờ (startTime)', 'MISSING_DATETIME');
      }
    }

    const scheduledAt = dayjs(`${scheduledDate} ${startTime}`);
    if (!scheduledAt.isValid()) {
      throw new ApiError(400, 'Ngày giờ đặt hẹn không hợp lệ', 'INVALID_APPOINTMENT_TIME');
    }
    if (scheduledAt.day() === 0) {
      throw new ApiError(400, 'Phòng khám nghỉ cố định Chủ nhật. Không thể đặt lịch vào Chủ nhật.', 'CLINIC_CLOSED_SUNDAY');
    }
    if (typeof this.bookingRepo.isClinicHoliday === 'function') {
      const holiday = await this.bookingRepo.isClinicHoliday(scheduledDate);
      if (holiday) {
        throw new ApiError(
          400,
          `Phòng khám nghỉ lễ (${holiday.holiday_name || scheduledDate}). Không thể đặt lịch vào ngày này.`,
          'CLINIC_HOLIDAY'
        );
      }
    }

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
    const staffChoices = [];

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
        petWeight
      );
      const unitPrice = Number(priceAndTier.base_price_snapshot ?? priceAndTier.price ?? 0);
      const resolvedTierId = priceAndTier.booked_weight_tier_id ?? priceAndTier.weight_tier_id ?? null;

      // Phụ thu chọn chuyên viên đích danh (+10% động theo system_settings)
      let surcharge = 0;
      if (itemInput.isPreferredStaff) {
        surcharge = Math.round((unitPrice * settings.preferredStaffSurchargePct) / 100);
      }

      const lineTotal = unitPrice + surcharge;
      subtotalAmount += unitPrice;
      preferredSurchargeTotal += surcharge;
      totalDuration += duration;

      const requiredRole = String(srv.service_kind || '').toUpperCase() === 'MEDICAL' ? ROLES.BS : ROLES.NVCS;
      staffChoices.push({ role: requiredRole, preferredStaffId: itemInput.preferredStaffUserId });

      itemsToCreate.push({
        sequence_order: i + 1,
        step_order: i + 1,
        service_id: srv.service_id,
        booked_weight_tier_id: resolvedTierId,
        weight_tier_id: resolvedTierId,
        is_preferred_staff: Boolean(itemInput.isPreferredStaff),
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
    const startMinutes = scheduledAt.hour() * 60 + scheduledAt.minute();
    const endMinutes = startMinutes + totalDuration;
    const inMorning =
      startMinutes >= settings.clinicWorkStartMin && endMinutes <= settings.clinicLunchStartMin;
    const inAfternoon =
      startMinutes >= settings.clinicLunchEndMin && endMinutes <= settings.clinicWorkEndMin;
    if (!inMorning && !inAfternoon) {
      throw new ApiError(
        400,
        `Khung giờ đặt lịch phải nằm trong giờ làm việc (${settings.clinicWorkStartTime}–${settings.clinicLunchStartTime} hoặc ${settings.clinicLunchEndTime}–${settings.clinicWorkEndTime}, không trùng nghỉ trưa).`,
        'OUTSIDE_WORKING_HOURS'
      );
    }

    const finalTotalAmount = subtotalAmount + preferredSurchargeTotal;

    // Trạng thái ban đầu
    // WALK_IN_NOW: 'CHECKED_IN' (khách đã có mặt tại quầy)
    // SCHEDULED: 'CONFIRMED' (quầy đặt là xác nhận luôn, không giữ chỗ 10p)
    const initialStatus = isWalkInNow ? 'CHECKED_IN' : 'CONFIRMED';
    const receptionistId = currentUser.id || currentUser.user_id;

    const requestedPaymentTiming =
      String(payload.paymentTiming || payload.payment_timing || 'POSTPAID').toUpperCase() === 'PREPAID'
        ? 'PREPAID'
        : 'POSTPAID';
    const rawRequestedMethod = String(payload.paymentMethod || payload.payment_method || '').toUpperCase();
    const requestedPaymentMethod = ['CASH', 'BANK_TRANSFER', 'PAYOS'].includes(rawRequestedMethod)
      ? rawRequestedMethod
      : null;
    const methodLabel =
      requestedPaymentMethod === 'BANK_TRANSFER' || requestedPaymentMethod === 'PAYOS'
        ? 'Chuyển khoản'
        : requestedPaymentMethod === 'CASH'
          ? 'Tiền mặt'
          : null;
    const defaultInternalNote = `${
      isWalkInNow ? 'Khách làm ngay tại quầy' : 'Khách đặt hẹn trước tại quầy'
    }${methodLabel ? ` • Hình thức dự kiến: ${methodLabel}` : ''}`;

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
      payment_timing: requestedPaymentTiming,
      payment_status: 'UNPAID',
      booked_weight_kg: petWeight,
      subtotal_amount: subtotalAmount,
      preferred_surcharge_total: preferredSurchargeTotal,
      final_total_amount: finalTotalAmount,
      customer_note: payload.customerNote || null,
      internal_note: payload.internalNote || defaultInternalNote,
    };

    const createdAppointment = await this.bookingRepo.runSerializableTransaction(async (manager) => {
      if (typeof this.bookingRepo.hasOverlappingPetAppointment === 'function') {
        const petBusy = await this.bookingRepo.hasOverlappingPetAppointment(
          pet.pet_id,
          scheduledDate,
          appointmentData.start_time,
          appointmentData.end_time,
          null,
          manager
        );
        if (petBusy) {
          throw new ApiError(409, 'Thú cưng đã có lịch hẹn trùng vào khung giờ này', 'PET_SCHEDULE_CONFLICT');
        }
      }

      for (const [index, item] of itemsToCreate.entries()) {
        const { role, preferredStaffId } = staffChoices[index];
        const candidates = await this.receptionRepo.findAvailableStaffForService(
          role, scheduledDate, item.item_start_time, item.item_end_time, manager
        );
        const chosen = preferredStaffId
          ? candidates.find((staff) => Number(staff.user_id) === Number(preferredStaffId))
          : candidates[0];
        if (!chosen) throw new ApiError(409, 'Nhân sự nghỉ phép hoặc không rảnh trong khung giờ này', 'NO_STAFF_AVAILABLE');
        item.assigned_staff_user_id = Number(chosen.user_id);
      }

      const rawVoucherCode = String(payload.voucherCode || payload.voucher_code || '').trim();
      if (rawVoucherCode && typeof this.voucherService?.redeemVoucherForAppointment === 'function') {
        const redeemed = await this.voucherService.redeemVoucherForAppointment({
          code: rawVoucherCode,
          subtotal: subtotalAmount + preferredSurchargeTotal,
          customerId: customer.customer_id,
          manager,
        });
        appointmentData.voucher_id = redeemed.voucherId;
        appointmentData.user_voucher_id = redeemed.userVoucherId;
        appointmentData.voucher_discount_amount = Number(redeemed.discountAmount || 0);
        appointmentData.final_total_amount = Math.max(
          0,
          finalTotalAmount - Number(redeemed.discountAmount || 0)
        );
      }

      const created = await this.bookingRepo.createAppointmentAggregate({
        appointment: appointmentData,
        items: itemsToCreate,
      }, manager);
      if (isWalkInNow) {
        await this.receptionRepo.checkInAppointment(created.appointment_id, receptionistId, manager);
      }
      return created;
    });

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
        payment_timing: requestedPaymentTiming,
        ...(requestedPaymentMethod ? { preferred_payment_method: requestedPaymentMethod } : {}),
        final_total: finalTotalAmount,
      },
      reason: isWalkInNow ? 'Lễ tân tạo ca làm ngay tại quầy' : 'Lễ tân đặt lịch hẹn quầy',
    });

    await notificationRepository.notifyCustomerSafe({
      customerId: Number(customer.customer_id),
      type: 'BOOKING_CREATED',
      title: `Lịch hẹn ${createdAppointment.appointment_code} đã được tạo`,
      content: `${isWalkInNow ? 'Đã tiếp nhận làm ngay tại quầy' : `Lịch hẹn lúc ${dayjs(scheduledAt).format('HH:mm DD/MM/YYYY')}`}.`,
      refType: 'APPOINTMENT',
      refId: createdAppointment.appointment_code,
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

    await notificationRepository.notifyCustomerSafe({
      customerId: Number(appointment.customer_id),
      type: 'BOOKING_CHECKED_IN',
      title: `Đã check-in lịch hẹn ${appointment.appointment_code} tại quầy`,
      content: 'Thú cưng đã được tiếp nhận, chuyên viên/bác sĩ sẽ gọi vào thực hiện ngay.',
      refType: 'APPOINTMENT',
      refId: appointment.appointment_code,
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

    const settings = await settingsCacheService.getSystemSettings();

    // 1. Kiểm tra giới hạn số lần dời (mặc định 1 lần)
    if (Number(appointment.delayed_30m_count || 0) >= settings.counterDelayMaxCount) {
      throw new ApiError(400, 'Lịch hẹn này đã dời 30 phút một lần, không thể dời thêm', 'DELAY_LIMIT_REACHED');
    }

    // 2. Kiểm tra trạng thái hợp lệ
    const status = String(appointment.appointment_status).toUpperCase();
    if (!['CONFIRMED', 'CHECKED_IN'].includes(status)) {
      throw new ApiError(400, `Không thể dời 30 phút cho lịch hẹn ở trạng thái "${status}"`, 'INVALID_STATUS');
    }

    // 3. Kiểm tra trong thời gian ân hạn (mặc định 15 phút)
    const scheduledTime = dayjs(appointment.scheduled_at);
    const now = payload.currentTime ? dayjs(payload.currentTime) : dayjs();
    const diffMinutes = now.diff(scheduledTime, 'minute');

    if (diffMinutes > settings.checkinGraceMinutes) {
      throw new ApiError(400, `Đã quá thời gian ân hạn ${settings.checkinGraceMinutes} phút (trễ ${diffMinutes} phút). Vui lòng xử lý Không đến (NO_SHOW)`, 'GRACE_PERIOD_EXPIRED');
    }

    // 4. Tính toán thời gian mới (+counterDelayMinutes, mặc định 30 phút)
    const delayMin = settings.counterDelayMinutes;
    const newScheduledAt = scheduledTime.add(delayMin, 'minute');
    const newEndAt = dayjs(appointment.end_at).add(delayMin, 'minute');

    const newStartMin = newScheduledAt.hour() * 60 + newScheduledAt.minute();
    const newEndMin = newEndAt.hour() * 60 + newEndAt.minute();

    if (
      newStartMin < settings.clinicLunchEndMin &&
      newEndMin > settings.clinicLunchStartMin &&
      !(newStartMin < settings.clinicLunchStartMin && newEndMin <= settings.clinicLunchStartMin)
    ) {
      throw new ApiError(
        400,
        `Thời gian sau khi dời bị tràn vào giờ nghỉ trưa (${settings.clinicLunchStartTime} - ${settings.clinicLunchEndTime})`,
        'LUNCH_BREAK_CONFLICT'
      );
    }

    if (newEndMin > settings.clinicWorkEndMin) {
      throw new ApiError(
        400,
        `Thời gian sau khi dời vượt quá giờ đóng cửa phòng khám (${settings.clinicWorkEndTime})`,
        'CLOSING_TIME_EXCEEDED'
      );
    }

    const receptionistId = currentUser.id || currentUser.user_id;
    await this.bookingRepo.runSerializableTransaction(async (manager) => {
      const assignedStaffUpdates = [];
      let currentStepTime = newScheduledAt;
      for (const item of appointment.items || []) {
        const stepStart = currentStepTime;
        const stepEnd = stepStart.add(Number(item.duration_minutes || item.step_duration_minutes || 30), 'minute');
        const requiredRole = String(item.service_kind || '').toUpperCase() === 'MEDICAL' ? ROLES.BS : ROLES.NVCS;
        const candidates = await this.receptionRepo.findAvailableStaffForService(requiredRole,
          newScheduledAt.format('YYYY-MM-DD'), stepStart.format('HH:mm:ss'), stepEnd.format('HH:mm:ss'), manager, Number(appointmentId));
        const currentStaff = candidates.find((staff) => Number(staff.user_id) === Number(item.assigned_staff_user_id));
        const chosen = currentStaff ?? (item.is_preferred_staff ? null : candidates[0]);
        if (!chosen) throw new ApiError(409, 'Không còn nhân sự phù hợp khi dời ca', 'NO_STAFF_AVAILABLE');
        assignedStaffUpdates.push({ appointment_item_id: item.appointment_item_id, start_time: stepStart.format('HH:mm:ss'),
          end_time: stepEnd.format('HH:mm:ss'), assigned_staff_user_id: chosen.user_id });
        currentStepTime = stepEnd;
      }
      await this.receptionRepo.delay30m(appointmentId, {
        newStartTime: newScheduledAt.format('HH:mm:ss'),
        newEndTime: newEndAt.format('HH:mm:ss'),
        newScheduledAt: newScheduledAt.toDate(),
        newEndAt: newEndAt.toDate(),
        receptionistUserId: receptionistId,
        assignedStaffUpdates,
      }, manager);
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

    await notificationRepository.notifyCustomerSafe({
      customerId: Number(appointment.customer_id),
      severity: 'WARNING',
      type: 'BOOKING_DELAYED',
      title: `Lịch hẹn ${appointment.appointment_code} đã dời thêm ${delayMin} phút`,
      content: `Giờ hẹn mới của bạn: ${newScheduledAt.format('HH:mm DD/MM/YYYY')}.`,
      refType: 'APPOINTMENT',
      refId: appointment.appointment_code,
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

    await this.receptionRepo.markNoShow(appointmentId, receptionistId, reason, appointment.customer_id);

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

    await notificationRepository.notifyCustomerSafe({
      customerId: Number(appointment.customer_id),
      severity: 'WARNING',
      type: 'BOOKING_NO_SHOW',
      title: `Lịch hẹn ${appointment.appointment_code} đã quá giờ hẹn`,
      content: 'Lịch hẹn được ghi nhận Không đến tại quầy do quá thời gian chờ.',
      refType: 'APPOINTMENT',
      refId: appointment.appointment_code,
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

    // Kiểm tra xung đột lịch thú cưng / nhân sự trước khi khôi phục slot NO_SHOW -> CONFIRMED
    const scheduledDateStr =
      appointment.scheduled_date_str ||
      (appointment.scheduled_date ? dayjs(appointment.scheduled_date).format('YYYY-MM-DD') : null);
    const startTimeStr = appointment.start_time_str || appointment.start_time || null;
    const endTimeStr = appointment.end_time_str || appointment.end_time || null;

    if (
      appointment.pet_id &&
      scheduledDateStr &&
      startTimeStr &&
      endTimeStr &&
      typeof this.bookingRepo.hasOverlappingPetAppointment === 'function'
    ) {
      const petBusy = await this.bookingRepo.hasOverlappingPetAppointment(
        appointment.pet_id,
        scheduledDateStr,
        startTimeStr,
        endTimeStr,
        appointmentId
      );
      if (petBusy) {
        throw new ApiError(
          409,
          'Không thể hoàn tác NO_SHOW: Thú cưng đã có lịch hẹn khác trùng vào khung giờ này',
          'PET_SCHEDULE_CONFLICT'
        );
      }
    }

    if (
      scheduledDateStr &&
      Array.isArray(appointment.items) &&
      appointment.items.length > 0 &&
      typeof this.bookingRepo.hasOverlappingExpertAppointment === 'function'
    ) {
      for (const item of appointment.items) {
        if (!item.assigned_staff_user_id || !item.start_time || !item.end_time) continue;
        const staffBusy = await this.bookingRepo.hasOverlappingExpertAppointment(
          item.assigned_staff_user_id,
          scheduledDateStr,
          item.start_time,
          item.end_time,
          appointmentId
        );
        if (staffBusy) {
          throw new ApiError(
            409,
            'Không thể hoàn tác NO_SHOW: Nhân sự phụ trách đã nhận ca khác hoặc nghỉ phép trong khung giờ này',
            'STAFF_SLOT_CONFLICT'
          );
        }
      }
    }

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

    const voucherDiscount = Number(appointment.voucher_discount_amount || 0);
    const emergencyDiscount = Number(appointment.emergency_discount_amount || 0);
    let newSubtotal = 0;
    let newSurcharge = 0;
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
          newWeight
        );
        unitPrice = Number(priceInfo.base_price_snapshot ?? priceInfo.price ?? unitPrice);
        weightTierId = priceInfo.booked_weight_tier_id ?? priceInfo.weight_tier_id ?? weightTierId;
      }

      const itemSurcharge = Number(item.preferred_staff_surcharge ?? item.preferred_surcharge ?? 0);
      const lineTotal = unitPrice + itemSurcharge;

      // Kiểm tra nếu khách KHÔNG đồng ý giá mới và dòng này bị từ chối
      const isRejected =
        !customerAccepted &&
        (rejectedServiceIds.length === 0 ||
          rejectedServiceIds.includes(Number(item.service_id)) ||
          rejectedServiceIds.includes(Number(item.appointment_item_id)));

      if (isRejected) {
        cancelledItemRefundTotal += Number(item.line_total ?? item.line_final_amount ?? unitPrice);
        await this.receptionRepo.cancelAppointmentItem(appointmentId, item.appointment_item_id, {
          refundDelta: Number(item.line_total ?? item.line_final_amount ?? unitPrice),
          newSubtotal: Math.max(0, Number(appointment.subtotal_amount || 0) - Number(item.unit_price || unitPrice)),
          newTotal: Math.max(0, Number(appointment.final_total_amount || 0) - Number(item.line_total ?? item.line_final_amount ?? unitPrice)),
          receptionistUserId: receptionistId,
          reason: 'Khách không đồng ý giá cân mới, hủy riêng dòng dịch vụ',
        });
      } else {
        newSubtotal += unitPrice;
        newSurcharge += itemSurcharge;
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
      const effectiveSurcharge =
        newSurcharge > 0 ? newSurcharge : Number(appointment.preferred_surcharge_total || 0);
      const newTotal = Math.max(
        0,
        newSubtotal + effectiveSurcharge - voucherDiscount - emergencyDiscount
      );
      const oldTotal = Number(appointment.final_total_amount);
      const delta = newTotal - oldTotal;
      const alreadyPaid =
        String(appointment.payment_status || '').toUpperCase() === 'PAID' &&
        Number(appointment.paid_amount || 0) === 0
          ? oldTotal
          : Number(appointment.paid_amount || 0);
      const alreadyRefunded = Number(appointment.refunded_amount || 0);
      const balanceDue = Math.max(0, newTotal - alreadyPaid);
      const overpaidRefundDue =
        alreadyPaid > 0
          ? Math.max(0, Math.round((alreadyPaid - alreadyRefunded - newTotal) * 100) / 100)
          : 0;
      const requiresAdditionalPayment =
        String(appointment.payment_timing || '').toUpperCase() === 'PREPAID' &&
        balanceDue > 0;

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
        oldValues: { weight_kg: oldWeight, total_amount: oldTotal, paid_amount: alreadyPaid },
        newValues: {
          weight_kg: newWeight,
          total_amount: newTotal,
          delta,
          balance_due: balanceDue,
          overpaid_refund_due: overpaidRefundDue,
        },
        reason: reason || `Cân lại tại quầy: ${oldWeight}kg -> ${newWeight}kg, chênh lệch: ${delta}đ`,
      });

      return {
        success: true,
        customerAccepted: true,
        oldWeight,
        newWeight,
        oldTotal,
        newTotal,
        alreadyPaid,
        balanceDue,
        overpaidRefundDue,
        requiresAdditionalPayment,
        delta,
        actionRequired:
          balanceDue > 0 ? 'COLLECT_DELTA' : overpaidRefundDue > 0 ? 'REFUND_DELTA' : 'NONE',
        message: delta > 0
          ? balanceDue > 0
            ? `Cân tăng: Cần thu bù thêm ${balanceDue.toLocaleString('vi-VN')} VNĐ trước khi hoàn thành ca`
            : `Cân tăng: Tổng mới ${newTotal.toLocaleString('vi-VN')} VNĐ`
          : overpaidRefundDue > 0
          ? `Cân giảm: Cần hoàn lại ${overpaidRefundDue.toLocaleString('vi-VN')} VNĐ cho khách`
          : delta < 0
          ? `Cân giảm: Tổng mới ${newTotal.toLocaleString('vi-VN')} VNĐ`
          : 'Cân nặng cùng khung giá, không đổi số tiền',
      };
    } else {
      // Nếu khách từ chối TOÀN BỘ dòng dịch vụ -> hủy cả lịch hẹn (0đ phạt, 0 violation, hoàn 100%, hoàn voucher)
      const allItemsRejected = updatedItems.length === 0 && (appointment.items || []).length > 0;
      const isPaidPrepaid =
        String(appointment.payment_timing || '').toUpperCase() === 'PREPAID' &&
        String(appointment.payment_status || '').toUpperCase() === 'PAID';
      const fullRefundAmount = isPaidPrepaid
        ? Number(appointment.paid_amount || appointment.final_total_amount || cancelledItemRefundTotal)
        : cancelledItemRefundTotal;

      if (
        allItemsRejected &&
        typeof this.receptionRepo.cancelAppointmentAfterWeightReject === 'function'
      ) {
        await this.receptionRepo.cancelAppointmentAfterWeightReject(appointmentId, {
          receptionistUserId: receptionistId,
          reason:
            reason ||
            'Khách không đồng ý giá cân mới cho toàn bộ dịch vụ — hủy lịch hẹn 0đ phạt, 0 violation, hoàn 100%',
          isPaidPrepaid,
          refundAmount: fullRefundAmount,
          voucherId: appointment.voucher_id || null,
          userVoucherId: appointment.user_voucher_id || null,
        });
      }

      await this.receptionRepo.logAudit({
        actorUserId: receptionistId,
        actorRole: currentUser.role_code || currentUser.role || 'LT',
        auditGroup: 'BOOKING_POS',
        actionType: allItemsRejected ? 'ADJUST_WEIGHT_REJECTED_FULL_CANCEL' : 'ADJUST_WEIGHT_REJECTED',
        entityName: 'APPOINTMENT',
        entityId: appointmentId,
        oldValues: { weight_kg: oldWeight },
        newValues: {
          weight_kg: newWeight,
          cancelled_refund: fullRefundAmount,
          appointment_cancelled: allItemsRejected,
        },
        reason: reason || 'Khách không đồng ý giá mới, hủy riêng dòng dịch vụ 0đ phạt, hoàn 100%',
      });

      return {
        success: true,
        customerAccepted: false,
        appointmentCancelled: allItemsRejected,
        message: allItemsRejected
          ? 'Khách không đồng ý toàn bộ giá mới: Đã hủy lịch hẹn với 0đ phạt, 0 violation và hoàn 100% (nếu đã trả trước)'
          : 'Khách không đồng ý giá mới: Đã hủy riêng dòng dịch vụ với 0đ phạt, hoàn 100% nếu đã trả trước',
        refundAmount: fullRefundAmount,
      };
    }
  }

  // Helper tính toán phương án thu ngân thực tế cho cả Trả trước (PREPAID) và Trả sau (POSTPAID)
  resolveCounterBillingPlan(appointment, payload = {}) {
    const finalServiceTotal = Number(appointment.final_total_amount || 0);
    const isServiceMarkedPaid = String(appointment.payment_status || '').toUpperCase() === 'PAID';
    const alreadyPaidService =
      isServiceMarkedPaid && Number(appointment.paid_amount || 0) === 0
        ? finalServiceTotal
        : Number(appointment.paid_amount || 0);
    const serviceBalanceDue = Math.max(0, finalServiceTotal - alreadyPaidService);

    const allPrescriptions = Array.isArray(appointment.prescriptions)
      ? appointment.prescriptions
      : appointment.prescription
        ? [appointment.prescription]
        : [];

    const unpaidPrescriptions = allPrescriptions.filter(
      (rx) =>
        rx &&
        String(rx.prescription_status || 'ISSUED').toUpperCase() !== 'CANCELLED' &&
        String(rx.counter_payment_status || 'NONE').toUpperCase() !== 'PAID_AT_COUNTER'
    );

    let selectedPrescription = null;
    if (payload.prescriptionId) {
      const match = allPrescriptions.find(
        (rx) => Number(rx.prescription_id) === Number(payload.prescriptionId)
      );
      if (!match) {
        throw new ApiError(404, 'Không tìm thấy đơn thuốc yêu cầu trên lịch hẹn này', 'PRESCRIPTION_NOT_FOUND');
      }
      if (String(match.counter_payment_status || 'NONE').toUpperCase() === 'PAID_AT_COUNTER') {
        throw new ApiError(409, 'Đơn thuốc này đã được thanh toán tại quầy trước đó', 'RX_ALREADY_PAID');
      }
      selectedPrescription = match;
    } else {
      selectedPrescription = unpaidPrescriptions[0] || null;
    }

    const explicitMode = payload.collectMode ? String(payload.collectMode).toUpperCase() : null;
    const includeRxFlag =
      payload.includePrescription !== undefined ? Boolean(payload.includePrescription) : true;

    let collectMode = explicitMode;
    if (!collectMode) {
      if (serviceBalanceDue === 0 && selectedPrescription && includeRxFlag) {
        collectMode = 'PRESCRIPTION_ONLY';
      } else if (serviceBalanceDue > 0 && !includeRxFlag) {
        collectMode = 'SERVICE_ONLY';
      } else {
        collectMode = 'ALL';
      }
    }

    const collectService = collectMode === 'ALL' || collectMode === 'SERVICE_ONLY';
    const collectPrescription =
      (collectMode === 'ALL' || collectMode === 'PRESCRIPTION_ONLY') &&
      (explicitMode === 'PRESCRIPTION_ONLY' || includeRxFlag);

    const serviceDue = collectService ? serviceBalanceDue : 0;
    const prescription = collectPrescription ? selectedPrescription : null;

    let prescriptionTotal = 0;
    if (prescription) {
      for (const pItem of prescription.items || []) {
        const itemPrice = Number(pItem.unit_price_snapshot ?? pItem.selling_price ?? 0);
        prescriptionTotal += itemPrice * Number(pItem.quantity || 1);
      }
    }

    const isZeroDollarUnpaidService =
      collectService && finalServiceTotal === 0 && !isServiceMarkedPaid;

    if (serviceDue === 0 && prescriptionTotal === 0 && !isZeroDollarUnpaidService) {
      if (collectMode === 'PRESCRIPTION_ONLY') {
        throw new ApiError(409, 'Không có đơn thuốc nào đang chờ thanh toán tại quầy cho lịch hẹn này', 'NO_UNPAID_PRESCRIPTION');
      }
      throw new ApiError(409, 'Lịch hẹn và đơn thuốc (nếu có) đã được thu tiền đầy đủ trước đó', 'ALREADY_PAID');
    }

    return {
      collectMode,
      finalServiceTotal,
      alreadyPaidService,
      serviceDue,
      prescription,
      prescriptionTotal,
      collectNowTotal: serviceDue + prescriptionTotal,
    };
  }

  // 10. Thu tiền mặt / Chuyển khoản tại quầy (Hỗ trợ PREPAID thu riêng thuốc, POSTPAID thu gộp hoặc thu riêng)
  async collectCashPayment(currentUser, appointmentId, payload = {}) {
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const plan = this.resolveCounterBillingPlan(appointment, payload);
    const receptionistId = currentUser.id || currentUser.user_id;
    const normalizedMethod =
      payload.paymentMethod === 'POS' ? 'BANK_TRANSFER' : payload.paymentMethod || 'CASH';

    const result = await this.receptionRepo.collectCashPayment({
      appointmentId,
      customerId: appointment.customer_id,
      serviceTotal: plan.serviceDue,
      serviceDue: plan.serviceDue,
      prescriptionTotal: plan.prescriptionTotal,
      discountTotal: Number(appointment.voucher_discount_amount || 0) + Number(appointment.emergency_discount_amount || 0),
      grandTotal: plan.collectNowTotal,
      paymentMethod: normalizedMethod,
      operatorUserId: receptionistId,
      notes: payload.notes || null,
      prescription: plan.prescription,
    });

    await this.receptionRepo.logAudit({
      actorUserId: receptionistId,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType:
        plan.serviceDue === 0 && plan.prescriptionTotal > 0
          ? 'COLLECT_PRESCRIPTION_PAYMENT'
          : 'COLLECT_CASH_PAYMENT',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      newValues: {
        ...result,
        collectMode: plan.collectMode,
        alreadyPaidService: plan.alreadyPaidService,
      },
      reason: `Thu tiền thành công tại quầy (${plan.collectMode}): ${plan.collectNowTotal.toLocaleString('vi-VN')} VNĐ (Dịch vụ thu kỳ này: ${plan.serviceDue}đ, Đơn thuốc: ${plan.prescriptionTotal}đ)`,
    });

    return {
      success: true,
      message:
        plan.serviceDue === 0 && plan.prescriptionTotal > 0
          ? 'Thu tiền đơn thuốc tại quầy & cập nhật hóa đơn thành công'
          : 'Thu tiền và xuất hóa đơn quầy thành công',
      ...result,
      collectMode: plan.collectMode,
      alreadyPaidService: plan.alreadyPaidService,
      serviceTotal: plan.serviceDue,
      prescriptionTotal: plan.prescriptionTotal,
      collectedNow: plan.collectNowTotal,
    };
  }

  // 10b. Tạo mã QR chuyển khoản PayOS VietQR tại quầy (POS — Hỗ trợ cả PREPAID chỉ thu thuốc và POSTPAID thu gộp)
  async createCounterPayosLink(currentUser, appointmentId, payload = {}) {
    const appointment = await this.receptionRepo.findAppointmentDetail(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const plan = this.resolveCounterBillingPlan(appointment, payload);

    // Kiểm tra tồn kho trước khi sinh QR nếu có thu đơn thuốc
    if (plan.prescription && plan.prescriptionTotal > 0) {
      for (const pItem of plan.prescription.items || []) {
        if (
          pItem.stock_quantity !== undefined &&
          pItem.stock_quantity !== null &&
          Number(pItem.stock_quantity) < Number(pItem.quantity || 1)
        ) {
          throw new ApiError(
            409,
            `Thuốc [${pItem.product_name}] không đủ tồn kho (cần ${pItem.quantity}, còn ${pItem.stock_quantity}). Không thể tạo mã QR thu đơn thuốc.`,
            'INSUFFICIENT_STOCK'
          );
        }
      }
    }

    const items = [];
    if (plan.serviceDue > 0) {
      if (plan.alreadyPaidService > 0) {
        items.push({
          name: `Thu bù dịch vụ ${appointment.appointment_code || appointmentId}`.slice(0, 50),
          quantity: 1,
          price: plan.serviceDue,
        });
      } else {
        for (const item of appointment.items || []) {
          const linePrice = Number(item.line_final_amount || item.line_total || 0);
          if (linePrice <= 0) continue;
          items.push({
            name: String(item.service_name || 'Dịch vụ Animora').slice(0, 50),
            quantity: 1,
            price: linePrice,
          });
        }
      }
    }

    if (plan.prescription && plan.prescriptionTotal > 0) {
      for (const pItem of plan.prescription.items || []) {
        const pPrice = Number(pItem.unit_price_snapshot ?? pItem.selling_price ?? 0);
        const pQty = Number(pItem.quantity || 1);
        items.push({
          name: String(pItem.product_name || 'Thuốc theo đơn').slice(0, 50),
          quantity: pQty,
          price: pPrice,
        });
      }
    }

    const grandTotal = Math.max(1000, Math.round(plan.collectNowTotal));
    const orderCode = Number(`${Math.floor(Date.now() / 1000)}${Number(appointmentId) % 1000}`);
    const descPrefix = plan.serviceDue === 0 && plan.prescriptionTotal > 0 ? 'POS RX' : 'POS BKG';

    const encodedCode = encodeURIComponent(appointment.appointment_code || '');
    const payosResponse = await payosProvider.createPaymentLink({
      orderCode,
      amount: grandTotal,
      description: `${descPrefix} ${appointment.appointment_code || appointmentId}`.slice(0, 25),
      cancelUrl: `${env.CLIENT_URL}/payment-result?provider=payos&type=pos&cancel=true&bookingId=${appointmentId}&bookingCode=${encodedCode}`,
      returnUrl: `${env.CLIENT_URL}/payment-result?provider=payos&type=pos&bookingId=${appointmentId}&bookingCode=${encodedCode}`,
      items: items.length > 0 ? items : [{ name: `Thanh toán ${appointment.appointment_code || appointmentId}`, quantity: 1, price: grandTotal }],
    });

    // Lưu bản ghi thanh toán PENDING tách bạch theo dịch vụ / đơn thuốc để Webhook xử lý chuẩn xác
    await this.receptionRepo.createPayosCounterPaymentRecord({
      appointmentId,
      prescriptionId: plan.prescription?.prescription_id || null,
      serviceDue: plan.serviceDue,
      prescriptionDue: plan.prescriptionTotal,
      amount: grandTotal,
      orderCode,
      operatorUserId: currentUser.id || currentUser.user_id,
      isWeightTopup: plan.alreadyPaidService > 0,
    });

    await this.receptionRepo.logAudit({
      actorUserId: currentUser.id || currentUser.user_id,
      actorRole: currentUser.role_code || currentUser.role || 'LT',
      auditGroup: 'BOOKING_POS',
      actionType: 'CREATE_COUNTER_PAYOS_QR',
      entityName: 'APPOINTMENT',
      entityId: appointmentId,
      newValues: {
        orderCode,
        collectMode: plan.collectMode,
        serviceDue: plan.serviceDue,
        prescriptionTotal: plan.prescriptionTotal,
        grandTotal,
        checkoutUrl: payosResponse.checkoutUrl,
      },
      reason: `Lễ tân sinh mã VietQR PayOS tại quầy (${plan.collectMode}): ${grandTotal.toLocaleString('vi-VN')} VNĐ`,
    });

    return {
      success: true,
      message: 'Tạo mã VietQR PayOS tại quầy thành công',
      orderCode,
      collectMode: plan.collectMode,
      alreadyPaidService: plan.alreadyPaidService,
      grandTotal,
      serviceTotal: plan.serviceDue,
      prescriptionTotal: plan.prescriptionTotal,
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

  // 12. Xin nghỉ phép Lễ tân (đọc quỹ tháng động, chỉ từ ngày mai trở đi, cảnh báo QL "Trống quầy")
  async requestReceptionistLeave(currentUser, payload) {
    const staffUserId = currentUser.id || currentUser.user_id;
    const leaveDate = parseCalendarDate(payload.leaveDate);

    if (leaveDate.getUTCDay() === 0) {
      throw new ApiError(400, 'Chủ Nhật phòng khám nghỉ cố định, không cần gửi đơn nghỉ phép', 'SUNDAY_NOT_ALLOWED');
    }

    const todayUtc7 = toUtc7DateKey(new Date());
    const cleanLeaveDate = String(payload.leaveDate || '').trim().slice(0, 10);
    if (cleanLeaveDate <= todayUtc7) {
      throw new ApiError(
        400,
        'Đơn xin nghỉ phép Lễ tân chỉ được gửi cho ngày từ ngày mai trở đi (không chọn ngày hôm nay hoặc quá khứ).',
        'LEAVE_TOO_LATE'
      );
    }

    // Chặn trùng ngày nghỉ đang PENDING/APPROVED
    if (typeof this.receptionRepo.hasActiveLeaveOnDate === 'function') {
      const hasDup = await this.receptionRepo.hasActiveLeaveOnDate(staffUserId, cleanLeaveDate);
      if (hasDup) {
        throw new ApiError(409, `Bạn đã có đơn xin nghỉ phép hiệu lực vào ngày ${cleanLeaveDate}`, 'DUPLICATE_LEAVE_DATE');
      }
    }

    // Kiểm tra quỹ nghỉ động từ system_settings (chỉ tính nhóm luân phiên / đột xuất)
    const mappedReasonGroup = normalizeLeaveReasonGroup(payload.leaveReasonGroup, 'ROTATIONAL');
    const settings = await settingsCacheService.getSystemSettings();
    const monthlyQuota = settings.leaveMonthlyQuotaDays;
    const usedLeaves = await this.receptionRepo.countReceptionistLeavesThisMonth(staffUserId, cleanLeaveDate);
    if (isMonthlyQuotaChargedGroup(mappedReasonGroup) && usedLeaves >= monthlyQuota) {
      throw new ApiError(400, `Bạn đã dùng hết hạn mức ${monthlyQuota} ngày nghỉ luân phiên trong tháng`, 'LEAVE_QUOTA_EXCEEDED');
    }

    const reasonDetail =
      payload.reasonDetail && String(payload.reasonDetail).trim().length > 0
        ? String(payload.reasonDetail).trim()
        : 'Xin nghỉ phép lễ tân theo kế hoạch';

    const leaveRequestId = await this.receptionRepo.createReceptionistLeave({
      staffUserId,
      leaveDate: cleanLeaveDate,
      leaveReasonGroup: mappedReasonGroup,
      reasonDetail,
      createdByUserId: staffUserId,
    });

    if (typeof this.receptionRepo.notifyManagersReceptionistLeave === 'function') {
      await this.receptionRepo.notifyManagersReceptionistLeave({
        staffUserId,
        staffName: currentUser.full_name || currentUser.fullName || null,
        leaveDate: cleanLeaveDate,
        leaveRequestId,
        reasonDetail,
      });
    }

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

    await this.receptionRepo.cancelLeaveRequest(leaveRequestId, staffUserId);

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
