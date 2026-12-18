import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Truck,
  ShieldCheck,
  RefreshCw,
  CreditCard,
  X,
  ArrowRight,
  Dog,
  Cat,
  Rabbit,
  PawPrint,
} from 'lucide-react';
import { Language, Pet, Product, ProductCategory, ShopPetGroup } from '@/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ProductCard } from './ProductCard';

export type SortOption = 'popular' | 'price-asc' | 'price-desc' | 'newest' | 'discount';

export const CATEGORY_LABELS: Record<ProductCategory | 'all', { vi: string; en: string }> = {
  all: { vi: 'Tất cả', en: 'All' },
  food: { vi: 'Đồ ăn', en: 'Food' },
  toys: { vi: 'Đồ chơi', en: 'Toys' },
  accessories: { vi: 'Phụ kiện', en: 'Accessories' },
  care: { vi: 'Chăm sóc', en: 'Care' },
  medicine: { vi: 'Thuốc (Theo đơn BS)', en: 'Rx Medicine' },
};

const PET_GROUP_OPTIONS: {
  id: ShopPetGroup | 'all';
  labelVi: string;
  labelEn: string;
  icon: React.ReactNode;
}[] = [
  { id: 'all', labelVi: 'Tất cả loài', labelEn: 'All pets', icon: <PawPrint className="size-3.5" /> },
  { id: 'dog', labelVi: 'Chó', labelEn: 'Dogs', icon: <Dog className="size-3.5" /> },
  { id: 'cat', labelVi: 'Mèo', labelEn: 'Cats', icon: <Cat className="size-3.5" /> },
  {
    id: 'rabbit_rodent',
    labelVi: 'Thỏ & chuột',
    labelEn: 'Rabbits & rodents',
    icon: <Rabbit className="size-3.5" />,
  },
];

export interface ShopHeroAndToolbarProps {
  lang: Language;
  gridSectionRef: React.RefObject<HTMLDivElement | null>;
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  onClearSearch: () => void;
  debouncedQuery: string;
  sortBy: SortOption;
  onSortByChange: (val: SortOption) => void;
  sortItems: Record<SortOption, string>;
  activeCategory: ProductCategory | 'all';
  onCategoryChange: (cat: ProductCategory | 'all') => void;
  activePetGroup: ShopPetGroup | 'all';
  onPetGroupChange: (group: ShopPetGroup | 'all') => void;
  onlyOnSale: boolean;
  onOnlyOnSaleChange: (val: boolean) => void;
  filteredCount: number;
  hasAnyActiveFilter: boolean;
  onClearAllFilters: () => void;
  onShopDeals: () => void;
  pets: Pet[];
  activePetProfile: Pet | null;
  onSelectPetId: (id: string) => void;
  recommendedProductsForPet: Product[];
  addedIds: Record<string, boolean>;
  wishlistedIds: Record<string, boolean>;
  onToggleWishlist: (productId: string) => void;
  onAddProduct: (product: Product, quantity?: number) => void;
  onBuyNowProduct: (product: Product, quantity?: number) => void;
  onNavigateToProductSlug: (slug: string | null) => void;
  children: React.ReactNode;
}

