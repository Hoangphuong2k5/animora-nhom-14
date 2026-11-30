'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  PawPrint,
  Phone,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import type { Booking, Language, UserAccount } from '@/types';
import { CONTACT_INFO } from '@/constants/contact.constant';
import {
  ServiceEntity,
  formatServicePrice,
  resolveServicePaymentTiming,
} from '@/data/servicesData';
import { useSyncedActiveServices } from '@/hooks/booking/useSyncedActiveServices';
import { getServiceRatingSummary } from '@/utils/serviceReviewHelpers';
import { ServiceIcon } from '../shared/ServiceIcon';
import { ServiceDetailPriceCard } from './ServiceDetailPriceCard';
import { ServiceDetailSidebar } from './ServiceDetailSidebar';
import { ServiceReviewsSection } from './ServiceReviewsSection';
import { ServiceSpecialistStrip } from './ServiceSpecialistStrip';

interface ServiceDetailViewProps {
  lang: Language;
  activeService: ServiceEntity;
  bookings?: Booking[];
  currentUser?: UserAccount | null;
  onUpdateBooking?: (updated: Booking) => void;
  onShowToast?: (text: string) => void;
  onBackToList: (e?: React.MouseEvent) => void;
  onBookFromDetail: (srv: ServiceEntity) => void;
  onOpenServiceDetail: (slug: string, e?: React.MouseEvent) => void;
}

