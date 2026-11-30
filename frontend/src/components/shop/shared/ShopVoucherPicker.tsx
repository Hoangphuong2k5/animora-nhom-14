'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Tag,
  TicketPercent,
  X,
} from 'lucide-react';
import type { Language, UserAccount } from '@/types';
import { formatVnd, validateCouponCode } from '@/utils/cartLogic';
import {
  VOUCHERS_SYNC_EVENT,
  computeVoucherDiscountAmount,
  getEffectiveVoucherStatus,
  hasCustomerUsedVoucher,
  isVoucherAllowedForCustomer,
  isVoucherScopeCompatible,
  readVouchersFromStorage,
  type ShopVoucher,
} from '@/utils/voucherSync';

interface ShopVoucherPickerProps {
  lang: Language;
  subtotal: number;
  appliedCouponCode?: string | null;
  discountAmount: number;
  currentUser: UserAccount | null;
  errorTextColor: string;
  /** Phạm vi áp dụng: 'shop' (Cửa hàng) hoặc 'service' (Đặt lịch Online & Quầy LT) */
  scope?: 'shop' | 'service';
  /** SĐT khách hàng dùng đối chiếu mã PA2 đích danh (hỗ trợ cả khách vãng lai ở Quầy LT) */
  customerPhone?: string | null;
  /** True khi Lễ tân áp hộ mã cho khách tại POS Quầy */
  onBehalfOfCustomer?: boolean;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
}

/**
 * Bộ chọn & nhập mã Voucher dùng chung (SSOT) đọc trực tiếp từ kho Voucher của Quản lý.
 * Hỗ trợ đủ 3 phạm vi (`shop` | `service` | `all`) và ghim nổi bật Voucher đền bù PA2 15%
 * cho đúng khách hàng đích danh theo SĐT 10 số.
 * Không dùng thẻ <form> để an toàn khi nhúng bên trong form Thanh toán / Đặt lịch.
 */
