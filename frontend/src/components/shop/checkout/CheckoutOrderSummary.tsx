import React from 'react';
import { ArrowLeft, Loader2, Minus, Plus, ShieldCheck, Store, Tag, Truck, Zap } from 'lucide-react';
import { CartItem, Language, Product, UserAccount } from '@/types';
import {
  calculateCartSummary,
  formatVnd,
  getCartItemKey,
  resolveProductSpecDetails,
} from '@/policies/cartLogic';
import { STANDARD_SHIPPING_FEE } from '@/constants/cart.constant';
import { handleSpaLinkClick } from '@/utils/spaNavigation';
import { ShopVoucherPicker } from '../shared/ShopVoucherPicker';
import { ShopTrustBadges } from '../shared/ShopTrustBadges';
import type { OrderFulfillmentMethod } from './FulfillmentMethodSelector';

interface CheckoutOrderSummaryProps {
  lang: Language;
  cart: CartItem[];
  isBuyNowMode?: boolean;
  fulfillmentMethod?: OrderFulfillmentMethod;
  paymentMethod?: 'cod' | 'bank';
  products: Product[];
  currentUser?: UserAccount | null;
  summary: ReturnType<typeof calculateCartSummary>;
  isSubmitting?: boolean;
  errorTextColor?: string;
  onUpdateItemQuantity?: (itemKey: string, delta: number) => void;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  onNavigateUrl: (path: string) => void;
}

