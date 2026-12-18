import crypto from 'crypto';
import defaultPaymentRepo from '../repositories/payment.repository.js';
import defaultNotificationRepo from '../repositories/notification.repository.js';
import payosProvider from '../providers/payos.provider.js';
import { env } from '../config/environment.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { toPaymentDTO } from '../dtos/booking.dto.js';
import { computeServicePaymentBalance } from '../utils/appointment_payment_guard.js';

const buildPayosOrderCode = (entityId) =>
  1000000000 + Number(String(Date.now()).slice(-7)) * 100 + (Number(entityId) % 100);

/**
 * PaymentService (BKG-04, PayOS VietQR & Cash Confirmation - AnimoraDB ver 1.5)
 */
class PaymentService {
  constructor(
    paymentRepo = defaultPaymentRepo,
    notificationRepo = defaultNotificationRepo,
    payosGateway = payosProvider
  ) {
    this.paymentRepo = paymentRepo;
    this.notificationRepo = notificationRepo;
    this.payosGateway = payosGateway;
  }

  async recordAudit(payload) {
    if (typeof this.notificationRepo?.createAuditLog !== 'function') return;
    if (this.notificationRepo.dataSource?.isInitialized === false) return;
    try {
      await this.notificationRepo.createAuditLog({
        audit_group: 'BOOKING_POS',
        ...payload,
      });
    } catch (err) {
      logger.error('PaymentService audit log failed', {
        message: err?.message,
        action: payload?.action,
      });
    }
  }

  async confirmCashPayment(adminOrStaffUserId, paymentId) {
    if (typeof this.paymentRepo.confirmCashPaymentAtomic === 'function') {
      const updatedAtomic = await this.paymentRepo.confirmCashPaymentAtomic(
        paymentId,
        adminOrStaffUserId
      );
      await this.recordAudit({
        actor_user_id: Number(adminOrStaffUserId) || null,
        actor_role: 'LT',
        action: 'PAYMENT_CASH_CONFIRM',
        entity_name: 'appointment_payments',
        entity_id: String(paymentId),
        old_values: { payment_tx_status: 'PENDING' },
        new_values: { payment_tx_status: 'SUCCESS', payment_method: 'CASH' },
        reason: 'Xác nhận thu tiền mặt giao dịch dịch vụ',
      });
      return toPaymentDTO(updatedAtomic);
    }

    const payment = await this.paymentRepo.findPaymentById(paymentId);
    if (!payment) {
      throw new ApiError(404, 'Không tìm thấy giao dịch thanh toán', 'PAYMENT_NOT_FOUND');
    }
    if (payment.PaymentStatus === 'Paid') {
      throw new ApiError(409, 'Giao dịch này đã được xác nhận thanh toán trước đó', 'ALREADY_PAID');
    }
    if (payment.PaymentStatus !== 'Pending') {
      throw new ApiError(
        400,
        `Không thể xác nhận thu tiền cho giao dịch ở trạng thái "${payment.PaymentStatus}"`,
        'INVALID_PAYMENT_STATUS'
      );
    }

    const updated = await this.paymentRepo.markCashPaymentPaid(paymentId, adminOrStaffUserId);
    if (updated && updated.AppointmentID) {
      const appointment = await this.paymentRepo.findAppointmentById(updated.AppointmentID);
      if (appointment) {
        await this.paymentRepo.syncAppointmentPaymentStatus(
          appointment.AppointmentID,
          appointment.PaymentTiming
        );
      }
    }

    await this.recordAudit({
      actor_user_id: Number(adminOrStaffUserId) || null,
      actor_role: 'LT',
      action: 'PAYMENT_CASH_CONFIRM',
      entity_name: 'appointment_payments',
      entity_id: String(paymentId),
      old_values: { payment_tx_status: 'PENDING' },
      new_values: { payment_tx_status: 'SUCCESS', payment_method: 'CASH' },
      reason: 'Xác nhận thu tiền mặt giao dịch dịch vụ',
    });

    return toPaymentDTO(updated);
  }

  async listMyPayments(userId, query = {}) {
    const customer = await this.paymentRepo.resolveCustomerByUserId(userId);
    if (!customer) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
    }

    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = Number(query.limit) > 0 ? Number(query.limit) : 20;
    const { items, totalItems } = await this.paymentRepo.findPaymentsByCustomer(
      Number(customer.CustomerID),
      { page, limit }
    );

