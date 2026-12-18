import {
  type ExtendedBooking,
  isBookingPaid,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { CounterBookingPrescriptionSummary } from "@/data/receptionistOpsData";
import { getCurrentWeekMondayIso } from "@/policies/expertPolicy/leaveAndCancelPolicy";
import { getTodayLocalIso } from "@/utils/dateFormat";

export type CounterDateScope = "all" | "week" | "today";

/**
 * Trả về khoảng ngày [Thứ Hai .. Chủ Nhật] dạng YYYY-MM-DD của tuần cách tuần hiện tại weekOffset tuần (±7 ngày).
 */
export function getCurrentWeekDateBounds(
  todayIso: string,
  weekOffset: number = 0
): {
  startIso: string;
  endIso: string;
} {
  const baseMondayIso = getCurrentWeekMondayIso(todayIso);
  const monday = new Date(`${baseMondayIso}T00:00:00`);
  monday.setDate(monday.getDate() + weekOffset * 7);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    startIso: getTodayLocalIso(monday),
    endIso: getTodayLocalIso(sunday),
  };
}

/**
 * Định dạng gọn khoảng tuần "DD/MM – DD/MM" từ 2 mốc ISO YYYY-MM-DD.
 */
export function formatWeekRangeLabel(startIso: string, endIso: string): string {
  const fmt = (iso: string) => {
    const [, mm, dd] = iso.slice(0, 10).split("-");
    return dd && mm ? `${dd}/${mm}` : iso;
  };
  return `${fmt(startIso)} – ${fmt(endIso)}`;
}

/**
 * Lọc danh sách lịch hẹn tại quầy Lễ tân theo phạm vi Tất cả ngày / Theo tuần (±7 ngày) / Hôm nay.
 */
export function filterBookingsByDateScope<T extends { date?: string | null }>(
  bookings: T[],
  dateScope: CounterDateScope,
  todayIso: string,
  weekOffset: number = 0
): T[] {
  if (dateScope === "today") {
    return bookings.filter((b) => b.date === todayIso);
  }
  if (dateScope === "week") {
    const { startIso, endIso } = getCurrentWeekDateBounds(todayIso, weekOffset);
    return bookings.filter(
      (b) => Boolean(b.date) && String(b.date) >= startIso && String(b.date) <= endIso
    );
  }
  return bookings;
}

/**
 * Only bookings whose service execution has completed ("Hoàn thành") and still have
 * an unsettled service balance, unpaid counter prescription, or overpaid refund due
 * belong in the Receptionist "Chờ thu / hoàn" tab and KPI counter.
 */
export function isBookingEligibleForPendingSettlementTab(
  booking: ExtendedBooking,
  bookingPrescriptions: CounterBookingPrescriptionSummary[] = []
): boolean {
  if ((booking.status || "Mới") !== "Hoàn thành") {
    return false;
  }
  const hasUnpaidRx = bookingPrescriptions.some((rx) => !rx.isPaidAtCounter);
  const hasRefundDue = (booking.serviceRefundDue ?? 0) > 0;
  return !isBookingPaid(booking) || hasUnpaidRx || hasRefundDue;
}