export const CheckoutOrderSummary = ({
  lang,
  cart,
  isBuyNowMode = false,
  fulfillmentMethod = 'delivery',
  paymentMethod = 'cod',
  products,
  currentUser = null,
  summary,
  isSubmitting = false,
  errorTextColor = '#B42318',
  onUpdateItemQuantity,
  onApplyCoupon,
  onRemoveCoupon,
  onNavigateUrl,
}: CheckoutOrderSummaryProps) => {
  const buyNowProductSlug = isBuyNowMode ? cart[0]?.product?.slug : undefined;
  const backPath = isBuyNowMode
    ? buyNowProductSlug
      ? `/cua-hang/${encodeURIComponent(buyNowProductSlug)}`
      : '/cua-hang'
    : '/gio-hang';

  return (
    <aside className="w-full lg:w-[38%] lg:sticky lg:top-[calc(var(--nav-h)+24px)]">
      <div
        data-testid="checkout-summary-card"
        className="rounded-[24px] border overflow-hidden"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        {/* Order Receipt Header Strip */}
        <div
          className="px-5 sm:px-6 py-4 border-b space-y-2"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span
                className="block text-[10.5px] font-extrabold uppercase tracking-[0.12em]"
                style={{ color: 'var(--text-muted)' }}
              >
                {lang === 'vi'
                  ? `HÓA ĐƠN MUA SẮM · ${summary.totalQuantity} SẢN PHẨM`
                  : `ORDER RECEIPT · ${summary.totalQuantity} ${summary.totalQuantity === 1 ? 'ITEM' : 'ITEMS'}`}
              </span>
              <h2
                className="font-heading text-lg sm:text-xl font-extrabold leading-tight"
                style={{ color: 'var(--primary)' }}
              >
                {lang === 'vi' ? 'Đơn hàng của bạn' : 'Your order'}
              </h2>
            </div>
            {isBuyNowMode ? (
              <span
                data-testid="checkout-buy-now-badge"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shrink-0"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--primary)',
                }}
              >
                <Zap className="w-3 h-3" style={{ color: 'var(--coral)' }} />
                <span>{lang === 'vi' ? 'Mua ngay' : 'Buy now'}</span>
              </span>
            ) : (
              <a
                href="/gio-hang"
                onClick={(e) => handleSpaLinkClick(e, '/gio-hang', onNavigateUrl)}
                className="text-xs font-extrabold underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-sm shrink-0"
                style={{ color: 'var(--primary)' }}
              >
                {lang === 'vi' ? 'Sửa giỏ hàng' : 'Edit cart'}
              </a>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--text)' }}>
            {fulfillmentMethod === 'pickup' ? (
              <>
                <Store className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
                <span>
                  {lang === 'vi' ? 'Nhận tại quầy Animora · 0đ ship' : 'Clinic counter pickup · Free'}
                </span>
              </>
            ) : (
              <>
                <Truck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
                <span>
                  {lang === 'vi' ? 'Giao hàng tận nơi' : 'Home delivery'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">

        {/* Compact Item List */}
        <div
          className="space-y-3 max-h-[280px] overflow-y-auto pr-1 divide-y"
          style={{ borderColor: 'var(--border)' }}
        >
          {cart.map((item) => {
            const catalogProd =
              products.find((p) => p.id === item.productId) || item.product;
            const resolved = resolveProductSpecDetails(
              catalogProd,
              item.selectedSpec,
              lang
            );
            const displayName =
              lang === 'en' && item.product.nameEn
                ? item.product.nameEn
                : item.product.name;
            const unitPrice = item.unitPriceAtAdd ?? item.product.price;
            const itemKey = getCartItemKey(item.productId, item.selectedSpec);
            const maxStock = resolved.stock > 0 ? resolved.stock : 25;

            return (
              <div
                key={itemKey}
                className="pt-3 first:pt-0 flex items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-12 h-12 rounded-xl border p-1 shrink-0 flex items-center justify-center"
                    style={{
                      backgroundColor: '#FFFFFF',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <img
                      loading="lazy"
                      decoding="async"
                      src={item.product.image}
                      alt={displayName}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p
                      className="font-bold line-clamp-1"
                      style={{ color: 'var(--text)' }}
                    >
                      {displayName}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p
                        className="text-xs font-medium"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {onUpdateItemQuantity
                          ? resolved.displaySpec
                          : `${resolved.displaySpec} × ${item.quantity}`}
                      </p>
                      {onUpdateItemQuantity && (
                        <div
                          className="inline-flex items-center rounded-full border"
                          style={{
                            borderColor: 'var(--border)',
                            backgroundColor: 'var(--surface-2)',
                          }}
                        >
                          <button
                            type="button"
                            data-testid={`checkout-qty-dec-${item.productId}`}
                            aria-label={lang === 'vi' ? 'Giảm số lượng' : 'Decrease quantity'}
                            disabled={item.quantity <= 1}
                            onClick={() => onUpdateItemQuantity(itemKey, -1)}
                            className="w-6 h-6 flex items-center justify-center rounded-l-full disabled:opacity-40 cursor-pointer"
                            style={{ color: 'var(--primary)' }}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span
                            data-testid={`checkout-qty-value-${item.productId}`}
                            className="min-w-[22px] text-center text-xs font-extrabold tabular-nums"
                            style={{ color: 'var(--text)' }}
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            data-testid={`checkout-qty-inc-${item.productId}`}
                            aria-label={lang === 'vi' ? 'Tăng số lượng' : 'Increase quantity'}
                            disabled={item.quantity >= maxStock}
                            onClick={() => onUpdateItemQuantity(itemKey, 1)}
                            className="w-6 h-6 flex items-center justify-center rounded-r-full disabled:opacity-40 cursor-pointer"
                            style={{ color: 'var(--primary)' }}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <span
                  className="font-extrabold shrink-0"
                  style={{ color: 'var(--primary)' }}
                >
                  {formatVnd(unitPrice * item.quantity)}
                </span>
              </div>
            );
          })}
        </div>

        {onApplyCoupon && onRemoveCoupon ? (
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
        ) : (
          summary.appliedCouponCode && (
            <div
              data-testid="checkout-applied-coupon"
              className="px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs font-bold"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--primary)',
              }}
            >
              <span className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                <span>
                  {lang === 'vi'
                    ? `Mã giảm giá: ${summary.appliedCouponCode}`
                    : `Coupon: ${summary.appliedCouponCode}`}
                </span>
              </span>
              <span>-{formatVnd(summary.discountAmount)}</span>
            </div>
          )
        )}

        {/* Totals */}
        <div
          className="space-y-2.5 pt-3 border-t text-sm"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-muted)' }}>
              {lang === 'vi' ? 'Tạm tính' : 'Subtotal'}
            </span>
            <span
              data-testid="checkout-subtotal"
              className="font-bold"
              style={{ color: 'var(--text)' }}
            >
              {formatVnd(summary.subtotal)}
            </span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-muted)' }}>
              {lang === 'vi' ? 'Phí vận chuyển' : 'Shipping fee'}
            </span>
            <span
              data-testid="checkout-shipping"
              className="font-bold"
              style={{ color: 'var(--text)' }}
            >
              {summary.shippingFee === 0
                ? lang === 'vi'
                  ? 'Miễn phí (0đ)'
                  : 'Free (0đ)'
                : formatVnd(STANDARD_SHIPPING_FEE)}
            </span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-muted)' }}>
              {lang === 'vi' ? 'Giảm giá' : 'Discount'}
            </span>
            <span
              data-testid="checkout-discount"
              className="font-bold"
              style={{
                color:
                  summary.discountAmount > 0 ? 'var(--primary)' : 'var(--text)',
              }}
            >
              {summary.discountAmount > 0
                ? `-${formatVnd(summary.discountAmount)}`
                : '0đ'}
            </span>
          </div>
          <div
            className="pt-3 border-t flex items-baseline justify-between"
            style={{ borderColor: 'var(--border)' }}
          >
            <span
              className="text-base font-extrabold"
              style={{ color: 'var(--text)' }}
            >
              {lang === 'vi' ? 'Tổng thanh toán' : 'Total'}
            </span>
            <span
              data-testid="checkout-total"
              className="font-heading text-2xl sm:text-3xl font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {formatVnd(summary.total)}
            </span>
          </div>
        </div>

        <button
          type="submit"
          data-testid="checkout-submit-order-btn"
          disabled={isSubmitting}
          className="btn-primary w-full h-[52px] rounded-full text-base font-extrabold flex items-center justify-center gap-2 shadow-lg disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ShieldCheck className="w-5 h-5" />
          )}
          <span className="tabular-nums">
            {isSubmitting
              ? paymentMethod === 'bank'
                ? lang === 'vi'
                  ? 'Đang chuyển sang trang PayOS...'
                  : 'Redirecting to PayOS...'
                : lang === 'vi'
                  ? 'Đang xử lý đơn hàng...'
                  : 'Placing order...'
              : paymentMethod === 'bank'
                ? lang === 'vi'
                  ? `Thanh toán qua PayOS · ${formatVnd(summary.total)}`
                  : `Pay via PayOS · ${formatVnd(summary.total)}`
                : lang === 'vi'
                  ? `Đặt hàng ngay · ${formatVnd(summary.total)}`
                  : `Place order · ${formatVnd(summary.total)}`}
          </span>
        </button>

        <div className="text-center">
          <a
            href={backPath}
            data-testid="checkout-back-to-cart-link"
            onClick={(e) => handleSpaLinkClick(e, backPath, onNavigateUrl)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 text-sm font-bold hover:underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-full cursor-pointer"
            style={{ color: 'var(--primary)' }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>
              {isBuyNowMode
                ? buyNowProductSlug
                  ? lang === 'vi'
                    ? 'Quay lại sản phẩm'
                    : 'Back to product'
                  : lang === 'vi'
                    ? 'Quay lại cửa hàng'
                    : 'Back to shop'
                : lang === 'vi'
                  ? 'Quay lại giỏ hàng'
                  : 'Back to cart'}
            </span>
          </a>
        </div>

        <ShopTrustBadges
          lang={lang}
          fourthLabel={{ vi: 'Thanh toán bảo mật', en: 'Secure payment' }}
        />
        </div>
      </div>
    </aside>
  );
};

