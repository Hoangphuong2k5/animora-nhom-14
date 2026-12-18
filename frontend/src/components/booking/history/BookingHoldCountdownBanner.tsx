import React, { useEffect, useState } from 'react';
import { Clock, CreditCard } from 'lucide-react';
import type { Booking, Language } from '@/types';
import { evaluateOnlineHoldCountdown } from '@/policies/bookingPolicy';

interface BookingHoldCountdownBannerProps {
  booking: Booking;
  lang: Language;
  onPayNow?: (booking: Booking) => void;
}

/**
 * Hiển thị đồng hồ đếm ngược 10 phút cho lịch hẹn Online trả trước đang ở trạng thái `Giữ chỗ`
 * sử dụng SSOT `evaluateOnlineHoldCountdown()` từ `bookingPolicy.ts`.
 */
export const BookingHoldCountdownBanner = ({
  booking,
  lang,
  onPayNow,
}: BookingHoldCountdownBannerProps) => {
  const isVi = lang === 'vi';
  const [tickNow, setTickNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (booking.status !== 'Giữ chỗ') return;
    const id = window.setInterval(() => setTickNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [booking.status]);

  const hold = evaluateOnlineHoldCountdown(booking, tickNow);
  if (!hold.isHold) return null;

  return (
    <div
      data-testid="booking-hold-countdown-banner"
      className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      style={{
        backgroundColor: hold.isExpired ? '#FDECEC' : '#FFF4E5',
        borderColor: hold.isExpired ? '#F2B1B1' : '#FDBA74',
        color: hold.isExpired ? '#A32121' : '#9A4A06',
      }}
    >
      <div className="flex items-start gap-2.5 text-sm">
        <Clock className="w-5 h-5 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-extrabold">
            {hold.isExpired
              ? isVi
                ? 'Đã hết thời gian giữ chỗ 10 phút'
                : '10-minute hold window expired'
              : isVi
              ? `Đang giữ chỗ — Còn ${hold.formattedMmSs} để hoàn tất thanh toán`
              : `Slot held — ${hold.formattedMmSs} remaining to complete payment`}
          </div>
          <p className="text-xs opacity-90">
            {hold.isExpired
              ? isVi
                ? 'Khung giờ đã được nhả tự động (0 vi phạm). Vui lòng đặt lịch lại nếu cần.'
                : 'Slot released automatically (0 violation). Please book again if needed.'
              : isVi
              ? 'Nếu không hoàn tất trong 10 phút, hệ thống tự động hủy giữ chỗ và nhả khung giờ (không tính vi phạm).'
              : 'Unpaid holds expire automatically after 10 minutes with 0 violation.'}
          </p>
        </div>
      </div>

      {!hold.isExpired && onPayNow && (
        <button
          type="button"
          data-testid="hold-pay-now-btn"
          onClick={() => onPayNow(booking)}
          className="btn-primary px-4 py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          <CreditCard className="w-4 h-4" />
          <span>{isVi ? 'Thanh toán ngay để giữ lịch' : 'Pay now to confirm'}</span>
        </button>
      )}
    </div>
  );
};

