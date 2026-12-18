// Author: ToanNgoDev & Animora Team (Group 14)
import { PayOS } from '@payos/node';
import { env } from '../config/environment.js';
import logger from '../utils/logger.js';

function isMissingOrPlaceholder(val) {
  const s = String(val ?? '').trim();
  return !s || /^your_payos_/i.test(s);
}

class PayOSProvider {
  constructor(options = {}) {
    this.credentials = {
      clientId: options.clientId ?? env.PAYOS_CLIENT_ID,
      apiKey: options.apiKey ?? env.PAYOS_API_KEY,
      checksumKey: options.checksumKey ?? env.PAYOS_CHECKSUM_KEY,
    };
    this.payOS =
      options.payOS ||
      new PayOS({
        clientId: this.credentials.clientId,
        apiKey: this.credentials.apiKey,
        checksumKey: this.credentials.checksumKey,
      });
  }

  /**
   * Tạo link thanh toán VietQR động
   */
  async createPaymentLink({ orderCode, amount, description, cancelUrl, returnUrl, items = [] }) {
    try {
      const payload = {
        orderCode: Number(orderCode),
        amount: Math.round(Number(amount)),
        description: String(description).slice(0, 25), // PayOS giới hạn 25 ký tự mô tả
        cancelUrl: cancelUrl || `${env.CLIENT_URL}/booking/cancel`,
        returnUrl: returnUrl || `${env.CLIENT_URL}/booking/success`,
      };

      if (Array.isArray(items) && items.length > 0) {
        payload.items = items.map((i) => ({
          name: String(i.name || i.service_name || 'Dịch vụ Animora').slice(0, 50),
          quantity: Number(i.quantity || 1),
          price: Math.round(Number(i.price || i.unit_price || 0)),
        }));
      }

      const response = await this.payOS.paymentRequests.create(payload);
      logger.info('PayOS Payment Link Created:', { orderCode, checkoutUrl: response.checkoutUrl });
      return response;
    } catch (error) {
      logger.error('PayOS Create Payment Link Failed:', { orderCode, message: error.message });
      throw error;
    }
  }

  /**
   * Lấy thông tin thanh toán theo orderCode
   */
  async getPaymentLinkInformation(orderCode) {
    try {
      return await this.payOS.paymentRequests.get(Number(orderCode));
    } catch (error) {
      logger.error('PayOS Get Payment Info Failed:', { orderCode, message: error.message });
      throw error;
    }
  }

  /**
   * Hủy link thanh toán
   */
  async cancelPaymentLink(orderCode, reason = 'Khách hủy thanh toán') {
    try {
      return await this.payOS.paymentRequests.cancel(Number(orderCode), reason);
    } catch (error) {
      logger.error('PayOS Cancel Payment Link Failed:', { orderCode, message: error.message });
      throw error;
    }
  }

  /**
   * Xác thực dữ liệu Webhook từ PayOS bằng checksum
   */
  async verifyWebhookData(webhookBody) {
    try {
      return await this.payOS.webhooks.verify(webhookBody);
    } catch (error) {
      logger.error('PayOS Webhook Verification Failed:', { message: error.message });
      return null;
    }
  }

  /**
   * Kiểm tra kết nối thật với PayOS API (Client ID + API Key) và khả năng ký/xác thực Checksum Key.
   * Sử dụng GET paymentRequests(1) chỉ đọc để không tạo đơn/link thanh toán rác trên PayOS.
   */
  async checkGatewayHealth() {
    const checkedAt = new Date().toISOString();
    const { clientId, apiKey, checksumKey } = this.credentials;

    if (
      isMissingOrPlaceholder(clientId) ||
      isMissingOrPlaceholder(apiKey) ||
      isMissingOrPlaceholder(checksumKey)
    ) {
      return {
        ok: false,
        status: 'degraded',
        apiAuthOk: false,
        checksumOk: false,
        payosCode: 'MISSING_CREDENTIALS',
        latencyMs: 0,
        checkedAt,
        message:
          'Chưa cấu hình đầy đủ PAYOS_CLIENT_ID, PAYOS_API_KEY hoặc PAYOS_CHECKSUM_KEY trong backend/.env.',
      };
    }

    const startedAt = Date.now();
    let apiAuthOk = false;
    let payosCode = '00';
    let apiErrorMessage = '';

    try {
      await this.payOS.paymentRequests.get(1);
      apiAuthOk = true;
    } catch (error) {
      const code = error?.code != null ? String(error.code) : '';
      const status = Number(error?.status || 0);
      const rawMsg = String(error?.desc || error?.message || '');
      const isGatewayInvalid =
        code === '214' || /cổng thanh toán không tồn tại|tạm dừng/i.test(rawMsg);
      const isNotFoundOnly =
        !isGatewayInvalid &&
        (code === '101' ||
          status === 404 ||
          /không tìm thấy (giao dịch|link|thông tin|yêu cầu thanh toán)|not found/i.test(rawMsg));

      if (isNotFoundOnly) {
        apiAuthOk = true;
        payosCode = code || '101';
      } else {
        apiAuthOk = false;
        payosCode = code || (status ? String(status) : 'PAYOS_ERROR');
        apiErrorMessage = rawMsg || 'Không thể xác thực với cổng thanh toán PayOS.';
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);

    let checksumOk = false;
    try {
      const sampleData = {
        orderCode: 123456,
        amount: 10000,
        description: 'ANIMORA HEALTHCHECK',
        accountNumber: '0000000000',
        reference: 'HEALTHCHECK',
        transactionDateTime: '2026-01-01 00:00:00',
        currency: 'VND',
        paymentLinkId: 'healthcheck',
        code: '00',
        desc: 'success',
        counterAccountBankId: '',
        counterAccountBankName: '',
        counterAccountName: '',
        counterAccountNumber: '',
        virtualAccountName: '',
        virtualAccountNumber: '',
      };
      const signature = await this.payOS.crypto?.createSignatureFromObj?.(
        sampleData,
        checksumKey
      );
      if (signature) {
        const verified = await this.verifyWebhookData({
          code: '00',
          desc: 'success',
          success: true,
          data: sampleData,
          signature,
        });
        checksumOk = Boolean(verified);
      }
    } catch {
      checksumOk = false;
    }

    if (!apiAuthOk) {
      return {
        ok: false,
        status: 'error',
        apiAuthOk: false,
        checksumOk,
        payosCode,
        latencyMs,
        checkedAt,
        message: `Xác thực PayOS thất bại (code: ${payosCode}): ${apiErrorMessage}. Vui lòng kiểm tra PAYOS_CLIENT_ID và PAYOS_API_KEY trong backend/.env.`,
      };
    }

    if (!checksumOk) {
      return {
        ok: false,
        status: 'degraded',
        apiAuthOk: true,
        checksumOk: false,
        payosCode: 'CHECKSUM_FAILED',
        latencyMs,
        checkedAt,
        message:
          'PayOS API xác thực thành công nhưng kiểm tra chữ ký PAYOS_CHECKSUM_KEY thất bại.',
      };
    }

    return {
      ok: true,
      status: 'connected',
      apiAuthOk: true,
      checksumOk: true,
      payosCode: '00',
      latencyMs,
      checkedAt,
      message: `PayOS API & Checksum Key xác thực thành công (${latencyMs}ms).`,
    };
  }
}

const payosProvider = new PayOSProvider();
export { PayOSProvider, payosProvider };
export default payosProvider;
