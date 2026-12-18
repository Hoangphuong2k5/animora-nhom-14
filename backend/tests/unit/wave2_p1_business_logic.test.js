import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import dayjs from 'dayjs';
import settingsCacheService, { invalidateSettingsCache } from '../../src/services/settings-cache.service.js';
import violationPolicyService from '../../src/services/violation-policy.service.js';
import { BookingService } from '../../src/services/booking.service.js';
import { PetService } from '../../src/services/pet.service.js';
import { ReceptionistService } from '../../src/services/receptionist.service.js';
import { PaymentService } from '../../src/services/payment.service.js';
import { DoctorService } from '../../src/services/doctor.service.js';
import { CareStaffService } from '../../src/services/care_staff.service.js';
import { ManagerService } from '../../src/services/manager.service.js';
import { ROLES } from '../../src/utils/constants.js';

const getNextWeekdaySlot = (daysAhead = 3, hour = 9, minute = 0) => {
  let dt = dayjs().add(daysAhead, 'day').hour(hour).minute(minute).second(0).millisecond(0);
  while (dt.day() === 0) dt = dt.add(1, 'day');
  return dt;
};

describe('[WAVE-2 P1] Settings Cache, Violation Policy, Booking Reschedule, Pet, POS, Doctor/NVCS/Manager', () => {
  beforeEach(() => {
    invalidateSettingsCache();
  });

  describe('1. SettingsCacheService & ViolationPolicyService', () => {
    test('TC-W2-01: settingsCacheService đọc đủ 23 khóa mặc định & hỗ trợ đọc động từ DB manager', async () => {
      const defaults = await settingsCacheService.getSystemSettings();
      expect(defaults.onlineMinLeadHours).toBe(3);
      expect(defaults.lateCancelFeePct).toBe(30);
      expect(defaults.violationLockThresholdCount).toBe(2);
      expect(defaults.violationUnlockPrepaidCompletedCount).toBe(2);
      expect(defaults.leaveMonthlyQuotaDays).toBe(4);

      const mockMgr = {
        query: jest.fn().mockResolvedValue([
          { setting_key: 'booking.late_cancel_fee_pct', setting_value: '25' },
          { setting_key: 'leave.monthly_quota_days', setting_value: '5' },
        ]),
      };
      const dynamic = await settingsCacheService.getSystemSettings({ manager: mockMgr });
      expect(dynamic.lateCancelFeePct).toBe(25);
      expect(dynamic.leaveMonthlyQuotaDays).toBe(5);
    });

    test('TC-W2-02: violationPolicyService tự động khóa Trả sau ở vi phạm thứ 2 và tự mở khóa sau 2 ca PREPAID+PAID hoàn tất', async () => {
      const queries = [];
      const mockMgr = {
        query: jest.fn(async (sql) => {
          queries.push(sql);
          if (sql.includes('FROM dbo.system_settings')) return [];
          if (sql.includes('SELECT TOP (1) violation_id')) return [];
          if (sql.includes('SELECT customer_id, user_id, is_postpaid_locked')) {
            return [{ customer_id: 50, user_id: 500, is_postpaid_locked: 0, postpaid_locked_at: null }];
          }
          if (sql.includes('FROM dbo.customer_violations cv')) return [{ cnt: 2 }];
          return [];
        }),
      };

      const lockRes = await violationPolicyService.recordViolationAndSyncLock({
        customerId: 50,
        appointmentId: 901,
        violationType: 'LATE_CANCEL_POSTPAID',
        manager: mockMgr,
      });
      expect(lockRes.violationRecorded).toBe(true);
      expect(lockRes.lockedNow).toBe(true);
      expect(queries.some((q) => q.includes('SET is_postpaid_locked = 1'))).toBe(true);
      expect(queries.some((q) => q.includes("N'POSTPAID_AUTO_LOCKED'"))).toBe(true);

      // Giờ kiểm tra tự mở khóa sau 2 ca PREPAID + PAID COMPLETED
      const unlockQueries = [];
      const mockUnlockMgr = {
        query: jest.fn(async (sql) => {
          unlockQueries.push(sql);
          if (sql.includes('FROM dbo.appointments') && sql.includes('WHERE appointment_id = @0')) {
            return [{ customer_id: 50, appointment_status: 'COMPLETED', payment_timing: 'PREPAID', payment_status: 'PAID' }];
          }
          if (sql.includes('SELECT customer_id, user_id, is_postpaid_locked, postpaid_locked_at')) {
            return [{ customer_id: 50, user_id: 500, is_postpaid_locked: 1, postpaid_locked_at: new Date('2026-12-01') }];
          }
          if (sql.includes('FROM dbo.system_settings')) return [];
          if (sql.includes('SELECT COUNT(*) AS cnt')) return [{ cnt: 2 }];
          return [];
        }),
      };

      const unlockRes = await violationPolicyService.checkAndUnlockPostpaidAfterCompletion({
        appointmentId: 999,
        manager: mockUnlockMgr,
      });
      expect(unlockRes.unlocked).toBe(true);
      expect(unlockQueries.some((q) => q.includes('violation_reset_at = SYSDATETIME()'))).toBe(true);
      expect(unlockQueries.some((q) => q.includes("N'POSTPAID_AUTO_UNLOCK'"))).toBe(true);
    });
  });

  describe('2. BookingService v2.0 (Min 3h Online, Cancel Check-in Guard, Voucher Revert, Real Reschedule)', () => {
    let mockRepo;
    let bookingService;

    beforeEach(() => {
      mockRepo = {
        resolveCustomerByUserId: jest.fn().mockResolvedValue({ customer_id: 5, user_id: 10 }),
        findPetById: jest.fn().mockResolvedValue({ pet_id: 2, customer_id: 5, pet_name: 'Milo', species_id: 1, weight_kg: 5 }),
        findServicesByIds: jest.fn().mockResolvedValue([{ service_id: 1, service_name: 'Khám', base_price: 200000, default_duration_minutes: 30, service_kind: 'MEDICAL' }]),
        isClinicHoliday: jest.fn().mockResolvedValue(null),
        hasOverlappingPetAppointment: jest.fn().mockResolvedValue(false),
        autoAssignStaff: jest.fn().mockResolvedValue({ available: true, staff: { user_id: 22 } }),
        runSerializableTransaction: jest.fn(async (cb) => cb({})),
        findAppointmentById: jest.fn(),
        cancelAppointment: jest.fn(),
        updateAppointment: jest.fn(),
        recordCustomerViolation: jest.fn().mockResolvedValue({ violationRecorded: true, lockedNow: false }),
      };
      bookingService = new BookingService(mockRepo, { createNotification: jest.fn() }, { transaction: jest.fn(async (cb) => cb({})) });
    });

    test('TC-W2-03: createBooking() chặn KH đặt Online dưới 3 giờ (BOOKING_TOO_SOON)', async () => {
      const inOneHour = dayjs().add(1, 'hour').toISOString();
      await expect(
        bookingService.createBooking(
          { id: 10, role: 'customer' },
          { pet_id: 2, service_id: 1, scheduled_at: inOneHour }
        )
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'BOOKING_TOO_SOON' });
    });

    test('TC-W2-04: cancelBooking() chặn KH tự hủy ca CHECKED_IN và hoàn voucher khi hủy >= 3h', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 401,
        appointment_status: 'CHECKED_IN',
        customer: { customer_id: 5, user_id: 10 },
      });
      await expect(
        bookingService.cancelBooking({ id: 10, role: 'customer' }, 401)
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'CANNOT_CANCEL_AFTER_CHECKIN' });

      // Hủy sớm >= 3h có áp voucher -> phải bật revertVoucher = true
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 402,
        appointment_code: 'BKG-402',
        customer_id: 5,
        pet_id: 2,
        appointment_status: 'CONFIRMED',
        payment_timing: 'POSTPAID',
        payment_status: 'UNPAID',
        scheduled_at: dayjs().add(10, 'hour').toDate(),
        final_total_amount: 180000,
        voucher_id: 7,
        user_voucher_id: 77,
        customer: { customer_id: 5, user_id: 10 },
      });
      mockRepo.cancelAppointment.mockResolvedValue({
        appointment_id: 402,
        appointment_code: 'BKG-402',
        appointment_status: 'CANCELLED',
        payment_status: 'UNPAID',
      });

      const res = await bookingService.cancelBooking({ id: 10, role: 'customer' }, 402);
      expect(res.cancel_fee).toBe(0);
      expect(res.voucher_reverted).toBe(true);
      expect(mockRepo.cancelAppointment).toHaveBeenCalledWith(
        402,
        expect.objectContaining({ revertVoucher: true, voucherId: 7, userVoucherId: 77 })
      );
    });

    test('TC-W2-05: rescheduleBooking() đổi lịch thật khi >= 3h, kiểm tra trùng pet & gán lại nhân sự', async () => {
      const newSlot = getNextWeekdaySlot(4, 14, 0);
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 403,
        appointment_code: 'BKG-403',
        customer_id: 5,
        pet_id: 2,
        appointment_status: 'CONFIRMED',
        scheduled_at: getNextWeekdaySlot(2, 9, 0).toDate(),
        total_duration_minutes: 30,
        customer: { customer_id: 5, user_id: 10 },
        services: [
          {
            appointment_item_id: 11,
            service_kind: 'MEDICAL',
            duration_minutes: 30,
            assigned_staff_user_id: 20,
            is_preferred_staff: false,
            item_status: 'WAITING',
          },
        ],
      });
      mockRepo.updateAppointment.mockResolvedValue({
        appointment_id: 403,
        appointment_code: 'BKG-403',
        scheduled_date: newSlot.format('YYYY-MM-DD'),
        start_time: '14:00',
        end_time: '14:30',
        appointment_status: 'CONFIRMED',
      });

      const updated = await bookingService.rescheduleBooking(
        { id: 10, role: 'customer' },
        403,
        { scheduled_at: newSlot.format('YYYY-MM-DDTHH:mm:ss') }
      );

      expect(updated.scheduled_date).toBe(newSlot.format('YYYY-MM-DD'));
      expect(mockRepo.autoAssignStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduledDate: newSlot.format('YYYY-MM-DD'),
          startTime: '14:00:00',
          endTime: '14:30:00',
          excludeAppointmentId: 403,
        }),
        expect.anything()
      );
      expect(mockRepo.updateAppointment).toHaveBeenCalledWith(
        403,
        expect.objectContaining({
          scheduled_date: newSlot.format('YYYY-MM-DD'),
          start_time: '14:00:00',
          end_time: '14:30:00',
          items: [
            expect.objectContaining({
              appointment_item_id: 11,
              assigned_staff_user_id: 22,
            }),
          ],
        }),
        expect.anything()
      );
    });
  });

  describe('3. PetService (Owner-only Modify & Auto-Cancel Upcoming on Hide)', () => {
    test('TC-W2-06: hidePet() tự hủy toàn bộ lịch sắp tới theo chính sách & chặn QL/AD sửa pet của khách', async () => {
      const mockPetRepo = {
        findPetById: jest.fn().mockResolvedValue({
          pet_id: 100,
          customer_id: 5,
          owner_user_id: 10,
          is_hidden: false,
        }),
        checkActiveAppointments: jest.fn().mockResolvedValue(null),
        getUpcomingAppointments: jest.fn().mockResolvedValue([
          { appointment_id: 501, appointment_code: 'BKG-501' },
        ]),
        hidePet: jest.fn().mockResolvedValue({ pet_id: 100, is_hidden: true }),
      };
      const mockBookingSvc = {
        cancelBooking: jest.fn().mockResolvedValue({ cancel_fee: 0, refunded_amount: 200000 }),
      };
      const petService = new PetService(mockPetRepo, null, mockBookingSvc);

      // QL không được sửa/ẩn pet thay chủ nuôi
      await expect(
        petService.hidePet({ id: 1, role_code: ROLES.MANAGER }, 100, 'test')
      ).rejects.toMatchObject({ statusCode: 403 });

      // Chủ nuôi ẩn pet -> tự động gọi cancelBooking cho lịch sắp tới #501
      const res = await petService.hidePet({ id: 10, customer_id: 5, role_code: ROLES.KH }, 100, 'Chuyển nhà');
      expect(mockBookingSvc.cancelBooking).toHaveBeenCalledWith(
        expect.objectContaining({ id: 10 }),
        501,
        expect.objectContaining({ reason: expect.stringContaining('Chuyển nhà') })
      );
      expect(res.cancelled_appointments).toHaveLength(1);
      expect(res.hidden).toBe(true);
    });
  });

  describe('4. ReceptionistService & PaymentService (POS Validation, Weight Discount, Manual Ledger, PayOS URL & Hold Expiry)', () => {
    test('TC-W2-07: createCounterBooking chặn pet ẩn, khác chủ, Chủ Nhật & giờ nghỉ trưa', async () => {
      const mockReceptionRepo = {
        findCustomerById: jest.fn().mockResolvedValue({ customer_id: 12 }),
        logAudit: jest.fn(),
      };
      const mockBookingRepo = {
        findPetById: jest.fn(),
        findServicesByIds: jest.fn().mockResolvedValue([{ service_id: 1, duration_minutes: 60, service_kind: 'CARE' }]),
        getServicePriceAndTier: jest.fn().mockResolvedValue({ price: 150000 }),
      };
      const svc = new ReceptionistService(mockReceptionRepo, mockBookingRepo);
      const lt = { id: 10, role_code: 'LT' };

      mockBookingRepo.findPetById.mockResolvedValue({ pet_id: 50, customer_id: 12, is_hidden: true });
      await expect(
        svc.createCounterBooking(lt, { customerId: 12, petId: 50, services: [{ serviceId: 1 }] })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'PET_IS_HIDDEN' });

      mockBookingRepo.findPetById.mockResolvedValue({ pet_id: 50, customer_id: 99, is_hidden: false });
      await expect(
        svc.createCounterBooking(lt, { customerId: 12, petId: 50, services: [{ serviceId: 1 }] })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'PET_OWNER_MISMATCH' });

      mockBookingRepo.findPetById.mockResolvedValue({ pet_id: 50, customer_id: 12, is_hidden: false, species_id: 1, weight_kg: 5 });
      await expect(
        svc.createCounterBooking(lt, {
          customerId: 12,
          petId: 50,
          counterMode: 'SCHEDULED',
          scheduledDate: '2026-12-13', // Sunday
          startTime: '09:00:00',
          services: [{ serviceId: 1 }],
        })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'CLINIC_CLOSED_SUNDAY' });

      await expect(
        svc.createCounterBooking(lt, {
          customerId: 12,
          petId: 50,
          counterMode: 'SCHEDULED',
          scheduledDate: '2026-12-14', // Monday
          startTime: '11:30:00', // Tràn nghỉ trưa 12:00-13:00 (duration 60m -> 12:30)
          services: [{ serviceId: 1 }],
        })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'OUTSIDE_WORKING_HOURS' });
    });

    test('TC-W2-08: adjustWeightAndPrices giữ voucher/emergency discount & createManualLedger ghi sổ + audit log', async () => {
      const mockReceptionRepo = {
        findAppointmentDetail: jest.fn().mockResolvedValue({
          appointment_id: 66,
          pet_id: 50,
          species_id: 1,
          booked_weight_kg: 5,
          final_total_amount: 120000, // 150k - 30k voucher
          voucher_discount_amount: 30000,
          emergency_discount_amount: 0,
          preferred_surcharge_total: 0,
          items: [{ appointment_item_id: 1, service_id: 1, is_weight_based: 1, unit_price: 150000, line_total: 150000 }],
        }),
        adjustWeightAndPrices: jest.fn(),
        createManualLedger: jest.fn().mockResolvedValue({
          payment_id: 700,
          payment_code: 'PAY-MANUAL-1',
          transaction_direction: 'WEIGHT_TOPUP',
          payment_method: 'CASH',
          amount: 70000,
        }),
        logAudit: jest.fn(),
      };
      const mockBookingRepo = {
        getServicePriceAndTier: jest.fn().mockResolvedValue({ price: 220000, weight_tier_id: 3 }),
      };
      const svc = new ReceptionistService(mockReceptionRepo, mockBookingRepo);

      const res = await svc.adjustWeightAndPrices({ id: 10, role_code: 'LT' }, 66, {
        counterActualWeightKg: 12,
        customerAccepted: true,
      });
      // 220k - 30k voucher = 190k (không bị mất 30k voucher!), delta = 190k - 120k = +70k
      expect(res.newTotal).toBe(190000);
      expect(res.delta).toBe(70000);

      const ledger = await svc.createManualLedger({ id: 10, role_code: 'LT' }, {
        appointmentId: 66,
        direction: 'SURCHARGE',
        amount: 70000,
        paymentMethod: 'CASH',
        reason: 'Thu bù chênh lệch cân nặng tại quầy',
      });
      expect(ledger.payment_id).toBe(700);
      expect(mockReceptionRepo.logAudit).toHaveBeenCalledWith(
        expect.objectContaining({ actionType: 'MANUAL_LEDGER_SURCHARGE' })
      );
    });

    test('TC-W2-09: PaymentService.createPayosPaymentLink chặn HOLDING hết hạn & trỏ returnUrl về /payment-result', async () => {
      const mockPaymentRepo = {
        findAppointmentForPayos: jest.fn(),
        createPayosPaymentRecord: jest.fn().mockResolvedValue(1),
      };
      const mockGateway = {
        createPaymentLink: jest.fn().mockResolvedValue({ checkoutUrl: 'https://payos/ok', qrCode: 'qr' }),
      };
      const paySvc = new PaymentService(mockPaymentRepo, null, mockGateway);

      // Hết hạn hold_expires_at -> chặn 400 HOLD_EXPIRED
      mockPaymentRepo.findAppointmentForPayos.mockResolvedValue({
        appointment_id: 88,
        appointment_code: 'BKG-88',
        user_id: 10,
        appointment_status: 'HOLDING',
        payment_status: 'UNPAID',
        hold_expires_at: new Date(Date.now() - 60000),
        final_total_amount: 200000,
      });
      await expect(
        paySvc.createPayosPaymentLink({ id: 10 }, { appointment_id: 88 })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'HOLD_EXPIRED' });

      // Còn hạn -> gọi PayOS với /payment-result?provider=payos&type=booking và orderCode 10 chữ số dương
      mockPaymentRepo.findAppointmentForPayos.mockResolvedValue({
        appointment_id: 89,
        appointment_code: 'BKG-89',
        user_id: 10,
        appointment_status: 'HOLDING',
        payment_status: 'UNPAID',
        hold_expires_at: new Date(Date.now() + 300000),
        final_total_amount: 200000,
      });
      const aptPayRes = await paySvc.createPayosPaymentLink({ id: 10 }, { appointment_id: 89 });
      expect(aptPayRes.orderCode).toBeGreaterThanOrEqual(1000000000);
      expect(aptPayRes.orderCode).toBeLessThanOrEqual(1999999999);
      expect(mockGateway.createPaymentLink).toHaveBeenCalledWith(
        expect.objectContaining({
          orderCode: aptPayRes.orderCode,
          returnUrl: expect.stringContaining('/payment-result?provider=payos&type=booking&bookingId=89'),
          cancelUrl: expect.stringContaining('/payment-result?provider=payos&type=booking&cancel=true&bookingId=89'),
        })
      );

      // Đơn hàng Shop Online -> tạo link PayOS trực tiếp với orderCode 10 chữ số dương & type=shop
      mockPaymentRepo.findShopOrderForPayos = jest.fn().mockResolvedValue({
        shop_order_id: 42,
        order_code: 'ORD-20261215-0042',
        user_id: 10,
        order_status: 'PENDING',
        payment_status: 'UNPAID',
        total_amount: 350000,
      });
      mockPaymentRepo.attachPayosOrderCodeToShopOrder = jest.fn().mockResolvedValue(undefined);
      const shopPayRes = await paySvc.createPayosPaymentLink({ id: 10 }, { shop_order_id: 42 });
      expect(shopPayRes.orderCode).toBeGreaterThanOrEqual(1000000000);
      expect(shopPayRes.orderCode).toBeLessThanOrEqual(1999999999);
      expect(shopPayRes.checkoutUrl).toBe('https://payos/ok');
      expect(mockPaymentRepo.attachPayosOrderCodeToShopOrder).toHaveBeenCalledWith(42, shopPayRes.orderCode);
      expect(mockGateway.createPaymentLink).toHaveBeenCalledWith(
        expect.objectContaining({
          orderCode: shopPayRes.orderCode,
          amount: 350000,
          returnUrl: expect.stringContaining('/payment-result?provider=payos&type=shop&orderId=42'),
          cancelUrl: expect.stringContaining('/payment-result?provider=payos&type=shop&cancel=true&orderId=42'),
        })
      );
    });
  });

  describe('5. Doctor, CareStaff & Manager (Rx Stock Guard, Duplicate Leave, TEMP_LOCK & LT Emergency Leave)', () => {
    test('TC-W2-10: DoctorService.createPrescription chặn kê đơn khi tồn kho < số lượng', async () => {
      const mockDocRepo = {
        findMedicalRecordById: jest.fn().mockResolvedValue({
          medical_record_id: 10,
          appointment_id: 1,
          doctor_user_id: 5,
          severity_level: 'MILD',
        }),
        findAppointmentById: jest.fn().mockResolvedValue({ customer_id: 3 }),
        findProductById: jest.fn().mockResolvedValue({
          product_id: 15,
          product_name: 'Thuốc nhỏ tai',
          unit_price: 80000,
          stock_quantity: 1,
          is_hidden: false,
        }),
      };
      const docSvc = new DoctorService(mockDocRepo);
      await expect(
        docSvc.createPrescription(
          { medicalRecordId: 10, maxRefills: 0, items: [{ productId: 15, quantity: 3, dosage: '2 giọt/ngày' }] },
          5
        )
      ).rejects.toMatchObject({ statusCode: 409, errorCode: 'INSUFFICIENT_STOCK' });
    });

    test('TC-W2-11: CareStaffService chặn trùng ngày nghỉ (409 DUPLICATE_LEAVE_DATE)', async () => {
      const leaveDate = getNextWeekdaySlot(5).format('YYYY-MM-DD');
      const mockCareRepo = {
        hasActiveLeaveOnDate: jest.fn().mockResolvedValue(true),
      };
      const careSvc = new CareStaffService(mockCareRepo);
      await expect(
        careSvc.requestCareStaffLeave({ careStaffUserId: 30, leaveDate, reason: 'Việc gia đình' })
      ).rejects.toMatchObject({ statusCode: 409, errorCode: 'DUPLICATE_LEAVE_DATE' });
    });

    test('TC-W2-12: ManagerService hỗ trợ TEMP_LOCK trên extra_shifts & mở createEmergencyLeave cho LT bắt buộc replacementStaffNote', async () => {
      const workDate = getNextWeekdaySlot(3).format('YYYY-MM-DD');
      const mockMgrRepo = {
        findStaffProfileByUserId: jest.fn(),
        createExtraShift: jest.fn().mockResolvedValue({ extra_shift_id: 55, shift_kind: 'TEMP_LOCK' }),
        countStaffApprovedLeavesInMonth: jest.fn().mockResolvedValue(1),
        createEmergencyLeaveAggregate: jest.fn().mockResolvedValue({
          leaveRequestId: 88,
          staffRole: 'LT',
          replacementStaffNote: 'QL Nguyễn Văn A trực thay',
          affectedCount: 0,
        }),
      };
      const mgrSvc = new ManagerService(mockMgrRepo);

      // 1) TEMP_LOCK cho BS
      mockMgrRepo.findStaffProfileByUserId.mockResolvedValue({ user_id: 20, staff_role: 'BS', is_active: true });
      const lockShift = await mgrSvc.createExtraShift({
        staffUserId: 20,
        workDate,
        startTime: '09:00',
        endTime: '11:00',
        shiftKind: 'TEMP_LOCK',
        reason: 'Họp chuyên môn nội bộ',
        currentUserId: 1,
      });
      expect(lockShift.shift_kind).toBe('TEMP_LOCK');
      expect(mockMgrRepo.createExtraShift).toHaveBeenCalledWith(
        expect.objectContaining({ shiftKind: 'TEMP_LOCK' })
      );

      // 2) Nghỉ đột xuất cho LT thiếu replacementStaffNote -> chặn 400
      mockMgrRepo.findStaffProfileByUserId.mockResolvedValue({ user_id: 12, staff_role: 'LT', is_active: true });
      await expect(
        mgrSvc.createEmergencyLeave({
          staffUserId: 12,
          leaveDate: workDate,
          reasonDetail: 'Ốm đột xuất',
          currentUserId: 1,
        })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'REPLACEMENT_STAFF_NOTE_REQUIRED' });

      // 3) Nghỉ đột xuất cho LT có replacementStaffNote -> blocksBookingSlots = false
      const ltLeave = await mgrSvc.createEmergencyLeave({
        staffUserId: 12,
        leaveDate: workDate,
        reasonDetail: 'Ốm đột xuất',
        replacementStaffNote: 'QL Nguyễn Văn A trực thay',
        currentUserId: 1,
      });
      expect(ltLeave.staffRole).toBe('LT');
      expect(mockMgrRepo.createEmergencyLeaveAggregate).toHaveBeenCalledWith(
        expect.objectContaining({
          staffRole: 'LT',
          blocksBookingSlots: false,
          replacementStaffNote: 'QL Nguyễn Văn A trực thay',
        })
      );
    });
  });
});

