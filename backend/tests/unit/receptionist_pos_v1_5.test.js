// Author: ToanNgoDev & Animora Team (Group 14)
import { randomBytes } from 'node:crypto';
import { jest } from '@jest/globals';
import dayjs from 'dayjs';
import { ReceptionistService } from '../../src/services/receptionist.service.js';
import ApiError from '../../src/utils/ApiError.js';

describe('[LT-01..06] Receptionist POS, Check-in, Weight Matrix & Cashier Service', () => {
  let receptionistService;
  let mockReceptionRepo;
  let mockBookingRepo;

  const mockLtUser = { id: 10, user_id: 10, role_code: 'LT', full_name: 'Lễ Tân Mai' };

  beforeEach(() => {
    mockReceptionRepo = {
      findCustomerByPhone: jest.fn(),
      findCustomerById: jest.fn(),
      createWalkInCustomer: jest.fn(),
      resolveSpecies: jest.fn(),
      quickCreatePet: jest.fn(),
      findAppointmentDetail: jest.fn(),
      checkInAppointment: jest.fn(),
      delay30m: jest.fn(),
      markNoShow: jest.fn(),
      revertNoShow: jest.fn(),
      adjustWeightAndPrices: jest.fn(),
      cancelAppointmentItem: jest.fn(),
      collectCashPayment: jest.fn(),
      upgradeCustomerToWeb: jest.fn(),
      countReceptionistLeavesThisMonth: jest.fn(),
      createReceptionistLeave: jest.fn(),
      findLeaveRequestById: jest.fn(),
      cancelLeaveRequest: jest.fn(),
      findAvailableStaffForService: jest.fn().mockResolvedValue([{ user_id: 30 }]),
      logAudit: jest.fn(),
    };

    mockBookingRepo = {
      runSerializableTransaction: jest.fn((callback) => callback()),
      findPetById: jest.fn(),
      findServicesByIds: jest.fn(),
      getServicePriceAndTier: jest.fn(),
      findAvailableStaffForService: jest.fn(),
      createAppointmentAggregate: jest.fn(),
    };

    receptionistService = new ReceptionistService(mockReceptionRepo, mockBookingRepo);
  });

  describe('1. Tra cứu & Tiếp nhận khách vãng lai (Module 4.1)', () => {
    test('TC-1: lookupCustomer trả về thông tin khách, thú cưng và vi phạm khi tìm thấy', async () => {
      mockReceptionRepo.findCustomerByPhone.mockResolvedValue({
        customer_id: 5,
        user_id: 5,
        user_code: 'USR-CUS-05',
        full_name: 'Nguyễn Văn Khách',
        phone_number: '0912345678',
        email: null,
        is_walk_in: true,
        is_postpaid_locked: false,
        no_show_count: 1,
        total_appointments: 3,
        pets: [
          { pet_id: 20, pet_code: 'PET-20', pet_name: 'Miu', species_id: 2, species_code: 'CAT', weight_kg: 4.2 },
        ],
      });

      const res = await receptionistService.lookupCustomer('0912345678');
      expect(res.found).toBe(true);
      expect(res.data.fullName).toBe('Nguyễn Văn Khách');
      expect(res.data.pets).toHaveLength(1);
      expect(res.data.noShowCount).toBe(1);
    });

    test('TC-2: lookupCustomer trả về found: false khi số điện thoại chưa tồn tại', async () => {
      mockReceptionRepo.findCustomerByPhone.mockResolvedValue(null);

      const res = await receptionistService.lookupCustomer('0999999999');
      expect(res.found).toBe(false);
      expect(res.data).toBeNull();
    });

    test('TC-3: createWalkInCustomer tạo hồ sơ khách vãng lai chỉ với Tên + SĐT 10 số (không mật khẩu)', async () => {
      mockReceptionRepo.findCustomerByPhone.mockResolvedValue(null);
      mockReceptionRepo.createWalkInCustomer.mockResolvedValue({
        customer_id: 12,
        user_id: 12,
        user_code: 'USR-WALK-12',
        full_name: 'Khách Quầy A',
        phone_number: '0987654321',
        is_walk_in: true,
        is_postpaid_locked: false,
      });

      const res = await receptionistService.createWalkInCustomer(mockLtUser, {
        fullName: 'Khách Quầy A',
        phoneNumber: '0987654321',
      });

      expect(res.customer_id).toBe(12);
      expect(res.is_walk_in).toBe(true);
      expect(mockReceptionRepo.logAudit).toHaveBeenCalledWith(
        expect.objectContaining({ actionType: 'CREATE_WALK_IN_CUSTOMER' })
      );
    });

    test('TC-4: createWalkInCustomer chặn tạo nếu SĐT đã tồn tại (409 Conflict)', async () => {
      mockReceptionRepo.findCustomerByPhone.mockResolvedValue({ customer_id: 5 });

      await expect(
        receptionistService.createWalkInCustomer(mockLtUser, {
          fullName: 'Trùng SĐT',
          phoneNumber: '0912345678',
        })
      ).rejects.toThrow(ApiError);
    });
  });

  describe('2. Tạo nhanh Thú cưng tại quầy "do khách khai" (Module 4.1)', () => {
    test('TC-5: quickCreatePet tạo bé thuộc 4 loài hợp lệ (DOG, CAT, RODENT, RABBIT)', async () => {
      mockReceptionRepo.findCustomerById.mockResolvedValue({ customer_id: 12 });
      mockReceptionRepo.resolveSpecies.mockResolvedValue({ species_id: 1, species_code: 'DOG' });
      mockReceptionRepo.quickCreatePet.mockResolvedValue({
        pet_id: 50,
        pet_code: 'PET-50',
        customer_id: 12,
        pet_name: 'Ki',
        weight_kg: 8.5,
        weight_source: 'COUNTER',
        medical_locked: false,
      });

      const res = await receptionistService.quickCreatePet(mockLtUser, {
        customerId: 12,
        petName: 'Ki',
        speciesCode: 'DOG',
        weightKg: 8.5,
      });

      expect(res.pet_id).toBe(50);
      expect(res.weight_source).toBe('COUNTER');
      expect(res.medical_locked).toBe(false);
    });

    test('TC-6: quickCreatePet chặn nếu loài không thuộc 4 loài cho phép', async () => {
      mockReceptionRepo.findCustomerById.mockResolvedValue({ customer_id: 12 });
      mockReceptionRepo.resolveSpecies.mockResolvedValue({ species_id: 9, species_code: 'BIRD' });

      await expect(
        receptionistService.quickCreatePet(mockLtUser, {
          customerId: 12,
          petName: 'Vẹt',
          speciesCode: 'BIRD',
          weightKg: 0.5,
        })
      ).rejects.toThrow('Loài thú cưng phải thuộc 4 loài');
    });
  });

  describe('3. Đặt lịch POS tại quầy: "Làm ngay" vs "Hẹn giờ" (Module 4.1)', () => {
    test('TC-7: "Làm ngay" (WALK_IN_NOW) bỏ giới hạn 3h, trạng thái đầu CHECKED_IN và payment_timing POSTPAID', async () => {
      mockReceptionRepo.findCustomerById.mockResolvedValue({ customer_id: 12 });
      mockBookingRepo.findPetById.mockResolvedValue({ pet_id: 50, species_id: 1, weight_kg: 8.5 });
      mockBookingRepo.findServicesByIds.mockResolvedValue([
        { service_id: 1, duration_minutes: 30, service_kind: 'care', is_weight_based: 1 },
      ]);
      mockBookingRepo.getServicePriceAndTier.mockResolvedValue({ price: 150000, weight_tier_id: 2 });
      mockBookingRepo.findAvailableStaffForService.mockResolvedValue([{ user_id: 30 }]);
      mockBookingRepo.createAppointmentAggregate.mockResolvedValue({
        appointment_id: 100,
        appointment_code: 'BKG-20261124-POS1',
        appointment_status: 'CHECKED_IN',
        payment_timing: 'POSTPAID',
      });

      const res = await receptionistService.createCounterBooking(mockLtUser, {
        customerId: 12,
        petId: 50,
        counterMode: 'WALK_IN_NOW',
        services: [{ serviceId: 1 }],
      });

      expect(res.appointment_status).toBe('CHECKED_IN');
      expect(mockReceptionRepo.checkInAppointment).toHaveBeenCalledWith(100, 10, undefined);
      expect(mockReceptionRepo.logAudit).toHaveBeenCalledWith(
        expect.objectContaining({ actionType: 'CREATE_WALK_IN_NOW' })
      );
    });

    test('TC-8: "Hẹn giờ" (SCHEDULED) tại quầy không giữ chỗ 10p, trạng thái đầu CONFIRMED', async () => {
      mockReceptionRepo.findCustomerById.mockResolvedValue({ customer_id: 12 });
      mockBookingRepo.findPetById.mockResolvedValue({ pet_id: 50, species_id: 1, weight_kg: 8.5 });
      mockBookingRepo.findServicesByIds.mockResolvedValue([
        { service_id: 2, duration_minutes: 45, service_kind: 'medical', is_weight_based: 0 },
      ]);
      mockBookingRepo.getServicePriceAndTier.mockResolvedValue({ price: 200000 });
      mockBookingRepo.findAvailableStaffForService.mockResolvedValue([{ user_id: 20 }]);
      mockBookingRepo.createAppointmentAggregate.mockResolvedValue({
        appointment_id: 101,
        appointment_code: 'BKG-20261125-POS2',
        appointment_status: 'CONFIRMED',
        payment_timing: 'POSTPAID',
      });

      const res = await receptionistService.createCounterBooking(mockLtUser, {
        customerId: 12,
        petId: 50,
        counterMode: 'SCHEDULED',
        scheduledDate: '2026-11-25',
        startTime: '10:00:00',
        services: [{ serviceId: 2 }],
      });

      expect(res.appointment_status).toBe('CONFIRMED');
      expect(mockReceptionRepo.checkInAppointment).not.toHaveBeenCalled();
    });
  });

  describe('4. Điều phối tại quầy: Check-in, Dời 30p, Không đến & Hoàn tác (Module 4.1)', () => {
    test('TC-9: checkInOnlineBooking chuyển CONFIRMED sang CHECKED_IN thành công', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 88,
        appointment_status: 'CONFIRMED',
      });

      const res = await receptionistService.checkInOnlineBooking(mockLtUser, 88);
      expect(res.success).toBe(true);
      expect(res.status).toBe('CHECKED_IN');
      expect(mockReceptionRepo.checkInAppointment).toHaveBeenCalledWith(88, 10);
    });

    test('TC-10: delay30Minutes chặn nếu đã dời 1 lần trước đó (delayed_30m_count >= 1)', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 88,
        appointment_status: 'CONFIRMED',
        delayed_30m_count: 1,
        scheduled_at: new Date(),
      });

      await expect(receptionistService.delay30Minutes(mockLtUser, 88)).rejects.toThrow(
        'Lịch hẹn này đã dời 30 phút một lần'
      );
    });

    test('TC-11: delay30Minutes chặn nếu dời tràn vào giờ nghỉ trưa 12:00 - 13:00', async () => {
      const today = dayjs().format('YYYY-MM-DD');
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 88,
        appointment_status: 'CONFIRMED',
        delayed_30m_count: 0,
        scheduled_at: dayjs(`${today} 11:45:00`).toDate(),
        end_at: dayjs(`${today} 12:15:00`).toDate(),
      });

      await expect(
        receptionistService.delay30Minutes(mockLtUser, 88, {
          currentTime: dayjs(`${today} 11:50:00`).toDate(),
        })
      ).rejects.toThrow('Thời gian sau khi dời bị tràn vào giờ nghỉ trưa');
    });

    test('TC-12: markNoShow chặn đơn "Làm ngay tại quầy" (WALK_IN_NOW)', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 99,
        counter_mode: 'WALK_IN_NOW',
        appointment_status: 'CHECKED_IN',
      });

      await expect(receptionistService.markNoShow(mockLtUser, 99)).rejects.toThrow(
        'Không áp dụng Không đến cho đơn "Làm ngay tại quầy"'
      );
    });

    test('TC-13: revertNoShow bắt buộc nhập lý do và khôi phục status CONFIRMED', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 77,
        appointment_status: 'NO_SHOW',
        payment_timing: 'PREPAID',
        paid_amount: 150000,
      });

      const res = await receptionistService.revertNoShow(mockLtUser, 77, {
        reason: 'Khách kẹt xe gọi điện xin đến muộn',
      });

      expect(res.success).toBe(true);
      expect(res.status).toBe('CONFIRMED');
      expect(mockReceptionRepo.revertNoShow).toHaveBeenCalledWith(
        77,
        10,
        'Khách kẹt xe gọi điện xin đến muộn',
        true
      );
    });
  });

  describe('5. Cân thực tế tại quầy & Ma trận điều chỉnh giá (Module 4.2)', () => {
    test('TC-14: Cân thực tế TĂNG và khách ĐỒNG Ý: tính delta chênh lệch và cập nhật giá mới', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 66,
        pet_id: 50,
        species_id: 1,
        booked_weight_kg: 5.0,
        final_total_amount: 150000,
        preferred_surcharge_total: 0,
        items: [
          { appointment_item_id: 1, service_id: 1, is_weight_based: 1, unit_price: 150000, line_total: 150000 },
        ],
      });

      // Bé cân thực tế 12kg -> nhảy lên bậc giá 220.000 VNĐ
      mockBookingRepo.getServicePriceAndTier.mockResolvedValue({ price: 220000, weight_tier_id: 3 });

      const res = await receptionistService.adjustWeightAndPrices(mockLtUser, 66, {
        counterActualWeightKg: 12.0,
        customerAccepted: true,
      });

      expect(res.success).toBe(true);
      expect(res.customerAccepted).toBe(true);
      expect(res.oldTotal).toBe(150000);
      expect(res.newTotal).toBe(220000);
      expect(res.delta).toBe(70000);
      expect(res.actionRequired).toBe('COLLECT_DELTA');
      expect(mockReceptionRepo.adjustWeightAndPrices).toHaveBeenCalled();
    });

    test('TC-15: Cân thực tế TĂNG nhưng khách KHÔNG ĐỒNG Ý: hủy riêng dịch vụ 0đ phạt, hoàn 100%', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 66,
        pet_id: 50,
        species_id: 1,
        booked_weight_kg: 5.0,
        final_total_amount: 150000,
        preferred_surcharge_total: 0,
        subtotal_amount: 150000,
        items: [
          { appointment_item_id: 1, service_id: 1, is_weight_based: 1, unit_price: 150000, line_total: 150000 },
        ],
      });

      mockBookingRepo.getServicePriceAndTier.mockResolvedValue({ price: 220000, weight_tier_id: 3 });

      const res = await receptionistService.adjustWeightAndPrices(mockLtUser, 66, {
        counterActualWeightKg: 12.0,
        customerAccepted: false,
        rejectedServiceIds: [1],
      });

      expect(res.success).toBe(true);
      expect(res.customerAccepted).toBe(false);
      expect(res.refundAmount).toBe(150000);
      expect(mockReceptionRepo.cancelAppointmentItem).toHaveBeenCalled();
    });
  });

  describe('6. Thu tiền mặt tại quầy & Đơn thuốc BS kê kèm (Module 4.1)', () => {
    test('TC-16: Thu tiền dịch vụ + Đơn thuốc gắn liền, xuất hóa đơn và trừ kho Bán (-)', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 44,
        customer_id: 12,
        final_total_amount: 200000,
        prescription: {
          prescription_id: 5,
          items: [
            { product_id: 101, quantity: 2, unit_price_snapshot: 50000 },
          ],
        },
      });

      mockReceptionRepo.collectCashPayment.mockResolvedValue({
        invoice_id: 1,
        invoice_code: 'INV-20261124-ABC',
        payment_code: 'PAY-20261124-XYZ',
        grand_total: 300000,
        payment_method: 'CASH',
      });

      const res = await receptionistService.collectCashPayment(mockLtUser, 44, {
        paymentMethod: 'CASH',
        includePrescription: true,
      });

      expect(res.success).toBe(true);
      expect(res.serviceTotal).toBe(200000);
      expect(res.prescriptionTotal).toBe(100000);
      expect(res.grand_total).toBe(300000);
      expect(mockReceptionRepo.collectCashPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          appointmentId: 44,
          serviceTotal: 200000,
          prescriptionTotal: 100000,
          grandTotal: 300000,
        })
      );
    });

    test('TC-16b: Lịch TRẢ TRƯỚC (dịch vụ đã PAID) vẫn cho phép thu riêng tiền đơn thuốc BS kê sau khám', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 45,
        customer_id: 12,
        payment_timing: 'PREPAID',
        payment_status: 'PAID',
        final_total_amount: 250000,
        paid_amount: 250000,
        prescriptions: [
          {
            prescription_id: 9,
            prescription_code: 'RX-20261208-0009',
            counter_payment_status: 'NONE',
            prescription_status: 'ISSUED',
            items: [
              { product_id: 101, product_name: 'Amoxicillin', quantity: 2, unit_price_snapshot: 60000, stock_quantity: 10 },
            ],
          },
        ],
      });

      mockReceptionRepo.collectCashPayment.mockResolvedValue({
        invoice_id: 2,
        invoice_code: 'INV-20261208-PRE',
        payment_code: 'PAY-20261208-RX',
        service_collected: 0,
        prescription_collected: 120000,
        collected_now: 120000,
        already_paid_service: 250000,
        grand_total: 370000,
        payment_method: 'CASH',
      });

      const res = await receptionistService.collectCashPayment(mockLtUser, 45, {
        paymentMethod: 'CASH',
        includePrescription: true,
      });

      expect(res.success).toBe(true);
      expect(res.collectMode).toBe('PRESCRIPTION_ONLY');
      expect(res.serviceTotal).toBe(0);
      expect(res.prescriptionTotal).toBe(120000);
      expect(res.alreadyPaidService).toBe(250000);
      expect(mockReceptionRepo.collectCashPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          appointmentId: 45,
          serviceDue: 0,
          prescriptionTotal: 120000,
          grandTotal: 120000,
        })
      );
    });

    test('TC-16c: Lịch TRẢ SAU cho phép chỉ thu tiền dịch vụ (includePrescription: false) khi khách không lấy thuốc tại quầy', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 46,
        customer_id: 12,
        payment_timing: 'POSTPAID',
        payment_status: 'UNPAID',
        final_total_amount: 200000,
        paid_amount: 0,
        prescriptions: [
          {
            prescription_id: 10,
            counter_payment_status: 'NONE',
            prescription_status: 'ISSUED',
            items: [{ product_id: 101, quantity: 1, unit_price_snapshot: 80000 }],
          },
        ],
      });

      mockReceptionRepo.collectCashPayment.mockResolvedValue({
        invoice_id: 3,
        invoice_code: 'INV-20261208-SVC',
        service_collected: 200000,
        prescription_collected: 0,
        collected_now: 200000,
        grand_total: 200000,
        payment_method: 'CASH',
      });

      const res = await receptionistService.collectCashPayment(mockLtUser, 46, {
        paymentMethod: 'CASH',
        includePrescription: false,
      });

      expect(res.success).toBe(true);
      expect(res.collectMode).toBe('SERVICE_ONLY');
      expect(res.serviceTotal).toBe(200000);
      expect(res.prescriptionTotal).toBe(0);
      expect(mockReceptionRepo.collectCashPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceDue: 200000,
          prescriptionTotal: 0,
          prescription: null,
        })
      );
    });

    test('TC-16d: Báo 409 ALREADY_PAID khi cả dịch vụ lẫn đơn thuốc đều đã thu đủ', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 47,
        customer_id: 12,
        payment_timing: 'PREPAID',
        payment_status: 'PAID',
        final_total_amount: 200000,
        paid_amount: 200000,
        prescriptions: [
          {
            prescription_id: 11,
            counter_payment_status: 'PAID_AT_COUNTER',
            prescription_status: 'ISSUED',
            items: [{ product_id: 101, quantity: 1, unit_price_snapshot: 50000 }],
          },
        ],
      });

      await expect(
        receptionistService.collectCashPayment(mockLtUser, 47, {
          paymentMethod: 'CASH',
          includePrescription: true,
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'ALREADY_PAID',
      });
    });

    test('TC-16e: createCounterPayosLink chặn sớm 409 INSUFFICIENT_STOCK nếu thuốc trong đơn hết tồn kho', async () => {
      mockReceptionRepo.findAppointmentDetail.mockResolvedValue({
        appointment_id: 48,
        appointment_code: 'BKG-20261208-RX',
        customer_id: 12,
        payment_timing: 'PREPAID',
        payment_status: 'PAID',
        final_total_amount: 200000,
        paid_amount: 200000,
        prescriptions: [
          {
            prescription_id: 12,
            counter_payment_status: 'NONE',
            prescription_status: 'ISSUED',
            items: [
              { product_id: 101, product_name: 'Thuốc nhỏ tai', quantity: 5, unit_price_snapshot: 40000, stock_quantity: 2 },
            ],
          },
        ],
      });

      await expect(
        receptionistService.createCounterPayosLink(mockLtUser, 48, {
          includePrescription: true,
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'INSUFFICIENT_STOCK',
      });
    });
  });

  describe('7. Nâng cấp khách vãng lai & Xin nghỉ phép Lễ tân (Module 4.1 & 5.1)', () => {
    test('TC-17: Nâng cấp khách vãng lai lên tài khoản Web thành công', async () => {
      mockReceptionRepo.findCustomerById.mockResolvedValue({
        customer_id: 12,
        is_walk_in: true,
        email: null,
      });

      const upgradeCredential =
        process.env.TEST_WALKIN_UPGRADE_PASSWORD || randomBytes(12).toString('base64url');
      const res = await receptionistService.upgradeCustomerToWeb(mockLtUser, 12, {
        email: 'khachquay@animora.vn',
        password: upgradeCredential,
      });

      expect(res.success).toBe(true);
      expect(res.email).toBe('khachquay@animora.vn');
      expect(mockReceptionRepo.upgradeCustomerToWeb).toHaveBeenCalledWith(
        12,
        'khachquay@animora.vn',
        expect.any(String)
      );
    });

    test('TC-18: Xin nghỉ phép Lễ tân chặn Chủ Nhật', async () => {
      await expect(
        receptionistService.requestReceptionistLeave(mockLtUser, {
          leaveDate: '2026-11-29', // Sunday
        })
      ).rejects.toThrow('Chủ Nhật phòng khám nghỉ cố định');
    });

    test('TC-19: Xin nghỉ phép Lễ tân chặn khi vượt quá quỹ 4 ngày/tháng', async () => {
      mockReceptionRepo.countReceptionistLeavesThisMonth.mockResolvedValue(4);
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      vnNow.setUTCDate(vnNow.getUTCDate() + 1);
      while (vnNow.getUTCDay() === 0) {
        vnNow.setUTCDate(vnNow.getUTCDate() + 1);
      }
      const futureDateStr = vnNow.toISOString().slice(0, 10);

      await expect(
        receptionistService.requestReceptionistLeave(mockLtUser, {
          leaveDate: futureDateStr,
        })
      ).rejects.toThrow('Bạn đã dùng hết hạn mức 4 ngày nghỉ luân phiên trong tháng');
    });

    test('TC-20: Tự hủy đơn nghỉ phép khi còn Chờ duyệt (PENDING)', async () => {
      mockReceptionRepo.findLeaveRequestById.mockResolvedValue({
        leave_request_id: 15,
        staff_user_id: 10,
        leave_status: 'PENDING',
      });

      const res = await receptionistService.cancelReceptionistLeave(mockLtUser, 15);
      expect(res.success).toBe(true);
      expect(mockReceptionRepo.cancelLeaveRequest).toHaveBeenCalledWith(15, expect.any(Number));
    });
  });
});
