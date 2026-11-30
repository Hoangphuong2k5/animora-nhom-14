import { useEffect } from 'react';
import type { Booking } from '@/types';
import {
  autoExpireAndMarkNoShowBookings,
  normalizePa1BookingPricing,
} from '@/utils/bookingPolicy';

/**
 * Chạy đồng bộ định kỳ (khi mount & mỗi 30 giây) theo chuẩn v1.5 (SSOT `bookingPolicy.ts`):
 * 1) Đơn `Giữ chỗ` quá 10 phút -> `Hết hạn giữ chỗ` (nhả slot, 0 violation).
 * 2) Đơn `Đã xác nhận` / `Mới` quá 15 phút ân hạn -> `Không đến`.
 * 3) Chuẩn hóa bảng tách giá PA1 Nghỉ đột xuất cho các đơn cũ.
 */
export function useBookingLifecycleSync(
  bookings: Booking[],
  onUpdateBooking: (updated: Booking) => void
) {
  useEffect(() => {
    if (typeof window === 'undefined' || bookings.length === 0) return;

    const runSync = () => {
      const now = new Date();
      const { changed, updatedBookings } = autoExpireAndMarkNoShowBookings(
        bookings,
        now
      );

      for (let i = 0; i < updatedBookings.length; i++) {
        const normalized = normalizePa1BookingPricing(updatedBookings[i]);
        const original = bookings[i];
        if (
          (changed && updatedBookings[i] !== original) ||
          normalized !== updatedBookings[i]
        ) {
          onUpdateBooking(normalized);
        }
      }
    };

    runSync();
    const timer = window.setInterval(runSync, 30_000);
    return () => window.clearInterval(timer);
  }, [bookings, onUpdateBooking]);
}