export const ShopVoucherPicker = ({
  lang,
  subtotal,
  appliedCouponCode,
  discountAmount,
  currentUser,
  errorTextColor,
  scope = 'shop',
  customerPhone = null,
  onBehalfOfCustomer = false,
  onApplyCoupon,
  onRemoveCoupon,
}: ShopVoucherPickerProps) => {
  const isVi = lang === 'vi';
  const [vouchers, setVouchers] = useState<ShopVoucher[]>([]);
  const [codeInput, setCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListOpen, setIsListOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const syncVouchers = () => {
      if (cancelled) return;
      setVouchers(readVouchersFromStorage());
    };
    queueMicrotask(syncVouchers);
    window.addEventListener(VOUCHERS_SYNC_EVENT, syncVouchers);
    window.addEventListener('storage', syncVouchers);
    return () => {
      cancelled = true;
      window.removeEventListener(VOUCHERS_SYNC_EVENT, syncVouchers);
      window.removeEventListener('storage', syncVouchers);
    };
  }, []);

  const rankedVouchers = useMemo(() => {
    const activeCompatible = vouchers.filter(
      (v) =>
        getEffectiveVoucherStatus(v) === 'active' &&
        isVoucherScopeCompatible(v.applicableScope, scope) &&
        isVoucherAllowedForCustomer(v, { currentUser, customerPhone })
    );
    return activeCompatible
      .map((v) => {
        const alreadyUsed = hasCustomerUsedVoucher(v.code, currentUser, customerPhone);
        const shortfall = Math.max(0, v.minOrderValue - subtotal);
        const eligible = !alreadyUsed && shortfall === 0;
        const previewDiscount = computeVoucherDiscountAmount(v, subtotal);
        return { voucher: v, alreadyUsed, shortfall, eligible, previewDiscount };
      })
      .sort((a, b) => {
        if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
        // Ưu tiên ghim Voucher đền bù PA2 15% đích danh của khách lên đầu
        if (Boolean(a.voucher.isEmergencyComp) !== Boolean(b.voucher.isEmergencyComp)) {
          return a.voucher.isEmergencyComp ? -1 : 1;
        }
        if (a.eligible && b.eligible) return b.previewDiscount - a.previewDiscount;
        if (a.alreadyUsed !== b.alreadyUsed) return a.alreadyUsed ? 1 : -1;
        return a.shortfall - b.shortfall;
      });
  }, [currentUser, customerPhone, scope, subtotal, vouchers]);

  const eligibleCount = rankedVouchers.filter((item) => item.eligible).length;
  const personalCompCount = rankedVouchers.filter(
    (item) => item.eligible && item.voucher.isEmergencyComp
  ).length;

  const tryApplyCode = (rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase();
    setErrorMsg(null);
    if (!normalized) {
      setErrorMsg(
        isVi ? 'Vui lòng nhập mã giảm giá.' : 'Please enter a voucher code.'
      );
      return;
    }
    const check = validateCouponCode(normalized, subtotal, lang, {
      currentUser,
      customerPhone,
      onBehalfOfCustomer,
      scope,
    });
    if (!check.valid) {
      setErrorMsg(
        check.errorMessage ||
          (isVi ? 'Mã giảm giá không hợp lệ.' : 'Invalid voucher code.')
      );
      return;
    }
    onApplyCoupon(normalized);
    setCodeInput('');
    setIsListOpen(false);
  };

  return (
    <div
      data-testid={
        scope === 'service' ? 'booking-voucher-picker' : 'checkout-voucher-picker'
      }
      className="space-y-2.5 pt-3 border-t"
      style={{ borderColor: 'var(--border)' }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5"
          style={{ color: 'var(--primary)' }}
        >
          <TicketPercent className="w-4 h-4 shrink-0" />
          <span>{isVi ? 'Mã giảm giá / Voucher' : 'Voucher / Promo code'}</span>
          {personalCompCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 normal-case tracking-normal inline-flex items-center gap-0.5">
              <Sparkles className="w-3 h-3" />
              {isVi ? 'Có mã đền bù 15%' : '15% comp available'}
            </span>
          )}
        </span>

        {rankedVouchers.length > 0 && (
          <button
            type="button"
            data-testid="checkout-toggle-voucher-list-btn"
            onClick={() => setIsListOpen((prev) => !prev)}
            className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity"
            style={{ color: 'var(--primary)' }}
          >
            <span>
              {isVi
                ? eligibleCount > 0
                  ? `Chọn mã (${eligibleCount} khả dụng)`
                  : `Xem mã (${rankedVouchers.length})`
                : eligibleCount > 0
                ? `Pick (${eligibleCount} available)`
                : `View (${rankedVouchers.length})`}
            </span>
            {isListOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Ô nhập mã thủ công */}
      <div className="flex items-stretch gap-2">
        <div
          className="flex-1 min-w-0 h-11 flex items-center gap-2.5 px-3.5 rounded-2xl border transition-all focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[#FF7F6B]/25"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: errorMsg ? errorTextColor : 'var(--border)',
          }}
        >
          <Tag
            className="w-4 h-4 shrink-0"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            data-testid="checkout-voucher-input"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                tryApplyCode(codeInput);
              }
            }}
            placeholder={
              scope === 'service'
                ? isVi
                  ? 'Nhập mã (VD: SPA_CARE15, ANIMORA15-...)'
                  : 'Enter code (e.g. SPA_CARE15)'
                : isVi
                ? 'Nhập mã (VD: ANIMORA10)'
                : 'Enter code (e.g. ANIMORA10)'
            }
            className="w-full min-w-0 bg-transparent border-0 p-0 text-xs sm:text-[13px] font-bold uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal placeholder:font-semibold focus:outline-none"
            style={{ color: 'var(--text)' }}
          />
          {codeInput.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCodeInput('');
                setErrorMsg(null);
              }}
              aria-label={isVi ? 'Xóa mã đang nhập' : 'Clear code'}
              className="w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 hover:bg-[var(--surface-2)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          data-testid="checkout-voucher-apply-btn"
          onClick={() => tryApplyCode(codeInput)}
          className="h-11 px-4 rounded-2xl border-[1.5px] text-xs sm:text-[13px] font-extrabold shrink-0 transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
          style={{
            borderColor: 'var(--primary)',
            color: 'var(--primary)',
            backgroundColor: 'var(--surface)',
          }}
        >
          {isVi ? 'Áp dụng' : 'Apply'}
        </button>
      </div>

      {errorMsg && (
        <p
          role="alert"
          data-testid="checkout-voucher-error"
          className="text-xs font-bold flex items-center gap-1.5"
          style={{ color: errorTextColor }}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}

      {/* Thẻ mã đang áp dụng */}
      {appliedCouponCode && (
        <div
          data-testid="checkout-applied-coupon"
          className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--primary)',
            color: 'var(--primary)',
          }}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {appliedCouponCode} (-{formatVnd(discountAmount)})
            </span>
          </span>
          <button
            type="button"
            data-testid="checkout-remove-coupon-btn"
            onClick={() => {
              setErrorMsg(null);
              onRemoveCoupon();
            }}
            className="inline-flex items-center gap-0.5 underline font-extrabold shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>{isVi ? 'Gỡ' : 'Remove'}</span>
          </button>
        </div>
      )}

      {/* Danh sách voucher khả dụng từ kho Quản lý */}
      {isListOpen && rankedVouchers.length > 0 && (
        <div
          data-testid="checkout-voucher-list"
          className="space-y-2 max-h-[220px] overflow-y-auto pr-1 pt-0.5"
        >
          {rankedVouchers.map(
            ({ voucher, alreadyUsed, shortfall, eligible, previewDiscount }) => {
              const isSelected =
                Boolean(appliedCouponCode) &&
                appliedCouponCode?.toUpperCase() === voucher.code.toUpperCase();
              const benefitText =
                voucher.discountType === 'percent'
                  ? isVi
                    ? `Giảm ${voucher.discountValue}%${
                        voucher.maxDiscount
                          ? ` (tối đa ${formatVnd(voucher.maxDiscount)})`
                          : ''
                      }`
                    : `${voucher.discountValue}% off${
                        voucher.maxDiscount
                          ? ` (max ${formatVnd(voucher.maxDiscount)})`
                          : ''
                      }`
                  : isVi
                  ? `Giảm ${formatVnd(voucher.discountValue)}`
                  : `${formatVnd(voucher.discountValue)} off`;

              return (
                <div
                  key={voucher.id}
                  data-testid={`checkout-voucher-option-${voucher.code}`}
                  className="p-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition-all"
                  style={{
                    backgroundColor: isSelected ? 'var(--surface-2)' : 'var(--bg)',
                    borderColor: isSelected
                      ? 'var(--primary)'
                      : voucher.isEmergencyComp
                      ? '#F59E0B'
                      : 'var(--border)',
                    opacity: eligible || isSelected ? 1 : 0.65,
                  }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="px-2 py-0.5 rounded-md text-[11px] font-extrabold tracking-wide"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--primary) 12%, var(--surface))',
                          color: 'var(--primary)',
                        }}
                      >
                        {voucher.code}
                      </span>
                      {voucher.isEmergencyComp && (
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          {isVi ? 'Đền bù PA2' : 'PA2 Comp'}
                        </span>
                      )}
                      <span
                        className="text-xs font-bold"
                        style={{ color: 'var(--text)' }}
                      >
                        {benefitText}
                      </span>
                    </div>
                    <p
                      className="text-[11px] truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {voucher.minOrderValue > 0
                        ? isVi
                          ? `Đơn từ ${formatVnd(voucher.minOrderValue)} · HSD ${voucher.endDate}`
                          : `Min ${formatVnd(voucher.minOrderValue)} · Exp ${voucher.endDate}`
                        : isVi
                        ? `${
                            scope === 'service'
                              ? 'Mọi lịch dịch vụ'
                              : 'Mọi đơn Shop'
                          } · HSD ${voucher.endDate}`
                        : `${
                            scope === 'service'
                              ? 'All services'
                              : 'All Shop orders'
                          } · Exp ${voucher.endDate}`}
                    </p>
                  </div>

                  {isSelected ? (
                    <button
                      type="button"
                      onClick={() => onRemoveCoupon()}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border shrink-0 cursor-pointer"
                      style={{
                        borderColor: 'var(--primary)',
                        color: 'var(--primary)',
                        backgroundColor: 'var(--surface)',
                      }}
                    >
                      {isVi ? 'Đang dùng' : 'Applied'}
                    </button>
                  ) : eligible ? (
                    <button
                      type="button"
                      onClick={() => tryApplyCode(voucher.code)}
                      className="btn-primary px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      {isVi
                        ? `Chọn (-${formatVnd(previewDiscount)})`
                        : `Use (-${formatVnd(previewDiscount)})`}
                    </button>
                  ) : (
                    <span
                      className="text-[10.5px] font-bold text-right shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {alreadyUsed
                        ? isVi
                          ? 'Đã dùng'
                          : 'Used'
                        : isVi
                        ? `Thêm ${formatVnd(shortfall)}`
                        : `Add ${formatVnd(shortfall)}`}
                    </span>
                  )}
                </div>
              );
            }
          )}
        </div>
      )}
    </div>
  );
};