export const ServiceDetailView = ({
  lang,
  activeService,
  bookings = [],
  currentUser = null,
  onUpdateBooking,
  onShowToast,
  onBackToList,
  onBookFromDetail,
  onOpenServiceDetail,
}: ServiceDetailViewProps) => {
  const isVi = lang === 'vi';
  const [selectedWeightIdx, setSelectedWeightIdx] = useState(0);

  // Reset weight selection whenever switching between services
  const [prevSlug, setPrevSlug] = useState(activeService.slug);
  if (prevSlug !== activeService.slug) {
    setPrevSlug(activeService.slug);
    setSelectedWeightIdx(0);
  }

  const activeServices = useSyncedActiveServices();
  const relatedServices = useMemo(
    () => activeServices.filter((s) => s.slug !== activeService.slug).slice(0, 3),
    [activeServices, activeService.slug]
  );

  const serviceRating = useMemo(
    () => getServiceRatingSummary(activeService.slug, bookings),
    [activeService.slug, bookings]
  );

  const selectedWeightRow =
    activeService.priceTable[selectedWeightIdx] ?? activeService.priceTable[0];
  const activePriceFormatted = formatServicePrice(
    selectedWeightRow?.price ?? activeService.priceFrom
  );
  const activePriceWithUnit = activeService.priceUnit
    ? `${activePriceFormatted} ${activeService.priceUnit[lang]}`
    : activePriceFormatted;
  const startingPriceFormatted = formatServicePrice(activeService.priceFrom);
  const startingPriceWithUnit = activeService.priceUnit
    ? `${startingPriceFormatted} ${activeService.priceUnit[lang]}`
    : startingPriceFormatted;
  const paymentTiming = resolveServicePaymentTiming(activeService);

  const jumpLinks = [
    { href: '#overview', vi: 'Tổng quan', en: 'Overview' },
    { href: '#included', vi: 'Bao gồm', en: 'Included' },
    { href: '#process', vi: 'Quy trình', en: 'Process' },
    { href: '#pricing', vi: 'Bảng giá', en: 'Pricing' },
    { href: '#specialists', vi: 'Đội ngũ', en: 'Specialists' },
    {
      href: '#service-reviews',
      vi: `Đánh giá (${serviceRating.totalCount})`,
      en: `Reviews (${serviceRating.totalCount})`,
    },
    { href: '#faq', vi: 'Hỏi đáp', en: 'FAQ' },
  ];

  return (
    <div
      data-testid={`page-service-detail-${activeService.slug}`}
      className="pt-22 pb-28 lg:pb-24 space-y-5 sm:space-y-6"
    >
      {/* 1. Semantic Breadcrumb + Back Button */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            <button
              type="button"
              data-testid="service-detail-back-btn"
              onClick={onBackToList}
              className="inline-flex items-center gap-1.5 font-extrabold hover:underline cursor-pointer"
              style={{ color: 'var(--primary)' }}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isVi ? 'Dịch vụ' : 'Services'}</span>
            </button>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{activeService.categoryLabel[lang]}</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span
              aria-current="page"
              className="font-bold"
              style={{ color: 'var(--text)' }}
            >
              {activeService.name[lang]}
            </span>
          </nav>
        </div>
      </div>

      {/* 2. Decision-Focused Hero Card */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          className="rounded-[24px] border p-5 sm:p-7 space-y-5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex flex-col md:flex-row md:items-start gap-5 sm:gap-6">
            <div
              className="w-18 h-18 sm:w-22 sm:h-22 rounded-[22px] flex items-center justify-center shrink-0 shadow-md"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <ServiceIcon
                type={activeService.icon}
                className="w-9 h-9 sm:w-11 sm:h-11"
              />
            </div>

            <div className="space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    color: 'var(--primary)',
                  }}
                >
                  {activeService.categoryLabel[lang]}
                </span>

                <span
                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--primary)',
                  }}
                >
                  {paymentTiming === 'prepaid'
                    ? isVi
                      ? 'Trả trước'
                      : 'Prepaid'
                    : isVi
                    ? 'Trả sau tại quầy'
                    : 'Postpaid'}
                </span>

                <a
                  href="#service-reviews"
                  data-testid="service-detail-rating-badge"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border hover:opacity-85 transition-opacity"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span>{serviceRating.averageRating.toFixed(1)}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    ({serviceRating.totalCount}{' '}
                    {isVi ? 'đánh giá' : 'reviews'})
                  </span>
                </a>
              </div>

              <h1
                className="font-heading font-extrabold leading-[1.12] tracking-tight"
                style={{
                  fontSize: 'clamp(30px, 4vw, 48px)',
                  color: 'var(--primary)',
                }}
              >
                {activeService.name[lang]}
              </h1>

              <p
                className="text-sm sm:text-base leading-relaxed max-w-3xl"
                style={{ color: 'var(--text-muted)' }}
              >
                {activeService.shortDescription[lang]}
              </p>
            </div>
          </div>

          {/* 3 Scannable Spec Tiles */}
          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <div
              className="p-4 rounded-2xl border flex items-center gap-3.5"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <Clock
                className="w-5 h-5 shrink-0"
                style={{ color: 'var(--coral)' }}
              />
              <div>
                <span
                  className="block text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {isVi ? 'Thời lượng dự kiến' : 'Duration'}
                </span>
                <span
                  className="text-base font-extrabold"
                  style={{ color: 'var(--text)' }}
                >
                  {activeService.duration[lang]}
                </span>
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border flex items-center gap-3.5"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center font-heading font-extrabold text-sm shrink-0"
                style={{
                  backgroundColor: 'var(--primary)',
                  color: 'var(--on-primary)',
                }}
              >
                ₫
              </span>
              <div>
                <span
                  className="block text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {isVi ? 'Chi phí tiêu chuẩn' : 'Starting Price'}
                </span>
                <span
                  className="text-lg font-extrabold tabular-nums"
                  style={{ color: 'var(--primary)' }}
                >
                  {isVi
                    ? `Từ ${startingPriceWithUnit}`
                    : `From ${startingPriceWithUnit}`}
                </span>
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border flex items-center gap-3.5"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <PawPrint
                className="w-5 h-5 shrink-0"
                style={{ color: 'var(--coral)' }}
              />
              <div>
                <span
                  className="block text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {isVi ? 'Thú cưng phù hợp' : 'Suitable Pets'}
                </span>
                <span
                  className="text-sm sm:text-base font-bold"
                  style={{ color: 'var(--text)' }}
                >
                  {activeService.suitablePets[lang]}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-testid="detail-book-service-btn"
              onClick={() => onBookFromDetail(activeService)}
              className="btn-primary min-h-[48px] px-7 py-3 text-sm sm:text-base font-extrabold inline-flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>
                {isVi ? 'Đặt lịch dịch vụ này' : 'Book this service'}
              </span>
            </button>

            <a
              href="#pricing"
              className="btn-secondary min-h-[48px] px-5 py-3 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isVi ? 'Xem bảng giá theo cân' : 'See price table'}</span>
            </a>

            <a
              href={CONTACT_INFO.phoneHref}
              className="btn-secondary min-h-[48px] px-5 py-3 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>{CONTACT_INFO.phoneDisplay}</span>
            </a>
          </div>
        </div>
      </section>

      {/* 3. Sticky Section Jump Nav (aligned neatly with max-w-7xl card grid) */}
      <div className="sticky top-[calc(var(--nav-h)+8px)] z-30 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <nav
          aria-label={isVi ? 'Mục lục chi tiết dịch vụ' : 'Service detail sections'}
          data-testid="service-detail-jump-nav"
          className="rounded-2xl border px-3 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar backdrop-blur-md shadow-sm"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
            borderColor: 'var(--border)',
          }}
        >
          {jumpLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="min-h-[36px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border whitespace-nowrap inline-flex items-center transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)] shrink-0"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {isVi ? link.vi : link.en}
            </a>
          ))}
        </nav>
      </div>

      {/* 4. Two-Column Detail Body */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-8">
            {/* Overview */}
            <section
              id="overview"
              className="rounded-[24px] border p-6 sm:p-8 space-y-4 scroll-mt-28"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow)',
              }}
            >
              <h2
                className="font-heading text-2xl sm:text-3xl font-bold"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Mô tả dịch vụ' : 'Service Overview'}
              </h2>
              <div className="space-y-4 max-w-[68ch]">
                {activeService.description[lang].map((paragraph, idx) => (
                  <p
                    key={idx}
                    className={`text-base leading-relaxed ${
                      idx === 0 ? 'font-semibold' : 'font-normal'
                    }`}
                    style={{
                      color: idx === 0 ? 'var(--text)' : 'var(--text-muted)',
                    }}
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>

            {/* Included */}
            <section
              id="included"
              className="rounded-[24px] border p-6 sm:p-8 space-y-5 scroll-mt-28"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow)',
              }}
            >
              <h2
                className="font-heading text-2xl sm:text-3xl font-bold"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Dịch vụ bao gồm' : 'What Is Included'}
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {activeService.included[lang].map((item, idx) => (
                  <li
                    key={idx}
                    className="p-3.5 rounded-2xl border flex items-start gap-3 text-sm sm:text-[15px] font-semibold leading-snug"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <CheckCircle2
                      className="w-5 h-5 shrink-0 mt-0.5"
                      style={{ color: 'var(--coral)' }}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Process Timeline */}
            <section
              id="process"
              className="rounded-[24px] border p-6 sm:p-8 space-y-6 scroll-mt-28"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow)',
              }}
            >
              <h2
                className="font-heading text-2xl sm:text-3xl font-bold"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Quy trình thực hiện' : 'Step-by-Step Process'}
              </h2>
              <ol className="relative space-y-4 before:content-[''] before:absolute before:top-5 before:bottom-5 before:left-5 before:w-0.5 before:bg-[var(--border)]">
                {activeService.steps.map((step, idx) => (
                  <li key={idx} className="relative flex items-start gap-4">
                    <span
                      className="relative z-10 w-10 h-10 rounded-full flex items-center justify-center font-heading text-base font-extrabold shrink-0 shadow-xs"
                      style={{
                        backgroundColor: 'var(--primary)',
                        color: 'var(--on-primary)',
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div
                      className="flex-1 p-4 rounded-2xl border space-y-1"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <h3
                        className="font-heading text-base sm:text-lg font-extrabold leading-snug"
                        style={{ color: 'var(--primary)' }}
                      >
                        {isVi ? step.titleVi : step.titleEn}
                      </h3>
                      <p
                        className="text-sm sm:text-[15px] leading-relaxed"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {isVi ? step.textVi : step.textEn}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* Interactive Price by Weight Table */}
            <ServiceDetailPriceCard
              lang={lang}
              activeService={activeService}
              selectedWeightIdx={selectedWeightIdx}
              onSelectWeightIdx={setSelectedWeightIdx}
            />

            {/* Shared Specialists Strip for this service */}
            <ServiceSpecialistStrip
              lang={lang}
              bookings={bookings}
              variant="service-team"
              categoryFilter={activeService.category}
              onBookService={() => onBookFromDetail(activeService)}
              bookServiceSlugOverride={activeService.slug}
            />

            {/* Before You Come */}
            <section
              className="rounded-[24px] border p-6 sm:p-8 space-y-4"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow)',
              }}
            >
              <h2
                className="font-heading text-2xl sm:text-3xl font-bold"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Lưu ý trước khi đến' : 'Before You Come'}
              </h2>
              <ul className="space-y-2.5">
                {activeService.tips[lang].map((tip, idx) => (
                  <li
                    key={idx}
                    className="p-3.5 rounded-2xl border flex items-start gap-3 text-sm sm:text-base leading-relaxed"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full mt-2 shrink-0"
                      style={{ backgroundColor: 'var(--coral)' }}
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Service Reviews (reuses shared useBookingReviewDialog + ReviewBookingDialog) */}
            <ServiceReviewsSection
              lang={lang}
              service={activeService}
              bookings={bookings}
              currentUser={currentUser}
              onUpdateBooking={onUpdateBooking}
              onShowToast={onShowToast}
            />

            {/* FAQ Accordion */}
            <section
              id="faq"
              className="rounded-[24px] border p-6 sm:p-8 space-y-5 scroll-mt-28"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow)',
              }}
            >
              <h2
                className="font-heading text-2xl sm:text-3xl font-bold"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Câu hỏi thường gặp' : 'Frequently Asked Questions'}
              </h2>
              <Accordion
                key={activeService.slug}
                defaultValue={['faq-0']}
                className="space-y-3"
              >
                {activeService.faq.map((item, idx) => (
                  <AccordionItem
                    key={idx}
                    value={`faq-${idx}`}
                    className="rounded-2xl border overflow-hidden px-0 not-last:border-b"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <AccordionTrigger
                      className="w-full p-4 sm:p-5 text-left font-bold text-sm sm:text-base hover:no-underline cursor-pointer items-center"
                      style={{ color: 'var(--text)' }}
                    >
                      <span>{isVi ? item.questionVi : item.questionEn}</span>
                    </AccordionTrigger>
                    <AccordionContent
                      className="px-4 sm:px-5 pb-5 pt-3 border-t text-sm sm:text-base leading-relaxed"
                      style={{
                        borderColor: 'var(--border)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {isVi ? item.answerVi : item.answerEn}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          </div>

          {/* Desktop Sticky Sidebar */}
          <ServiceDetailSidebar
            lang={lang}
            activeService={activeService}
            serviceRating={serviceRating}
            selectedWeightRow={selectedWeightRow}
            onBookFromDetail={onBookFromDetail}
          />
        </div>
      </section>

      {/* 5. Related Services */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-4">
        <h2
          className="font-heading text-2xl sm:text-3xl font-extrabold"
          style={{ color: 'var(--primary)' }}
        >
          {isVi ? 'Dịch vụ liên quan' : 'Related Services'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {relatedServices.map((rel) => {
            const relPrice = formatServicePrice(rel.priceFrom);
            const relRating = getServiceRatingSummary(rel.slug, bookings);
            return (
              <a
                key={rel.slug}
                href={`/dich-vu/${rel.slug}`}
                data-testid={`related-service-card-${rel.slug}`}
                onClick={(e) => onOpenServiceDetail(rel.slug, e)}
                className="group rounded-[22px] border p-6 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-[#FF7F6B] focus-visible:outline-offset-2 cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--primary)',
                        color: 'var(--on-primary)',
                      }}
                    >
                      <ServiceIcon type={rel.icon} className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h3
                        className="font-heading text-lg font-extrabold leading-snug"
                        style={{ color: 'var(--primary)' }}
                      >
                        {rel.name[lang]}
                      </h3>
                      <span
                        className="inline-flex items-center gap-1 text-xs font-bold mt-0.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        <span>{relRating.averageRating.toFixed(1)}</span>
                        <span>({relRating.totalCount})</span>
                      </span>
                    </div>
                  </div>
                  <p
                    className="text-sm line-clamp-2 leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {rel.shortDescription[lang]}
                  </p>
                </div>

                <div
                  className="pt-3 border-t flex items-center justify-between text-sm font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span
                    className="font-extrabold tabular-nums"
                    style={{ color: 'var(--primary)' }}
                  >
                    {isVi ? `Từ ${relPrice}` : `From ${relPrice}`}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 font-bold"
                    style={{ color: 'var(--coral)' }}
                  >
                    <span>{isVi ? 'Xem chi tiết' : 'View details'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* 6. Mobile Sticky Bottom Booking Bar (synced with selected weight tier) */}
      <div
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t px-4 py-3 flex items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.12)',
        }}
      >
        <div className="min-w-0">
          <span
            className="block text-[11px] font-bold truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {selectedWeightRow
              ? `${isVi ? selectedWeightRow.weightRangeVi : selectedWeightRow.weightRangeEn} · ${activeService.duration[lang]}`
              : activeService.duration[lang]}
          </span>
          <span
            className="font-heading text-xl font-extrabold tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {activePriceWithUnit}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onBookFromDetail(activeService)}
          className="btn-primary min-h-[44px] px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 shadow-md cursor-pointer shrink-0"
        >
          <Calendar className="w-4 h-4" />
          <span>{isVi ? 'Đặt lịch ngay' : 'Book now'}</span>
        </button>
      </div>
    </div>
  );
};
