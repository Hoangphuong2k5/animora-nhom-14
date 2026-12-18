import React, { useState } from 'react';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  ArrowRight,
  Truck,
  Check,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { CartItem, Language, Product } from '@/types';
import { isPublicShopProduct } from '@/data/shopData';
import {
  calculateCartSummary,
  filterSelectedCartItems,
  formatVnd,
  getCartItemKey,
  resolveProductSpecDetails,
} from '@/policies/cartLogic';
import { FREE_SHIPPING_THRESHOLD } from '@/constants/cart.constant';

interface CartDrawerProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  selectedCartKeys?: string[];
  products: Product[];
  onToggleSelectItem?: (itemKey: string) => void;
  onToggleSelectAll?: (selectAll: boolean) => void;
  onUpdateQuantity: (itemKey: string, delta: number) => void;
  onRemoveItemWithUndo: (item: CartItem) => void;
  onAddToCart: (product: Product, quantity?: number, selectedSpec?: string) => void;
  onProceedToCheckout?: () => void;
  onNavigateUrl: (path: string) => void;
  onContinueShopping?: () => void;
}

export const CartDrawer = ({
  lang,
  isOpen,
  onClose,
  cart,
  selectedCartKeys,
  products,
  onToggleSelectItem,
  onToggleSelectAll,
  onUpdateQuantity,
  onRemoveItemWithUndo,
  onAddToCart,
  onProceedToCheckout,
  onNavigateUrl,
  onContinueShopping,
}: CartDrawerProps) => {
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const allCartKeys = cart.map((item) =>
    getCartItemKey(item.productId, item.selectedSpec)
  );
  const effectiveSelectedKeys = selectedCartKeys ?? allCartKeys;
  const selectedKeySet = new Set(effectiveSelectedKeys);
  const selectedItems = filterSelectedCartItems(cart, effectiveSelectedKeys);
  const allSelected = cart.length > 0 && selectedItems.length === cart.length;

  const summary = calculateCartSummary(selectedItems, '', products);
  const isEmpty = cart.length === 0;
  const hasSelection = selectedItems.length > 0;
  const showCrossSell = cart.length > 0 && cart.length <= 2;

  // Pick 2 compact in-stock products not currently in the cart
  const cartProductIds = new Set(cart.map((c) => c.productId));
  const crossSellProducts = products
    .filter(
      (p) =>
        isPublicShopProduct(p) &&
        !cartProductIds.has(p.id) &&
        (p.stock ?? 20) > 0 &&
        !p.badges?.includes('out_of_stock')
    )
    .slice(0, 2);

  const handleLinkNavigation = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string
  ) => {
    // Allow middle-click or modifier-click to open natively
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onClose();
    onNavigateUrl(targetPath);
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setLiveAnnouncement('');
          onClose();
        }
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-label={lang === 'vi' ? 'Giỏ hàng của bạn' : 'Your shopping cart'}
        data-testid="cart-drawer"
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-md p-0 gap-0 flex flex-col h-full bg-(--surface) border-l border-(--border) shadow-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        {/* Screen reader live region for quantity changes */}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {/* Header */}
        <div
          className="px-5 sm:px-6 py-4 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            <SheetTitle
              className="font-heading text-xl font-bold"
              style={{ color: 'var(--primary)' }}
            >
              {lang === 'vi' ? 'Giỏ hàng của bạn' : 'Your cart'}
            </SheetTitle>
            {summary.totalQuantity > 0 && (
              <span
                data-testid="drawer-cart-count"
                className="px-2.5 py-0.5 rounded-full text-xs font-extrabold"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  color: 'var(--primary)',
                }}
              >
                {summary.totalQuantity}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'vi' ? 'Đóng giỏ hàng' : 'Close cart'}
            className="w-11 h-11 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free-shipping progress bar */}
        <div
          data-testid="drawer-free-shipping-bar"
          className="px-5 sm:px-6 py-3 border-b space-y-2 shrink-0"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
          }}
        >
          <div
            className="flex items-center gap-2 text-xs font-bold"
            style={{ color: 'var(--text)' }}
          >
            {summary.remainingForFreeShip > 0 ? (
              <>
                <Truck
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--primary)' }}
                />
                <span>
                  {lang === 'vi'
                    ? `Mua thêm ${formatVnd(summary.remainingForFreeShip)} để được miễn phí vận chuyển (từ ${formatVnd(FREE_SHIPPING_THRESHOLD)})`
                    : `Add ${formatVnd(summary.remainingForFreeShip)} more for free shipping (from ${formatVnd(FREE_SHIPPING_THRESHOLD)})`}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span style={{ color: 'var(--primary)' }}>
                  {lang === 'vi'
                    ? 'Đơn hàng của bạn đã đủ điều kiện miễn phí vận chuyển!'
                    : 'Your order qualifies for free shipping!'}
                </span>
              </>
            )}
          </div>
          <div
            className="w-full h-2 rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--surface-2)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${summary.freeShipProgressPercent}%`,
                backgroundColor: 'var(--primary)',
              }}
            />
          </div>
        </div>

        {/* Items List & Cross-sell */}
        <ScrollArea className="flex-1 min-h-0 overflow-hidden">
          <div className="p-5 sm:p-6 space-y-4">
            {isEmpty ? (
              <div
                data-testid="drawer-empty-state"
                className="py-12 text-center space-y-4"
              >
                <div
                  className="w-16 h-16 rounded-full mx-auto flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    color: 'var(--primary)',
                  }}
                >
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <p
                  className="font-heading text-lg font-bold"
                  style={{ color: 'var(--text)' }}
                >
                  {lang === 'vi' ? 'Giỏ hàng đang trống' : 'Your cart is empty'}
                </p>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  {lang === 'vi'
                    ? 'Hãy chọn thêm thức ăn, đồ chơi hoặc phụ kiện phù hợp cho bé cưng nhé.'
                    : 'Explore healthy food, toys, and accessories for your pet.'}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    data-testid="drawer-continue-shopping-btn"
                    onClick={() => {
                      onClose();
                      if (onContinueShopping) {
                        onContinueShopping();
                      } else {
                        onNavigateUrl('/cua-hang');
                      }
                    }}
                    className="btn-primary min-h-[44px] px-6 py-2.5 rounded-full text-sm font-bold inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                  >
                    <span>
                      {lang === 'vi' ? 'Tiếp tục mua sắm' : 'Continue shopping'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                {onToggleSelectAll && (
                  <div className="flex items-center justify-between pb-1">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={allSelected}
                      data-testid="drawer-select-all-checkbox"
                      onClick={() => onToggleSelectAll(!allSelected)}
                      className="inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer"
                      style={{ color: 'var(--text)' }}
                    >
                      <span
                        className="w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center transition-colors"
                        style={{
                          backgroundColor: allSelected
                            ? 'var(--primary)'
                            : 'transparent',
                          borderColor: allSelected
                            ? 'var(--primary)'
                            : 'var(--border)',
                          color: allSelected
                            ? 'var(--on-primary)'
                            : 'transparent',
                        }}
                      >
                        {allSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span>
                        {lang === 'vi' ? (
                          <>Chọn tất cả ({selectedItems.length}/{cart.length})</>
                        ) : (
                          <>Select all ({selectedItems.length}/{cart.length})</>
                        )}
                      </span>
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  {cart.map((item) => {
                    const catalogProd =
                      products.find((p) => p.id === item.productId) || item.product;
                    const resolved = resolveProductSpecDetails(
                      catalogProd,
                      item.selectedSpec,
                      lang
                    );
                    const itemKey = getCartItemKey(
                      item.productId,
                      item.selectedSpec
                    );
                    const isSelected = selectedKeySet.has(itemKey);
                    const displayName =
                      lang === 'en' && item.product.nameEn
                        ? item.product.nameEn
                        : item.product.name;
                    const unitPrice = item.unitPriceAtAdd ?? item.product.price;
                    const lineTotal = unitPrice * item.quantity;
                    const maxStock = resolved.stock > 0 ? resolved.stock : 25;
                    const productSlug =
                      item.product.slug || catalogProd.slug || item.productId;

                    return (
                      <div
                        key={itemKey}
                        data-testid={`drawer-item-${item.productId}`}
                        className={`p-3.5 rounded-2xl border flex gap-3 items-start transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-70'
                        }`}
                        style={{
                          backgroundColor: 'var(--bg)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        {onToggleSelectItem && (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            data-testid={`drawer-pick-item-${item.productId}`}
                            aria-label={
                              lang === 'vi'
                                ? `${isSelected ? 'Bỏ chọn' : 'Chọn'} ${displayName}`
                                : `${isSelected ? 'Uncheck' : 'Check'} ${displayName}`
                            }
                            onClick={() => onToggleSelectItem(itemKey)}
                            className="mt-6 w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center transition-colors cursor-pointer"
                            style={{
                              backgroundColor: isSelected
                                ? 'var(--primary)'
                                : 'transparent',
                              borderColor: isSelected
                                ? 'var(--primary)'
                                : 'var(--border)',
                              color: isSelected
                                ? 'var(--on-primary)'
                                : 'transparent',
                            }}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>
                        )}
                        <a
                          href={`/cua-hang/${productSlug}`}
                          onClick={(e) =>
                            handleLinkNavigation(e, `/cua-hang/${productSlug}`)
                          }
                          className="w-18 h-18 rounded-xl overflow-hidden shrink-0 border flex items-center justify-center p-1.5 focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
                          style={{
                            backgroundColor: 'var(--surface-2)',
                            borderColor: 'var(--border)',
                          }}
                        >
                          <img loading="lazy" decoding="async"
                            src={item.product.image}
                            alt={displayName}
                            className="w-full h-full object-contain"
                            referrerPolicy="no-referrer"
                          />
                        </a>

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <a
                              href={`/cua-hang/${productSlug}`}
                              onClick={(e) =>
                                handleLinkNavigation(e, `/cua-hang/${productSlug}`)
                              }
                              className="font-heading text-sm font-bold leading-snug line-clamp-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-sm"
                              style={{ color: 'var(--text)' }}
                            >
                              {displayName}
                            </a>
                            <button
                              type="button"
                              data-testid={`drawer-remove-${item.productId}`}
                              onClick={() => onRemoveItemWithUndo(item)}
                              className="w-11 h-11 -mr-2 -mt-2 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              aria-label={
                                lang === 'vi'
                                  ? 'Xóa khỏi giỏ hàng'
                                  : 'Remove from cart'
                              }
                              title={
                                lang === 'vi'
                                  ? 'Xóa khỏi giỏ hàng'
                                  : 'Remove from cart'
                              }
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <p
                            className="text-xs font-medium"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {lang === 'vi' ? 'Quy cách: ' : 'Spec: '}
                            <span className="font-bold">{resolved.displaySpec}</span>
                          </p>

                          <div className="flex items-center justify-between pt-1.5 gap-2">
                            {/* Accessible Quantity Stepper */}
                            <div
                              className="inline-flex items-center rounded-full border"
                              style={{
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border)',
                              }}
                            >
                              <button
                                type="button"
                                disabled={item.quantity <= 1}
                                onClick={() => {
                                  if (item.quantity > 1) {
                                    const nextQty = item.quantity - 1;
                                    onUpdateQuantity(itemKey, -1);
                                    setLiveAnnouncement(
                                      lang === 'vi'
                                        ? `Số lượng: ${nextQty}`
                                        : `Quantity: ${nextQty}`
                                    );
                                  }
                                }}
                                aria-label={
                                  lang === 'vi'
                                    ? 'Giảm số lượng'
                                    : 'Decrease quantity'
                                }
                                className="w-11 h-11 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                                style={{ color: 'var(--text)' }}
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span
                                className="text-xs font-extrabold min-w-[28px] text-center"
                                style={{ color: 'var(--text)' }}
                              >
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={item.quantity >= maxStock}
                                onClick={() => {
                                  if (item.quantity < maxStock) {
                                    const nextQty = item.quantity + 1;
                                    onUpdateQuantity(itemKey, 1);
                                    setLiveAnnouncement(
                                      lang === 'vi'
                                        ? `Số lượng: ${nextQty}`
                                        : `Quantity: ${nextQty}`
                                    );
                                  }
                                }}
                                aria-label={
                                  lang === 'vi'
                                    ? 'Tăng số lượng'
                                    : 'Increase quantity'
                                }
                                className="w-11 h-11 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                                style={{ color: 'var(--text)' }}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Line total */}
                            <div className="text-right">
                              <span
                                className="font-extrabold text-sm block"
                                style={{ color: 'var(--primary)' }}
                              >
                                {formatVnd(lineTotal)}
                              </span>
                              {item.quantity > 1 && (
                                <span
                                  className="text-[11px] block"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {formatVnd(unitPrice)} /{' '}
                                  {lang === 'vi' ? 'sp' : 'ea'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Shorten empty space when there are few items: "Gợi ý mua kèm" (You may also like) row of 2 compact products */}
                {showCrossSell && crossSellProducts.length > 0 && (
                  <div
                    data-testid="drawer-cross-sell"
                    className="pt-3 border-t space-y-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-1.5">
                      <Sparkles
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--primary)' }}
                      />
                      <h4
                        className="font-heading text-sm font-bold"
                        style={{ color: 'var(--primary)' }}
                      >
                        {lang === 'vi' ? 'Gợi ý mua kèm' : 'You may also like'}
                      </h4>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {crossSellProducts.map((prod) => {
                        const prodName =
                          lang === 'en' && prod.nameEn ? prod.nameEn : prod.name;
                        return (
                          <div
                            key={prod.id}
                            data-testid={`drawer-cross-sell-item-${prod.id}`}
                            className="p-2.5 rounded-2xl border flex flex-col justify-between gap-2"
                            style={{
                              backgroundColor: 'var(--bg)',
                              borderColor: 'var(--border)',
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className="w-11 h-11 rounded-xl border p-1 shrink-0 flex items-center justify-center"
                                style={{
                                  backgroundColor: 'var(--surface-2)',
                                  borderColor: 'var(--border)',
                                }}
                              >
                                <img loading="lazy" decoding="async"
                                  src={prod.image}
                                  alt={prodName}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p
                                  className="text-xs font-bold line-clamp-2 leading-tight"
                                  style={{ color: 'var(--text)' }}
                                >
                                  {prodName}
                                </p>
                                <p
                                  className="text-xs font-extrabold mt-0.5"
                                  style={{ color: 'var(--primary)' }}
                                >
                                  {formatVnd(prod.price)}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAddToCart(prod, 1, prod.spec)}
                              className="btn-secondary w-full min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold flex items-center justify-center gap-1 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{lang === 'vi' ? 'Thêm nhanh' : 'Quick add'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </ScrollArea>

        {/* Footer: Subtotal, shipping note, and real navigation links */}
        <div
          className="p-5 sm:p-6 border-t space-y-4 shrink-0"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span
                className="font-bold"
                style={{ color: 'var(--text)' }}
              >
                {lang === 'vi' ? 'Tạm tính' : 'Subtotal'}
              </span>
              <span
                data-testid="drawer-subtotal"
                className="font-extrabold text-xl"
                style={{ color: 'var(--primary)' }}
              >
                {formatVnd(summary.subtotal)}
              </span>
            </div>
            <p
              className="text-xs font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              {lang === 'vi'
                ? 'Phí vận chuyển được tính ở bước thanh toán.'
                : 'Shipping is calculated at checkout.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <a
              href="/gio-hang"
              data-testid="drawer-view-cart-link"
              onClick={(e) => handleLinkNavigation(e, '/gio-hang')}
              className="btn-secondary min-h-[46px] px-4 rounded-full text-sm font-bold flex items-center justify-center text-center focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
            >
              {lang === 'vi' ? 'Xem giỏ hàng' : 'View cart'}
            </a>

            {isEmpty || !hasSelection ? (
              <button
                type="button"
                disabled
                data-testid="drawer-checkout-link"
                aria-disabled="true"
                className="btn-primary min-h-[46px] px-4 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 opacity-50 cursor-not-allowed"
              >
                <span>
                  {lang === 'vi'
                    ? `Thanh toán (${summary.totalQuantity}) →`
                    : `Checkout (${summary.totalQuantity}) →`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="drawer-checkout-link"
                onClick={() => {
                  if (onProceedToCheckout) {
                    onProceedToCheckout();
                  } else {
                    onClose();
                    onNavigateUrl('/thanh-toan');
                  }
                }}
                className="btn-primary min-h-[46px] px-4 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 shadow-md text-center focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
              >
                <span>
                  {lang === 'vi'
                    ? `Thanh toán (${summary.totalQuantity}) →`
                    : `Checkout (${summary.totalQuantity}) →`}
                </span>
              </button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};
