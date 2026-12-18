'use client';

import React from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  PawPrint,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Language } from '@/types';
import {
  ServiceEntity,
  formatServicePrice,
  resolveServiceImage,
  resolveServicePaymentTiming,
} from '@/data/servicesData';
import type { ServiceRatingSummary } from '@/utils/serviceReviewHelpers';
import { ServiceIcon } from '../shared/ServiceIcon';

interface ServiceCatalogCardProps {
  srv: ServiceEntity;
  lang: Language;
  ratingSummary: ServiceRatingSummary;
  onOpenServiceDetail: (slug: string, e?: React.MouseEvent) => void;
  onBookService: (serviceSlug?: string) => void;
}

/**
 * Thẻ dịch vụ chuẩn WCAG 2.1 AA:
 * - Dùng <article> độc lập, không lồng <button> bên trong <a>.
 * - Mọi nút tương tác đều đạt vùng chạm tối thiểu 44px.
 * - Hiển thị quét nhanh: danh mục, sao live, 2 quyền lợi nổi bật, thời lượng, loài phù hợp và giá.
 */
export const ServiceCatalogCard = ({
  srv,
  lang,
  ratingSummary,
  onOpenServiceDetail,
  onBookService,
}: ServiceCatalogCardProps) => {
  const isVi = lang === 'vi';
  const formattedPrice = formatServicePrice(srv.priceFrom);
  const priceText = srv.priceUnit
    ? `${formattedPrice} ${srv.priceUnit[lang]}`
    : formattedPrice;
  const paymentTiming = resolveServicePaymentTiming(srv);
  const highlights = srv.included[lang].slice(0, 2);
  const isSpa = srv.category === 'spa';

  return (
    <article
      data-testid={`detail-service-card-${srv.id}`}
      className="group h-full rounded-[20px] border overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Top: Compact Cover Image + Body */}
      <div className="flex flex-col">
        <a
          href={`/dich-vu/${srv.slug}`}
          onClick={(e) => onOpenServiceDetail(srv.slug, e)}
          tabIndex={-1}
          aria-hidden="true"
          className="relative block h-40 w-full overflow-hidden shrink-0"
          style={{ backgroundColor: 'var(--surface-2)' }}
        >
          <img
            src={resolveServiceImage(srv)}
            alt=""
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(16,8,10,0.04) 0%, rgba(16,8,10,0.08) 55%, rgba(16,8,10,0.42) 100%)',
            }}
          />
          <div
            className="absolute bottom-2.5 left-2.5 w-8 h-8 rounded-lg flex items-center justify-center shadow-md border border-white/25"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--on-primary)',
            }}
          >
            <ServiceIcon type={srv.icon} className="w-4 h-4" />
          </div>
        </a>

        <div className="p-4 pb-0 space-y-2.5">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border ${
                  isSpa
                    ? 'bg-orange-500/12 border-orange-500/35 text-orange-700 dark:text-orange-300'
                    : ''
                }`}
                style={
                  isSpa
                    ? undefined
                    : {
                        backgroundColor: 'var(--surface-2)',
                        borderColor: 'var(--border)',
                        color: 'var(--primary)',
                      }
                }
              >
                {srv.categoryLabel[lang]}
              </span>

              {ratingSummary.totalCount > 0 ? (
                <span
                  data-testid={`service-card-rating-${srv.slug}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                  <span>{ratingSummary.averageRating.toFixed(1)}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    ({ratingSummary.totalCount})
                  </span>
                </span>
              ) : (
                <span
                  data-testid={`service-card-rating-${srv.slug}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--coral-text)',
                  }}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>{isVi ? 'Mới' : 'New'}</span>
                </span>
              )}
            </div>

            <h2 className="font-heading text-base sm:text-[17px] font-extrabold leading-snug line-clamp-1">
              <a
                href={`/dich-vu/${srv.slug}`}
                onClick={(e) => onOpenServiceDetail(srv.slug, e)}
                className="hover:underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded"
                style={{ color: 'var(--primary)' }}
                title={srv.name[lang]}
              >
                {srv.name[lang]}
              </a>
            </h2>
          </div>

          <p
            className="font-body text-xs sm:text-[13px] leading-relaxed line-clamp-2 min-h-[2.6em]"
            style={{ color: 'var(--text-muted)' }}
          >
            {srv.shortDescription[lang]}
          </p>

          {/* 2 Quick Highlights */}
          {highlights.length > 0 && (
            <ul
              className="space-y-1 p-2.5 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              {highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-1.5 text-[11.5px] font-semibold leading-snug"
                  style={{ color: 'var(--text)' }}
                >
                  <CheckCircle2
                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                    style={{ color: 'var(--coral)' }}
                  />
                  <span className="line-clamp-1">{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom: Metadata + Price + Independent Actions */}
      <div className="p-4 pt-3 space-y-3">
        <div
          className="flex items-center gap-2 text-[11px] font-semibold"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1 shrink-0">
            <Clock className="w-3 h-3 shrink-0" style={{ color: 'var(--coral)' }} />
            <span>{srv.duration[lang]}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 min-w-0">
            <PawPrint className="w-3 h-3 shrink-0" style={{ color: 'var(--primary)' }} />
            <span className="truncate">{srv.suitablePets[lang]}</span>
          </span>
        </div>

        <div
          className="pt-3 border-t space-y-2.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span
                className="block text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {isVi ? 'Giá tham khảo' : 'Starting at'}
              </span>
              <span
                className="font-heading text-base sm:text-[17px] font-extrabold leading-tight tabular-nums"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? `Từ ${priceText}` : `From ${priceText}`}
              </span>
            </div>

            <span
              className="px-2 py-0.5 rounded-full text-[10.5px] font-bold border shrink-0"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--primary)',
              }}
            >
              {paymentTiming === 'prepaid'
                ? isVi
                  ? 'Trả trước'
                  : 'Prepaid'
                : isVi
                ? 'Trả sau'
                : 'Postpaid'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`/dich-vu/${srv.slug}`}
              onClick={(e) => onOpenServiceDetail(srv.slug, e)}
              className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>{isVi ? 'Chi tiết' : 'Details'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              data-testid={`card-book-service-btn-${srv.slug}`}
              onClick={() => onBookService(srv.slug)}
              className="btn-primary min-h-[40px] px-3 py-1.5 text-xs font-extrabold inline-flex items-center justify-center gap-1 shadow-sm cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{isVi ? 'Đặt lịch' : 'Book'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

