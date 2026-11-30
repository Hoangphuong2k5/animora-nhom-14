import React from 'react';
import {
  PawPrint,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { CartItem, Language, Product } from '@/types';
import { SavedForLaterSection } from './SavedForLaterSection';
import { CartRecommendedGrid } from './CartRecommendedGrid';

interface CartEmptyStateProps {
  lang: Language;
  darkMode?: boolean;
  savedForLater: CartItem[];
  products: Product[];
  featuredProducts: Product[];
  addedItemIds: Record<string, boolean>;
  wishlistedIds: Record<string, boolean>;
  onMoveSavedToCart: (item: CartItem) => void;
  onRemoveSavedItem: (itemKey: string) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCartClick: (product: Product) => void;
  onBuyNowClick: (product: Product) => void;
  onOpenProductDetail: (slug: string) => void;
  onNavigateUrl: (path: string) => void;
}

export const CartEmptyState = ({
  lang,
  darkMode = false,
  savedForLater,
  products,
  featuredProducts,
  addedItemIds,
  wishlistedIds,
  onMoveSavedToCart,
  onRemoveSavedItem,
  onToggleWishlist,
  onAddToCartClick,
  onBuyNowClick,
  onOpenProductDetail,
  onNavigateUrl,
}: CartEmptyStateProps) => {
  const perks = [
    {
      icon: Truck,
      label: lang === 'vi' ? 'Freeship đơn từ 500K' : 'Free ship from 500K',
    },
    {
      icon: ShieldCheck,
      label: lang === 'vi' ? '100% chính hãng' : '100% authentic',
    },
    {
      icon: RefreshCw,
      label: lang === 'vi' ? 'Đổi trả dễ 7 ngày' : '7-day easy returns',
    },
  ];

  return (
    <div className="space-y-10">
      <div
        data-testid="cart-page-empty-state"
        className="relative overflow-hidden rounded-[28px] border p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-5"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full blur-3xl opacity-35"
          style={{
            background: darkMode
              ? 'radial-gradient(circle, var(--primary) 0%, transparent 70%)'
              : 'radial-gradient(circle, var(--coral) 0%, transparent 70%)',
          }}
        />

        <div className="relative mx-auto w-20 h-20">
          <div
            className="w-20 h-20 rounded-3xl flex items-center justify-center border shadow-sm"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--primary) 10%, var(--surface))',
              borderColor:
                'color-mix(in srgb, var(--primary) 22%, var(--border))',
              color: 'var(--primary)',
            }}
          >
            <ShoppingBag className="w-9 h-9" />
          </div>
          <span
            className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full flex items-center justify-center border-2 shadow-sm"
            style={{
              backgroundColor: 'var(--coral)',
              borderColor: 'var(--surface)',
              color: '#FFFFFF',
            }}
          >
            <PawPrint className="w-4 h-4" />
          </span>
        </div>

        <div className="relative space-y-2">
          <h2
            className="font-heading text-2xl sm:text-3xl font-extrabold"
            style={{ color: 'var(--primary)' }}
          >
            {lang === 'vi'
              ? 'Giỏ hàng của bạn đang trống'
              : 'Your cart is empty'}
          </h2>
          <p
            className="text-sm sm:text-[15px] max-w-md mx-auto font-medium leading-relaxed"
            style={{ color: 'var(--text-muted)' }}
          >
            {lang === 'vi'
              ? 'Khám phá hạt hữu cơ, pate tươi, đồ chơi an toàn và sản phẩm chăm sóc sức khỏe cho các bé thú cưng tại Animora.'
              : 'Discover organic kibble, fresh wet food, safe toys, and veterinary care essentials for your beloved pets.'}
          </p>
        </div>

        <div className="relative pt-1">
          <button
            type="button"
            data-testid="empty-cart-explore-btn"
            onClick={() => onNavigateUrl('/cua-hang')}
            className="btn-primary min-h-[48px] px-8 py-3 rounded-full text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>
              {lang === 'vi' ? 'Khám phá cửa hàng' : 'Explore shop'}
            </span>
          </button>
        </div>

        <div className="relative pt-3 flex flex-wrap items-center justify-center gap-2">
          {perks.map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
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
              <span>{label}</span>
            </span>
          ))}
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

      <CartRecommendedGrid
        lang={lang}
        products={featuredProducts}
        variant="featured"
        addedItemIds={addedItemIds}
        wishlistedIds={wishlistedIds}
        onToggleWishlist={onToggleWishlist}
        onAddToCartClick={onAddToCartClick}
        onBuyNowClick={onBuyNowClick}
        onOpenProductDetail={onOpenProductDetail}
      />
    </div>
  );
};
