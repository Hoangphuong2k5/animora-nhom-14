import type { CustomerOrder } from '@/types/order.type';

export const ORDER_RETURN_WINDOW_DAYS = 7;

export const ORDER_RETURN_REASONS_VI: readonly string[] = [
  'Sản phẩm bị lỗi / hư hỏng khi vận chuyển',
  'Giao sai sản phẩm / sai quy cách',
  'Hạn sử dụng cận ngày / Bao bì bị hở hoặc biến chất',
  'Thiếu số lượng so với đơn đặt hàng',
] as const;

export const ORDER_RETURN_REASONS_EN: readonly string[] = [
  'Damaged or defective item during delivery',
  'Wrong product or specification delivered',
  'Near expiration date / Unsealed or spoiled packaging',
  'Missing items from the order',
] as const;

export interface OrderReturnEligibility {
  eligible: boolean;
  daysSinceDelivered: number | null;
  daysRemaining: number;
  reasonVi: string;
  reasonEn: string;
}

/**
 * SSOT kiểm tra điều kiện Đổi trả / Hoàn hàng theo Animora v1.5 Module 6.4:
 * - Chỉ áp dụng khi đơn hàng ở trạng thái `delivered` hoặc `received`
 * - Và nằm trong hạn `<= 7 ngày` kể từ ngày giao (`deliveredAt` / `receivedAt` / `createdAt`).
 */
export function evaluateOrderReturnEligibility(
  order: CustomerOrder,
  now: Date = new Date()
): OrderReturnEligibility {
  if (order.status === 'cancelled') {
    return {
      eligible: false,
      daysSinceDelivered: null,
      daysRemaining: 0,
      reasonVi: 'Đơn hàng này đã được hủy.',
      reasonEn: 'This order has been cancelled.',
    };
  }

  if (order.status === 'returned') {
    return {
      eligible: false,
      daysSinceDelivered: null,
      daysRemaining: 0,
      reasonVi: 'Đơn hàng này đã được xử lý đổi trả.',
      reasonEn: 'This order has already been returned.',
    };
  }

  if (order.status !== 'delivered' && order.status !== 'received') {
    return {
      eligible: false,
      daysSinceDelivered: null,
      daysRemaining: 0,
      reasonVi:
        'Chỉ hỗ trợ yêu cầu đổi trả sau khi đơn hàng đã giao thành công (trong vòng 7 ngày).',
      reasonEn:
        'Returns are available only after delivery (within 7 days of delivery).',
    };
  }

  const refDateRaw = order.receivedAt || order.deliveredAt || order.createdAt;
  const refMs = refDateRaw ? new Date(refDateRaw).getTime() : NaN;
  if (Number.isNaN(refMs)) {
    return {
      eligible: true,
      daysSinceDelivered: 0,
      daysRemaining: ORDER_RETURN_WINDOW_DAYS,
      reasonVi: 'Đủ điều kiện đổi trả trong 7 ngày nếu sản phẩm lỗi hoặc giao sai.',
      reasonEn: 'Eligible for return within 7 days for defective or wrong items.',
    };
  }

  const diffDays = Math.floor((now.getTime() - refMs) / (24 * 60 * 60 * 1000));
  if (diffDays > ORDER_RETURN_WINDOW_DAYS) {
    return {
      eligible: false,
      daysSinceDelivered: diffDays,
      daysRemaining: 0,
      reasonVi: `Đã quá hạn đổi trả ${ORDER_RETURN_WINDOW_DAYS} ngày kể từ ngày giao hàng (${diffDays} ngày).`,
      reasonEn: `Past the ${ORDER_RETURN_WINDOW_DAYS}-day return window (${diffDays} days ago).`,
    };
  }

  const remaining = Math.max(0, ORDER_RETURN_WINDOW_DAYS - Math.max(0, diffDays));
  return {
    eligible: true,
    daysSinceDelivered: Math.max(0, diffDays),
    daysRemaining: remaining,
    reasonVi: `Còn ${remaining} ngày để yêu cầu đổi trả nếu sản phẩm lỗi hoặc giao sai.`,
    reasonEn: `${remaining} day(s) left to request a return for defective or incorrect items.`,
  };
}

