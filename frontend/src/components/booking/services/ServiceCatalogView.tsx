'use client';

import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ClipboardCheck,
  HeartHandshake,
  Phone,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Booking, Language } from '@/types';
import { useLiveClinicSettings } from '@/hooks/portal/useLiveClinicSettings';
import {
  SERVICE_CATEGORIES,
  ServiceCategoryId,
  ServiceEntity,
} from '@/data/servicesData';
import type { LiveServiceEntity } from '@/services/animora/serviceApi';
import type { ServiceRatingSummary } from '@/utils/serviceReviewHelpers';
import { ServiceCatalogCard } from './ServiceCatalogCard';
import { ServiceSpecialistStrip } from './ServiceSpecialistStrip';

interface ServiceCatalogViewProps {
  lang: Language;
  bookings?: Booking[];
  selectedCategory: ServiceCategoryId;
  filteredServices: Array<ServiceEntity & Partial<LiveServiceEntity>>;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectCategory: (cat: ServiceCategoryId) => void;
  onOpenServiceDetail: (slug: string, e?: React.MouseEvent) => void;
  onBookService: (serviceSlug?: string, doctorId?: string) => void;
}

function buildLiveRatingSummary(
  srv: ServiceEntity & Partial<LiveServiceEntity>
): ServiceRatingSummary {
  const totalCount = Number(srv.reviewCount ?? 0);
  const averageRating = totalCount > 0 ? Number(srv.ratingAvg ?? 5) : 0;
  return {
    averageRating,
    totalCount,
    distribution: { 5: totalCount, 4: 0, 3: 0, 2: 0, 1: 0 },
  };
}

