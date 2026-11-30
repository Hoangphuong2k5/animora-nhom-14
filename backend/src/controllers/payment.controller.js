// Author: ToanNgoDev & Animora Team (Group 14)
import defaultPaymentService from '../services/payment.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';

class PaymentController {
  constructor(paymentService = defaultPaymentService) {
    this.paymentService = paymentService;

    this.confirmCashPayment = asyncHandler(this.confirmCashPayment.bind(this));
    this.listMyPayments = asyncHandler(this.listMyPayments.bind(this));

    // PayOS VietQR
    this.createPayosLink = asyncHandler(this.createPayosLink.bind(this));
    this.payosWebhook = asyncHandler(this.payosWebhook.bind(this));
    this.getPayosStatus = asyncHandler(this.getPayosStatus.bind(this));
  }

  // PayOS VietQR Handlers
  async createPayosLink(req, res) {
    const result = await this.paymentService.createPayosPaymentLink(req.user, req.body);
    return successResponse(res, result, 'Tạo link thanh toán VietQR PayOS thành công', 201);
  }

  async payosWebhook(req, res) {
    const result = await this.paymentService.handlePayosWebhook(req.body);
    return res.status(200).json(result);
  }

  async getPayosStatus(req, res) {
    const result = await this.paymentService.getPayosPaymentStatus(req.params.orderCode);
    return successResponse(res, result, 'Lấy trạng thái giao dịch PayOS thành công');
  }

  async confirmCashPayment(req, res) {
    const result = await this.paymentService.confirmCashPayment(req.user.id, req.params.id);
    return successResponse(res, result, 'Xác nhận thu tiền mặt thành công');
  }

  async listMyPayments(req, res) {
    const { items, page, limit, totalItems } = await this.paymentService.listMyPayments(
      req.user.id,
      req.query
    );
    return paginatedResponse(
      res,
      items,
      page,
      limit,
      totalItems,
      'Lấy lịch sử thanh toán thành công'
    );
  }
}

const defaultPaymentController = new PaymentController();
export { defaultPaymentController, PaymentController };
export default defaultPaymentController;
