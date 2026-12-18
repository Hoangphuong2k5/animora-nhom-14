import React from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import { CartItem, Language, Product } from '@/types';
import {
  CartItemValidation,
  formatVnd,
  getCartItemKey,
  resolveProductSpecDetails,
} from '@/policies/cartLogic';
import { handleSpaLinkClick } from '@/utils/spaNavigation';

interface CartItemRowProps {
  lang: Language;
  item: CartItem;
  isSelected?: boolean;
  products: Product[];
  validation?: CartItemValidation;
  isSpecOpen: boolean;
  errorTextColor: string;
  errorBgColor: string;
  errorBorderColor: string;
  onToggleSelect?: (itemKey: string) => void;
  onToggleSpecSelector: (itemKey: string) => void;
  onCloseSpecSelector: () => void;
  onChangeSpec: (itemKey: string, newSpecVi: string) => void;
  onUpdateQuantity: (itemKey: string, delta: number) => void;
  onSaveForLater: (item: CartItem) => void;
  onRemoveItemWithUndo: (item: CartItem) => void;
  onAcceptPriceChange: (itemKey: string) => void;
  onAnnounceQuantity: (msg: string) => void;
  onNavigateUrl: (path: string) => void;
}

export const CartItemRow = ({
  lang,
  item,
  isSelected = true,
  products,
  validation,
  isSpecOpen,
  errorTextColor,
  errorBgColor,
  errorBorderColor,
  onToggleSelect,
  onToggleSpecSelector,
  onCloseSpecSelector,
  onChangeSpec,
  onUpdateQuantity,
  onSaveForLater,
  onRemoveItemWithUndo,
  onAcceptPriceChange,
  onAnnounceQuantity,
  onNavigateUrl,
}: CartItemRowProps) => {
  const catalogProd =
    products.find((p) => p.id === item.productId) || item.product;
  const resolved = resolveProductSpecDetails(
    catalogProd,
    item.selectedSpec,
    lang
  );
  const itemKey = getCartItemKey(item.productId, item.selectedSpec);

  const displayName =
    lang === 'en' && item.product.nameEn
      ? item.product.nameEn
      : item.product.name;
  const productSlug = item.product.slug || catalogProd.slug || item.productId;
  const unitPrice = item.unitPriceAtAdd ?? item.product.price;
  const oldPrice = resolved.oldPrice;
  const discountPercent =
    oldPrice && oldPrice > unitPrice
      ? Math.round(((oldPrice - unitPrice) / oldPrice) * 100)
      : 0;
  const lineTotal = unitPrice * item.quantity;
  const hasMultipleSpecs = (resolved.specOptions?.length || 0) > 1;
  const maxStock = validation && validation.stock > 0 ? validation.stock : 25;

  return (
    <div
      data-testid={`cart-row-${item.productId}`}
      className="py-4 sm:py-5 space-y-2.5"
    >
      {validation?.isOutOfStock && (
        <div
          role="alert"
          data-testid={`row-out-of-stock-${item.productId}`}
          className="px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
          style={{
            backgroundColor: errorBgColor,
            borderColor: errorBorderColor,
            color: errorTextColor,
          }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'vi'
                ? 'Sản phẩm đã hết hàng'
                : 'This item is out of stock'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onRemoveItemWithUndo(item)}
            className="px-2.5 py-1 rounded-full text-xs font-extrabold underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
          >
            {lang === 'vi' ? 'Xóa khỏi giỏ' : 'Remove item'}
          </button>
        </div>
      )}

      {!validation?.isOutOfStock && validation?.hasPriceChanged && (
        <div
          role="alert"
          data-testid={`row-price-changed-${item.productId}`}
          className="px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
          style={{
            backgroundColor: errorBgColor,
            borderColor: errorBorderColor,
            color: errorTextColor,
          }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'vi'
                ? `Giá đã thay đổi từ ${formatVnd(validation.oldRecordedPrice)} thành ${formatVnd(validation.newCatalogPrice)}`
                : `Price changed from ${formatVnd(validation.oldRecordedPrice)} to ${formatVnd(validation.newCatalogPrice)}`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid={`accept-price-${item.productId}`}
              onClick={() => onAcceptPriceChange(itemKey)}
              className="px-3 py-1 rounded-full text-xs font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              {lang === 'vi' ? 'Chấp nhận giá mới' : 'Accept new price'}
            </button>
            <button
              type="button"
              onClick={() => onRemoveItemWithUndo(item)}
              className="px-2 py-1 rounded-full text-xs font-bold underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
            >
              {lang === 'vi' ? 'Xóa' : 'Remove'}
            </button>
          </div>
        </div>
      )}

      <div
        className={`flex gap-3 sm:gap-4 items-start transition-opacity duration-200 ${
          isSelected ? 'opacity-100' : 'opacity-65'
        }`}
      >
        {/* Checkbox + Thumbnail group */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {onToggleSelect && (
            <button
              type="button"
              role="checkbox"
              aria-checked={isSelected}
              data-testid={`cart-pick-item-${item.productId}`}
              aria-label={
                lang === 'vi'
                  ? `${isSelected ? 'Bỏ chọn' : 'Chọn'} thanh toán ${displayName}`
                  : `${isSelected ? 'Uncheck' : 'Check'} ${displayName} for checkout`
              }
              onClick={() => onToggleSelect(itemKey)}
              className="w-5 h-5 rounded-md border-2 shrink-0 flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
              style={{
                backgroundColor: isSelected ? 'var(--primary)' : 'transparent',
                borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                color: isSelected ? 'var(--on-primary)' : 'transparent',
              }}
            >
              {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </button>
          )}

          <a
            href={`/cua-hang/${productSlug}`}
            onClick={(e) =>
              handleSpaLinkClick(e, `/cua-hang/${productSlug}`, onNavigateUrl)
            }
            className="group w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border p-2 shrink-0 flex items-center justify-center overflow-hidden focus-visible:outline-2 focus-visible:outline-[#FF7F6B] transition-shadow hover:shadow-sm"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: isSelected
                ? 'color-mix(in srgb, var(--primary) 22%, var(--border))'
                : 'var(--border)',
            }}
          >
            <img
              loading="lazy"
              decoding="async"
              src={item.product.image}
              alt={displayName}
              className={`w-full h-full object-contain transition-transform duration-200 group-hover:scale-105 ${
                validation?.isOutOfStock ? 'opacity-50' : ''
              }`}
              referrerPolicy="no-referrer"
            />
          </a>
        </div>

        {/* Item Content */}
        <div className="flex-1 min-w-0 space-y-2">
          {/* Top Row: Product Name + Line Total */}
          <div className="flex items-start justify-between gap-3">
            <a
              href={`/cua-hang/${productSlug}`}
              onClick={(e) =>
                handleSpaLinkClick(e, `/cua-hang/${productSlug}`, onNavigateUrl)
              }
              data-testid={`cart-item-name-${item.productId}`}
              className="font-heading text-[15px] sm:text-[17px] font-bold leading-snug line-clamp-2 break-words hover:underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-sm"
              style={{ color: 'var(--text)' }}
            >
              {displayName}
            </a>

            <div className="text-right shrink-0">
              <span
                data-testid={`cart-item-line-total-${item.productId}`}
                className="font-heading text-base sm:text-lg font-extrabold block leading-tight"
                style={{ color: 'var(--primary)' }}
              >
                {formatVnd(lineTotal)}
              </span>
            </div>
          </div>

          {/* Middle Row: Interactive Spec Pill + Unit Price + Discount + Low Stock */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {hasMultipleSpecs ? (
              <button
                type="button"
                data-testid={`change-spec-toggle-${item.productId}`}
                aria-expanded={isSpecOpen}
                onClick={() => onToggleSpecSelector(itemKey)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                style={{
                  backgroundColor: isSpecOpen
                    ? 'color-mix(in srgb, var(--primary) 10%, var(--surface))'
                    : 'var(--bg)',
                  borderColor: isSpecOpen ? 'var(--primary)' : 'var(--border)',
                  color: isSpecOpen ? 'var(--primary)' : 'var(--text)',
                }}
              >
                <span data-testid={`cart-item-spec-${item.productId}`}>
                  {resolved.displaySpec}
                </span>
                {isSpecOpen ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-80" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
                )}
              </button>
            ) : (
              <span
                data-testid={`cart-item-spec-${item.productId}`}
                className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                {resolved.displaySpec}
              </span>
            )}

            <div className="inline-flex items-center gap-1.5 text-xs">
              <span
                data-testid={`cart-item-unit-price-${item.productId}`}
                className="font-bold"
                style={{ color: 'var(--text-muted)' }}
              >
                {formatVnd(unitPrice)}
                {item.quantity > 1
                  ? lang === 'vi'
                    ? ' / sp'
                    : ' ea'
                  : ''}
              </span>

              {oldPrice && oldPrice > unitPrice && (
                <>
                  <span
                    className="line-through font-medium opacity-75"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {formatVnd(oldPrice)}
                  </span>
                  {discountPercent > 0 && (
                    <span
                      className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold"
                      style={{
                        backgroundColor:
                          'color-mix(in srgb, var(--coral) 18%, var(--surface))',
                        color: 'var(--coral-text)',
                      }}
                    >
                      -{discountPercent}%
                    </span>
                  )}
                </>
              )}
            </div>

            {validation?.isLowStock && (
              <span
                data-testid={`low-stock-badge-${item.productId}`}
                className="text-[11px] font-extrabold px-2 py-0.5 rounded-full border"
                style={{
                  backgroundColor: errorBgColor,
                  borderColor: errorBorderColor,
                  color: errorTextColor,
                }}
              >
                {lang === 'vi'
                  ? `Chỉ còn ${validation.stock}`
                  : `Only ${validation.stock} left`}
              </span>
            )}
          </div>

          {/* Inline Spec Picker Panel */}
          {hasMultipleSpecs && isSpecOpen && (
            <div
              data-testid={`spec-selector-panel-${item.productId}`}
              className="p-2.5 rounded-2xl border flex flex-wrap gap-1.5"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              {resolved.specOptions.map((opt) => {
                const isOptionActive = opt.labelVi === resolved.specLabelVi;
                const label = lang === 'en' ? opt.labelEn : opt.labelVi;
                return (
                  <button
                    key={opt.labelVi}
                    type="button"
                    onClick={() => {
                      onChangeSpec(itemKey, opt.labelVi);
                      onCloseSpecSelector();
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-full text-xs font-bold border transition-all focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                    style={{
                      backgroundColor: isOptionActive
                        ? 'var(--primary)'
                        : 'var(--surface)',
                      color: isOptionActive
                        ? 'var(--on-primary)'
                        : 'var(--text)',
                      borderColor: isOptionActive
                        ? 'var(--primary)'
                        : 'var(--border)',
                    }}
                  >
                    {label} · {formatVnd(opt.price)}
                  </button>
                );
              })}
            </div>
          )}

          {/* Bottom Row: Compact Pill Stepper + Inline Save / Remove Actions */}
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2.5">
            <div
              className="inline-flex items-center h-9 rounded-full border p-0.5"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <button
                type="button"
                data-testid={`qty-decrease-${item.productId}`}
                disabled={
                  item.quantity <= 1 || Boolean(validation?.isOutOfStock)
                }
                onClick={() => {
                  if (item.quantity > 1) {
                    const nextQty = item.quantity - 1;
                    onUpdateQuantity(itemKey, -1);
                    onAnnounceQuantity(
                      lang === 'vi'
                        ? `Số lượng: ${nextQty}`
                        : `Quantity: ${nextQty}`
                    );
                  }
                }}
                aria-label={
                  lang === 'vi'
                    ? `Giảm số lượng ${displayName}`
                    : `Decrease quantity for ${displayName}`
                }
                className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                style={{ color: 'var(--text)' }}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span
                data-testid={`qty-value-${item.productId}`}
                className="text-xs sm:text-sm font-extrabold min-w-[30px] text-center tabular-nums"
                style={{ color: 'var(--text)' }}
              >
                {item.quantity}
              </span>
              <button
                type="button"
                data-testid={`qty-increase-${item.productId}`}
                disabled={
                  item.quantity >= maxStock || Boolean(validation?.isOutOfStock)
                }
                onClick={() => {
                  if (item.quantity < maxStock) {
                    const nextQty = item.quantity + 1;
                    onUpdateQuantity(itemKey, 1);
                    onAnnounceQuantity(
                      lang === 'vi'
                        ? `Số lượng: ${nextQty}`
                        : `Quantity: ${nextQty}`
                    );
                  }
                }}
                aria-label={
                  lang === 'vi'
                    ? `Tăng số lượng ${displayName}`
                    : `Increase quantity for ${displayName}`
                }
                className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                style={{ color: 'var(--text)' }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                data-testid={`save-for-later-${item.productId}`}
                onClick={() => onSaveForLater(item)}
                className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-bold rounded-full transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>
                  {lang === 'vi' ? 'Lưu mua sau' : 'Save later'}
                </span>
              </button>

              <span
                aria-hidden="true"
                className="w-px h-3.5"
                style={{ backgroundColor: 'var(--border)' }}
              />

              <button
                type="button"
                data-testid={`remove-item-${item.productId}`}
                onClick={() => onRemoveItemWithUndo(item)}
                aria-label={
                  lang === 'vi' ? 'Xóa khỏi giỏ hàng' : 'Remove from cart'
                }
                className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-bold rounded-full transition-colors hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                style={{ color: errorTextColor }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Xóa' : 'Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
