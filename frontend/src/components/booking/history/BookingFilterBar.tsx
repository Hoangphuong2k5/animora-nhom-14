import React from 'react';
import { Search, Star, X } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Language } from '@/types';
import { BookingSortOrder, BookingTabCategory } from '@/utils/bookingHistoryUtils';

interface BookingFilterBarProps {
  lang: Language;
  activeTab: BookingTabCategory;
  upcomingCount: number;
  pastCount?: number;
  cancelledCount?: number;
  pendingReviewCount?: number;
  totalBookingsCount: number;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  selectedPetFilter: string;
  petFilterItems: Record<string, string>;
  userBookingPetNames: string[];
  sortOrder: BookingSortOrder;
  sortOrderItems: Record<BookingSortOrder, string>;
  onChangePetFilter: (pet: string) => void;
  onChangeSortOrder: (sort: BookingSortOrder) => void;
}

/**
 * Unified Control Bar cho cột chính trang Lịch hẹn của tôi:
 * - Hàng 1: Segmented Tabs có bộ đếm rõ ràng (Sắp tới, Đã qua, Đánh giá, Đã hủy).
 * - Hàng 2: Flex Search Bar (0 lỗi đè icon) + Bộ lọc Bé cưng + Sắp xếp.
 */
export const BookingFilterBar = ({
  lang,
  activeTab,
  upcomingCount,
  pastCount = 0,
  cancelledCount = 0,
  pendingReviewCount = 0,
  totalBookingsCount,
  searchQuery,
  onChangeSearchQuery,
  selectedPetFilter,
  petFilterItems,
  userBookingPetNames,
  sortOrder,
  sortOrderItems,
  onChangePetFilter,
  onChangeSortOrder,
}: BookingFilterBarProps) => {
  const isVi = lang === 'vi';

  const tabs: Array<{
    id: BookingTabCategory;
    labelVi: string;
    labelEn: string;
    badge?: number;
    badgeTestId?: string;
    withStar?: boolean;
  }> = [
    {
      id: 'upcoming',
      labelVi: 'Sắp tới',
      labelEn: 'Upcoming',
      badge: upcomingCount,
      badgeTestId: 'upcoming-tab-badge',
    },
    {
      id: 'past',
      labelVi: 'Đã qua',
      labelEn: 'Past',
      badge: pastCount > 0 ? pastCount : undefined,
    },
    {
      id: 'reviews',
      labelVi: 'Đánh giá',
      labelEn: 'Reviews',
      badge: pendingReviewCount > 0 ? pendingReviewCount : undefined,
      badgeTestId: 'reviews-tab-badge',
      withStar: true,
    },
    {
      id: 'cancelled',
      labelVi: 'Đã hủy',
      labelEn: 'Cancelled',
      badge: cancelledCount > 0 ? cancelledCount : undefined,
    },
  ];

  return (
    <div
      className="rounded-[22px] border p-3.5 space-y-3"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Row 1: Segmented Tabs */}
      <TabsList
        aria-label={isVi ? 'Phân loại lịch hẹn' : 'Appointment status tabs'}
        className="w-full h-auto! flex-wrap justify-start gap-1.5 p-1 rounded-2xl border-0"
        style={{ backgroundColor: 'var(--bg)' }}
      >
        {tabs.map((t) => {
          const isSelected = activeTab === t.id;
          return (
            <TabsTrigger
              key={t.id}
              value={t.id}
              id={`booking-tab-${t.id}`}
              data-testid={`booking-tab-${t.id}`}
              className="min-h-[40px] h-auto! px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer border-0 shadow-none text-[var(--text)] data-active:bg-[var(--primary)]! data-active:text-[var(--on-primary)]! focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
            >
              {t.withStar && <Star className="w-3.5 h-3.5 shrink-0" />}
              <span>{isVi ? t.labelVi : t.labelEn}</span>
              {typeof t.badge === 'number' && (
                <span
                  data-testid={t.badgeTestId}
                  className="px-1.5 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums"
                  style={{
                    backgroundColor: isSelected
                      ? 'rgba(255,255,255,0.22)'
                      : 'var(--surface)',
                    color: isSelected ? 'var(--on-primary)' : 'var(--primary)',
                  }}
                >
                  {t.badge}
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>

      {/* Row 2: Flex Search Bar + Pet & Sort Filters */}
      {totalBookingsCount > 0 && (
        <div
          data-testid="booking-filters-bar"
          className="flex flex-col sm:flex-row sm:items-center gap-2.5"
        >
          <div
            className="flex-1 flex items-center gap-2.5 h-[42px] px-3.5 rounded-xl border transition-shadow focus-within:ring-2 focus-within:ring-[var(--coral)]"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
            }}
          >
            <Search
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              data-testid="bookings-search-input"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              aria-label={
                isVi
                  ? 'Tìm theo mã đặt lịch, dịch vụ, bé cưng hoặc chuyên viên'
                  : 'Search by code, service, pet, or specialist'
              }
              placeholder={
                isVi
                  ? 'Tìm mã lịch (DL-...), dịch vụ, tên bé hoặc chuyên viên...'
                  : 'Search booking code, service, pet, or specialist...'
              }
              className="w-full min-w-0 bg-transparent text-xs sm:text-sm outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text)' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearchQuery('')}
                aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5 shrink-0 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {totalBookingsCount > 1 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {userBookingPetNames.length > 1 && (
                <Select
                  items={petFilterItems}
                  value={selectedPetFilter}
                  onValueChange={(val) => {
                    if (val !== null) onChangePetFilter(val);
                  }}
                >
                  <SelectTrigger
                    id="booking-pet-filter"
                    data-testid="booking-pet-filter-select"
                    aria-label={isVi ? 'Lọc theo bé cưng' : 'Filter by pet'}
                    className="h-[42px]! px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer focus-visible:ring-2 focus-visible:ring-[#FF7F6B]"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {isVi ? 'Tất cả các bé' : 'All pets'}
                    </SelectItem>
                    {userBookingPetNames.map((petName) => (
                      <SelectItem key={petName} value={petName}>
                        {isVi ? `Bé ${petName}` : petName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {activeTab !== 'reviews' && (
                <Select
                  items={sortOrderItems}
                  value={sortOrder}
                  onValueChange={(val) => {
                    if (val !== null) onChangeSortOrder(val as BookingSortOrder);
                  }}
                >
                  <SelectTrigger
                    id="booking-sort-select"
                    data-testid="booking-sort-select"
                    aria-label={isVi ? 'Sắp xếp lịch hẹn' : 'Sort appointments'}
                    className="h-[42px]! px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer focus-visible:ring-2 focus-visible:ring-[#FF7F6B]"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nearest">
                      {isVi ? 'Gần nhất' : 'Nearest'}
                    </SelectItem>
                    <SelectItem value="farthest">
                      {isVi ? 'Xa nhất' : 'Farthest'}
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
