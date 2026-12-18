'use client';

import React, { useMemo, useState } from 'react';
import {
  ShoppingBag,
  Sparkles,
  CalendarCheck,
  ArrowRight,
  Stethoscope,
} from 'lucide-react';
import { Product, Language, PageId } from '@/types';
import { isPublicShopProduct } from '@/data/shopData';
import { formatServicePrice } from '@/data/servicesData';
import { useSyncedActiveServices } from '@/hooks/booking/useSyncedActiveServices';
import { translations } from '@/data/translations';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

interface SearchModalProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onNavigate?: (page: PageId) => void;
  onNavigateUrl?: (path: string) => void;
}

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export const SearchModal = ({
  lang,
  isOpen,
  onClose,
  products,
  onNavigate,
  onNavigateUrl,
}: SearchModalProps) => {
  const [query, setQuery] = useState('');
  const t = translations[lang].common;
  const activeServices = useSyncedActiveServices();

  const normalizedQuery = normalizeSearchText(query);

  const matchingServices = useMemo(() => {
    if (!normalizedQuery) return [];
    return activeServices.filter((srv) => {
      const hay = normalizeSearchText(
        [
          srv.name.vi,
          srv.name.en,
          srv.shortDescription.vi,
          srv.shortDescription.en,
          srv.categoryLabel.vi,
          srv.categoryLabel.en,
          srv.suitablePets.vi,
          srv.suitablePets.en,
        ].join(' ')
      );
      return hay.includes(normalizedQuery);
    });
  }, [activeServices, normalizedQuery]);

  const matchingProducts = useMemo(() => {
    if (!normalizedQuery) return [];
    return products.filter((prod) => {
      if (!isPublicShopProduct(prod)) return false;
      const hay = normalizeSearchText(
        [
          prod.name,
          prod.nameEn || '',
          prod.brand || '',
          prod.category,
          prod.description,
          prod.descriptionEn || '',
        ].join(' ')
      );
      return hay.includes(normalizedQuery);
    });
  }, [products, normalizedQuery]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  const handleSelectPage = (page: PageId) => {
    onNavigate?.(page);
    handleClose();
  };

  const handleSelectUrl = (path: string, fallbackPage: PageId) => {
    if (onNavigateUrl) {
      onNavigateUrl(path);
    } else {
      onNavigate?.(fallbackPage);
    }
    handleClose();
  };

  const hasResults = matchingServices.length > 0 || matchingProducts.length > 0;
  const searchPlaceholder =
    lang === 'vi'
      ? 'Tìm dịch vụ thú y, spa hoặc sản phẩm...'
      : 'Search vet services, spa, or products...';

  return (
    <CommandDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      title={lang === 'vi' ? 'Tìm kiếm nhanh Animora' : 'Animora Quick Search'}
      description={searchPlaceholder}
      className="sm:max-w-xl rounded-2xl! border border-border bg-popover text-popover-foreground shadow-2xl"
    >
      <Command
        shouldFilter={false}
        className="bg-popover text-popover-foreground rounded-2xl!"
      >
        <CommandInput
          value={query}
          onValueChange={setQuery}
          placeholder={searchPlaceholder}
        />

        <CommandList className="max-h-96 p-2 scrollbar-thin">
          {!normalizedQuery ? (
            <CommandGroup
              heading={
                lang === 'vi'
                  ? 'Khám phá nhanh hệ sinh thái Animora'
                  : 'Explore Animora'
              }
            >
              <CommandItem
                value="services-booking"
                onSelect={() => handleSelectPage('services')}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl cursor-pointer data-selected:bg-primary/8 dark:data-selected:bg-(--coral)/15"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-8 rounded-xl bg-primary/10 dark:bg-(--coral)/20 text-primary dark:text-(--coral) flex items-center justify-center shrink-0">
                    <CalendarCheck className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground">
                      {lang === 'vi'
                        ? 'Dịch vụ Thú y & Spa Chăm sóc'
                        : 'Veterinary & Botanical Spa Services'}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {lang === 'vi'
                        ? 'Khám tổng quát, tiêm phòng, spa thảo mộc & đặt lịch nhanh'
                        : 'Checkups, vaccines, herbal spa & quick scheduling'}
                    </p>
                  </div>
                </div>
                <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
              </CommandItem>

              <CommandItem
                value="pet-shop"
                onSelect={() => handleSelectPage('shop')}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl cursor-pointer data-selected:bg-primary/8 dark:data-selected:bg-(--coral)/15"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-8 rounded-xl bg-primary/10 dark:bg-(--coral)/20 text-primary dark:text-(--coral) flex items-center justify-center shrink-0">
                    <Sparkles className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground">
                      {lang === 'vi'
                        ? 'Cửa hàng vật phẩm thú cưng'
                        : 'Pet Care Shop'}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {lang === 'vi'
                        ? 'Hạt dinh dưỡng, phụ kiện, đồ chơi chính hãng'
                        : 'Nutrition, accessories & curated toys'}
                    </p>
                  </div>
                </div>
                <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
              </CommandItem>
            </CommandGroup>
          ) : !hasResults ? (
            <CommandEmpty className="py-10 text-center text-xs text-muted-foreground">
              {t.noSearchResults} &ldquo;
              <span className="font-bold text-(--coral)">{query}</span>&rdquo;
            </CommandEmpty>
          ) : (
            <>
              {matchingServices.length > 0 && (
                <CommandGroup
                  heading={`${lang === 'vi' ? 'Dịch vụ' : 'Services'} (${matchingServices.length})`}
                >
                  {matchingServices.map((srv) => (
                    <CommandItem
                      key={srv.slug}
                      value={`srv-${srv.slug}-${srv.name[lang]}`}
                      onSelect={() =>
                        handleSelectUrl(
                          `/dich-vu/${encodeURIComponent(srv.slug)}`,
                          'services'
                        )
                      }
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl cursor-pointer data-selected:bg-primary/8 dark:data-selected:bg-(--coral)/15"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Stethoscope className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-foreground truncate">
                            {srv.name[lang]}
                          </p>
                          <p className="price-number text-[11px] font-bold text-(--coral)">
                            {lang === 'vi'
                              ? `Từ ${formatServicePrice(srv.priceFrom)} · ${srv.duration.vi}`
                              : `From ${formatServicePrice(srv.priceFrom)} · ${srv.duration.en}`}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {matchingProducts.length > 0 && (
                <CommandGroup
                  heading={`${
                    lang === 'vi' ? 'Sản phẩm' : 'Products'
                  } (${matchingProducts.length})`}
                >
                  {matchingProducts.map((prod) => (
                    <CommandItem
                      key={prod.id}
                      value={`prod-${prod.id}-${prod.name}`}
                      onSelect={() =>
                        handleSelectUrl(
                          `/cua-hang/${encodeURIComponent(prod.slug || prod.id)}`,
                          'shop'
                        )
                      }
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl cursor-pointer data-selected:bg-primary/8 dark:data-selected:bg-(--coral)/15"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <img
                          loading="lazy"
                          decoding="async"
                          src={prod.image}
                          alt={prod.name}
                          className="size-9 rounded-xl object-cover border border-border shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-foreground truncate">
                            {lang === 'en' && prod.nameEn ? prod.nameEn : prod.name}
                          </p>
                          <p className="price-number text-[11px] font-bold text-(--coral) tabular-nums">
                            {prod.price.toLocaleString('vi-VN')}đ
                          </p>
                        </div>
                      </div>
                      <ShoppingBag className="size-3.5 text-muted-foreground shrink-0" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </>
          )}
        </CommandList>

        <div className="flex items-center justify-between px-3 py-2 border-t border-border bg-muted/30 text-[10px] text-muted-foreground">
          <span>
            {lang === 'vi'
              ? 'Gõ từ khóa (vd: Tiêm phòng, Spa, Hạt, Pate) • ↑↓ chọn • Enter mở'
              : 'Type keywords (e.g., Vaccine, Spa, Kibble) • ↑↓ navigate • Enter open'}
          </span>
          <span className="font-mono">ESC</span>
        </div>
      </Command>
    </CommandDialog>
  );
};
