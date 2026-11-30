'use client';

import React from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  PawPrint,
  Star,
} from 'lucide-react';
import type { Language } from '@/types';
import {
  ServiceEntity,
  formatServicePrice,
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
      className="group h-full rounded-[24px] border p-6 sm:p-7 flex flex-col justify-between gap-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Top: Icon + Category + Rating + Title */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 shadow-xs"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <ServiceIcon type={srv.icon} className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border"
                  style={{
                    backgroundColor: isSpa
                      ? 'rgba(255, 127, 107, 0.14)'
                      : 'var(--surface-2)',
                    borderColor: isSpa
                      ? 'rgba(255, 127, 107, 0.35)'
                      : 'var(--border)',
                    color: isSpa ? '#C2410C' : 'var(--primary)',
                  }}
                >
                  {srv.categoryLabel[lang]}
                </span>

                <span
                  data-testid={`service-card-rating-${srv.slug}`}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  <span>{ratingSummary.averageRating.toFixed(1)}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    ({ratingSummary.totalCount})
                  </span>
                </span>
              </div>

              <h2 className="font-heading text-xl sm:text-[23px] font-extrabold leading-snug">
                <a
                  href={`/dich-vu/${srv.slug}`}
                  onClick={(e) => onOpenServiceDetail(srv.slug, e)}
                  className="hover:underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded"
                  style={{ color: 'var(--primary)' }}
                >
                  {srv.name[lang]}
                </a>
              </h2>
            </div>
          </div>
        </div>

        <p
          className="font-body text-sm sm:text-[15px] leading-relaxed line-clamp-2"
          style={{ color: 'var(--text-muted)' }}
        >
          {srv.shortDescription[lang]}
        </p>

        {/* 2 Quick Highlights */}
        {highlights.length > 0 && (
          <ul
            className="space-y-1.5 p-3.5 rounded-2xl border"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
            }}
          >
            {highlights.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs sm:text-[13px] font-semibold leading-snug"
                style={{ color: 'var(--text)' }}
              >
                <CheckCircle2
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--coral)' }}
                />
                <span className="line-clamp-1">{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Bottom: Metadata + Price + Independent Actions */}
      <div className="space-y-4">
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--coral)' }} />
            <span>{srv.duration[lang]}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <PawPrint className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
            <span className="truncate max-w-[200px] sm:max-w-[240px]">
              {srv.suitablePets[lang]}
            </span>
          </span>
          <span
            className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ml-auto"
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

        <div
          className="pt-4 border-t flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <span
              className="block text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi ? 'Chi phí tiêu chuẩn' : 'Starting at'}
            </span>
            <span
              className="font-heading text-xl font-extrabold leading-tight tabular-nums"
              style={{ color: 'var(--primary)' }}
            >
              {isVi ? `Từ ${priceText}` : `From ${priceText}`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`/dich-vu/${srv.slug}`}
              onClick={(e) => onOpenServiceDetail(srv.slug, e)}
              className="btn-secondary min-h-[44px] px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>{isVi ? 'Xem chi tiết' : 'Details'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              data-testid={`card-book-service-btn-${srv.slug}`}
              onClick={() => onBookService(srv.slug)}
              className="btn-primary min-h-[44px] px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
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

