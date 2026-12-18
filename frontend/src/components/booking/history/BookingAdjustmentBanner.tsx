import React, { useState } from 'react';
import { Check, Copy, Gift, Scale, ShieldAlert } from 'lucide-react';
import type { Booking, Language } from '@/types';
import { normalizePa1BookingPricing } from '@/policies/bookingPolicy';

interface BookingAdjustmentBannerProps {
  booking: Booking;
  lang: Language;
}

const fmtVnd = (n: number) => `${Math.max(0, Math.round(n)).toLocaleString('vi-VN')}đ`;

/**
 * Hiển thị minh bạch 3 nhóm thông tin điều phối / điều chỉnh v1.5 cho Khách hàng:
 * 1) PA1 Nghỉ đột xuất (đổi nhân sự thay thế + hoàn phụ phí +10% + giảm đền bù 15%).
 * 2) PA2 Hủy lịch do phòng khám (hoàn 100% + mã Voucher đền bù 15%).
 * 3) Biến động cân nặng / giá đo thực tế tại quầy Lễ tân.
 */
export const BookingAdjustmentBanner = ({
  booking,
  lang,
}: BookingAdjustmentBannerProps) => {
  const isVi = lang === 'vi';
  const [copiedVoucher, setCopiedVoucher] = useState(false);

  const normalized = normalizePa1BookingPricing(
    booking as Booking & {
      emergencyResolution?: 'pa1_reassigned' | 'pa2_rescheduled' | 'cancelled_refund';
    }
  );
  const emergencyResolution = (
    normalized as Booking & {
      emergencyResolution?: 'pa1_reassigned' | 'pa2_rescheduled' | 'cancelled_refund';
    }
  ).emergencyResolution;

  const hasPa1 =
    emergencyResolution === 'pa1_reassigned' ||
    typeof normalized.pa1CompensationDiscount15 === 'number';
  const hasVoucher = Boolean(normalized.voucherCodeIssued);
  const hasWeightAdjust =
    typeof normalized.actualWeightKg === 'number' &&
    ((typeof normalized.adjustedPrice === 'number' &&
      normalized.weightAdjustmentStatus &&
      normalized.weightAdjustmentStatus !== 'none') ||
      (typeof normalized.differenceAmount === 'number' &&
        normalized.differenceAmount !== 0));

  if (!hasPa1 && !hasVoucher && !hasWeightAdjust) return null;

  const handleCopyVoucher = async () => {
    if (!normalized.voucherCodeIssued) return;
    try {
      await navigator.clipboard?.writeText(normalized.voucherCodeIssued);
    } catch {
      // ignore clipboard errors
    }
    setCopiedVoucher(true);
    setTimeout(() => setCopiedVoucher(false), 2000);
  };

  return (
    <div data-testid="booking-adjustment-banners" className="space-y-3">
      {hasPa1 && (
        <div
          className="rounded-2xl border p-4 space-y-2.5 text-xs sm:text-sm"
          style={{
            backgroundColor: '#FDF1EC',
            borderColor: '#F3C9BC',
            color: '#7A1F2B',
          }}
        >
          <div className="flex items-center gap-2 font-extrabold">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              {isVi
                ? 'Điều phối nhân sự thay thế (PA1 — Giảm đền bù 15%)'
                : 'Emergency Staff Reassignment (PA1 — 15% Compensation Discount)'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs bg-white/70 dark:bg-black/20 p-3 rounded-xl">
            {typeof normalized.pa1OriginalBasePrice === 'number' && (
              <div className="flex justify-between gap-2">
                <span>{isVi ? 'Giá dịch vụ gốc:' : 'Original base price:'}</span>
                <strong className="tabular-nums">
                  {fmtVnd(normalized.pa1OriginalBasePrice)}
                </strong>
              </div>
            )}
            {typeof normalized.pa1RefundedPreferredSurcharge === 'number' &&
              normalized.pa1RefundedPreferredSurcharge > 0 && (
                <div className="flex justify-between gap-2">
                  <span>{isVi ? 'Hoàn phụ phí chọn đích danh (+10%):' : 'Refunded +10% fee:'}</span>
                  <strong className="tabular-nums text-emerald-700">
                    -{fmtVnd(normalized.pa1RefundedPreferredSurcharge)}
                  </strong>
                </div>
              )}
            {typeof normalized.pa1CompensationDiscount15 === 'number' && (
              <div className="flex justify-between gap-2">
                <span>{isVi ? 'Giảm đền bù 15%:' : '15% compensation discount:'}</span>
                <strong className="tabular-nums text-emerald-700">
                  -{fmtVnd(normalized.pa1CompensationDiscount15)}
                </strong>
              </div>
            )}
            {typeof normalized.refundAmount === 'number' && normalized.refundAmount > 0 && (
              <div className="flex justify-between gap-2">
                <span>{isVi ? 'Số tiền hoàn lại cho bạn:' : 'Refund amount:'}</span>
                <strong className="tabular-nums text-emerald-700">
                  {fmtVnd(normalized.refundAmount)}
                </strong>
              </div>
            )}
          </div>
        </div>
      )}

      {hasVoucher && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-emerald-900 dark:text-emerald-100">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm">
            <Gift className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
            <div>
              <div className="font-extrabold">
                {isVi
                  ? 'Mã Voucher đền bù 15% từ Animora'
                  : '15% Compensation Voucher from Animora'}
              </div>
              <p className="text-xs opacity-90">
                {isVi
                  ? 'Sử dụng mã này cho lần đặt lịch dịch vụ tiếp theo (hạn 30 ngày).'
                  : 'Apply this code on your next appointment booking (valid 30 days).'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyVoucher}
            className="px-3.5 py-2 rounded-xl border border-emerald-400 bg-white dark:bg-emerald-900/50 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span className="font-mono tracking-wider">{normalized.voucherCodeIssued}</span>
            {copiedVoucher ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      )}

      {hasWeightAdjust && (() => {
        const refundDue = Math.max(0, Number(normalized.serviceRefundDue ?? 0));
        const balanceDue = Math.max(0, Number(normalized.serviceBalanceDue ?? 0));
        const refundedAmt = Math.max(0, Number(normalized.refundAmount ?? 0));
        const displayNewPrice = normalized.adjustedPrice ?? normalized.estimatedPrice ?? 0;
        const isRefundPending = refundDue > 0;
        const isRefundDone = !isRefundPending && refundedAmt > 0 && (normalized.differenceAmount ?? 0) < 0;
        const bannerPalette = isRefundPending
          ? { backgroundColor: '#EFF6FF', borderColor: '#93C5FD', color: '#1E40AF' }
          : isRefundDone
            ? { backgroundColor: '#ECFDF5', borderColor: '#6EE7B7', color: '#065F46' }
            : { backgroundColor: '#FFF4E5', borderColor: '#FDBA74', color: '#9A4A06' };

        return (
          <div
            className="rounded-2xl border p-4 text-xs sm:text-sm space-y-1.5"
            style={bannerPalette}
          >
            <div className="flex items-center gap-2 font-extrabold">
              <Scale className="w-4 h-4 shrink-0" />
              <span>
                {isVi
                  ? isRefundPending
                    ? `Điều chỉnh giảm cân · Chờ hoàn ${fmtVnd(refundDue)} tại quầy`
                    : isRefundDone
                      ? `Điều chỉnh giảm cân · Đã hoàn ${fmtVnd(refundedAmt)}`
                      : 'Điều chỉnh giá theo cân nặng đo thực tế tại quầy'
                  : 'Price adjustment based on actual clinic weigh-in'}
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              {isVi
                ? `Cân nặng thực tế: ${normalized.actualWeightKg} kg${
                    normalized.declaredWeightKg
                      ? ` (khai ban đầu: ${normalized.declaredWeightKg} kg)`
                      : ''
                  } · Giá sau điều chỉnh: ${fmtVnd(displayNewPrice)}${
                    typeof normalized.differenceAmount === 'number' &&
                    normalized.differenceAmount !== 0
                      ? ` (${normalized.differenceAmount > 0 ? 'Phụ thu' : 'Chênh lệch giảm'} ${fmtVnd(
                          Math.abs(normalized.differenceAmount)
                        )})`
                      : ''
                  }${
                    isRefundPending
                      ? ` — Lễ tân sẽ hoàn lại ${fmtVnd(refundDue)} cho bạn tại quầy.`
                      : balanceDue > 0 && normalized.paymentTiming === 'prepaid'
                        ? ` — Cần thanh toán bổ sung ${fmtVnd(balanceDue)}.`
                        : ''
                  }`
                : `Actual weight: ${normalized.actualWeightKg} kg · Adjusted price: ${fmtVnd(
                    displayNewPrice
                  )}.`}
            </p>
          </div>
        );
      })()}
    </div>
  );
};

