// Author: ToanNgoDev & Animora Team (Group 14)
import { PayOS } from '@payos/node';
import { env } from '../config/environment.js';
import logger from '../utils/logger.js';

class PayOSProvider {
  constructor() {
    this.payOS = new PayOS({
      clientId: env.PAYOS_CLIENT_ID,
      apiKey: env.PAYOS_API_KEY,
      checksumKey: env.PAYOS_CHECKSUM_KEY,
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
  verifyWebhookData(webhookBody) {
    try {
      return this.payOS.webhooks.verify(webhookBody);
    } catch (error) {
      logger.error('PayOS Webhook Verification Failed:', { message: error.message });
      return null;
    }
  }
}

const payosProvider = new PayOSProvider();
export { PayOSProvider, payosProvider };
export default payosProvider;
