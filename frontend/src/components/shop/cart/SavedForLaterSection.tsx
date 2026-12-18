import React from 'react';
import { Bookmark, ShoppingBag, Trash2 } from 'lucide-react';
import { CartItem, Language, Product } from '@/types';
import {
  formatVnd,
  getCartItemKey,
  resolveProductSpecDetails,
} from '@/policies/cartLogic';
import { handleSpaLinkClick } from '@/utils/spaNavigation';

interface SavedForLaterSectionProps {
  lang: Language;
  savedForLater: CartItem[];
  products: Product[];
  onMoveSavedToCart: (item: CartItem) => void;
  onRemoveSavedItem: (itemKey: string) => void;
  onNavigateUrl: (path: string) => void;
}

export const SavedForLaterSection = ({
  lang,
  savedForLater,
  products,
  onMoveSavedToCart,
  onRemoveSavedItem,
  onNavigateUrl,
}: SavedForLaterSectionProps) => {
  if (savedForLater.length === 0) return null;

  return (
    <section
      data-testid="saved-for-later-section"
      aria-labelledby="saved-for-later-heading"
      className="rounded-[24px] border p-4 sm:p-6 space-y-4"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--primary) 10%, var(--surface))',
              color: 'var(--primary)',
            }}
          >
            <Bookmark className="w-4 h-4" />
          </span>
          <h2
            id="saved-for-later-heading"
            className="font-heading text-lg font-extrabold"
            style={{ color: 'var(--primary)' }}
          >
            {lang === 'vi' ? 'Đã lưu để mua sau' : 'Saved for later'}
          </h2>
          <span
            className="px-2 py-0.5 rounded-full text-xs font-extrabold border"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
              color: 'var(--text-muted)',
            }}
          >
            {savedForLater.length}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {savedForLater.map((item) => {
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
          const productSlug =
            item.product.slug || catalogProd.slug || item.productId;
          const isOutOfStock = resolved.stock <= 0;

          return (
            <div
              key={itemKey}
              data-testid={`saved-item-${item.productId}`}
              className="p-3.5 rounded-2xl border flex flex-col justify-between gap-3 transition-colors"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <a
                  href={`/cua-hang/${productSlug}`}
                  onClick={(e) =>
                    handleSpaLinkClick(
                      e,
                      `/cua-hang/${productSlug}`,
                      onNavigateUrl
                    )
                  }
                  className="w-16 h-16 rounded-xl border p-1.5 shrink-0 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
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
                </a>

                <div className="min-w-0 space-y-0.5">
                  <a
                    href={`/cua-hang/${productSlug}`}
                    onClick={(e) =>
                      handleSpaLinkClick(
                        e,
                        `/cua-hang/${productSlug}`,
                        onNavigateUrl
                      )
                    }
                    className="font-heading text-sm font-bold leading-snug line-clamp-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-sm block"
                    style={{ color: 'var(--text)' }}
                  >
                    {displayName}
                  </a>
                  <p
                    className="text-[11px] font-semibold truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {resolved.displaySpec}
                  </p>
                  <p
                    className="text-sm font-extrabold pt-0.5 tabular-nums"
                    style={{ color: 'var(--primary)' }}
                  >
                    {formatVnd(resolved.unitPrice)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isOutOfStock}
                  data-testid={`move-to-cart-${item.productId}`}
                  onClick={() => onMoveSavedToCart(item)}
                  className="btn-secondary flex-1 h-9 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isOutOfStock
                      ? lang === 'vi'
                        ? 'Hết hàng'
                        : 'Out of stock'
                      : lang === 'vi'
                      ? 'Chuyển vào giỏ'
                      : 'Move to cart'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveSavedItem(itemKey)}
                  aria-label={
                    lang === 'vi'
                      ? `Xóa ${displayName} khỏi danh sách đã lưu`
                      : `Remove ${displayName} from saved list`
                  }
                  className="w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
