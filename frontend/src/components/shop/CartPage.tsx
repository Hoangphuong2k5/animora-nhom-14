import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Minus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react';
import { CartItem, Language, PageId, Product, UserAccount } from '@/types';
import { isPublicShopProduct } from '@/data/shopData';
import {
  calculateCartSummary,
  filterSelectedCartItems,
  formatVnd,
  getCartItemKey,
  resolveProductSpecDetails,
  validateCartForCheckout,
} from '@/policies/cartLogic';
import { FREE_SHIPPING_THRESHOLD } from '@/constants/cart.constant';
import { validateVoucherApi } from '@/services/animora/orderApi';
import { canUseVoucherRole } from '@/sync/voucherSync';
import { CartEmptyState } from './cart/CartEmptyState';
import { CartItemRow } from './cart/CartItemRow';
import { SavedForLaterSection } from './cart/SavedForLaterSection';
import { CartRecommendedGrid } from './cart/CartRecommendedGrid';
import { CartOrderSummarySidebar } from './cart/CartOrderSummarySidebar';
import { CartMobileBottomBar } from './cart/CartMobileBottomBar';

interface CartPageProps {
  lang: Language;
  darkMode?: boolean;
  cart: CartItem[];
  selectedCartKeys?: string[];
  savedForLater: CartItem[];
  products: Product[];
  currentUser?: UserAccount | null;
  appliedCoupon: string;
  orderNote: string;
  redirectNotice: string | null;
  onClearRedirectNotice: () => void;
  onToggleSelectItem?: (itemKey: string) => void;
  onToggleSelectAll?: (selectAll: boolean) => void;
  onRemoveSelectedItems?: () => void;
  onProceedToCheckout?: () => void;
  onUpdateQuantity: (itemKey: string, delta: number) => void;
  onSetQuantity: (itemKey: string, newQty: number) => void;
  onChangeSpec: (itemKey: string, newSpecVi: string) => void;
  onRemoveItemWithUndo: (item: CartItem) => void;
  onSaveForLater: (item: CartItem) => void;
  onMoveSavedToCart: (item: CartItem) => void;
  onRemoveSavedItem: (itemKey: string) => void;
  onAcceptPriceChange: (itemKey: string) => void;
  onSimulatePriceChange?: (itemKey: string) => void;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
  onChangeOrderNote: (note: string) => void;
  onAddToCart: (product: Product, quantity?: number, selectedSpec?: string) => void;
  onBuyNow?: (product: Product, quantity?: number, selectedSpec?: string) => void;
  onNavigate: (page: PageId) => void;
  onNavigateUrl: (path: string) => void;
}

