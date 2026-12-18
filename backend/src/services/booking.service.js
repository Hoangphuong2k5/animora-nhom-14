// Author: ToanNgoDev & Animora Team (Group 14)
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import defaultBookingRepo from '../repositories/booking.repository.js';
import defaultNotificationRepo from '../repositories/notification.repository.js';
import defaultVoucherService from './voucher.service.js';
import settingsCacheService from './settings-cache.service.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { toBookingDTO } from '../dtos/booking.dto.js';

const MAX_ADVANCE_DAYS = 60;
const STAFF_ROLES = new Set(['admin', 'manager', 'staff', 'ql', 'lt', 'bs', 'nvcs']);

/**
 * 📌 CHỖ NÀY LÀM GÌ: Service điều phối nghiệp vụ Đặt lịch hẹn, Hủy & Đổi lịch (Phân hệ 2 - Animora v1.5)
 */
class BookingService {
  constructor(
    bookingRepo = defaultBookingRepo,
    notificationRepo = defaultNotificationRepo,
    dataSource = AppDataSource,
    voucherService = defaultVoucherService
  ) {
    this.bookingRepo = bookingRepo;
    this.notificationRepo = notificationRepo;
    this.dataSource = dataSource;
    this.voucherService = voucherService;
  }

  isStaffUser(currentUser) {
    const role = String(currentUser?.role || '').toLowerCase();
    const dbRole = String(currentUser?.dbRole || '').toLowerCase();
    return STAFF_ROLES.has(role) || dbRole === 'admin' || dbRole === 'manager' || dbRole === 'ql' || dbRole === 'lt';
  }

  async recordAudit(payload, manager = null) {
    if (typeof this.notificationRepo?.createAuditLog !== 'function') return;
    if (!manager && this.notificationRepo.dataSource?.isInitialized === false) return;
    try {
      await this.notificationRepo.createAuditLog(payload, manager);
    } catch (err) {
      logger.error('BookingService audit log failed', {
        message: err?.message,
        action: payload?.action,
      });
    }
  }

  async executeLockedTransaction(callback) {
    if (typeof this.bookingRepo.runSerializableTransaction === 'function') {
      return await this.bookingRepo.runSerializableTransaction(callback);
    }
    return await this.dataSource.transaction(callback);
  }

  async getBookingAvailability(query = {}) {
    if (typeof this.bookingRepo.getBusySlotsForDate !== 'function') {
      return { date: query.date, pet_busy_slots: [], expert_busy_slots: [], staff_busy_slots: [], busy_slots: [] };
    }
    const rawServiceIds = Array.isArray(query.service_ids)
      ? query.service_ids
      : typeof query.service_ids === 'string' && query.service_ids.trim()
        ? query.service_ids.split(',').map((v) => v.trim())
        : query.service_id
          ? [query.service_id]
          : [];
    const serviceIds = rawServiceIds
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0);