export const ShopHeroAndToolbar = ({
  lang,
  gridSectionRef,
  searchInput,
  onSearchInputChange,
  onClearSearch,
  debouncedQuery,
  sortBy,
  onSortByChange,
  sortItems,
  activeCategory,
  onCategoryChange,
  activePetGroup,
  onPetGroupChange,
  onlyOnSale,
  onOnlyOnSaleChange,
  filteredCount,
  hasAnyActiveFilter,
  onClearAllFilters,
  onShopDeals,
  pets,
  activePetProfile,
  onSelectPetId,
  recommendedProductsForPet,
  addedIds,
  wishlistedIds,
  onToggleWishlist,
  onAddProduct,
  onBuyNowProduct,
  onNavigateToProductSlug,
  children,
}: ShopHeroAndToolbarProps) => {
  const stickySentinelRef = useRef<HTMLDivElement | null>(null);
  const [isFilterPinned, setIsFilterPinned] = useState(false);

  useEffect(() => {
    const sentinel = stickySentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    // Navbar cố định cao --nav-h (72px); sentinel vượt lên trên y=72px nghĩa là thanh filter đã chạm đáy Navbar
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsFilterPinned(!entry.isIntersecting && entry.boundingClientRect.top <= 73);
      },
      {
        root: null,
        rootMargin: '-73px 0px 0px 0px',
        threshold: 0,
      },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  const petGroupItems = Object.fromEntries(
    PET_GROUP_OPTIONS.map((opt) => [opt.id, lang === 'vi' ? opt.labelVi : opt.labelEn]),
  ) as Record<ShopPetGroup | 'all', string>;
  const selectedPetOption =
    PET_GROUP_OPTIONS.find((opt) => opt.id === activePetGroup) ?? PET_GROUP_OPTIONS[0];

  return (
    <>
      {/* ================================================================= */}
      {/* 1. PAGE HEADER (Eyebrow + H1 "Cửa hàng cho bé cưng" + Subtitle)   */}
      {/* ================================================================= */}
      <div className="space-y-2.5 max-w-3xl">
        <span
          data-testid="shop-page-eyebrow"
          className="block uppercase font-bold"
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: '13px',
            fontWeight: 700,
            letterSpacing: '0.12em',
            color: 'var(--primary)',
          }}
        >
          {lang === 'vi' ? 'CỬA HÀNG THÚ CƯNG' : 'PET SHOP'}
        </span>
        <h1
          data-testid="shop-page-title"
          className="font-heading font-extrabold leading-[1.14] tracking-[-0.02em]"
          style={{
            fontSize: 'clamp(32px, 4vw, 48px)',
            color: 'var(--primary)',
          }}
        >
          {lang === 'vi' ? 'Cửa hàng cho bé cưng' : 'Shop for your pet'}
        </h1>
        <p
          data-testid="shop-page-subtitle"
          className="text-[18px] leading-relaxed font-normal text-pretty"
          style={{ color: 'var(--text-muted)' }}
        >
          {lang === 'vi'
            ? 'Thức ăn hữu cơ, đồ chơi và phụ kiện an toàn được tuyển chọn bởi đội ngũ bác sĩ thú y.'
            : 'Organic food, toys, and safe accessories curated by the Animora veterinary team.'}
        </p>
      </div>

      {/* ================================================================= */}
      {/* 2. COMPACT PROMO BANNER (~156px height on desktop)                */}
      {/* ================================================================= */}
      <div
        className="relative rounded-3xl overflow-hidden border shadow-xs lg:h-[156px] flex items-center"
        style={{
          background:
            'linear-gradient(95deg, var(--surface-2) 0%, var(--surface) 52%, color-mix(in srgb, var(--pink) 35%, var(--surface)) 100%)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-center px-5 sm:px-7 py-3.5 gap-4">
          <div className="lg:col-span-8 flex items-center gap-4">
            <div
              aria-hidden="true"
              className="hidden sm:flex w-13 h-13 rounded-2xl items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <PawPrint className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <span
                className="block text-[11px] font-extrabold uppercase tracking-[0.16em]"
                style={{ color: 'var(--primary)' }}
              >
                {lang === 'vi' ? 'ƯU ĐÃI ĐẶC BIỆT' : 'SPECIAL OFFER'}
              </span>
              <h2
                className="font-heading text-lg sm:text-xl lg:text-2xl font-extrabold leading-tight"
                style={{ color: 'var(--primary)' }}
              >
                {lang === 'vi'
                  ? 'Giảm đến 30% sản phẩm thiết yếu tuyển chọn'
                  : 'Up to 30% off selected pet essentials'}
              </h2>
              <div className="pt-0.5">
                <button
                  type="button"
                  data-testid="promo-shop-deals-btn"
                  onClick={onShopDeals}
                  className="btn-primary px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Săn ưu đãi' : 'Shop deals'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex items-center justify-center lg:justify-end">
            <div
              className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border p-2 flex items-center justify-center"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--surface-2) 60%, var(--surface))',
                borderColor: 'var(--border)',
              }}
            >
              <img
                loading="lazy"
                decoding="async"
                src="/assets/products/nutripet-organic-2kg.png"
                alt={
                  lang === 'vi'
                    ? 'Hạt NutriPet hữu cơ đa loài (2kg)'
                    : 'NutriPet organic multi-species kibble (2kg)'
                }
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 4.5 PET-PROFILE SUGGESTIONS (above sticky catalog toolbar)        */}
      {/* ================================================================= */}
      {pets.length > 0 &&
        activePetProfile &&
        recommendedProductsForPet.length > 0 &&
        searchInput.trim() === '' &&
        debouncedQuery.trim() === '' && (
        <section
          aria-label={
            lang === 'vi'
              ? `Gợi ý cho ${activePetProfile.name}`
              : `Suggested for ${activePetProfile.name}`
          }
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  color: 'var(--primary)',
                }}
              >
                <PawPrint className="w-4 h-4" />
              </span>
              <h3
                className="font-heading text-lg sm:text-xl font-extrabold"
                style={{ color: 'var(--primary)' }}
              >
                {lang === 'vi'
                  ? `Gợi ý cho ${activePetProfile.name}`
                  : `Suggested for ${activePetProfile.name}`}
              </h3>
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  color: 'var(--primary)',
                }}
              >
                {activePetProfile.species} • {activePetProfile.age}
              </span>
            </div>

            {pets.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {pets.map((petItem) => {
                  const active = petItem.id === activePetProfile.id;
                  return (
                    <button
                      key={petItem.id}
                      type="button"
                      onClick={() => onSelectPetId(petItem.id)}
                      className="px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                        color: active ? 'var(--on-primary)' : 'var(--text)',
                        borderColor: active ? 'var(--primary)' : 'var(--border)',
                      }}
                    >
                      {petItem.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Horizontally scrollable strip on mobile, 4-column grid on desktop */}
          <div
            className="flex lg:grid lg:grid-cols-4 gap-4 sm:gap-6 overflow-x-auto lg:overflow-visible snap-x snap-mandatory pb-1"
            style={{ scrollbarWidth: 'none' }}
          >
            {recommendedProductsForPet.map((prod) => (
              <div
                key={`rec-${prod.id}`}
                className="w-[265px] sm:w-[285px] lg:w-auto shrink-0 snap-start"
              >
                <ProductCard
                  product={prod}
                  lang={lang}
                  isAdded={Boolean(addedIds[prod.id])}
                  isWishlisted={Boolean(wishlistedIds[prod.id])}
                  onToggleWishlist={onToggleWishlist}
                  onAddToCartClick={(p) => onAddProduct(p, 1)}
                  onBuyNowClick={(p) => onBuyNowProduct(p, 1)}
                  onOpenProductDetail={(slug) => onNavigateToProductSlug(slug)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* 5. SINGLE-ROW FLOATING STICKY TOOLBAR & PRODUCT GRID              */}
      {/* ================================================================= */}
      <div ref={gridSectionRef} id="shop-products-grid" className="space-y-3 sm:space-y-4">
        {/* Non-sticky section heading consistent with Pet-Profile Suggestions */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5">
            <h2
              className="font-heading text-xl sm:text-2xl font-extrabold leading-tight"
              style={{ color: 'var(--primary)' }}
            >
              {lang === 'vi' ? 'Sản phẩm nổi bật' : 'Featured products'}
            </h2>
            <span
              className="px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap"
              style={{
                backgroundColor: 'var(--surface-2)',
                color: 'var(--primary)',
              }}
            >
              {lang === 'vi'
                ? `${filteredCount} sản phẩm`
                : `${filteredCount} products`}
            </span>
          </div>
        </div>

        {/* Sentinel phát hiện thời điểm thanh filter chạm đáy Navbar (--nav-h = 72px) */}
        <div
          ref={stickySentinelRef}
          aria-hidden="true"
          className="h-px w-full -mb-px pointer-events-none"
        />

        {/* Floating Single-Row Filter Bar: bo tròn khi đứng tự do, ghép phẳng góc trên khi chạm đáy Navbar */}
        <div
          className={`sticky top-[var(--nav-h)] z-30 mt-0! glass-card px-2.5 sm:px-3 py-2 border transition-[border-radius,box-shadow] duration-200 ${
            isFilterPinned
              ? 'rounded-t-none rounded-b-2xl border-t-0 shadow-[0_10px_28px_rgba(96,25,37,0.10)]'
              : 'rounded-2xl lg:rounded-full shadow-[0_6px_20px_rgba(96,25,37,0.06)]'
          }`}
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
            {/* Left: Segmented Category Pill Tray */}
            <div
              className="flex items-center flex-nowrap overflow-x-auto gap-0.5 p-1 rounded-full no-scrollbar max-w-full"
              style={{ backgroundColor: 'var(--surface-2)', scrollbarWidth: 'none' }}
            >
              {/* Không hiển thị danh mục Thuốc kê đơn trên Cửa hàng công khai */}
              {(['all', 'food', 'toys', 'accessories', 'care'] as const).map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategoryChange(cat)}
                    className="h-7 px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--primary)' : 'transparent',
                      color: active ? 'var(--on-primary)' : 'var(--text)',
                      boxShadow: active ? '0 2px 6px rgba(96,25,37,0.18)' : 'none',
                    }}
                  >
                    {CATEGORY_LABELS[cat][lang === 'vi' ? 'vi' : 'en']}
                  </button>
                );
              })}
            </div>

            {/* Right: Pet-Type Dropdown + Search + Sort Dropdown */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 w-full lg:w-auto">
              {/* Pet-type Dropdown (replaces redundant "Tất cả" pill row) */}
              <div className="order-2 lg:order-1 flex-1 sm:flex-none">
                <Select
                  items={petGroupItems}
                  value={activePetGroup}
                  onValueChange={(val) => {
                    if (val !== null) onPetGroupChange(val as ShopPetGroup | 'all');
                  }}
                >
                  <SelectTrigger
                    aria-label={lang === 'vi' ? 'Lọc theo loài thú cưng' : 'Filter by pet type'}
                    className="h-9! w-full sm:w-auto px-3 rounded-full text-xs font-bold border focus-visible:ring-2 focus-visible:ring-[#FF7F6B] cursor-pointer shrink-0"
                    style={{
                      backgroundColor:
                        activePetGroup !== 'all' ? 'var(--surface-2)' : 'var(--surface)',
                      borderColor:
                        activePetGroup !== 'all' ? 'var(--primary)' : 'var(--border)',
                      color: activePetGroup !== 'all' ? 'var(--primary)' : 'var(--text)',
                    }}
                  >
                    <SelectValue>
                      <span className="inline-flex items-center gap-1.5">
                        {selectedPetOption.icon}
                        <span>
                          {lang === 'vi'
                            ? selectedPetOption.labelVi
                            : selectedPetOption.labelEn}
                        </span>
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {PET_GROUP_OPTIONS.map((petOpt) => (
                      <SelectItem key={petOpt.id} value={petOpt.id}>
                        <span className="inline-flex items-center gap-2">
                          {petOpt.icon}
                          <span>{lang === 'vi' ? petOpt.labelVi : petOpt.labelEn}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Search Box (300ms debounced + clear ×) */}
              <div className="order-1 lg:order-2 relative basis-full sm:basis-auto sm:flex-1 lg:flex-none lg:w-44 xl:w-56 min-w-0">
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => onSearchInputChange(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Tìm theo tên, thương hiệu...'
                      : 'Search name, brand...'
                  }
                  aria-label={lang === 'vi' ? 'Tìm kiếm sản phẩm' : 'Search products'}
                  className="w-full h-9 pl-8 pr-7 rounded-full text-xs border focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={onClearSearch}
                    aria-label={lang === 'vi' ? 'Xóa từ khóa tìm kiếm' : 'Clear search'}
                    className="w-5 h-5 rounded-full flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 hover:bg-[var(--surface-2)] cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Sort Dropdown */}
              <div className="order-3 flex-1 sm:flex-none">
                <Select
                  items={sortItems}
                  value={sortBy}
                  onValueChange={(val) => {
                    if (val !== null) onSortByChange(val as SortOption);
                  }}
                >
                  <SelectTrigger
                    aria-label={lang === 'vi' ? 'Sắp xếp sản phẩm' : 'Sort products'}
                    className="h-9! w-full sm:w-auto px-3 rounded-full text-xs font-bold border focus-visible:ring-2 focus-visible:ring-[#FF7F6B] cursor-pointer shrink-0"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <SelectValue>{sortItems[sortBy]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="popular">
                      {lang === 'vi' ? 'Phổ biến nhất' : 'Most popular'}
                    </SelectItem>
                    <SelectItem value="price-asc">
                      {lang === 'vi' ? 'Giá thấp đến cao' : 'Price: Low to high'}
                    </SelectItem>
                    <SelectItem value="price-desc">
                      {lang === 'vi' ? 'Giá cao đến thấp' : 'Price: High to low'}
                    </SelectItem>
                    <SelectItem value="newest">
                      {lang === 'vi' ? 'Mới nhất' : 'Newest'}
                    </SelectItem>
                    <SelectItem value="discount">
                      {lang === 'vi' ? 'Giảm giá nhiều nhất' : 'Biggest discount'}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>

        {/* Removable Active Filter Chips under the toolbar ONLY when at least one is active */}
        {hasAnyActiveFilter && (
          <div className="flex flex-wrap items-center gap-2 px-1">
            {activeCategory !== 'all' && (
              <button
                type="button"
                onClick={() => onCategoryChange('all')}
                className="px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--primary)',
                }}
              >
                <span>{CATEGORY_LABELS[activeCategory][lang === 'vi' ? 'vi' : 'en']}</span>
                <X className="w-3 h-3" />
              </button>
            )}

            {activePetGroup !== 'all' && (
              <button
                type="button"
                onClick={() => onPetGroupChange('all')}
                className="px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--primary)',
                }}
              >
                <span>
                  {
                    PET_GROUP_OPTIONS.find((p) => p.id === activePetGroup)?.[
                      lang === 'vi' ? 'labelVi' : 'labelEn'
                    ]
                  }
                </span>
                <X className="w-3 h-3" />
              </button>
            )}

            {onlyOnSale && (
              <button
                type="button"
                onClick={() => onOnlyOnSaleChange(false)}
                className="px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--primary)',
                }}
              >
                <span>{lang === 'vi' ? 'Đang giảm giá' : 'On sale'}</span>
                <X className="w-3 h-3" />
              </button>
            )}

            {debouncedQuery.trim() !== '' && (
              <button
                type="button"
                onClick={onClearSearch}
                className="px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--primary)',
                }}
              >
                <span>&quot;{debouncedQuery}&quot;</span>
                <X className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={onClearAllFilters}
              className="text-xs font-extrabold underline ml-1 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-xs cursor-pointer"
              style={{ color: 'var(--primary)' }}
            >
              {lang === 'vi' ? 'Xóa tất cả' : 'Clear all'}
            </button>
          </div>
        )}

        {children}
      </div>

      {/* ================================================================= */}
      {/* 6. TRUST ROW (4 items, 2x2 grid on mobile)                        */}
      {/* ================================================================= */}
      <div
        className="rounded-3xl border p-6 sm:p-8 grid grid-cols-2 lg:grid-cols-4 gap-6"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        {[
          {
            icon: <Truck className="w-6 h-6" />,
            titleVi: 'Giao nhanh trong ngày',
            titleEn: 'Same-day delivery',
            descVi: 'Nội thành TP.HCM trong 2 giờ',
            descEn: 'Within 2 hours in HCMC',
          },
          {
            icon: <RefreshCw className="w-6 h-6" />,
            titleVi: 'Đổi trả trong 7 ngày',
            titleEn: '7-day easy returns',
            descVi: 'Hỗ trợ đổi mới tận nơi miễn phí',
            descEn: 'Free doorstep exchange',
          },
          {
            icon: <ShieldCheck className="w-6 h-6" />,
            titleVi: 'Hàng chính hãng',
            titleEn: '100% authentic',
            descVi: 'Kiểm định bởi bác sĩ thú y Animora',
            descEn: 'Verified by Animora veterinarians',
          },
          {
            icon: <CreditCard className="w-6 h-6" />,
            titleVi: 'Thanh toán khi nhận hàng',
            titleEn: 'Cash on delivery',
            descVi: 'Kiểm tra hàng trước khi thanh toán',
            descEn: 'Inspect your order upon arrival',
          },
        ].map((item, idx) => (
          <div key={idx} className="flex items-start gap-3.5">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--surface-2)',
                color: 'var(--primary)',
              }}
            >
              {item.icon}
            </div>
            <div>
              <h3
                className="font-heading text-sm sm:text-base font-bold leading-snug"
                style={{ color: 'var(--text)' }}
              >
                {lang === 'vi' ? item.titleVi : item.titleEn}
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {lang === 'vi' ? item.descVi : item.descEn}
              </p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