export const CartPage = ({
  lang,
  darkMode = false,
  cart,
  selectedCartKeys,
  savedForLater,
  products,
  currentUser = null,
  appliedCoupon,
  orderNote,
  redirectNotice,
  onClearRedirectNotice,
  onToggleSelectItem,
  onToggleSelectAll,
  onRemoveSelectedItems,
  onProceedToCheckout,
  onUpdateQuantity,
  onChangeSpec,
  onRemoveItemWithUndo,
  onSaveForLater,
  onMoveSavedToCart,
  onRemoveSavedItem,
  onAcceptPriceChange,
  onApplyCoupon,
  onRemoveCoupon,
  onChangeOrderNote,
  onAddToCart,
  onBuyNow,
  onNavigateUrl,
}: CartPageProps) => {
  const [liveQuantityAnnouncement, setLiveQuantityAnnouncement] = useState('');
  const [openSpecSelectorKey, setOpenSpecSelectorKey] = useState<string | null>(null);
  const [addedItemIds, setAddedItemIds] = useState<Record<string, boolean>>({});
  const [wishlistedIds, setWishlistedIds] = useState<Record<string, boolean>>({});
  const [liveCouponEval, setLiveCouponEval] = useState<{
    key: string;
    code: string;
    discountAmount: number;
  }>({ key: '', code: '', discountAmount: 0 });

  const allCartKeys = cart.map((item) =>
    getCartItemKey(item.productId, item.selectedSpec)
  );
  const effectiveSelectedKeys = selectedCartKeys ?? allCartKeys;
  const selectedKeySet = new Set(effectiveSelectedKeys);
  const selectedItems = filterSelectedCartItems(cart, effectiveSelectedKeys);
  const allSelected = cart.length > 0 && selectedItems.length === cart.length;
  const isPartiallySelected =
    selectedItems.length > 0 && selectedItems.length < cart.length;
  const totalCartQuantity = cart.reduce((acc, item) => acc + item.quantity, 0);

  const baseSummary = calculateCartSummary(selectedItems, '', products);
  const normalizedAppliedCoupon = (appliedCoupon || '').trim().toUpperCase();
  const couponEvalKey = `${normalizedAppliedCoupon}|${baseSummary.subtotal}|${currentUser?.id || ''}`;

  useEffect(() => {
    if (
      !normalizedAppliedCoupon ||
      selectedItems.length === 0 ||
      baseSummary.subtotal <= 0 ||
      !currentUser ||
      !canUseVoucherRole(currentUser)
    ) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await validateVoucherApi({
          code: normalizedAppliedCoupon,
          subtotal: baseSummary.subtotal,
          scope: 'shop',
        });
        if (cancelled) return;
        setLiveCouponEval({
          key: couponEvalKey,
          code: res.voucher?.code || normalizedAppliedCoupon,
          discountAmount: Number(res.discountAmount || 0),
        });
      } catch {
        if (cancelled) return;
        setLiveCouponEval({ key: couponEvalKey, code: '', discountAmount: 0 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    baseSummary.subtotal,
    couponEvalKey,
    currentUser,
    normalizedAppliedCoupon,
    selectedItems.length,
  ]);

  const effectiveDiscount =
    normalizedAppliedCoupon && liveCouponEval.key === couponEvalKey
      ? liveCouponEval.discountAmount
      : 0;
  const effectiveCouponCode =
    normalizedAppliedCoupon && liveCouponEval.key === couponEvalKey
      ? liveCouponEval.code
      : '';
  const summary = {
    ...baseSummary,
    discountAmount: effectiveDiscount,
    appliedCouponCode: effectiveCouponCode,
    total:
      selectedItems.length === 0
        ? 0
        : Math.max(0, baseSummary.subtotal - effectiveDiscount + baseSummary.shippingFee),
  };

  const productSavings = selectedItems.reduce((acc, item) => {
    const catalogProd =
      products.find((p) => p.id === item.productId) || item.product;
    const resolved = resolveProductSpecDetails(
      catalogProd,
      item.selectedSpec,
      lang
    );
    const unitPrice = item.unitPriceAtAdd ?? item.product.price;
    const oldPrice = resolved.oldPrice;
    if (oldPrice && oldPrice > unitPrice) {
      return acc + (oldPrice - unitPrice) * item.quantity;
    }
    return acc;
  }, 0);

  const allItemsValidation = validateCartForCheckout(cart, products);
  const checkoutValidation = validateCartForCheckout(selectedItems, products);
  const isEmpty = cart.length === 0;

  const errorTextColor = darkMode ? '#FDA29B' : '#B42318';
  const errorBgColor = darkMode
    ? 'rgba(253, 162, 155, 0.14)'
    : 'rgba(180, 35, 24, 0.08)';
  const errorBorderColor = darkMode
    ? 'rgba(253, 162, 155, 0.4)'
    : 'rgba(180, 35, 24, 0.3)';

  const successTextColor = darkMode ? '#6EE7B7' : '#047857';
  const successBgColor = darkMode
    ? 'rgba(16, 185, 129, 0.14)'
    : 'rgba(16, 185, 129, 0.08)';
  const successBorderColor = darkMode
    ? 'rgba(110, 231, 183, 0.35)'
    : 'rgba(16, 185, 129, 0.28)';

  const cartProductIds = new Set(cart.map((c) => c.productId));
  const recommendedProducts = products
    .filter(
      (p) =>
        isPublicShopProduct(p) &&
        !cartProductIds.has(p.id) &&
        (p.stock ?? 20) > 0 &&
        !p.badges?.includes('out_of_stock')
    )
    .slice(0, 4);

  const featuredProducts =
    recommendedProducts.length >= 4
      ? recommendedProducts
      : products
          .filter(
            (p) =>
              isPublicShopProduct(p) &&
              (p.stock ?? 20) > 0 &&
              !p.badges?.includes('out_of_stock')
          )
          .slice(0, 4);

  const handleCardAddToCart = (product: Product) => {
    onAddToCart(product, 1, product.spec);
    setAddedItemIds((prev) => ({ ...prev, [product.id]: true }));
    window.setTimeout(() => {
      setAddedItemIds((prev) => ({ ...prev, [product.id]: false }));
    }, 1500);
  };

  const handleCardBuyNow = (product: Product) => {
    if (onBuyNow) {
      onBuyNow(product, 1, product.spec);
    } else {
      onAddToCart(product, 1, product.spec);
      onNavigateUrl('/thanh-toan');
    }
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistedIds((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const handleOpenProductDetail = (slug: string) => {
    onNavigateUrl(`/cua-hang/${slug}`);
  };

  const freeShipUnlocked =
    selectedItems.length > 0 && summary.remainingForFreeShip === 0;

  const progressSteps = [
    {
      num: 1,
      label: lang === 'vi' ? 'Giỏ hàng' : 'Cart',
      active: true,
    },
    {
      num: 2,
      label: lang === 'vi' ? 'Thanh toán' : 'Checkout',
      active: false,
    },
    {
      num: 3,
      label: lang === 'vi' ? 'Hoàn tất' : 'Done',
      active: false,
    },
  ];

  return (
    <div
      data-testid="cart-page"
      className="pt-[calc(var(--nav-h)+24px)] pb-36 lg:pb-20 min-h-screen relative z-10"
    >
      <div
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
        data-testid="cart-live-region"
      >
        {liveQuantityAnnouncement}
      </div>

      <div className="shared-container space-y-6 sm:space-y-7">
        {/* Compact 2-Column Luxury Header + 3-Step Purchase Stepper */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-1">
          <div className="space-y-2 max-w-2xl">
            <span
              data-testid="cart-page-eyebrow"
              className="inline-flex items-center gap-1.5 uppercase font-bold"
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: 'var(--primary)',
              }}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                {lang === 'vi' ? 'GIỎ HÀNG THÀNH VIÊN' : 'MEMBER SHOPPING CART'}
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <h1
                className="font-heading font-extrabold leading-[1.12] tracking-[-0.02em]"
                style={{
                  fontSize: 'clamp(28px, 3.4vw, 40px)',
                  color: 'var(--primary)',
                }}
              >
                {lang === 'vi' ? 'Giỏ hàng của bạn' : 'Your cart'}
              </h1>
              <span
                data-testid="cart-page-item-count"
                className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold border"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--primary) 10%, var(--surface))',
                  borderColor:
                    'color-mix(in srgb, var(--primary) 24%, var(--border))',
                  color: 'var(--primary)',
                }}
              >
                {totalCartQuantity}{' '}
                {lang === 'vi'
                  ? 'sản phẩm'
                  : totalCartQuantity === 1
                  ? 'item'
                  : 'items'}
              </span>
            </div>
            <p
              data-testid="cart-page-subtitle"
              className="text-sm sm:text-[15px] leading-relaxed font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              {lang === 'vi'
                ? 'Chọn sản phẩm muốn thanh toán, đổi quy cách và áp dụng voucher ngay trong một bước.'
                : 'Pick items for checkout, adjust package sizes, and apply live vouchers in one place.'}
            </p>
          </div>

          {/* 3-Step Purchase Stepper */}
          <nav
            aria-label={lang === 'vi' ? 'Tiến trình mua hàng' : 'Purchase progress'}
            data-testid="cart-progress-stepper"
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3.5 py-2 rounded-full border self-start lg:self-end shrink-0"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            {progressSteps.map((step, idx) => (
              <React.Fragment key={step.num}>
                <div className="inline-flex items-center gap-1.5">
                  <span
                    className="w-6 h-6 rounded-full text-xs font-extrabold inline-flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: step.active
                        ? 'var(--primary)'
                        : 'var(--surface-2)',
                      color: step.active
                        ? 'var(--on-primary)'
                        : 'var(--text-muted)',
                    }}
                  >
                    {step.num}
                  </span>
                  <span
                    className={`text-xs sm:text-[13px] whitespace-nowrap ${
                      step.active ? 'font-extrabold' : 'font-semibold'
                    }`}
                    style={{
                      color: step.active
                        ? 'var(--primary)'
                        : 'var(--text-muted)',
                    }}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < progressSteps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="w-4 sm:w-6 h-[2px] rounded-full shrink-0"
                    style={{ backgroundColor: 'var(--border)' }}
                  />
                )}
              </React.Fragment>
            ))}
          </nav>
        </header>

        {redirectNotice && (
          <div
            role="alert"
            data-testid="cart-redirect-notice"
            className="p-4 rounded-2xl border flex items-center justify-between gap-3"
            style={{
              backgroundColor: errorBgColor,
              borderColor: errorBorderColor,
              color: errorTextColor,
            }}
          >
            <div className="flex items-center gap-2.5 text-sm font-bold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{redirectNotice}</span>
            </div>
            <button
              type="button"
              onClick={onClearRedirectNotice}
              className="min-h-[36px] px-3 py-1 rounded-full text-xs font-extrabold underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
            >
              {lang === 'vi' ? 'Đã hiểu' : 'Dismiss'}
            </button>
          </div>
        )}

        {isEmpty ? (
          <CartEmptyState
            lang={lang}
            darkMode={darkMode}
            savedForLater={savedForLater}
            products={products}
            featuredProducts={featuredProducts}
            addedItemIds={addedItemIds}
            wishlistedIds={wishlistedIds}
            onMoveSavedToCart={onMoveSavedToCart}
            onRemoveSavedItem={onRemoveSavedItem}
            onToggleWishlist={handleToggleWishlist}
            onAddToCartClick={handleCardAddToCart}
            onBuyNowClick={handleCardBuyNow}
            onOpenProductDetail={handleOpenProductDetail}
            onNavigateUrl={onNavigateUrl}
          />
        ) : (
          <div className="flex flex-col lg:flex-row items-start gap-6 xl:gap-7">
            {/* Left Column (62%) */}
            <div className="w-full lg:w-[62%] space-y-5 min-w-0">
              {/* Free-Shipping Milestone Banner */}
              <div
                data-testid="cart-free-shipping-box"
                className="rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 space-y-2.5 transition-colors"
                style={{
                  backgroundColor: freeShipUnlocked
                    ? successBgColor
                    : 'var(--surface)',
                  borderColor: freeShipUnlocked
                    ? successBorderColor
                    : 'var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-2.5 text-xs sm:text-sm font-bold"
                    style={{
                      color: freeShipUnlocked ? successTextColor : 'var(--text)',
                    }}
                  >
                    <span
                      className="w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: freeShipUnlocked
                          ? darkMode
                            ? 'rgba(16, 185, 129, 0.22)'
                            : 'rgba(16, 185, 129, 0.14)'
                          : 'color-mix(in srgb, var(--primary) 10%, var(--surface))',
                        color: freeShipUnlocked
                          ? successTextColor
                          : 'var(--primary)',
                      }}
                    >
                      {freeShipUnlocked ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Truck className="w-4 h-4" />
                      )}
                    </span>
                    <span>
                      {selectedItems.length === 0 ? (
                        lang === 'vi' ? (
                          <>
                            Miễn phí vận chuyển cho đơn từ{' '}
                            <strong style={{ color: 'var(--primary)' }}>
                              {formatVnd(FREE_SHIPPING_THRESHOLD)}
                            </strong>
                          </>
                        ) : (
                          <>
                            Free shipping on orders from{' '}
                            <strong style={{ color: 'var(--primary)' }}>
                              {formatVnd(FREE_SHIPPING_THRESHOLD)}
                            </strong>
                          </>
                        )
                      ) : freeShipUnlocked ? (
                        lang === 'vi' ? (
                          'Chúc mừng! Đơn hàng đã được Miễn phí vận chuyển'
                        ) : (
                          'Awesome! Your order qualifies for Free Shipping'
                        )
                      ) : lang === 'vi' ? (
                        <>
                          Mua thêm{' '}
                          <strong style={{ color: 'var(--primary)' }}>
                            {formatVnd(summary.remainingForFreeShip)}
                          </strong>{' '}
                          để được miễn phí vận chuyển
                        </>
                      ) : (
                        <>
                          Add{' '}
                          <strong style={{ color: 'var(--primary)' }}>
                            {formatVnd(summary.remainingForFreeShip)}
                          </strong>{' '}
                          more for free shipping
                        </>
                      )}
                    </span>
                  </div>

                  <span
                    className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: freeShipUnlocked
                        ? darkMode
                          ? 'rgba(16, 185, 129, 0.25)'
                          : 'rgba(16, 185, 129, 0.16)'
                        : 'var(--surface-2)',
                      color: freeShipUnlocked
                        ? successTextColor
                        : 'var(--primary)',
                    }}
                  >
                    {freeShipUnlocked ? (
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>{lang === 'vi' ? 'Đã mở khóa' : 'Unlocked'}</span>
                      </span>
                    ) : (
                      `${Math.round(summary.freeShipProgressPercent)}%`
                    )}
                  </span>
                </div>

                <div
                  className="w-full h-2 rounded-full overflow-hidden"
                  style={{
                    backgroundColor: freeShipUnlocked
                      ? darkMode
                        ? 'rgba(16, 185, 129, 0.24)'
                        : 'rgba(16, 185, 129, 0.18)'
                      : 'var(--surface-2)',
                  }}
                >
                  <div
                    data-testid="cart-free-shipping-progress"
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${summary.freeShipProgressPercent}%`,
                      background: freeShipUnlocked
                        ? successTextColor
                        : 'linear-gradient(90deg, var(--primary) 0%, var(--coral) 100%)',
                    }}
                  />
                </div>
              </div>

              {selectedItems.length > 0 && !checkoutValidation.isValid && (
                <div
                  role="alert"
                  data-testid="cart-blocking-alert"
                  className="p-4 rounded-2xl border flex items-start gap-3"
                  style={{
                    backgroundColor: errorBgColor,
                    borderColor: errorBorderColor,
                    color: errorTextColor,
                  }}
                >
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="text-sm font-bold leading-snug">
                    {lang === 'vi'
                      ? checkoutValidation.blockingMessageVi
                      : checkoutValidation.blockingMessageEn}
                  </div>
                </div>
              )}

              {/* Cart Items Surface Card */}
              <div
                className="rounded-[24px] border overflow-hidden"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                {/* Upgraded 3-State Selection Toolbar */}
                {onToggleSelectAll && (
                  <div
                    className="px-4 sm:px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
                    style={{
                      backgroundColor:
                        'color-mix(in srgb, var(--surface-2) 55%, var(--surface))',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={
                        allSelected
                          ? true
                          : isPartiallySelected
                          ? 'mixed'
                          : false
                      }
                      data-testid="cart-select-all-checkbox"
                      onClick={() => onToggleSelectAll(!allSelected)}
                      className="inline-flex items-center gap-2.5 text-sm font-extrabold focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-md cursor-pointer"
                      style={{ color: 'var(--text)' }}
                    >
                      <span
                        className="w-5 h-5 rounded-md border-2 shrink-0 flex items-center justify-center transition-colors"
                        style={{
                          backgroundColor:
                            allSelected || isPartiallySelected
                              ? 'var(--primary)'
                              : 'var(--surface)',
                          borderColor:
                            allSelected || isPartiallySelected
                              ? 'var(--primary)'
                              : 'var(--border)',
                          color:
                            allSelected || isPartiallySelected
                              ? 'var(--on-primary)'
                              : 'transparent',
                        }}
                      >
                        {allSelected ? (
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        ) : isPartiallySelected ? (
                          <Minus className="w-3.5 h-3.5 stroke-[3]" />
                        ) : null}
                      </span>
                      <span>
                        {lang === 'vi' ? (
                          <>Chọn tất cả</>
                        ) : (
                          <>All items</>
                        )}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-extrabold border"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--primary)',
                        }}
                      >
                        {selectedItems.length}/{cart.length}
                      </span>
                    </button>

                    <div className="flex items-center gap-3">
                      {selectedItems.length > 0 && (
                        <span
                          className="hidden sm:inline text-xs font-semibold"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {lang === 'vi' ? 'Tạm tính: ' : 'Subtotal: '}
                          <strong style={{ color: 'var(--text)' }}>
                            {formatVnd(summary.subtotal)}
                          </strong>
                        </span>
                      )}

                      {onRemoveSelectedItems && selectedItems.length > 0 && (
                        <button
                          type="button"
                          data-testid="cart-remove-selected-btn"
                          onClick={onRemoveSelectedItems}
                          className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border transition-all hover:opacity-85 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                          style={{
                            borderColor: errorBorderColor,
                            color: errorTextColor,
                            backgroundColor: errorBgColor,
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'vi' ? (
                              <>Xóa đã chọn ({selectedItems.length})</>
                            ) : (
                              <>Remove ({selectedItems.length})</>
                            )}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div
                  className="px-4 sm:px-6 divide-y"
                  style={{ borderColor: 'var(--border)' }}
                >
                  {cart.map((item) => {
                    const itemKey = getCartItemKey(
                      item.productId,
                      item.selectedSpec
                    );
                    return (
                      <CartItemRow
                        key={itemKey}
                        lang={lang}
                        item={item}
                        isSelected={selectedKeySet.has(itemKey)}
                        products={products}
                        validation={allItemsValidation.itemValidations[itemKey]}
                        isSpecOpen={openSpecSelectorKey === itemKey}
                        errorTextColor={errorTextColor}
                        errorBgColor={errorBgColor}
                        errorBorderColor={errorBorderColor}
                        onToggleSelect={onToggleSelectItem}
                        onToggleSpecSelector={(key) =>
                          setOpenSpecSelectorKey((prev) =>
                            prev === key ? null : key
                          )
                        }
                        onCloseSpecSelector={() => setOpenSpecSelectorKey(null)}
                        onChangeSpec={onChangeSpec}
                        onUpdateQuantity={onUpdateQuantity}
                        onSaveForLater={onSaveForLater}
                        onRemoveItemWithUndo={onRemoveItemWithUndo}
                        onAcceptPriceChange={onAcceptPriceChange}
                        onAnnounceQuantity={setLiveQuantityAnnouncement}
                        onNavigateUrl={onNavigateUrl}
                      />
                    );
                  })}
                </div>
              </div>

              <SavedForLaterSection
                lang={lang}
                savedForLater={savedForLater}
                products={products}
                onMoveSavedToCart={onMoveSavedToCart}
                onRemoveSavedItem={onRemoveSavedItem}
                onNavigateUrl={onNavigateUrl}
              />
            </div>

            {/* Right Column (38% Sticky Receipt Sidebar) */}
            <CartOrderSummarySidebar
              lang={lang}
              darkMode={darkMode}
              summary={summary}
              selectedItemCount={selectedItems.length}
              productSavings={productSavings}
              currentUser={currentUser}
              isCheckoutValid={
                selectedItems.length > 0 && checkoutValidation.isValid
              }
              orderNote={orderNote}
              errorTextColor={errorTextColor}
              onApplyCoupon={onApplyCoupon}
              onRemoveCoupon={onRemoveCoupon}
              onChangeOrderNote={onChangeOrderNote}
              onProceedToCheckout={onProceedToCheckout}
              onNavigateUrl={onNavigateUrl}
            />
          </div>
        )}

        {!isEmpty && featuredProducts.length > 0 && (
          <div className="pt-8 border-t" style={{ borderColor: 'var(--border)' }}>
            <CartRecommendedGrid
              lang={lang}
              products={featuredProducts}
              variant="related"
              addedItemIds={addedItemIds}
              wishlistedIds={wishlistedIds}
              onToggleWishlist={handleToggleWishlist}
              onAddToCartClick={handleCardAddToCart}
              onBuyNowClick={handleCardBuyNow}
              onOpenProductDetail={handleOpenProductDetail}
            />
          </div>
        )}
      </div>

      {!isEmpty && (
        <CartMobileBottomBar
          lang={lang}
          total={summary.total}
          selectedQuantity={summary.totalQuantity}
          isCheckoutValid={selectedItems.length > 0 && checkoutValidation.isValid}
          onProceedToCheckout={onProceedToCheckout}
          onNavigateUrl={onNavigateUrl}
        />
      )}
    </div>
  );
};