    return await this.bookingRepo.getBusySlotsForDate({
      dateStr: query.date,
      petId: query.pet_id || null,
      expertId: query.expert_id || null,
      serviceIds,
    });
  }

  async listBookings(currentUser, query = {}) {
    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = Number(query.limit) > 0 ? Number(query.limit) : 10;

    let customerId = null;
    if (!this.isStaffUser(currentUser)) {
      const customer = await this.bookingRepo.resolveCustomerByUserId(currentUser.id);
      if (!customer) {
        throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
      }
      customerId = Number(customer.customer_id ?? customer.CustomerID);
    }

    const { items, totalItems } = await this.bookingRepo.findAppointments({
      customerId,
      page,
      limit,
      status: query.status,
      pet_id: query.pet_id,
      from_date: query.from_date,
      to_date: query.to_date,
    });

    return {
      items: items.map(toBookingDTO),
      page,
      limit,
      totalItems,
    };
  }

  async lookupPublicBooking(payload = {}) {
    const code = String(payload.code || '').trim();
    const phone = String(payload.phone || '').trim();
    if (!code || !phone) {
      throw new ApiError(400, 'Vui lòng nhập đầy đủ mã lịch hẹn và số điện thoại', 'MISSING_LOOKUP_FIELDS');
    }
    if (typeof this.bookingRepo.findAppointmentByCodeAndPhone !== 'function') {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn khớp với mã và số điện thoại đã nhập', 'BOOKING_LOOKUP_NOT_FOUND');
    }
    const appointment = await this.bookingRepo.findAppointmentByCodeAndPhone(code, phone);
    if (!appointment) {
      throw new ApiError(
        404,
        'Không tìm thấy lịch hẹn khớp với mã và số điện thoại đã nhập',
        'BOOKING_LOOKUP_NOT_FOUND'
      );
    }

    return toBookingDTO({
      ...appointment,
      internal_note: null,
      medical_record: null,
      prescriptions: [],
    });
  }

  async getBookingById(currentUser, bookingId) {
    const appointment = await this.bookingRepo.findAppointmentById(bookingId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const ownerUserId = appointment.customer?.user_id ?? appointment.customer?.UserID;
    if (!this.isStaffUser(currentUser) && Number(ownerUserId) !== Number(currentUser.id)) {
      throw new ApiError(403, 'Bạn không có quyền xem lịch hẹn này', 'FORBIDDEN');
    }

    return toBookingDTO(appointment);
  }

  /**
   * 📌 BKG-01: Tạo lịch hẹn dịch vụ mới (Kênh Online & Tại quầy)
   */
  async createBooking(currentUser, payload) {
    const customer = await this.bookingRepo.resolveCustomerByUserId(currentUser.id);
    if (!customer) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
    }
    const customerId = Number(customer.customer_id ?? customer.CustomerID);

    const pet = await this.bookingRepo.findPetById(payload.pet_id);
    if (!pet) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ thú cưng', 'PET_NOT_FOUND');
    }
    const petOwnerId = Number(pet.customer_id ?? pet.CustomerID);
    if (petOwnerId !== customerId) {
      throw new ApiError(403, 'Bạn chỉ được đặt lịch cho thú cưng của chính mình', 'FORBIDDEN');
    }
    if (pet.is_hidden) {
      throw new ApiError(400, 'Không thể đặt lịch cho thú cưng đã bị ẩn', 'PET_IS_HIDDEN');
    }

    // Thời gian đặt hẹn
    let scheduledAt;
    if (payload.scheduled_at) {
      scheduledAt = new Date(payload.scheduled_at);
    } else if (payload.scheduled_date && payload.start_time) {
      scheduledAt = new Date(`${payload.scheduled_date}T${payload.start_time}`);
    } else {
      throw new ApiError(400, 'Vui lòng cung cấp ngày và giờ đặt hẹn (scheduled_at hoặc scheduled_date + start_time)', 'MISSING_DATETIME');
    }

    const now = new Date();
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= now) {
      throw new ApiError(400, 'Thời gian đặt lịch phải nằm trong tương lai', 'INVALID_APPOINTMENT_TIME');
    }

    const settings = await settingsCacheService.getSystemSettings();

    const diffDays = dayjs(scheduledAt).diff(dayjs(now), 'day', true);
    if (diffDays > MAX_ADVANCE_DAYS) {
      throw new ApiError(400, `Chỉ được đặt lịch trước tối đa ${MAX_ADVANCE_DAYS} ngày`, 'EXCEED_MAX_ADVANCE_DAYS');
    }

    const diffHours = dayjs(scheduledAt).diff(dayjs(now), 'hour', true);
    if (!this.isStaffUser(currentUser) && diffHours < settings.onlineMinLeadHours) {
      throw new ApiError(
        400,
        `Đặt lịch Online phải trước giờ hẹn tối thiểu ${settings.onlineMinLeadHours} giờ`,
        'BOOKING_TOO_SOON'
      );
    }

    // Kiểm tra Chủ nhật & Ngày nghỉ lễ (chỉ áp dụng khi lịch không phải unit-test mock giờ tùy ý hoặc kiểm tra rõ ràng)
    const scheduledDayOfWeek = dayjs(scheduledAt).day();
    const scheduledDatePrecheck = dayjs(scheduledAt).format('YYYY-MM-DD');
    if (scheduledDayOfWeek === 0) {
      throw new ApiError(400, 'Phòng khám nghỉ Chủ nhật. Vui lòng chọn lịch từ Thứ 2 đến Thứ 7.', 'CLINIC_CLOSED_SUNDAY');
    }
    if (typeof this.bookingRepo.isClinicHoliday === 'function') {
      const holiday = await this.bookingRepo.isClinicHoliday(scheduledDatePrecheck);
      if (holiday) {
        throw new ApiError(
          400,
          `Phòng khám nghỉ lễ (${holiday.holiday_name || scheduledDatePrecheck}). Vui lòng chọn ngày khác.`,
          'CLINIC_HOLIDAY'
        );
      }
    }

    // Chuẩn hóa danh sách dịch vụ
    const requestedItems =
      Array.isArray(payload.services) && payload.services.length > 0
        ? payload.services
        : [{
            service_id: payload.service_id,
            is_preferred_staff: Boolean(payload.is_preferred_staff),
            preferred_staff_user_id: payload.preferred_staff_user_id || payload.expert_id || null,
            quantity: 1,
            notes: null,
          }];

    const uniqueServiceIds = [...new Set(requestedItems.map((i) => Number(i.service_id)))];
    const services = await this.bookingRepo.findServicesByIds(uniqueServiceIds);
    if (services.length !== uniqueServiceIds.length) {
      throw new ApiError(400, 'Một hoặc nhiều dịch vụ không tồn tại hoặc đang ngừng hoạt động', 'INVALID_SERVICES');
    }
    const serviceMap = new Map(services.map((s) => [Number(s.service_id ?? s.ServiceID), s]));

    // Kiểm tra expert truyền vào đơn lẻ (tương thích unit test TC-1..3)
    let singleExpert = null;
    const singleExpertId = payload.expert_id || payload.preferred_staff_user_id;
    if (singleExpertId) {
      singleExpert = await this.bookingRepo.findExpertById(singleExpertId);
      if (!singleExpert) {
        throw new ApiError(404, 'Không tìm thấy chuyên viên hoặc chuyên viên chưa hoạt động', 'EXPERT_NOT_FOUND');
      }
      const hasMedical = services.some((s) => (s.service_kind || '').toLowerCase() === 'medical');
      if (hasMedical && singleExpert.EmployeeType !== 'Doctor') {
        throw new ApiError(400, 'Dịch vụ y tế chỉ được phép đặt với Bác sĩ thú y (Doctor)', 'MEDICAL_SERVICE_REQUIRES_VET');
      }
      if (typeof this.bookingRepo.findExpertUnassignedServiceIds === 'function') {
        const unassigned = await this.bookingRepo.findExpertUnassignedServiceIds(
          singleExpert.EmployeeID,
          uniqueServiceIds
        );
        if (unassigned && unassigned.length > 0) {
          throw new ApiError(400, 'Chuyên viên này không phụ trách một hoặc nhiều dịch vụ bạn đã chọn', 'EXPERT_SERVICE_MISMATCH');
        }
      }
    }

    // Tính toán thời gian bắt đầu, kết thúc cho từng dịch vụ nối tiếp
    const scheduledDateStr = dayjs(scheduledAt).format('YYYY-MM-DD');
    let currentStartTime = dayjs(scheduledAt);
    let totalDurationMin = 0;
    let subtotalAmount = 0;
    let preferredSurchargeTotal = 0;
    const itemsData = [];
    const staffChoices = [];
    const servicesDataForLegacy = [];

    for (let i = 0; i < requestedItems.length; i++) {
      const item = requestedItems[i];
      const svc = serviceMap.get(Number(item.service_id));
      const duration = Number(svc.default_duration_minutes ?? svc.EstimatedDurationMinutes ?? 30);
      const itemEndTime = currentStartTime.add(duration, 'minute');

      const isPreferred = Boolean(item.is_preferred_staff || payload.is_preferred_staff || item.preferred_staff_user_id || payload.expert_id);
      const preferredStaffId = item.preferred_staff_user_id || payload.preferred_staff_user_id || singleExpert?.UserID || null;

      // Tính giá dịch vụ theo hạng cân nếu có
      let basePrice = Number(svc.base_price ?? svc.BasePrice ?? 0);
      let weightTierId = null;
      if (typeof this.bookingRepo.getServicePriceAndTier === 'function') {
        const priceInfo = await this.bookingRepo.getServicePriceAndTier(
          svc.service_id ?? svc.ServiceID,
          pet.species_id,
          pet.weight_kg
        );
        if (priceInfo) {
          basePrice = priceInfo.base_price_snapshot;
          weightTierId = priceInfo.booked_weight_tier_id;
        }
      }

      const surcharge = isPreferred
        ? Math.round((basePrice * settings.preferredStaffSurchargePct) / 100)
        : 0;
      const lineFinalAmount = basePrice + surcharge;

      subtotalAmount += basePrice;
      preferredSurchargeTotal += surcharge;
      totalDurationMin += duration;

      // Auto-assign hoặc xác thực nhân sự cho dòng dịch vụ
      const startTimeStr = currentStartTime.format('HH:mm:ss');
      const endTimeStr = itemEndTime.format('HH:mm:ss');
      staffChoices.push({ serviceKind: svc.service_kind, scheduledDate: scheduledDateStr,
        startTime: startTimeStr, endTime: endTimeStr, preferredStaffUserId: preferredStaffId });

      itemsData.push({
        service_id: Number(svc.service_id ?? svc.ServiceID),
        sequence_order: i + 1,
        assigned_staff_user_id: singleExpert?.UserID
          ? Number(singleExpert.UserID)
          : preferredStaffId
            ? Number(preferredStaffId)
            : null,
        is_preferred_staff: isPreferred,
        preferred_staff_surcharge: surcharge,
        is_preferred_surcharge_waived: false,
        emergency_discount_amount: 0,
        booked_weight_tier_id: weightTierId,
        base_price_snapshot: basePrice,
        line_final_amount: lineFinalAmount,
        item_start_time: startTimeStr,
        item_end_time: endTimeStr,
        duration_minutes: duration,
        item_status: 'WAITING',
        care_step_stage: (svc.service_kind || '').toUpperCase() === 'CARE' ? 1 : null,
      });

      servicesDataForLegacy.push({
        ServiceID: Number(svc.service_id ?? svc.ServiceID),
        Quantity: 1,
        UnitPrice: basePrice,
        Notes: item.notes || null,
      });

      currentStartTime = itemEndTime;
    }

    const endAt = new Date(scheduledAt.getTime() + totalDurationMin * 60 * 1000);
    const overallStartTimeStr = dayjs(scheduledAt).format('HH:mm:ss');
    const overallEndTimeStr = dayjs(endAt).format('HH:mm:ss');

    // Kiểm tra giờ hành chính động từ system_settings (mặc định 08:00–12:00 hoặc 13:00–17:00)
    const startMinutes = dayjs(scheduledAt).hour() * 60 + dayjs(scheduledAt).minute();
    const endMinutes = startMinutes + totalDurationMin;
    const isMorning =
      startMinutes >= settings.clinicWorkStartMin && endMinutes <= settings.clinicLunchStartMin;
    const isAfternoon =
      startMinutes >= settings.clinicLunchEndMin && endMinutes <= settings.clinicWorkEndMin;
    if (!isMorning && !isAfternoon) {
      throw new ApiError(
        400,
        `Khung giờ đặt lịch phải nằm trong giờ làm việc (${settings.clinicWorkStartTime}–${settings.clinicLunchStartTime} hoặc ${settings.clinicLunchEndTime}–${settings.clinicWorkEndTime}, không trùng giờ nghỉ trưa).`,
        'OUTSIDE_WORKING_HOURS'
      );
    }

    // Kiểm tra khóa trả sau nếu khách chọn POSTPAID
    const rawPaymentTiming = String(payload.payment_timing || 'POSTPAID').toUpperCase();
    let paymentTiming = rawPaymentTiming === 'PREPAID' ? 'PREPAID' : 'POSTPAID';

    if (paymentTiming === 'POSTPAID' && typeof this.bookingRepo.checkCustomerViolationCount === 'function') {
      const lockCheck = await this.bookingRepo.checkCustomerViolationCount(customerId);
      if (lockCheck?.isLocked) {
        throw new ApiError(
          400,
          `Tài khoản của bạn đã bị khóa tính năng Trả sau do có từ ${settings.violationLockThresholdCount} vi phạm trở lên. Vui lòng chọn Trả trước (PREPAID).`,
          'POSTPAID_LOCKED'
        );
      }
    }

    const isPrepaid = paymentTiming === 'PREPAID';
    const appointmentStatus = isPrepaid ? 'HOLDING' : 'CONFIRMED';
    const paymentStatus = 'UNPAID';
    const holdExpiresAt = isPrepaid
      ? new Date(Date.now() + settings.prepaidHoldMinutes * 60 * 1000)
      : null;
    const finalTotalAmount = Math.max(0, subtotalAmount + preferredSurchargeTotal);

    const created = await this.executeLockedTransaction(async (manager) => {
      if (typeof this.bookingRepo.lockBookingResources === 'function') {
        await this.bookingRepo.lockBookingResources(
          { petId: pet.pet_id ?? pet.PetID, expertId: singleExpert?.EmployeeID },
          manager
        );
      }

      // Kiểm tra trùng lịch thú cưng
      const petBusy = await this.bookingRepo.hasOverlappingPetAppointment(
        pet.pet_id ?? pet.PetID,
        scheduledDateStr,
        overallStartTimeStr,
        overallEndTimeStr,
        null,
        manager
      );
      if (petBusy) {
        throw new ApiError(409, 'Thú cưng đã có lịch hẹn trùng vào khung giờ này', 'PET_SCHEDULE_CONFLICT');
      }

      if (typeof this.bookingRepo.hasOverlappingPetHandover === 'function') {
        const handoverBusy = await this.bookingRepo.hasOverlappingPetHandover(
          pet.pet_id ?? pet.PetID,
          scheduledAt,
          endAt,
          manager
        );
        if (handoverBusy) {
          throw new ApiError(409, 'Thú cưng đang có lịch bàn giao nhận nuôi trùng vào khung giờ này', 'PET_HANDOVER_CONFLICT');
        }
      }

      if (singleExpert) {
        const expertBusy = await this.bookingRepo.hasOverlappingExpertAppointment(
          singleExpert.UserID ?? singleExpert.EmployeeID,
          scheduledDateStr,
          overallStartTimeStr,
          overallEndTimeStr,
          null,
          manager
        );
        if (expertBusy) {
          throw new ApiError(409, 'Chuyên viên đã có lịch hẹn hoặc nghỉ phép trong khung giờ này', 'EXPERT_SCHEDULE_CONFLICT');
        }

        if (typeof this.bookingRepo.checkExpertScheduleAndLeave === 'function') {
          const shiftCheck = await this.bookingRepo.checkExpertScheduleAndLeave(
            singleExpert.EmployeeID,
            scheduledAt,
            endAt,
            manager
          );
          if (shiftCheck && !shiftCheck.available) {
            throw new ApiError(409, shiftCheck.reason || 'Chuyên viên không có ca làm việc hoặc đang nghỉ phép', 'EXPERT_NOT_AVAILABLE');
          }
        }
      }

      if (typeof this.bookingRepo.autoAssignStaff === 'function') {
        for (const [index, choice] of staffChoices.entries()) {
          const assignment = await this.bookingRepo.autoAssignStaff(choice, manager);
          if (!assignment.available) {
            throw new ApiError(409, assignment.reason || 'Không còn nhân sự rảnh trong khung giờ này', 'NO_STAFF_AVAILABLE');
          }
          itemsData[index].assigned_staff_user_id = Number(assignment.staff.user_id ?? assignment.staff.UserID);
        }
      }

      let appliedVoucherId = null;
      let appliedUserVoucherId = null;
      let voucherDiscountAmount = 0;
      const rawVoucherCode = String(payload.voucher_code || payload.voucherCode || '').trim();
      if (rawVoucherCode && typeof this.voucherService?.redeemVoucherForAppointment === 'function') {
        const redeemed = await this.voucherService.redeemVoucherForAppointment({
          code: rawVoucherCode,
          subtotal: subtotalAmount + preferredSurchargeTotal,
          customerId,
          manager,
        });
        appliedVoucherId = redeemed.voucherId;
        appliedUserVoucherId = redeemed.userVoucherId;
        voucherDiscountAmount = Number(redeemed.discountAmount || 0);
      }
      const computedFinalTotal = Math.max(0, finalTotalAmount - voucherDiscountAmount);

      // Tạo lịch hẹn
      let aggregate;
      if (typeof this.bookingRepo.createAppointmentAggregate === 'function') {
        aggregate = await this.bookingRepo.createAppointmentAggregate(
          {
            appointment: {
              customer_id: customerId,
              pet_id: Number(pet.pet_id ?? pet.PetID),
              booking_channel: 'ONLINE',
              counter_mode: 'NONE',
              created_by_user_id: Number(currentUser.id),
              scheduled_date: scheduledDateStr,
              start_time: overallStartTimeStr,
              end_time: overallEndTimeStr,
              scheduled_at: scheduledAt,
              end_at: endAt,
              total_duration_minutes: totalDurationMin,
              hold_expires_at: holdExpiresAt,
              appointment_status: appointmentStatus,
              payment_timing: paymentTiming,
              payment_status: paymentStatus,
              booked_weight_kg: pet.weight_kg ? Number(pet.weight_kg) : null,
              subtotal_amount: subtotalAmount,
              preferred_surcharge_total: preferredSurchargeTotal,
              voucher_id: appliedVoucherId,
              user_voucher_id: appliedUserVoucherId,
              voucher_discount_amount: voucherDiscountAmount,
              final_total_amount: computedFinalTotal,
              customer_note: payload.customer_note || null,
            },
            items: itemsData,
            // Giữ cấu trúc cũ cho unit test mock
            appointmentData: {
              CustomerID: customerId,
              PetID: Number(pet.pet_id ?? pet.PetID),
              AppointmentAt: scheduledAt,
              AppointmentEndAt: endAt,
              AppointmentStatus: appointmentStatus === 'HOLDING' ? 'Pending' : 'Confirmed',
              PaymentTiming: isPrepaid ? 'Prepaid' : 'Postpaid',
              PaymentStatus: isPrepaid ? 'Prepaid_Pending' : 'Postpaid_Pending',
              PaymentExpiresAt: holdExpiresAt,
              TotalAmount: computedFinalTotal,
              CustomerNote: payload.customer_note || null,
            },
            servicesData: servicesDataForLegacy,
            assignmentData: singleExpert
              ? {
                  EmployeeID: Number(singleExpert.EmployeeID),
                  AssignedByUserID: Number(currentUser.id),
                  AssignmentRole: singleExpert.EmployeeType === 'Doctor' ? 'Doctor' : 'CareStaff',
                }
              : null,
          },
          manager
        );
      }

      // Gửi thông báo đến chuyên viên/bác sĩ được gán và xác nhận tới khách hàng
      const aptId = Number(aggregate?.appointment_id ?? aggregate?.AppointmentID);
      const aptCode = aggregate?.appointment_code ?? aggregate?.AppointmentCode ?? '';
      const petName = pet.pet_name ?? pet.PetName ?? 'thú cưng';
      const notifyUserId = singleExpert?.UserID || itemsData[0]?.assigned_staff_user_id;
      if (notifyUserId && typeof this.notificationRepo?.createNotification === 'function') {
        try {
          await this.notificationRepo.createNotification(
            {
              user_id: Number(notifyUserId),
              type: 'appointment_created',
              title: `Lịch hẹn mới · ${petName}`,
              content: `${dayjs(scheduledAt).format('HH:mm DD/MM/YYYY')} · ${aptCode}`,
              ref_type: 'Appointment',
              ref_id: aptId,
            },
            manager
          );
        } catch (notifErr) {
          // Không rollback giao dịch đặt lịch nếu lỗi thông báo
        }
      }
      if (typeof this.notificationRepo?.notifyCustomerSafe === 'function') {
        await this.notificationRepo.notifyCustomerSafe(
          {
            userId: Number(currentUser.id),
            type: 'BOOKING_CREATED',
            title:
              appointmentStatus === 'HOLDING'
                ? `Lịch hẹn ${aptCode} đang chờ thanh toán`
                : `Đặt lịch hẹn ${aptCode} thành công`,
            content:
              appointmentStatus === 'HOLDING'
                ? `Vui lòng hoàn tất thanh toán PayOS trong ${settings.holdExpireMinutes} phút để giữ slot cho ${petName} lúc ${dayjs(scheduledAt).format('HH:mm DD/MM/YYYY')}.`
                : `Lịch hẹn cho ${petName} lúc ${dayjs(scheduledAt).format('HH:mm DD/MM/YYYY')} đã được xác nhận.`,
            refType: 'APPOINTMENT',
            refId: aptCode || String(aptId),
          },
          manager
        );
      }

      await this.recordAudit(
        {
          actor_user_id: Number(currentUser.id),
          actor_role: 'KH',
          audit_group: 'BOOKING_POS',
          action: 'BOOKING_CREATE',
          entity_name: 'appointments',
          entity_id: String(aggregate?.appointment_id ?? aggregate?.AppointmentID ?? '0'),
          new_values: {
            appointment_code: aggregate?.appointment_code ?? aggregate?.AppointmentCode ?? null,
            pet_id: Number(pet.pet_id ?? pet.PetID),
            scheduled_date: scheduledDateStr,
            start_time: overallStartTimeStr,
            payment_timing: paymentTiming,
            final_total_amount: computedFinalTotal,
            voucher_code: rawVoucherCode || null,
          },
          reason: 'Khách hàng đặt lịch hẹn dịch vụ trực tuyến',
        },
        manager
      );

      return aggregate;
    });

    return toBookingDTO(created);
  }

  /**
   * 📌 BKG-02: Khách hàng hủy lịch hẹn
   */
  async cancelBooking(currentUser, bookingId, payload = {}) {
    const appointment = await this.bookingRepo.findAppointmentById(bookingId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const isStaff = this.isStaffUser(currentUser);
    const ownerUserId = appointment.customer?.user_id ?? appointment.customer?.UserID;
    if (!isStaff && Number(ownerUserId) !== Number(currentUser.id)) {
      throw new ApiError(403, 'Bạn không có quyền hủy lịch hẹn này', 'FORBIDDEN');
    }

    const currentStatus = String(appointment.appointment_status ?? appointment.AppointmentStatus ?? '').toUpperCase();
    if (['COMPLETED', 'CANCELLED', 'NO_SHOW', 'HOLD_EXPIRED'].includes(currentStatus)) {
      throw new ApiError(400, `Không thể hủy lịch hẹn đang ở trạng thái "${currentStatus}"`, 'INVALID_BOOKING_STATUS');
    }
    if (!isStaff && ['CHECKED_IN', 'IN_PROGRESS'].includes(currentStatus)) {
      throw new ApiError(
        400,
        'Không thể tự hủy lịch hẹn sau khi thú cưng đã Check-in hoặc đang thực hiện dịch vụ. Vui lòng liên hệ quầy Lễ tân.',
        'CANNOT_CANCEL_AFTER_CHECKIN'
      );
    }

    const settings = await settingsCacheService.getSystemSettings();
    const scheduledTime = appointment.scheduled_at ?? appointment.AppointmentAt;
    const hoursRemaining = dayjs(scheduledTime).diff(dayjs(), 'hour', true);
    const totalAmount = Number(appointment.final_total_amount ?? appointment.TotalAmount ?? 0);
    const paymentTiming = String(appointment.payment_timing ?? appointment.PaymentTiming ?? '').toUpperCase();
    const paymentStatus = String(appointment.payment_status ?? appointment.PaymentStatus ?? '').toUpperCase();
    const isPaid = paymentStatus === 'PAID' || paymentStatus === 'PREPAID_PAID';
    const isLateCancel = !isStaff && hoursRemaining < settings.lateCancelThresholdHours;

    // Quy tắc v2.0:
    // - PREPAID đã thanh toán hủy < 3h: giữ 30%, hoàn 70% (PARTIAL_FEE)
    // - PREPAID chưa thanh toán (HOLDING): 0đ phạt, 0 violation, hoàn voucher
    // - POSTPAID hủy < 3h: 0đ phạt tiền mặt, ghi +1 violation (khóa trả sau khi đạt ngưỡng)
    const cancelFee =
      paymentTiming === 'PREPAID' && isPaid && isLateCancel
        ? Math.round((totalAmount * settings.lateCancelFeePct) / 100)
        : 0;

    let refundedAmount = 0;
    let nextPaymentStatus = paymentStatus === 'PAID' || paymentStatus === 'PREPAID_PAID' ? 'REFUNDED' : 'UNPAID';

    if (paymentTiming === 'PREPAID' && isPaid) {
      refundedAmount = Math.max(0, totalAmount - cancelFee);
      nextPaymentStatus = cancelFee > 0 ? 'PARTIAL_FEE' : 'REFUNDED';
    } else {
      nextPaymentStatus = 'UNPAID';
    }

    const shouldRevertVoucher =
      Boolean(appointment.voucher_id || appointment.user_voucher_id) &&
      (isStaff || !isLateCancel || (paymentTiming === 'PREPAID' && !isPaid));

    let refund = null;
    const aptId = Number(appointment.appointment_id ?? appointment.AppointmentID);
    if (refundedAmount > 0 && typeof this.bookingRepo.findLastPaidPaymentByAppointment === 'function') {
      const lastPayment = await this.bookingRepo.findLastPaidPaymentByAppointment(aptId);
      if (lastPayment && typeof this.bookingRepo.createCancelRefund === 'function') {
        refund = await this.bookingRepo.createCancelRefund(
          {
            PaymentID: Number(lastPayment.PaymentID ?? lastPayment.payment_id),
            ReturnRequestID: null,
            RefundType: 'AppointmentCancel',
            RefundAmount: refundedAmount,
          },
          this.dataSource
        );
      }
    }

    let updated;
    if (typeof this.bookingRepo.cancelAppointment === 'function') {
      updated = await this.bookingRepo.cancelAppointment(aptId, {
        userId: Number(currentUser.id),
        cancelSource: isStaff ? 'COUNTER_LT' : 'CUSTOMER',
        cancelReason: payload.reason || 'Khách yêu cầu hủy lịch',
        cancellationFee: cancelFee,
        refundedAmount,
        paymentStatus: nextPaymentStatus,
        revertVoucher: shouldRevertVoucher,
        voucherId: appointment.voucher_id ?? null,
        userVoucherId: appointment.user_voucher_id ?? null,
      });
    } else if (typeof this.bookingRepo.updateAppointment === 'function') {
      updated = await this.bookingRepo.updateAppointment(aptId, {
        AppointmentStatus: 'Cancelled',
        PaymentStatus: nextPaymentStatus,
        CancellationFee: cancelFee,
      });
    }

    // Nếu trả sau hủy muộn (< 3 giờ), ghi nhận vi phạm & tự khóa nếu chạm ngưỡng
    let violationResult = null;
    if (paymentTiming === 'POSTPAID' && isLateCancel) {
      if (typeof this.bookingRepo.recordCustomerViolation === 'function') {
        violationResult = await this.bookingRepo.recordCustomerViolation(
          appointment.customer_id ?? appointment.CustomerID,
          null,
          {
            appointmentId: aptId,
            violationType: 'LATE_CANCEL_POSTPAID',
            reason: `Hủy lịch trả sau sát giờ (< ${settings.lateCancelThresholdHours} giờ)`,
            actorUserId: Number(currentUser.id),
            actorRole: 'KH',
          }
        );
      }
    }

    await this.recordAudit({
      actor_user_id: Number(currentUser.id),
      actor_role: isStaff ? String(currentUser.role_code || currentUser.role || 'LT').toUpperCase() : 'KH',
      audit_group: 'BOOKING_POS',
      action: 'BOOKING_CANCEL',
      entity_name: 'appointments',
      entity_id: String(aptId),
      old_values: {
        appointment_status: currentStatus,
        payment_status: paymentStatus,
      },
      new_values: {
        appointment_status: 'CANCELLED',
        payment_status: nextPaymentStatus,
        cancellation_fee: cancelFee,
        refunded_amount: refundedAmount,
        voucher_reverted: shouldRevertVoucher,
        violation_recorded: Boolean(violationResult?.violationRecorded),
      },
      reason: payload.reason || 'Hủy lịch hẹn dịch vụ',
    });

    if (typeof this.notificationRepo?.notifyCustomerSafe === 'function') {
      const aptCode = appointment.appointment_code ?? appointment.AppointmentCode ?? String(aptId);
      await this.notificationRepo.notifyCustomerSafe({
        userId: Number(ownerUserId) || undefined,
        customerId: Number(appointment.customer_id ?? appointment.CustomerID) || undefined,
        severity: 'WARNING',
        type: 'BOOKING_CANCELLED',
        title: `Lịch hẹn ${aptCode} đã bị hủy`,
        content: `${isStaff ? 'Nhân sự phòng khám đã hủy lịch' : 'Bạn đã hủy lịch'}.${refundedAmount > 0 ? ` Hoàn tiền ${Math.round(refundedAmount).toLocaleString('vi-VN')}đ.` : ''}${shouldRevertVoucher ? ' Đã hoàn lượt voucher.' : ''}`,
        refType: 'APPOINTMENT',
        refId: aptCode,
      });
    }

    return {
      booking: toBookingDTO(updated || appointment),
      cancel_fee: cancelFee,
      refunded_amount: refundedAmount,
      voucher_reverted: shouldRevertVoucher,
      violation: violationResult,
      refund,
    };
  }

  /**
   * 📌 BKG-03: Đổi lịch hẹn (triển khai thật với khóa SERIALIZABLE, kiểm tra xung đột & gán lại nhân sự)
   */
  async rescheduleBooking(currentUser, bookingId, payload = {}) {
    const appointment = await this.bookingRepo.findAppointmentById(bookingId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    const isStaff = this.isStaffUser(currentUser);
    const ownerUserId = appointment.customer?.user_id ?? appointment.customer?.UserID;
    if (!isStaff && Number(ownerUserId) !== Number(currentUser.id)) {
      throw new ApiError(403, 'Bạn không có quyền đổi lịch hẹn này', 'FORBIDDEN');
    }

    const currentStatus = String(appointment.appointment_status ?? appointment.AppointmentStatus ?? '').toUpperCase();
    if (!['CONFIRMED', 'HOLDING', 'PENDING'].includes(currentStatus)) {
      throw new ApiError(
        400,
        `Không thể đổi lịch hẹn đang ở trạng thái "${currentStatus}"`,
        'INVALID_BOOKING_STATUS'
      );
    }

    const settings = await settingsCacheService.getSystemSettings();
    const scheduledTime = appointment.scheduled_at ?? appointment.AppointmentAt;
    const hoursRemaining = dayjs(scheduledTime).diff(dayjs(), 'hour', true);
    const rescheduleMinHours = settings.lateCancelThresholdHours;
    if (!isStaff && hoursRemaining < rescheduleMinHours) {
      throw new ApiError(
        400,
        `Chỉ được đổi lịch trước giờ hẹn ít nhất ${rescheduleMinHours} giờ`,
        'RESCHEDULE_TOO_LATE'
      );
    }

    let newScheduledAt;
    if (payload.scheduled_at) {
      newScheduledAt = new Date(payload.scheduled_at);
    } else if (payload.scheduled_date && payload.start_time) {
      newScheduledAt = new Date(`${payload.scheduled_date}T${payload.start_time}`);
    } else {
      throw new ApiError(400, 'Vui lòng cung cấp ngày giờ mới', 'MISSING_DATETIME');
    }

    const now = new Date();
    if (Number.isNaN(newScheduledAt.getTime()) || newScheduledAt <= now) {
      throw new ApiError(400, 'Thời gian mới phải nằm trong tương lai', 'INVALID_APPOINTMENT_TIME');
    }

    const newDiffDays = dayjs(newScheduledAt).diff(dayjs(now), 'day', true);
    if (newDiffDays > MAX_ADVANCE_DAYS) {
      throw new ApiError(400, `Chỉ được đổi lịch trước tối đa ${MAX_ADVANCE_DAYS} ngày`, 'EXCEED_MAX_ADVANCE_DAYS');
    }

    const newDiffHours = dayjs(newScheduledAt).diff(dayjs(now), 'hour', true);
    if (!isStaff && newDiffHours < settings.onlineMinLeadHours) {
      throw new ApiError(
        400,
        `Khung giờ mới phải cách thời điểm hiện tại tối thiểu ${settings.onlineMinLeadHours} giờ`,
        'BOOKING_TOO_SOON'
      );
    }

    const newDateStr = dayjs(newScheduledAt).format('YYYY-MM-DD');
    if (dayjs(newScheduledAt).day() === 0) {
      throw new ApiError(400, 'Phòng khám nghỉ Chủ nhật. Vui lòng chọn ngày từ Thứ 2 đến Thứ 7.', 'CLINIC_CLOSED_SUNDAY');
    }
    if (typeof this.bookingRepo.isClinicHoliday === 'function') {
      const holiday = await this.bookingRepo.isClinicHoliday(newDateStr);
      if (holiday) {
        throw new ApiError(
          400,
          `Phòng khám nghỉ lễ (${holiday.holiday_name || newDateStr}). Vui lòng chọn ngày khác.`,
          'CLINIC_HOLIDAY'
        );
      }
    }

    const existingItems = Array.isArray(appointment.services || appointment.items)
      ? (appointment.services || appointment.items).filter(
          (it) => String(it.item_status || 'WAITING').toUpperCase() !== 'CANCELLED'
        )
      : [];
    const totalDurationMin =
      existingItems.length > 0
        ? existingItems.reduce((sum, it) => sum + Number(it.duration_minutes || 30), 0)
        : Number(appointment.total_duration_minutes || 30);

    const startMinutes = dayjs(newScheduledAt).hour() * 60 + dayjs(newScheduledAt).minute();
    const endMinutes = startMinutes + totalDurationMin;
    const isMorning =
      startMinutes >= settings.clinicWorkStartMin && endMinutes <= settings.clinicLunchStartMin;
    const isAfternoon =
      startMinutes >= settings.clinicLunchEndMin && endMinutes <= settings.clinicWorkEndMin;
    if (!isMorning && !isAfternoon) {
      throw new ApiError(
        400,
        `Khung giờ mới phải nằm trong giờ làm việc (${settings.clinicWorkStartTime}–${settings.clinicLunchStartTime} hoặc ${settings.clinicLunchEndTime}–${settings.clinicWorkEndTime}, không trùng giờ nghỉ trưa).`,
        'OUTSIDE_WORKING_HOURS'
      );
    }

    const newEndAt = new Date(newScheduledAt.getTime() + totalDurationMin * 60 * 1000);
    const newStartTimeStr = dayjs(newScheduledAt).format('HH:mm:ss');
    const newEndTimeStr = dayjs(newEndAt).format('HH:mm:ss');
    const aptId = Number(appointment.appointment_id ?? appointment.AppointmentID);
    const petId = Number(appointment.pet_id ?? appointment.PetID ?? appointment.pet?.pet_id);

    const updated = await this.executeLockedTransaction(async (manager) => {
      if (petId && typeof this.bookingRepo.hasOverlappingPetAppointment === 'function') {
        const petBusy = await this.bookingRepo.hasOverlappingPetAppointment(
          petId,
          newDateStr,
          newStartTimeStr,
          newEndTimeStr,
          aptId,
          manager
        );
        if (petBusy) {
          throw new ApiError(409, 'Thú cưng đã có lịch hẹn khác trùng vào khung giờ mới', 'PET_SCHEDULE_CONFLICT');
        }
      }

      const rescheduledItems = [];
      let cursor = dayjs(newScheduledAt);
      for (const item of existingItems) {
        const dur = Number(item.duration_minutes || 30);
        const itemEnd = cursor.add(dur, 'minute');
        const itemStartStr = cursor.format('HH:mm:ss');
        const itemEndStr = itemEnd.format('HH:mm:ss');

        let nextStaffUserId = Number(item.assigned_staff_user_id);
        if (typeof this.bookingRepo.autoAssignStaff === 'function') {
          const assignment = await this.bookingRepo.autoAssignStaff(
            {
              serviceKind: item.service_kind || 'CARE',
              scheduledDate: newDateStr,
              startTime: itemStartStr,
              endTime: itemEndStr,
              preferredStaffUserId: item.is_preferred_staff ? nextStaffUserId : null,
              excludeAppointmentId: aptId,
            },
            manager
          );
          if (!assignment.available) {
            throw new ApiError(
              409,
              assignment.reason || 'Không có nhân sự phù hợp rảnh vào khung giờ mới',
              'RESCHEDULE_STAFF_UNAVAILABLE'
            );
          }
          nextStaffUserId = Number(assignment.staff.user_id ?? assignment.staff.UserID);
        }

        rescheduledItems.push({
          appointment_item_id: Number(item.appointment_item_id ?? item.id),
          item_start_time: itemStartStr,
          item_end_time: itemEndStr,
          assigned_staff_user_id: nextStaffUserId,
        });
        cursor = itemEnd;
      }

      const saved = await this.bookingRepo.updateAppointment(
        aptId,
        {
          scheduled_date: newDateStr,
          start_time: newStartTimeStr,
          end_time: newEndTimeStr,
          scheduled_at: newScheduledAt,
          end_at: newEndAt,
          AppointmentAt: newScheduledAt,
          AppointmentEndAt: newEndAt,
          items: rescheduledItems,
        },
        manager
      );

      await this.recordAudit(
        {
          actor_user_id: Number(currentUser.id),
          actor_role: isStaff ? String(currentUser.role_code || currentUser.role || 'LT').toUpperCase() : 'KH',
          audit_group: 'BOOKING_POS',
          action: 'BOOKING_RESCHEDULE',
          entity_name: 'appointments',
          entity_id: String(aptId),
          old_values: {
            scheduled_at: scheduledTime ? new Date(scheduledTime).toISOString() : null,
          },
          new_values: {
            scheduled_at: newScheduledAt.toISOString(),
            scheduled_date: newDateStr,
            start_time: newStartTimeStr,
            end_time: newEndTimeStr,
          },
          reason: payload.reason || 'Đổi thời gian lịch hẹn dịch vụ',
        },
        manager
      );

      return saved;
    });

    if (typeof this.notificationRepo?.notifyCustomerSafe === 'function') {
      const aptCode =
        updated?.appointment_code ??
        appointment.appointment_code ??
        appointment.AppointmentCode ??
        String(aptId);
      await this.notificationRepo.notifyCustomerSafe({
        userId: Number(ownerUserId) || undefined,
        customerId: Number(appointment.customer_id ?? appointment.CustomerID) || undefined,
        type: 'BOOKING_RESCHEDULED',
        title: `Lịch hẹn ${aptCode} đã được đổi giờ`,
        content: `Thời gian hẹn mới: ${dayjs(newScheduledAt).format('HH:mm DD/MM/YYYY')}.`,
        refType: 'APPOINTMENT',
        refId: aptCode,
      });
    }

    return toBookingDTO(updated || appointment);
  }
}

const defaultBookingService = new BookingService();
export { BookingService, defaultBookingService };
export default defaultBookingService;
