'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { formatVnd } from '@/policies/cartLogic';
import {
  VOUCHERS_SYNC_EVENT,
  canUseVoucherRole,
  computeVoucherDiscountAmount,
  type ShopVoucher,
  type VoucherScope,
} from '@/sync/voucherSync';
import {
  fetchAvailableVouchersApi,
  validateVoucherApi,
  type AvailableVoucherDTO,
} from '@/services/animora/orderApi';
import { resolveAutoApplyVoucherDecision } from './voucherAutoApply';

function mapAvailableVoucherDtoToShopVoucher(dto: AvailableVoucherDTO): ShopVoucher {
  const rawScope = String(dto.applicableScope || dto.scope || 'shop').trim().toLowerCase();
  const applicableScope: VoucherScope =
    rawScope === 'service' || rawScope === 'all' ? rawScope : 'shop';
  const rawType = String(dto.discountType || dto.discount_type || '').toUpperCase();
  const discountType: 'percent' | 'fixed' = rawType.includes('FIXED') ? 'fixed' : 'percent';
  const maxDiscountRaw = dto.maxDiscount ?? dto.max_discount_amount;
  return {
    id: String(dto.id ?? dto.voucher_id ?? dto.code),
    code: String(dto.code || '').trim().toUpperCase(),
    discountType,
    discountValue: Number(dto.discountValue ?? dto.discount_value ?? 0),
    minOrderValue: Number(dto.minOrderValue ?? dto.min_order_amount ?? 0),
    maxDiscount:
      maxDiscountRaw !== null && maxDiscountRaw !== undefined
        ? Number(maxDiscountRaw)
        : undefined,
    applicableTo: dto.name || '',
    applicableScope,
    startDate: dto.startAt ? String(dto.startAt).slice(0, 10) : '',
    endDate: dto.endAt ? String(dto.endAt).slice(0, 10) : '',
    usedCount: Number(dto.usedCount ?? 0),
    maxUsage: dto.usageLimit != null ? Number(dto.usageLimit) : 999999,
    status: dto.isActive === false ? 'paused' : 'active',
    isEmergencyComp: Boolean(dto.isEmergencyComp ?? dto.is_emergency_comp),
    targetCustomerPhone: dto.targetCustomerPhone || undefined,
    sourceBookingCode: dto.sourceBookingCode || undefined,
  };
}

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
  /** Tự động áp dụng voucher khả dụng tốt nhất khi chưa có mã (mặc định true) */
  autoApplyBest?: boolean;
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
  autoApplyBest = true,
  onApplyCoupon,
  onRemoveCoupon,
}: ShopVoucherPickerProps) => {
  const isVi = lang === 'vi';
  const [vouchers, setVouchers] = useState<ShopVoucher[]>([]);
  const [codeInput, setCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isListOpen, setIsListOpen] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [autoAppliedCode, setAutoAppliedCode] = useState<string | null>(null);
  const userDismissedAutoApplyRef = useRef(false);
  const lastAutoAttemptKeyRef = useRef('');
  const onApplyCouponRef = useRef(onApplyCoupon);
  const onRemoveCouponRef = useRef(onRemoveCoupon);

  useEffect(() => {
    onApplyCouponRef.current = onApplyCoupon;
    onRemoveCouponRef.current = onRemoveCoupon;
  }, [onApplyCoupon, onRemoveCoupon]);

  useEffect(() => {
    userDismissedAutoApplyRef.current = false;
    lastAutoAttemptKeyRef.current = '';
    queueMicrotask(() => setAutoAppliedCode(null));
  }, [currentUser?.id, scope]);

  const canQueryVoucherApi = Boolean(
    onBehalfOfCustomer || (currentUser && canUseVoucherRole(currentUser, false))
  );

  useEffect(() => {
    if (!canQueryVoucherApi) {
      return;
    }
    let cancelled = false;
    const syncVouchers = async () => {
      try {
        const rows = await fetchAvailableVouchersApi({
          scope,
          customerPhone: customerPhone || undefined,
        });
        if (cancelled) return;
        setVouchers(rows.map(mapAvailableVoucherDtoToShopVoucher));
      } catch {
        if (!cancelled) {
          setVouchers([]);
        }
      }
    };
    void syncVouchers();
    const handleSyncEvent = () => {
      void syncVouchers();
    };
    window.addEventListener(VOUCHERS_SYNC_EVENT, handleSyncEvent);
    return () => {
      cancelled = true;
      window.removeEventListener(VOUCHERS_SYNC_EVENT, handleSyncEvent);
    };
  }, [canQueryVoucherApi, customerPhone, scope, currentUser?.id]);

  const rankedVouchers = useMemo(() => {
    if (!canQueryVoucherApi) return [];
    return vouchers
      .map((v) => {
        const alreadyUsed = false;
        const shortfall = Math.max(0, v.minOrderValue - subtotal);
        const eligible = shortfall === 0;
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
        return a.shortfall - b.shortfall;
      });
  }, [canQueryVoucherApi, subtotal, vouchers]);

  const displayedVouchers = useMemo(() => {
    const appliedUpper = appliedCouponCode?.trim().toUpperCase() || '';
    return rankedVouchers.filter(
      (item) =>
        item.eligible ||
        (Boolean(appliedUpper) &&
          item.voucher.code.toUpperCase() === appliedUpper)
    );
  }, [appliedCouponCode, rankedVouchers]);

  const eligibleCount = rankedVouchers.filter((item) => item.eligible).length;
  const personalCompCount = rankedVouchers.filter(
    (item) => item.eligible && item.voucher.isEmergencyComp
  ).length;

  useEffect(() => {
    const decision = resolveAutoApplyVoucherDecision({
      enabled: autoApplyBest,
      canQuery: canQueryVoucherApi,
      subtotal,
      userDismissed: userDismissedAutoApplyRef.current,
      appliedCouponCode,
      autoAppliedCode,
      rankedCandidates: rankedVouchers.map((item) => ({
        code: item.voucher.code,
        eligible: item.eligible,
        previewDiscount: item.previewDiscount,
        isEmergencyComp: item.voucher.isEmergencyComp,
      })),
    });

    if (decision.type === 'noop') {
      if (subtotal <= 0) {
        lastAutoAttemptKeyRef.current = '';
      }
      return;
    }

    if (decision.type === 'clear') {
      lastAutoAttemptKeyRef.current = '';
      queueMicrotask(() => {
        setAutoAppliedCode(null);
        onRemoveCouponRef.current();
      });
      return;
    }

    const attemptKey = `${scope}|${decision.code}|${subtotal}|${customerPhone || ''}`;
    if (lastAutoAttemptKeyRef.current === attemptKey) return;
    lastAutoAttemptKeyRef.current = attemptKey;

    let cancelled = false;
    const applyBest = async () => {
      const candidates = [decision.code, ...decision.fallbackCodes];
      for (const candidateCode of candidates) {
        if (cancelled) return;
        try {
          const res = await validateVoucherApi({
            code: candidateCode,
            subtotal,
            scope,
            customerPhone: customerPhone || null,
          });
          if (cancelled) return;
          const confirmedCode = (res.voucher?.code || candidateCode)
            .trim()
            .toUpperCase();
          setAutoAppliedCode(confirmedCode);
          setErrorMsg(null);
          onApplyCouponRef.current(confirmedCode);
          return;
        } catch {
          // Thử âm thầm mã khả dụng tiếp theo nếu mã top 1 không đạt kiểm tra backend
        }
      }
    };

    void applyBest();
    return () => {
      cancelled = true;
    };
  }, [
    autoApplyBest,
    canQueryVoucherApi,
    subtotal,
    appliedCouponCode,
    autoAppliedCode,
    rankedVouchers,
    scope,
    customerPhone,
  ]);

  const handleRemoveCoupon = () => {
    userDismissedAutoApplyRef.current = true;
    lastAutoAttemptKeyRef.current = '';
    setAutoAppliedCode(null);
    setErrorMsg(null);
    onRemoveCouponRef.current();
  };

  const tryApplyCode = async (rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase();
    setErrorMsg(null);
    if (!normalized) {
      setErrorMsg(
        isVi ? 'Vui lòng nhập mã giảm giá.' : 'Please enter a voucher code.'
      );
      return;
    }
    if (!canQueryVoucherApi) {
      setErrorMsg(
        !currentUser
          ? isVi
            ? 'Vui lòng đăng nhập tài khoản Khách hàng để áp dụng mã giảm giá.'
            : 'Please sign in as a Customer to apply a voucher code.'
          : isVi
            ? 'Chỉ tài khoản Khách hàng mới được phép áp dụng voucher.'
            : 'Only Customer accounts can apply vouchers.'
      );
      return;
    }
    setIsValidating(true);
    try {
      const res = await validateVoucherApi({
        code: normalized,
        subtotal,
        scope,
        customerPhone: customerPhone || null,
      });
      userDismissedAutoApplyRef.current = false;
      setAutoAppliedCode(null);
      onApplyCoupon(res.voucher?.code || normalized);
      setCodeInput('');
      setIsListOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : isVi
            ? 'Mã giảm giá không hợp lệ hoặc không đủ điều kiện.'
            : 'Invalid or ineligible voucher code.'
      );
    } finally {
      setIsValidating(false);
    }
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

        {displayedVouchers.length > 0 && (
          <button
            type="button"
            data-testid="checkout-toggle-voucher-list-btn"
            onClick={() => setIsListOpen((prev) => !prev)}
            className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity"
            style={{ color: 'var(--primary)' }}
          >
            <span>
              {isVi
                ? `Chọn mã (${eligibleCount} khả dụng)`
                : `Pick (${eligibleCount} available)`}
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
          disabled={isValidating}
          onClick={() => void tryApplyCode(codeInput)}
          className="h-11 px-4 rounded-2xl border-[1.5px] text-xs sm:text-[13px] font-extrabold shrink-0 transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer disabled:opacity-60"
          style={{
            borderColor: 'var(--primary)',
            color: 'var(--primary)',
            backgroundColor: 'var(--surface)',
          }}
        >
          {isValidating
            ? isVi
              ? 'Đang kiểm tra...'
              : 'Checking...'
            : isVi
              ? 'Áp dụng'
              : 'Apply'}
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
            {autoAppliedCode &&
              appliedCouponCode.trim().toUpperCase() === autoAppliedCode && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[var(--primary)]/12 text-[var(--primary)] shrink-0">
                  {isVi ? 'Tự động' : 'Auto'}
                </span>
              )}
          </span>
          <button
            type="button"
            data-testid="checkout-remove-coupon-btn"
            onClick={handleRemoveCoupon}
            className="inline-flex items-center gap-0.5 underline font-extrabold shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>{isVi ? 'Gỡ' : 'Remove'}</span>
          </button>
        </div>
      )}

      {/* Danh sách voucher khả dụng từ kho Quản lý */}
      {isListOpen && displayedVouchers.length > 0 && (
        <div
          data-testid="checkout-voucher-list"
          className="space-y-2 max-h-[220px] overflow-y-auto pr-1 pt-0.5"
        >
          {displayedVouchers.map(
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
                      onClick={handleRemoveCoupon}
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
