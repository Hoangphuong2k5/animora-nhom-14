import type { Language } from '@/types';
import type { ShopOrderStatus } from '@/types/order.type';

export interface OrderDeliveryEstimateInput {
  status?: ShopOrderStatus | string;
  fulfillmentMethod?: 'delivery' | 'pickup' | string;
  createdAt?: string | Date;
  shippingAt?: string | null;
  deliveredAt?: string | null;
  receivedAt?: string | null;
}

export interface OrderDeliveryEstimate {
  /** Nhãn ngày ngắn gọn hiển thị trên Card / Checkout, vd: "17/12 – 18/12/2026" */
  windowLabel: string;
  /** Nhãn đầy đủ trạng thái (Dự kiến giao / Dự kiến nhận tại quầy / Đã giao) */
  headline: string;
  /** Ghi chú giải thích khung thời gian */
  subtext: string;
  /** True nếu là mốc dự kiến (chưa giao xong) */
  isEstimated: boolean;
}

interface ParsedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function parseDateParts(input?: string | Date | null): ParsedDateParts | null {
  if (!input) return null;
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return {
      year: input.getFullYear(),
      month: input.getMonth() + 1,
      day: input.getDate(),
      hour: input.getHours(),
      minute: input.getMinutes(),
    };
  }
  const trimmed = String(input).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(trimmed);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
      hour: match[4] ? Number(match[4]) : 9,
      minute: match[5] ? Number(match[5]) : 0,
    };
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth() + 1,
    day: parsed.getDate(),
    hour: parsed.getHours(),
    minute: parsed.getMinutes(),
  };
}

function addCalendarDays(parts: ParsedDateParts, offsetDays: number): Date {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offsetDays));
}

function nextClinicWorkingDay(parts: ParsedDateParts, initialOffset: number): Date {
  const candidate = addCalendarDays(parts, initialOffset);
  // Phòng khám nghỉ cố định Chủ Nhật (UTC day === 0) -> dời sang Thứ Hai
  if (candidate.getUTCDay() === 0) {
    return new Date(candidate.getTime() + 86400000);
  }
  return candidate;
}

function formatDdMm(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function formatDdMmYyyy(d: Date): string {
  return `${formatDdMm(d)}/${d.getUTCFullYear()}`;
}

function formatRangeViEn(from: Date, to: Date): string {
  if (
    from.getUTCFullYear() === to.getUTCFullYear() &&
    from.getUTCMonth() === to.getUTCMonth() &&
    from.getUTCDate() === to.getUTCDate()
  ) {
    return formatDdMmYyyy(from);
  }
  if (from.getUTCFullYear() === to.getUTCFullYear()) {
    return `${formatDdMm(from)} – ${formatDdMmYyyy(to)}`;
  }
  return `${formatDdMmYyyy(from)} – ${formatDdMmYyyy(to)}`;
}

/**
 * Tính Ngày giao / nhận hàng dự kiến nhất quán (SSOT) cho đơn hàng Shop.
 * Trả về null với đơn đã hủy hoặc đã hoàn trả.
 */
export function resolveOrderDeliveryEstimate(
  input: OrderDeliveryEstimateInput,
  lang: Language = 'vi'
): OrderDeliveryEstimate | null {
  const isVi = lang === 'vi';
  const status = String(input.status || 'pending').toLowerCase();

  if (status === 'cancelled' || status === 'returned') {
    return null;
  }

  const fulfillmentRaw = String(input.fulfillmentMethod || 'delivery').toLowerCase();
  const isPickup =
    fulfillmentRaw === 'pickup' || fulfillmentRaw === 'counter_pickup';

  if (status === 'delivered' || status === 'received') {
    const actualParts = parseDateParts(
      input.deliveredAt || input.receivedAt || input.createdAt
    );
    const actualDateStr = actualParts
      ? formatDdMmYyyy(addCalendarDays(actualParts, 0))
      : '';
    if (!actualDateStr) return null;
    return {
      windowLabel: actualDateStr,
      headline: isPickup
        ? isVi
          ? `Đã nhận tại quầy: ${actualDateStr}`
          : `Picked up: ${actualDateStr}`
        : isVi
          ? `Đã giao hàng: ${actualDateStr}`
          : `Delivered: ${actualDateStr}`,
      subtext: isVi
        ? 'Đơn hàng đã hoàn tất bàn giao.'
        : 'Order delivery completed.',
      isEstimated: false,
    };
  }

  const baseCreated = parseDateParts(input.createdAt) ?? parseDateParts(new Date());
  if (!baseCreated) return null;

  if (isPickup) {
    const initialOffset = baseCreated.hour >= 16 ? 1 : 0;
    const readyDate = nextClinicWorkingDay(baseCreated, initialOffset);
    const dateLabel = formatDdMmYyyy(readyDate);
    return {
      windowLabel: dateLabel,
      headline: isVi
        ? `Nhận tại quầy dự kiến: ${dateLabel}`
        : `Estimated clinic pickup: ${dateLabel}`,
      subtext: isVi
        ? 'Sẵn sàng tại quầy lễ tân trong giờ làm việc (T2 – T7, nghỉ Chủ Nhật).'
        : 'Ready at clinic counter during clinic hours (Mon – Sat, closed Sun).',
      isEstimated: true,
    };
  }

  const shippingParts =
    status === 'shipping' ? parseDateParts(input.shippingAt) : null;
  const fromDate = shippingParts
    ? addCalendarDays(shippingParts, 1)
    : addCalendarDays(baseCreated, 2);
  const toDate = shippingParts
    ? addCalendarDays(shippingParts, 2)
    : addCalendarDays(baseCreated, 3);

  const rangeLabel = formatRangeViEn(fromDate, toDate);
  return {
    windowLabel: rangeLabel,
    headline: isVi
      ? `Dự kiến giao: ${rangeLabel}`
      : `Est. delivery: ${rangeLabel}`,
    subtext: shippingParts
      ? isVi
        ? 'Đơn đang trên đường giao, dự kiến đến nơi trong 1–2 ngày tới.'
        : 'In transit, expected to arrive within 1–2 days.'
      : isVi
        ? 'Thời gian giao tiêu chuẩn 2–3 ngày qua đơn vị vận chuyển.'
        : 'Standard courier delivery in 2–3 days.',
    isEstimated: true,
  };
}
