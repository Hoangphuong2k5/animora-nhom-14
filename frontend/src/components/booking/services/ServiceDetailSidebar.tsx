'use client';

import React from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  PawPrint,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import type { Language } from '@/types';
import { useLiveClinicSettings } from '@/hooks/portal/useLiveClinicSettings';
import {
  ServiceEntity,
  ServicePriceRow,
  formatServicePrice,
  resolveServicePaymentTiming,
} from '@/data/servicesData';
import type { ServiceRatingSummary } from '@/utils/serviceReviewHelpers';

interface ServiceDetailSidebarProps {
  lang: Language;
  activeService: ServiceEntity;
  serviceRating: ServiceRatingSummary;
  selectedWeightRow?: ServicePriceRow;
  onBookFromDetail: (srv: ServiceEntity) => void;
}

export const ServiceDetailSidebar = ({
  lang,
  activeService,
  serviceRating,
  selectedWeightRow,
  onBookFromDetail,
}: ServiceDetailSidebarProps) => {
  const isVi = lang === 'vi';
  const liveSettings = useLiveClinicSettings();
  const displayPriceValue = selectedWeightRow?.price ?? activeService.priceFrom;
  const priceFormatted = formatServicePrice(displayPriceValue);
  const priceWithUnit = activeService.priceUnit
    ? `${priceFormatted} ${activeService.priceUnit[lang]}`
    : priceFormatted;
  const paymentTiming = resolveServicePaymentTiming(activeService);

  return (
    <aside
      className="hidden lg:block lg:col-span-4 sticky space-y-4"
      style={{ top: 'calc(var(--nav-h) + 68px)' }}
    >
      <div
        className="rounded-[24px] border p-6 sm:p-7 space-y-5"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div
          className="space-y-2 pb-5 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs font-extrabold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi ? 'Tóm tắt dịch vụ' : 'Service Summary'}
            </span>
            <a
              href="#service-reviews"
              className="inline-flex items-center gap-1 text-xs font-extrabold hover:underline"
              style={{ color: 'var(--primary)' }}
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              <span>{serviceRating.averageRating.toFixed(1)}</span>
              <span style={{ color: 'var(--text-muted)' }}>
                ({serviceRating.totalCount})
              </span>
            </a>
          </div>

          <h3
            className="font-heading text-2xl font-extrabold leading-snug"
            style={{ color: 'var(--primary)' }}
          >
            {activeService.name[lang]}
          </h3>

          <div className="pt-1 space-y-0.5">
            {selectedWeightRow && (
              <span
                className="block text-xs font-bold"
                style={{ color: 'var(--text-muted)' }}
              >
                {isVi
                  ? `Ước tính (${selectedWeightRow.weightRangeVi}):`
                  : `Estimate (${selectedWeightRow.weightRangeEn}):`}
              </span>
            )}
            <span
              data-testid="sidebar-estimated-price"
              className="font-heading text-3xl font-extrabold tabular-nums"
              style={{ color: 'var(--primary)' }}
            >
              {selectedWeightRow
                ? priceWithUnit
                : isVi
                ? `Từ ${priceWithUnit}`
                : `From ${priceWithUnit}`}
            </span>
          </div>
        </div>

        {/* Key Facts */}
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <dt
              className="inline-flex items-center gap-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <Clock className="w-4 h-4 shrink-0" style={{ color: 'var(--coral)' }} />
              <span>{isVi ? 'Thời lượng:' : 'Duration:'}</span>
            </dt>
            <dd className="font-bold" style={{ color: 'var(--text)' }}>
              {activeService.duration[lang]}
            </dd>
          </div>

          <div className="flex items-start justify-between gap-3">
            <dt
              className="inline-flex items-center gap-1.5 shrink-0"
              style={{ color: 'var(--text-muted)' }}
            >
              <PawPrint className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
              <span>{isVi ? 'Loài phù hợp:' : 'Suitable for:'}</span>
            </dt>
            <dd className="font-bold text-right" style={{ color: 'var(--text)' }}>
              {activeService.suitablePets[lang]}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2">
            <dt
              className="inline-flex items-center gap-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <CreditCard className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
              <span>{isVi ? 'Thanh toán:' : 'Payment:'}</span>
            </dt>
            <dd className="font-bold" style={{ color: 'var(--text)' }}>
              {paymentTiming === 'prepaid'
                ? isVi
                  ? 'Trả trước'
                  : 'Prepaid'
                : isVi
                ? 'Trả sau tại quầy'
                : 'Postpaid'}
            </dd>
          </div>
        </dl>

        {/* Policy Guarantees */}
        <div
          className="p-3.5 rounded-2xl border space-y-2 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--text-muted)',
          }}
        >
          <div className="flex items-start gap-2">
            <ShieldCheck
              className="w-4 h-4 shrink-0 mt-0.5"
              style={{ color: 'var(--primary)' }}
            />
            <span>
              {isVi
                ? 'Đổi giờ hoặc hủy miễn phí khi còn ≥ 3 giờ trước lịch hẹn.'
                : 'Free reschedule or cancellation ≥ 3h before appointment.'}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2
              className="w-4 h-4 shrink-0 mt-0.5"
              style={{ color: 'var(--coral)' }}
            />
            <span>
              {isVi
                ? 'Tự động lưu lịch sử chăm sóc vào Sổ sức khỏe của bé.'
                : 'Visit history automatically saved to your pet’s passport.'}
            </span>
          </div>
        </div>

        {/* CTAs */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            data-testid="sidebar-book-service-btn"
            onClick={() => onBookFromDetail(activeService)}
            className="btn-primary w-full min-h-[48px] py-3 px-6 text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-md cursor-pointer"
          >
            <Calendar className="w-4 h-4" />
            <span>
              {isVi ? 'Đặt lịch dịch vụ này' : 'Book this service'}
            </span>
          </button>

          <a
            href={liveSettings.phoneHref}
            className="btn-secondary w-full min-h-[46px] py-2.5 px-5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Phone className="w-4 h-4" />
            <span>
              {isVi
                ? `Tư vấn nhanh: ${liveSettings.clinic.hotline}`
                : `Call hotline: ${liveSettings.clinic.hotline}`}
            </span>
          </a>
        </div>
      </div>
    </aside>
  );
};