    return {
      items: items.map(toPaymentDTO),
      page,
      limit,
      totalItems,
    };
  }

  /**
   * 📌 Tạo link thanh toán VietQR động qua PayOS cho lịch hẹn hoặc đơn hàng Shop
   */
  async createPayosPaymentLink(currentUser, payload) {
    const shopOrderId = payload.shop_order_id || payload.shopOrderId || payload.order_id;
    const appointmentId = payload.appointment_id || payload.appointmentId;

    if (shopOrderId) {
      const shopOrder = await this.paymentRepo.findShopOrderForPayos(shopOrderId);
      if (!shopOrder) {
        throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (Number(shopOrder.user_id) !== Number(currentUser.id)) {
        throw new ApiError(403, 'Bạn không có quyền thanh toán cho đơn hàng này', 'FORBIDDEN');
      }
      if (['CANCELLED', 'RETURNED'].includes(String(shopOrder.order_status).toUpperCase())) {
        throw new ApiError(400, 'Không thể thanh toán cho đơn hàng đã bị hủy hoặc đổi trả', 'ORDER_INACTIVE');
      }
      if (String(shopOrder.payment_status).toUpperCase() === 'PAID') {
        throw new ApiError(400, 'Đơn hàng này đã được thanh toán', 'ALREADY_PAID');
      }

      const amount = Math.round(Number(shopOrder.total_amount));
      if (amount <= 0) {
        throw new ApiError(400, 'Số tiền thanh toán phải lớn hơn 0', 'INVALID_AMOUNT');
      }

      const orderCode = buildPayosOrderCode(shopOrderId);
      await this.paymentRepo.attachPayosOrderCodeToShopOrder(shopOrderId, orderCode);

      const encodedCode = encodeURIComponent(shopOrder.order_code || '');
      const payosResponse = await this.payosGateway.createPaymentLink({
        orderCode,
        amount,
        description: `Animora ${shopOrder.order_code}`.slice(0, 25),
        cancelUrl:
          payload.cancel_url ||
          `${env.CLIENT_URL}/payment-result?provider=payos&type=shop&cancel=true&orderId=${shopOrderId}&shopCode=${encodedCode}`,
        returnUrl:
          payload.return_url ||
          `${env.CLIENT_URL}/payment-result?provider=payos&type=shop&orderId=${shopOrderId}&shopCode=${encodedCode}`,
        items: [
          {
            name: `Đơn hàng ${shopOrder.order_code}`,
            quantity: 1,
            price: amount,
          },
        ],
      });

      return {
        shop_order_id: Number(shopOrderId),
        shop_order_code: shopOrder.order_code,
        order_code: orderCode,
        orderCode,
        amount,
        checkout_url: payosResponse.checkoutUrl,
        checkoutUrl: payosResponse.checkoutUrl,
        qr_code: payosResponse.qrCode,
        qrCode: payosResponse.qrCode,
        account_number: payosResponse.accountNumber,
        accountNumber: payosResponse.accountNumber,
        account_name: payosResponse.accountName,
        accountName: payosResponse.accountName,
        payment_link_id: payosResponse.paymentLinkId,
        status: payosResponse.status,
      };
    }

    if (!appointmentId) {
      throw new ApiError(400, 'Thiếu appointment_id hoặc shop_order_id', 'MISSING_PAYMENT_TARGET');
    }

    const appointment = await this.paymentRepo.findAppointmentForPayos(appointmentId);
    if (!appointment) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn', 'BOOKING_NOT_FOUND');
    }

    if (Number(appointment.user_id) !== Number(currentUser.id)) {
      throw new ApiError(403, 'Bạn không có quyền thanh toán cho lịch hẹn này', 'FORBIDDEN');
    }

    if (['CANCELLED', 'NO_SHOW', 'HOLD_EXPIRED'].includes(appointment.appointment_status)) {
      throw new ApiError(400, 'Không thể thanh toán cho lịch hẹn đã bị hủy hoặc hết hạn', 'APPOINTMENT_INACTIVE');
    }

    if (
      String(appointment.appointment_status || '').toUpperCase() === 'HOLDING' &&
      appointment.hold_expires_at &&
      new Date(appointment.hold_expires_at) <= new Date()
    ) {
      throw new ApiError(
        400,
        'Thời gian giữ chỗ thanh toán Online đã hết hạn. Vui lòng đặt lại lịch hẹn mới.',
        'HOLD_EXPIRED'
      );
    }

    const balanceInfo = computeServicePaymentBalance(appointment);
    const hasExplicitBalance =
      appointment.final_total_amount !== undefined &&
      appointment.final_total_amount !== null;
    const amount = hasExplicitBalance
      ? balanceInfo.balanceDue > 0
        ? balanceInfo.balanceDue
        : 0
      : Number(appointment.final_total_amount || 0);
    const alreadyPaid = balanceInfo.paidAmount;

    if ((hasExplicitBalance && balanceInfo.balanceDue <= 0) || (!hasExplicitBalance && appointment.payment_status === 'PAID')) {
      throw new ApiError(400, 'Lịch hẹn này đã được thanh toán đủ', 'ALREADY_PAID');
    }

    if (amount <= 0) {
      throw new ApiError(400, 'Số tiền thanh toán phải lớn hơn 0', 'INVALID_AMOUNT');
    }

    const isWeightTopup = alreadyPaid > 0;
    const orderCode = buildPayosOrderCode(appointmentId);
    const paymentCode = `PAY-POS-${orderCode}`;

    await this.paymentRepo.createPayosPaymentRecord({
      appointmentId,
      paymentCode,
      amount,
      orderCode,
      transactionDirection: isWeightTopup ? 'WEIGHT_TOPUP' : 'SERVICE_CHARGE',
      reason: isWeightTopup
        ? 'Khách thanh toán bổ sung chênh lệch cân nặng qua PayOS'
        : null,
    });

    const encodedAptCode = encodeURIComponent(appointment.appointment_code || '');
    const payosResponse = await this.payosGateway.createPaymentLink({
      orderCode,
      amount,
      description: `${isWeightTopup ? 'Bu can' : 'Animora'} ${appointment.appointment_code}`.slice(0, 25),
      cancelUrl:
        payload.cancel_url ||
        `${env.CLIENT_URL}/payment-result?provider=payos&type=booking&cancel=true&bookingId=${appointmentId}&bookingCode=${encodedAptCode}`,
      returnUrl:
        payload.return_url ||
        `${env.CLIENT_URL}/payment-result?provider=payos&type=booking&bookingId=${appointmentId}&bookingCode=${encodedAptCode}`,
      items: [
        {
          name: isWeightTopup
            ? `Phu thu tang can ${appointment.appointment_code}`
            : `Lich hen ${appointment.appointment_code}`,
          quantity: 1,
          price: amount,
        },
      ],
    });

    return {
      appointment_id: Number(appointmentId),
      appointment_code: appointment.appointment_code,
      order_code: orderCode,
      orderCode,
      amount,
      checkout_url: payosResponse.checkoutUrl,
      checkoutUrl: payosResponse.checkoutUrl,
      qr_code: payosResponse.qrCode,
      qrCode: payosResponse.qrCode,
      account_number: payosResponse.accountNumber,
      accountNumber: payosResponse.accountNumber,
      account_name: payosResponse.accountName,
      accountName: payosResponse.accountName,
      payment_link_id: payosResponse.paymentLinkId,
      status: payosResponse.status,
    };
  }

  /**
   * 📌 Xử lý Webhook từ PayOS khi khách hàng quét mã VietQR thanh toán thành công
   */
  async handlePayosWebhook(webhookBody) {
    logger.info('Received PayOS Webhook:', webhookBody);

    const verifiedData = await this.payosGateway.verifyWebhookData(webhookBody);
    if (!verifiedData) {
      logger.warn('PayOS Webhook Checksum Mismatch!');
      return { success: false, message: 'Invalid Checksum' };
    }

    const { orderCode, amount, code, reference } = verifiedData;

    if (code === '00' || webhookBody.code === '00') {
      const updated = await this.paymentRepo.markPayosPaymentSuccess({
        orderCode,
        reference,
        amount,
      });

      logger.info('PayOS Webhook Processed Successfully:', { orderCode, reference, appointmentId: updated?.appointment_id });

      await this.recordAudit({
        actor_user_id: null,
        actor_role: 'SYSTEM',
        action: 'PAYOS_PAYMENT_CONFIRMED',
        entity_name: 'appointment_payments',
        entity_id: String(updated?.payment_id ?? updated?.appointment_id ?? orderCode),
        new_values: {
          order_code: orderCode,
          reference,
          amount,
          appointment_id: updated?.appointment_id ?? null,
          shop_order_id: updated?.shop_order_id ?? null,
        },
        reason: 'Webhook PayOS xác nhận thanh toán VietQR thành công',
      });

      return {
        success: true,
        message: 'Thanh toán PayOS thành công',
        orderCode,
        appointment_id: updated?.appointment_id,
      };
    }

    return {
      success: true,
      message: 'Webhook received but payment not completed',
      code,
    };
  }

  /**
   * 📌 Kiểm tra trạng thái giao dịch PayOS theo orderCode (tự đồng bộ PAID về SQL Server nếu PayOS đã xác nhận)
   */
  async getPayosPaymentStatus(orderCode) {
    const info = await this.payosGateway.getPaymentLinkInformation(orderCode);
    if (info && String(info.status || '').toUpperCase() === 'PAID') {
      try {
        const txRef = info.transactions?.[0]?.reference || String(orderCode);
        const synced = await this.paymentRepo.markPayosPaymentSuccess({
          orderCode: info.orderCode || orderCode,
          reference: txRef,
          amount: info.amountPaid || info.amount || 0,
        });
        if (synced) {
          await this.recordAudit({
            actor_user_id: null,
            actor_role: 'SYSTEM',
            action: 'PAYOS_PAYMENT_SYNCED',
            entity_name: 'appointment_payments',
            entity_id: String(synced.payment_id ?? synced.appointment_id ?? orderCode),
            new_values: {
              order_code: info.orderCode || orderCode,
              reference: txRef,
              amount: info.amountPaid || info.amount || 0,
            },
            reason: 'Đồng bộ trạng thái PAID từ cổng PayOS',
          });
        }
      } catch (syncErr) {
        logger.warn('Auto-sync PayOS PAID status failed:', syncErr?.message || syncErr);
      }
    }
    return info;
  }
}

const defaultPaymentService = new PaymentService();
export { defaultPaymentService, PaymentService };
export default defaultPaymentService;

