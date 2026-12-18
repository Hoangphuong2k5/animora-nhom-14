import type {
  CustomerOrder,
  ShopOrderStatus,
} from '@/types/order.type';
import type { UserAccount } from '@/types/animora.type';
import { cleanBookingPhoneDigits } from '@/data/serviceBookingData';

export const ORDERS_SYNC_EVENT = 'animora_orders_sync';

export function doesOrderBelongToUser(
  order: CustomerOrder,
  user: UserAccount | null
): boolean {
  if (!user) return false;
  if (order.userId && order.userId === user.id) return true;
  const demoOwnerIds = new Set(['user-demo', 'user-demo-owner']);
  if (
    order.userId &&
    demoOwnerIds.has(order.userId) &&
    demoOwnerIds.has(user.id)
  ) {
    return true;
  }
  const ordPhone = cleanBookingPhoneDigits(order.phone || '');
  const userPhone = cleanBookingPhoneDigits(user.phone || '');
  if (ordPhone && userPhone && ordPhone === userPhone) return true;
  const ordEmail = (order.email || '').trim().toLowerCase();
  const userEmail = (user.email || '').trim().toLowerCase();
  if (ordEmail && userEmail && ordEmail === userEmail) return true;
  return false;
}

export function getOrderStatusLabel(
  status: ShopOrderStatus,
  lang: 'vi' | 'en'
): string {
  const map: Record<ShopOrderStatus, { vi: string; en: string }> = {
    pending: { vi: 'Chờ xác nhận', en: 'Pending confirmation' },
    packing: { vi: 'Đang đóng gói', en: 'Packing' },
    shipping: { vi: 'Đang giao hàng', en: 'Shipping' },
    delivered: { vi: 'Đã giao', en: 'Delivered' },
    received: { vi: 'Đã nhận hàng', en: 'Received' },
    returned: { vi: 'Đã đổi trả / Hoàn tiền', en: 'Returned / Refunded' },
    cancelled: { vi: 'Đã hủy', en: 'Cancelled' },
  };
  return map[status]?.[lang] ?? status;
}
