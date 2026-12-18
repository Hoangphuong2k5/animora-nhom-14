import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CreditCard,
  MessageSquarePlus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { Language, UserAccount } from '@/types';
import { calculateCartSummary, formatVnd } from '@/policies/cartLogic';
import { STANDARD_SHIPPING_FEE } from '@/constants/cart.constant';
import { Textarea } from '@/components/ui/textarea';
import { ShopVoucherPicker } from '../shared/ShopVoucherPicker';

interface CartOrderSummarySidebarProps {
  lang: Language;
  darkMode?: boolean;
  summary: ReturnType<typeof calculateCartSummary>;
  selectedItemCount?: number;
  productSavings?: number;
  currentUser: UserAccount | null;
  isCheckoutValid: boolean;
  orderNote: string;
  errorTextColor: string;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
  onChangeOrderNote: (note: string) => void;
  onProceedToCheckout?: () => void;
  onNavigateUrl: (path: string) => void;
}

export const CartOrderSummarySidebar = ({
  lang,
  darkMode = false,
  summary,
  selectedItemCount,
  productSavings = 0,
  currentUser,
  isCheckoutValid,
  orderNote,
  errorTextColor,
  onApplyCoupon,
  onRemoveCoupon,
  onChangeOrderNote,
  onProceedToCheckout,
  onNavigateUrl,
}: CartOrderSummarySidebarProps) => {
  const [noteExpanded, setNoteExpanded] = useState(
    () => orderNote.trim().length > 0
  );
  const isNoteOpen = noteExpanded || orderNote.trim().length > 0;

  const effectiveSelectedCount = selectedItemCount ?? summary.totalQuantity;
  const canCheckout = isCheckoutValid && effectiveSelectedCount > 0;
  const totalSavings = productSavings + summary.discountAmount;

  const successTextColor = darkMode ? '#6EE7B7' : '#047857';
  const successBgColor = darkMode
    ? 'rgba(16, 185, 129, 0.16)'
    : 'rgba(16, 185, 129, 0.1)';

  return (
    <aside
      aria-label={lang === 'vi' ? 'Tóm tắt đơn hàng' : 'Order summary'}
      className="w-full lg:w-[38%] lg:sticky lg:top-[calc(var(--nav-h)+24px)]"
    >
      <div
        data-testid="cart-summary-card"
        className="rounded-[24px] border overflow-hidden"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        {/* Signature Top Accent Bar */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full"
          style={{
            background:
              'linear-gradient(90deg, var(--primary) 0%, var(--coral) 100%)',
          }}
        />

        <div className="p-5 sm:p-6 space-y-5">
          {/* Header with Selected Count Pill */}
          <div className="flex items-center justify-between gap-2">
            <h2
              className="font-heading text-xl font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {lang === 'vi' ? 'Tóm tắt đơn hàng' : 'Order summary'}
            </h2>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-extrabold border shrink-0"
              style={{
                backgroundColor:
                  'color-mix(in srgb, var(--primary) 10%, var(--surface))',
                borderColor:
                  'color-mix(in srgb, var(--primary) 22%, var(--border))',
                color: 'var(--primary)',
              }}
            >
              {lang === 'vi'
                ? `${summary.totalQuantity} sản phẩm`
                : `${summary.totalQuantity} ${summary.totalQuantity === 1 ? 'item' : 'items'}`}
            </span>
          </div>

          {/* Live 1-Click SSOT Voucher Picker */}
          <ShopVoucherPicker
            lang={lang}
            subtotal={summary.subtotal}
            appliedCouponCode={summary.appliedCouponCode}
            discountAmount={summary.discountAmount}
            currentUser={currentUser}
            errorTextColor={errorTextColor}
            onApplyCoupon={onApplyCoupon}
            onRemoveCoupon={onRemoveCoupon}
          />

          {/* Price Breakdown */}
          <div
            className="space-y-2.5 pt-4 border-t text-sm"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                {lang === 'vi' ? 'Tạm tính' : 'Subtotal'}
              </span>
              <span
                data-testid="cart-summary-subtotal"
                className="font-bold tabular-nums"
                style={{ color: 'var(--text)' }}
              >
                {formatVnd(summary.subtotal)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                {lang === 'vi' ? 'Phí vận chuyển' : 'Shipping'}
              </span>
              <span
                data-testid="cart-summary-shipping"
                className="font-bold tabular-nums"
                style={{
                  color:
                    summary.shippingFee === 0 && effectiveSelectedCount > 0
                      ? successTextColor
                      : 'var(--text)',
                }}
              >
                {summary.shippingFee === 0 ? (
                  effectiveSelectedCount > 0 ? (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-extrabold"
                      style={{
                        backgroundColor: successBgColor,
                        color: successTextColor,
                      }}
                    >
                      {lang === 'vi' ? 'Miễn phí' : 'Free'}
                    </span>
                  ) : (
                    '0đ'
                  )
                ) : (
                  formatVnd(STANDARD_SHIPPING_FEE)
                )}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                {lang === 'vi' ? 'Giảm giá Voucher' : 'Voucher discount'}
              </span>
              <span
                data-testid="cart-summary-discount"
                className="font-bold tabular-nums"
                style={{
                  color:
                    summary.discountAmount > 0
                      ? 'var(--coral)'
                      : 'var(--text-muted)',
                }}
              >
                {summary.discountAmount > 0
                  ? `-${formatVnd(summary.discountAmount)}`
                  : '0đ'}
              </span>
            </div>

            {/* Grand Total */}
            <div
              className="pt-3.5 mt-1 border-t border-dashed flex items-baseline justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <span
                  className="text-base font-extrabold block"
                  style={{ color: 'var(--text)' }}
                >
                  {lang === 'vi' ? 'Tổng thanh toán' : 'Total'}
                </span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {lang === 'vi' ? 'Đã bao gồm VAT' : 'VAT included'}
                </span>
              </div>
              <span
                data-testid="cart-summary-total"
                className="font-heading text-2xl sm:text-[28px] font-extrabold tabular-nums leading-none"
                style={{ color: 'var(--primary)' }}
              >
                {formatVnd(summary.total)}
              </span>
            </div>

            {totalSavings > 0 && (
              <div
                className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold"
                style={{
                  backgroundColor: successBgColor,
                  color: successTextColor,
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'vi' ? 'Bạn tiết kiệm được' : 'You save'}
                  </span>
                </span>
                <span className="font-extrabold tabular-nums">
                  {formatVnd(totalSavings)}
                </span>
              </div>
            )}
          </div>

          {/* Collapsible Optional Order Note */}
          <div
            className="pt-3 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              data-testid="cart-order-note-toggle"
              aria-expanded={isNoteOpen}
              onClick={() => setNoteExpanded((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 py-1 text-xs font-bold transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <span className="inline-flex items-center gap-1.5">
                <MessageSquarePlus
                  className="w-3.5 h-3.5"
                  style={{ color: 'var(--primary)' }}
                />
                <span>
                  {lang === 'vi'
                    ? 'Thêm ghi chú giao hàng'
                    : 'Add delivery note'}
                </span>
              </span>
              {isNoteOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {isNoteOpen && (
              <div className="pt-2">
                <Textarea
                  id="cart-order-note"
                  data-testid="cart-order-note"
                  rows={2}
                  value={orderNote}
                  onChange={(e) => onChangeOrderNote(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Ví dụ: Giao giờ hành chính, gọi trước khi giao...'
                      : 'E.g., Deliver during business hours, call before arrival...'
                  }
                  className="w-full rounded-xl border p-2.5 text-xs sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7F6B]"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                />
              </div>
            )}
          </div>

          {/* Primary CTA */}
          <div className="space-y-2.5">
            {effectiveSelectedCount === 0 && (
              <p
                data-testid="cart-no-selection-hint"
                className="text-xs font-semibold text-center px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                {lang === 'vi'
                  ? 'Hãy tích chọn ít nhất 1 sản phẩm để tiến hành thanh toán.'
                  : 'Pick at least 1 item to proceed to checkout.'}
              </p>
            )}

            {canCheckout ? (
              <button
                type="button"
                data-testid="cart-proceed-checkout-btn"
                onClick={() => {
                  if (onProceedToCheckout) {
                    onProceedToCheckout();
                  } else {
                    onNavigateUrl('/thanh-toan');
                  }
                }}
                className="btn-primary w-full h-[52px] rounded-full text-[15px] font-extrabold flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
              >
                <span>
                  {lang === 'vi'
                    ? `Tiến hành thanh toán (${summary.totalQuantity})`
                    : `Proceed to checkout (${summary.totalQuantity})`}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled
                data-testid="cart-proceed-checkout-btn"
                aria-disabled="true"
                className="btn-primary w-full h-[52px] rounded-full text-[15px] font-extrabold flex items-center justify-center gap-2 opacity-50 cursor-not-allowed"
              >
                <span>
                  {lang === 'vi'
                    ? `Tiến hành thanh toán (${summary.totalQuantity})`
                    : `Proceed to checkout (${summary.totalQuantity})`}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            <button
              type="button"
              data-testid="cart-continue-shopping-link"
              onClick={() => onNavigateUrl('/cua-hang')}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold rounded-full transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
              style={{ color: 'var(--primary)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {lang === 'vi' ? 'Tiếp tục mua sắm' : 'Continue shopping'}
              </span>
            </button>
          </div>

          {/* 2x2 Refined Trust Chips */}
          <div
            className="pt-4 border-t grid grid-cols-2 gap-2"
            style={{ borderColor: 'var(--border)' }}
          >
            {[
              {
                icon: Truck,
                label: lang === 'vi' ? 'Giao nhanh 2h' : '2h fast delivery',
              },
              {
                icon: RefreshCw,
                label: lang === 'vi' ? 'Đổi trả 7 ngày' : '7-day returns',
              },
              {
                icon: ShieldCheck,
                label: lang === 'vi' ? '100% chính hãng' : '100% authentic',
              },
              {
                icon: CreditCard,
                label: lang === 'vi' ? 'COD / Chuyển khoản' : 'COD / Bank pay',
              },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl border text-[11px] font-bold"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: 'var(--primary)' }}
                />
                <span className="truncate">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
