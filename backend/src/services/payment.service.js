import crypto from 'crypto';
import defaultPaymentRepo from '../repositories/payment.repository.js';
import defaultNotificationRepo from '../repositories/notification.repository.js';
import payosProvider from '../providers/payos.provider.js';
import { env } from '../config/environment.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { toPaymentDTO } from '../dtos/booking.dto.js';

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

  async confirmCashPayment(adminOrStaffUserId, paymentId) {
    if (typeof this.paymentRepo.confirmCashPaymentAtomic === 'function') {
      const updatedAtomic = await this.paymentRepo.confirmCashPaymentAtomic(
        paymentId,
        adminOrStaffUserId
      );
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
   * 📌 Tạo link thanh toán VietQR động qua PayOS cho lịch hẹn
   */
  async createPayosPaymentLink(currentUser, payload) {
    const appointmentId = payload.appointment_id || payload.appointmentId;
    if (!appointmentId) {
      throw new ApiError(400, 'Thiếu appointment_id', 'MISSING_APPOINTMENT_ID');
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

    if (appointment.payment_status === 'PAID') {
      throw new ApiError(400, 'Lịch hẹn này đã được thanh toán', 'ALREADY_PAID');
    }

    const amount = Number(appointment.final_total_amount);
    if (amount <= 0) {
      throw new ApiError(400, 'Số tiền thanh toán phải lớn hơn 0', 'INVALID_AMOUNT');
    }

    const orderCode = Number(String(Date.now()).slice(-6)) * 100 + (Number(appointmentId) % 100);
    const paymentCode = `PAY-POS-${orderCode}`;

    await this.paymentRepo.createPayosPaymentRecord({
      appointmentId,
      paymentCode,
      amount,
      orderCode,
    });

    const payosResponse = await this.payosGateway.createPaymentLink({
      orderCode,
      amount,
      description: `Animora ${appointment.appointment_code}`.slice(0, 25),
      cancelUrl: payload.cancel_url || `${env.CLIENT_URL}/booking/cancel?apt=${appointmentId}`,
      returnUrl: payload.return_url || `${env.CLIENT_URL}/booking/success?apt=${appointmentId}`,
      items: [
        {
          name: `Lịch hẹn ${appointment.appointment_code}`,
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

    const verifiedData = this.payosGateway.verifyWebhookData(webhookBody);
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
   * 📌 Kiểm tra trạng thái giao dịch PayOS theo orderCode
   */
  async getPayosPaymentStatus(orderCode) {
    return await this.payosGateway.getPaymentLinkInformation(orderCode);
  }
}

const defaultPaymentService = new PaymentService();
export { defaultPaymentService, PaymentService };
export default defaultPaymentService;