export const ServiceCatalogView = ({
  lang,
  bookings = [],
  selectedCategory,
  filteredServices,
  isLoading = false,
  error = null,
  onRetry,
  onSelectCategory,
  onOpenServiceDetail,
  onBookService,
}: ServiceCatalogViewProps) => {
  const isVi = lang === 'vi';
  const liveSettings = useLiveClinicSettings();
  const [serviceQuery, setServiceQuery] = useState('');

  const displayedServices = useMemo(() => {
    const q = serviceQuery.trim().toLowerCase();
    if (!q) return filteredServices;
    return filteredServices.filter((srv) => {
      const haystack = [
        srv.name.vi,
        srv.name.en,
        srv.shortDescription.vi,
        srv.shortDescription.en,
        srv.suitablePets.vi,
        srv.suitablePets.en,
        ...srv.included.vi,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [filteredServices, serviceQuery]);

  const trustHighlights = [
    {
      icon: HeartHandshake,
      titleVi: 'Phòng khám Fear-Free',
      titleEn: 'Fear-Free Rooms',
      descVi: 'Cách âm theo loài, giảm tối đa căng thẳng',
      descEn: 'Species-separated, stress-free rooms',
    },
    {
      icon: Scale,
      titleVi: 'Giá rõ theo cân nặng',
      titleEn: 'Weight-Tier Pricing',
      descVi: 'Niêm yết minh bạch trước khi thực hiện',
      descEn: 'Clear pricing before every session',
    },
    {
      icon: ClipboardCheck,
      titleVi: 'Sổ sức khỏe tự động',
      titleEn: 'Digital Pet Passport',
      descVi: 'Đồng bộ lịch khám, tiêm phòng & cân nặng',
      descEn: 'Auto-synced checkups, vaccines & weight',
    },
    {
      icon: ShieldCheck,
      titleVi: 'Đánh giá xác thực 100%',
      titleEn: '100% Verified Reviews',
      descVi: 'Chỉ từ khách đã hoàn thành buổi hẹn',
      descEn: 'Only from completed Animora visits',
    },
  ];

  return (
    <div data-testid="page-services" className="pt-24 pb-20 space-y-12">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* 1. Hero Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <span
              data-testid="services-page-eyebrow"
              className="block uppercase font-bold"
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: '13px',
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: 'var(--primary)',
              }}
            >
              {isVi ? 'DỊCH VỤ THÚ CƯNG' : 'PET SERVICES'}
            </span>
            <h1
              data-testid="services-page-title"
              className="font-heading font-extrabold leading-[1.14] tracking-[-0.02em]"
              style={{
                fontSize: 'clamp(32px, 4vw, 48px)',
                color: 'var(--primary)',
              }}
            >
              {isVi
                ? 'Chăm sóc thú y & Spa của bé'
                : "Your pet's veterinary & spa care"}
            </h1>
            <p
              data-testid="services-page-subtitle"
              className="text-base sm:text-[18px] leading-relaxed font-normal"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi
                ? 'Khám định kỳ, tiêm chủng, nha khoa và spa thảo mộc chuẩn quốc tế cho từng bé.'
                : 'Preventive checkups, vaccinations, dental care, and herbal spa for each pet.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start md:self-auto shrink-0">
            <a
              href="#specialists-directory"
              className="btn-secondary min-h-[46px] px-5 py-2.5 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isVi ? 'Xem đội ngũ BS & NVCS' : 'Meet specialists'}</span>
            </a>
            <button
              type="button"
              data-testid="services-page-top-book-btn"
              onClick={() => onBookService()}
              className="btn-primary min-h-[46px] px-6 py-2.5 text-[15px] font-extrabold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>{isVi ? 'Đặt lịch hẹn ngay' : 'Book Appointment'}</span>
            </button>
          </div>
        </header>

        {/* 2. Customer Trust Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {trustHighlights.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="rounded-2xl border px-4 py-3.5 flex items-start gap-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    color: 'var(--primary)',
                  }}
                >
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <p
                    className="text-xs sm:text-sm font-extrabold leading-snug"
                    style={{ color: 'var(--text)' }}
                  >
                    {isVi ? item.titleVi : item.titleEn}
                  </p>
                  <p
                    className="text-[11.5px] leading-snug mt-0.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {isVi ? item.descVi : item.descEn}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* 3. Category Tabs + Quick Service Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <Tabs
            value={selectedCategory}
            onValueChange={(val) => {
              if (val) onSelectCategory(val as ServiceCategoryId);
            }}
          >
            <TabsList
              aria-label={
                isVi ? 'Lọc danh mục dịch vụ' : 'Filter services by category'
              }
              className="h-auto! flex-wrap justify-start gap-2 p-1.5 rounded-2xl border bg-[var(--surface)] border-[var(--border)]"
            >
              {SERVICE_CATEGORIES.map((cat) => (
                <TabsTrigger
                  key={cat.id}
                  value={cat.id}
                  data-testid={`services-cat-${cat.id}`}
                  className="min-h-[40px] h-auto px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap cursor-pointer text-[var(--text-muted)] hover:text-[var(--text)] data-active:bg-[var(--primary)]! data-active:text-[var(--on-primary)]! data-active:shadow-sm transition-all"
                >
                  {isVi ? cat.labelVi : cat.labelEn}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className="flex-1 sm:w-80 flex items-center gap-2.5 h-[44px] px-3.5 rounded-[14px] border transition-shadow focus-within:ring-2 focus-within:ring-[var(--coral)]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <Search
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                data-testid="services-search-input"
                value={serviceQuery}
                onChange={(e) => setServiceQuery(e.target.value)}
                aria-label={isVi ? 'Tìm kiếm dịch vụ' : 'Search services'}
                placeholder={
                  isVi
                    ? 'Tìm dịch vụ (VD: tiêm phòng, spa, thỏ...)'
                    : 'Search services (e.g. vaccine, spa, cat...)'
                }
                className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-[var(--text-muted)]"
                style={{ color: 'var(--text)' }}
              />
              {serviceQuery && (
                <button
                  type="button"
                  onClick={() => setServiceQuery('')}
                  aria-label={isVi ? 'Xóa từ khóa tìm kiếm' : 'Clear search'}
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5 shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span
              role="status"
              aria-live="polite"
              className="text-xs font-bold whitespace-nowrap"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi
                ? `${displayedServices.length} dịch vụ`
                : `${displayedServices.length} ${displayedServices.length === 1 ? 'service' : 'services'}`}
            </span>
          </div>
        </div>

        {/* 4. Services Grid (Loading / Error / Empty / Success) */}
        {isLoading && displayedServices.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-[20px] border overflow-hidden animate-pulse"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <div
                  className="h-40 w-full"
                  style={{ backgroundColor: 'var(--surface-2)' }}
                />
                <div className="p-4 space-y-3">
                  <div
                    className="h-4 w-2/3 rounded-full"
                    style={{ backgroundColor: 'var(--surface-2)' }}
                  />
                  <div
                    className="h-3 w-full rounded-full"
                    style={{ backgroundColor: 'var(--surface-2)' }}
                  />
                  <div
                    className="h-9 w-full rounded-xl"
                    style={{ backgroundColor: 'var(--surface-2)' }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : error && displayedServices.length === 0 ? (
          <div
            className="rounded-[24px] border p-10 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <p className="text-sm font-bold text-red-600 dark:text-red-400">
              {error}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="btn-primary min-h-[42px] px-5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isVi ? 'Thử tải lại' : 'Retry'}</span>
              </button>
            )}
          </div>
        ) : displayedServices.length === 0 ? (
          <div
            className="rounded-[24px] border p-10 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <h2
              className="font-heading text-xl font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {isVi
                ? 'Không tìm thấy dịch vụ phù hợp'
                : 'No matching services found'}
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Thử xóa từ khóa hoặc chuyển sang tab Tất cả dịch vụ.'
                : 'Try clearing your search or switching back to All Services.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setServiceQuery('');
                onSelectCategory('all');
              }}
              className="btn-secondary min-h-[42px] px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isVi ? 'Xem tất cả dịch vụ' : 'Show all services'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
            {displayedServices.map((srv) => (
              <ServiceCatalogCard
                key={srv.slug}
                srv={srv}
                lang={lang}
                ratingSummary={buildLiveRatingSummary(srv)}
                onOpenServiceDetail={onOpenServiceDetail}
                onBookService={onBookService}
              />
            ))}
          </div>
        )}

        {/* 5. Shared Specialist Directory (Vets & Care Staff + Reviews Modal) */}
        <ServiceSpecialistStrip
          lang={lang}
          bookings={bookings}
          variant="directory"
          categoryFilter={selectedCategory}
          onBookService={onBookService}
        />

        {/* 6. Consultation Help Banner */}
        <div
          className="rounded-[24px] border p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="space-y-1 max-w-2xl">
            <h2
              className="font-heading text-xl sm:text-2xl font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {isVi
                ? 'Chưa chắc bé cần gói khám hay chăm sóc nào?'
                : 'Not sure which service fits your pet best?'}
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Đội ngũ Bác sĩ & Lễ tân Animora sẵn sàng tư vấn miễn phí theo giống loài, độ tuổi và tình trạng hiện tại của bé.'
                : 'Our veterinary team is happy to recommend the right checkup or spa package based on your pet’s age and needs.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={liveSettings.phoneHref}
              className="btn-secondary min-h-[46px] px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>{liveSettings.clinic.hotline}</span>
            </a>
            <button
              type="button"
              onClick={() => onBookService('kham-tong-quat')}
              className="btn-primary min-h-[46px] px-6 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>{isVi ? 'Đặt lịch tư vấn khám' : 'Book a checkup'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
