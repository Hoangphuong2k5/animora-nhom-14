import { useEffect, useRef } from 'react';
import type { Booking } from '@/types';
import { evaluateOnlineHoldCountdown } from '@/policies/bookingPolicy';
import { ADMIN_BOOKINGS_SYNC_EVENT } from '@/sync/clinicalSync';

/**
 * Đồng bộ an toàn một chiều từ SQL Server cho các đơn đang ở trạng thái `Giữ chỗ`:
 * - KHÔNG bao giờ tự ghi đè cục bộ trạng thái lịch hẹn qua `onUpdateBooking` (tránh vòng lặp
 *   vô hạn client-mutate <-> server-refetch gây nhấp nháy trang `/lich-hen`).
 * - Chỉ kích hoạt refetch đúng 1 lần duy nhất cho mỗi đơn `Giữ chỗ` vừa chạm mốc hết hạn 10 phút
 *   để cập nhật trạng thái mới nhất từ backend.
 */
export function useBookingLifecycleSync(
  bookings: Booking[],
  onRefreshBookings?: () => void
) {
  const refetchedExpiredHoldIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined' || bookings.length === 0) return;

    const holdBookings = bookings.filter((b) => b.status === 'Giữ chỗ');
    const activeHoldIds = new Set(holdBookings.map((b) => b.id));

    // Dọn dẹp ID của các đơn không còn ở trạng thái Giữ chỗ
    for (const trackedId of refetchedExpiredHoldIdsRef.current) {
      if (!activeHoldIds.has(trackedId)) {
        refetchedExpiredHoldIdsRef.current.delete(trackedId);
      }
    }

    if (holdBookings.length === 0) return;

    const checkExpiredHolds = () => {
      const now = new Date();
      let hasNewlyExpiredHold = false;

      for (const booking of holdBookings) {
        if (refetchedExpiredHoldIdsRef.current.has(booking.id)) continue;
        const hold = evaluateOnlineHoldCountdown(booking, now);
        if (hold.isExpired) {
          refetchedExpiredHoldIdsRef.current.add(booking.id);
          hasNewlyExpiredHold = true;
        }
      }

      if (hasNewlyExpiredHold) {
        if (onRefreshBookings) {
          onRefreshBookings();
        } else {
          window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
        }
      }
    };

    checkExpiredHolds();

    // Chỉ duy trì timer nếu vẫn còn ít nhất 1 đơn Giữ chỗ chưa hết hạn
    const hasPendingUnexpiredHold = holdBookings.some(
      (b) => !refetchedExpiredHoldIdsRef.current.has(b.id)
    );
    if (!hasPendingUnexpiredHold) return;

    const timer = window.setInterval(checkExpiredHolds, 15_000);
    return () => window.clearInterval(timer);
  }, [bookings, onRefreshBookings]);
}


