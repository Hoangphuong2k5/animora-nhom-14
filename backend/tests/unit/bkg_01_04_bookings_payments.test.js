import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import dayjs from 'dayjs';
import { BookingService } from '../../src/services/booking.service.js';
import { PaymentService } from '../../src/services/payment.service.js';

describe('[BKG-01..04] Unit Tests - Đặt lịch, Hủy/Đổi lịch & Thanh toán Tiền mặt', () => {
  let mockBookingRepo;
  let mockNotificationRepo;
  let mockDataSource;
  let bookingService;

  let mockPaymentRepo;
  let mockGateway;
  let paymentService;

  beforeEach(() => {
    mockBookingRepo = {
      resolveCustomerByUserId: jest.fn(),
      findPetById: jest.fn(),
      findServicesByIds: jest.fn(),
      findExpertById: jest.fn(),
      findExpertUnassignedServiceIds: jest.fn().mockResolvedValue([]),
      hasOverlappingPetAppointment: jest.fn(),
      hasOverlappingPetHandover: jest.fn().mockResolvedValue(false),
      hasOverlappingExpertAppointment: jest.fn(),
      checkExpertScheduleAndLeave: jest.fn().mockResolvedValue({ available: true }),
      lockBookingResources: jest.fn(),
      runSerializableTransaction: jest.fn(async (cb) => cb({})),
      createAppointmentAggregate: jest.fn(),
      findAppointments: jest.fn(),
      findAppointmentById: jest.fn(),
      updateAppointment: jest.fn(),
      addStatusHistory: jest.fn(),
      addChangeRequest: jest.fn(),
      findLastPaidPaymentByAppointment: jest.fn(),
      createCancelRefund: jest.fn(),
      getBusySlotsForDate: jest.fn(),
    };

    mockNotificationRepo = {
      createNotification: jest.fn(),
    };

    mockDataSource = {
      transaction: jest.fn(async (cb) => cb({})),
    };

    bookingService = new BookingService(mockBookingRepo, mockNotificationRepo, mockDataSource);

    mockPaymentRepo = {
      resolveCustomerByUserId: jest.fn(),
      findMethodByCode: jest.fn(),
      findAppointmentById: jest.fn(),
      findOrderById: jest.fn(),
      hasSuccessfulPaymentForTarget: jest.fn().mockResolvedValue(false),
      createPaymentRequestViaSp: jest.fn(),
      processGatewayCallbackViaSp: jest.fn(),
      syncAppointmentPaymentStatus: jest.fn(),
      findPaymentById: jest.fn(),
      findPaymentsByCustomer: jest.fn(),
      markCashPaymentPaid: jest.fn(),
      findManagerAndAdminUserIds: jest.fn().mockResolvedValue([1]),
    };

    paymentService = new PaymentService(mockPaymentRepo, mockNotificationRepo);
  });

  const getValidFutureSlot = (daysOffset = 2) => {
    let dt = dayjs().add(daysOffset, 'day').hour(9).minute(0).second(0).millisecond(0);
    while (dt.day() === 0) {
      dt = dt.add(1, 'day');
    }
    return dt.format('YYYY-MM-DDTHH:mm:ss');
  };

  describe('BookingService', () => {
    test('TC-1: createBooking() tạo lịch hẹn thành công và gửi thông báo cho Bác sĩ', async () => {
      const futureAt = getValidFutureSlot(3);
      mockBookingRepo.resolveCustomerByUserId.mockResolvedValue({ CustomerID: 5, UserID: 10 });
      mockBookingRepo.findPetById.mockResolvedValue({ PetID: 2, CustomerID: 5, PetName: 'Milo' });
      mockBookingRepo.findServicesByIds.mockResolvedValue([
        {
          ServiceID: 1,
          ServiceName: 'Khám tổng quát',
          BasePrice: 200000,
          EstimatedDurationMinutes: 45,
          service_kind: 'medical',
        },
      ]);
      mockBookingRepo.hasOverlappingPetAppointment.mockResolvedValue(false);
      mockBookingRepo.findExpertById.mockResolvedValue({
        EmployeeID: 7,
        UserID: 70,
        EmployeeType: 'Doctor',
      });
      mockBookingRepo.hasOverlappingExpertAppointment.mockResolvedValue(false);
      mockBookingRepo.createAppointmentAggregate.mockResolvedValue({
        AppointmentID: 300,
        AppointmentCode: 'BKG-20261120-ABC123',
        CustomerID: 5,
        PetID: 2,
        AppointmentAt: futureAt,
        AppointmentStatus: 'Pending',
        PaymentTiming: 'Prepaid',
        PaymentStatus: 'Prepaid_Pending',
        TotalAmount: 200000,
        services: [{ AppointmentServiceID: 1, ServiceID: 1, ServiceName: 'Khám tổng quát', Quantity: 1, UnitPrice: 200000 }],
        assignments: [{ AssignmentID: 1, EmployeeID: 7, AssignmentRole: 'Doctor' }],
      });

      const result = await bookingService.createBooking(
        { id: 10, role: 'customer' },
        {
          pet_id: 2,
          service_id: 1,
          expert_id: 7,
          scheduled_at: futureAt,
          payment_timing: 'Prepaid',
        }
      );

      expect(result.id).toBe(300);
      expect(result.total_amount).toBe(200000);
      expect(result.payment_timing).toBe('Prepaid');
      expect(mockNotificationRepo.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({ user_id: 70, ref_type: 'Appointment', ref_id: 300 }),
        expect.anything()
      );
    });

    test('TC-2: createBooking() chặn gán CareStaff cho dịch vụ y tế (medical)', async () => {
      const futureAt = getValidFutureSlot(2);
      mockBookingRepo.resolveCustomerByUserId.mockResolvedValue({ CustomerID: 5, UserID: 10 });
      mockBookingRepo.findPetById.mockResolvedValue({ PetID: 2, CustomerID: 5 });
      mockBookingRepo.findServicesByIds.mockResolvedValue([
        { ServiceID: 1, BasePrice: 200000, EstimatedDurationMinutes: 30, service_kind: 'medical' },
      ]);
      mockBookingRepo.hasOverlappingPetAppointment.mockResolvedValue(false);
      mockBookingRepo.findExpertById.mockResolvedValue({
        EmployeeID: 8,
        UserID: 80,
        EmployeeType: 'CareStaff',
      });

      await expect(
        bookingService.createBooking(
          { id: 10, role: 'customer' },
          { pet_id: 2, service_id: 1, expert_id: 8, scheduled_at: futureAt }
        )
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'MEDICAL_SERVICE_REQUIRES_VET' });
    });

    test('TC-3: createBooking() chặn đặt trước quá 60 ngày', async () => {
      const tooFar = dayjs().add(65, 'day').toISOString();
      mockBookingRepo.resolveCustomerByUserId.mockResolvedValue({ CustomerID: 5, UserID: 10 });
      mockBookingRepo.findPetById.mockResolvedValue({ PetID: 2, CustomerID: 5 });
      mockBookingRepo.findServicesByIds.mockResolvedValue([
        { ServiceID: 1, BasePrice: 150000, EstimatedDurationMinutes: 60, service_kind: 'care' },
      ]);

      await expect(
        bookingService.createBooking(
          { id: 10, role: 'customer' },
          { pet_id: 2, service_id: 1, scheduled_at: tooFar }
        )
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'EXCEED_MAX_ADVANCE_DAYS' });
    });

    test('TC-4: cancelBooking() tính phí 30% khi hủy dưới 3 giờ và hoàn 70% nếu đã trả trước (v2.0)', async () => {
      const inTwoHours = dayjs().add(2, 'hour').toDate();
      mockBookingRepo.findAppointmentById.mockResolvedValue({
        AppointmentID: 301,
        AppointmentCode: 'BKG-TEST-301',
        CustomerID: 5,
        AppointmentAt: inTwoHours,
        AppointmentStatus: 'Confirmed',
        PaymentTiming: 'Prepaid',
        PaymentStatus: 'Prepaid_Paid',
        TotalAmount: 200000,
        customer: { CustomerID: 5, UserID: 10 },
      });
      mockBookingRepo.findLastPaidPaymentByAppointment.mockResolvedValue({ PaymentID: 55 });
      mockBookingRepo.createCancelRefund.mockResolvedValue({ RefundID: 9, RefundAmount: 140000 });
      mockBookingRepo.updateAppointment.mockResolvedValue({
        AppointmentID: 301,
        AppointmentCode: 'BKG-TEST-301',
        CustomerID: 5,
        PetID: 2,
        AppointmentStatus: 'Cancelled',
        PaymentStatus: 'PARTIAL_FEE',
        TotalAmount: 200000,
      });

      const result = await bookingService.cancelBooking(
        { id: 10, role: 'customer' },
        301,
        { reason: 'Bận đột xuất' }
      );

      expect(result.cancel_fee).toBe(60000);
      expect(result.refunded_amount).toBe(140000);
      expect(mockBookingRepo.createCancelRefund).toHaveBeenCalledWith(
        expect.objectContaining({
          PaymentID: 55,
          ReturnRequestID: null,
          RefundType: 'AppointmentCancel',
          RefundAmount: 140000,
        }),
        expect.anything()
      );
      expect(result.booking.status).toBe('Cancelled');
    });

    test('TC-5: rescheduleBooking() chặn đổi lịch nếu còn dưới 3 giờ (v2.0)', async () => {
      mockBookingRepo.findAppointmentById.mockResolvedValue({
        AppointmentID: 302,
        AppointmentAt: dayjs().add(2, 'hour').toDate(),
        AppointmentStatus: 'Confirmed',
        customer: { CustomerID: 5, UserID: 10 },
      });

      await expect(
        bookingService.rescheduleBooking(
          { id: 10, role: 'customer' },
          302,
          { scheduled_at: getValidFutureSlot(3) }
        )
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'RESCHEDULE_TOO_LATE' });
    });
  });

  describe('PaymentService', () => {
    test('TC-6: confirmCashPayment() xác nhận thu tiền mặt và cập nhật Appointment sang Paid', async () => {
      mockPaymentRepo.findPaymentById.mockResolvedValue({
        PaymentID: 89,
        PaymentCode: 'PAY-CASH-1',
        CustomerID: 5,
        AppointmentID: 305,
        PaymentMethodID: 1,
        Amount: 150000,
        PaymentStatus: 'Pending',
      });
      mockPaymentRepo.markCashPaymentPaid.mockResolvedValue({
        PaymentID: 89,
        PaymentCode: 'PAY-CASH-1',
        CustomerID: 5,
        AppointmentID: 305,
        PaymentMethodID: 1,
        Amount: 150000,
        PaymentStatus: 'Paid',
      });
      mockPaymentRepo.findAppointmentById.mockResolvedValue({
        AppointmentID: 305,
        PaymentTiming: 'Postpaid',
      });

      const result = await paymentService.confirmCashPayment(1, 89);

      expect(result.status).toBe('Paid');
      expect(mockPaymentRepo.syncAppointmentPaymentStatus).toHaveBeenCalledWith(305, 'Postpaid');
    });

    test('TC-7: createBooking() chặn khi chuyên viên không có ca làm việc / đang nghỉ phép hoặc thú cưng trùng lịch bàn giao', async () => {
      const futureAt = getValidFutureSlot(2);
      mockBookingRepo.resolveCustomerByUserId.mockResolvedValue({ CustomerID: 5, UserID: 10 });
      mockBookingRepo.findPetById.mockResolvedValue({ PetID: 2, CustomerID: 5, PetName: 'Milo' });
      mockBookingRepo.findServicesByIds.mockResolvedValue([
        { ServiceID: 1, BasePrice: 200000, EstimatedDurationMinutes: 45, service_kind: 'medical' },
      ]);
      mockBookingRepo.findExpertById.mockResolvedValue({
        EmployeeID: 7,
        UserID: 70,
        EmployeeType: 'Doctor',
      });
      mockBookingRepo.hasOverlappingPetAppointment.mockResolvedValue(false);
      mockBookingRepo.hasOverlappingPetHandover.mockResolvedValue(true);

      await expect(
        bookingService.createBooking(
          { id: 10, role: 'customer' },
          { pet_id: 2, service_id: 1, expert_id: 7, scheduled_at: futureAt }
        )
      ).rejects.toMatchObject({ statusCode: 409, errorCode: 'PET_HANDOVER_CONFLICT' });

      mockBookingRepo.hasOverlappingPetHandover.mockResolvedValue(false);
      mockBookingRepo.hasOverlappingExpertAppointment.mockResolvedValue(false);
      mockBookingRepo.checkExpertScheduleAndLeave.mockResolvedValue({
        available: false,
        reason: 'Chuyên viên đang nghỉ phép vào ngày đã chọn',
      });

      await expect(
        bookingService.createBooking(
          { id: 10, role: 'customer' },
          { pet_id: 2, service_id: 1, expert_id: 7, scheduled_at: futureAt }
        )
      ).rejects.toMatchObject({ statusCode: 409, errorCode: 'EXPERT_NOT_AVAILABLE' });
    });
  });
});

