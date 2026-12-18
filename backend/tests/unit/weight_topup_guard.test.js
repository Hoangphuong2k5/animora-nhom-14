import { jest } from '@jest/globals';
import {
  assertPaidEnoughBeforeCompletion,
  computeServicePaymentBalance,
} from '../../src/utils/appointment_payment_guard.js';
import paymentServiceModule from '../../src/services/payment.service.js';

describe('Weight Surcharge Payment Guard & PayOS Topup Unit Tests', () => {
  test('computeServicePaymentBalance() tính đúng số dư thiếu 30.000đ cho đơn PREPAID tăng cân', () => {
    const info = computeServicePaymentBalance({
      payment_timing: 'PREPAID',
      payment_status: 'PAID',
      final_total_amount: 272000,
      paid_amount: 242000,
      weight_adjustment_delta: 30000,
    });
    expect(info.balanceDue).toBe(30000);
    expect(info.overpaidRefundDue).toBe(0);
    expect(info.requiresAdditionalPaymentBeforeCompletion).toBe(true);
  });

  test('computeServicePaymentBalance() tính đúng tiền thừa cần hoàn 60.000đ cho đơn PREPAID giảm cân và về 0đ sau khi hoàn', () => {
    const beforeRefund = computeServicePaymentBalance({
      appointment_status: 'CHECKED_IN',
      payment_timing: 'PREPAID',
      payment_status: 'PAID',
      final_total_amount: 212000,
      paid_amount: 272000,
      refunded_amount: 0,
      weight_adjustment_delta: -60000,
    });
    expect(beforeRefund.balanceDue).toBe(0);
    expect(beforeRefund.overpaidRefundDue).toBe(60000);
    expect(beforeRefund.requiresAdditionalPaymentBeforeCompletion).toBe(false);

    const afterRefund = computeServicePaymentBalance({
      appointment_status: 'CHECKED_IN',
      payment_timing: 'PREPAID',
      payment_status: 'PAID',
      final_total_amount: 212000,
      paid_amount: 272000,
      refunded_amount: 60000,
      weight_adjustment_delta: -60000,
    });
    expect(afterRefund.overpaidRefundDue).toBe(0);
  });

  test('assertPaidEnoughBeforeCompletion() ném 409 ADDITIONAL_PAYMENT_REQUIRED với PREPAID còn thiếu nhưng cho phép POSTPAID', () => {
    expect(() =>
      assertPaidEnoughBeforeCompletion({
        payment_timing: 'PREPAID',
        payment_status: 'UNPAID',
        final_total_amount: 272000,
        paid_amount: 242000,
        weight_adjustment_delta: 30000,
        booked_weight_kg: 3.8,
        counter_actual_weight_kg: 5.1,
      })
    ).toThrow(/30\.000đ/);

    expect(() =>
      assertPaidEnoughBeforeCompletion({
        payment_timing: 'POSTPAID',
        payment_status: 'UNPAID',
        final_total_amount: 272000,
        paid_amount: 0,
        weight_adjustment_delta: 30000,
      })
    ).not.toThrow();
  });

  test('PaymentService.createPayosPaymentLink() tạo link PayOS WEIGHT_TOPUP đúng số dư 30.000đ', async () => {
    const mockPaymentRepo = {
      findAppointmentForPayos: jest.fn().mockResolvedValue({
        appointment_id: 67,
        appointment_code: 'BKG-20261216-F60290',
        user_id: 21,
        appointment_status: 'IN_PROGRESS',
        payment_timing: 'PREPAID',
        payment_status: 'UNPAID',
        final_total_amount: 272000,
        paid_amount: 242000,
        weight_adjustment_delta: 30000,
      }),
      createPayosPaymentRecord: jest.fn().mockResolvedValue(901),
    };
    const mockNotificationRepo = {
      dataSource: { isInitialized: false },
      createAuditLog: jest.fn(),
    };
    const mockPayosGateway = {
      createPaymentLink: jest.fn().mockResolvedValue({
        checkoutUrl: 'https://pay.payos.vn/web/topup-30k',
        qrCode: 'qr-30k',
        accountNumber: '1234',
        accountName: 'ANIMORA',
        paymentLinkId: 'plink-30k',
        status: 'PENDING',
      }),
    };

    const PaymentServiceClass = paymentServiceModule.constructor;
    const svc = new PaymentServiceClass(mockPaymentRepo, mockNotificationRepo, mockPayosGateway);

    const res = await svc.createPayosPaymentLink({ id: 21 }, { appointment_id: 67 });
    expect(res.amount).toBe(30000);
    expect(mockPaymentRepo.createPayosPaymentRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: 67,
        amount: 30000,
        transactionDirection: 'WEIGHT_TOPUP',
      })
    );
    expect(mockPayosGateway.createPaymentLink).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 30000 })
    );
  });
});
