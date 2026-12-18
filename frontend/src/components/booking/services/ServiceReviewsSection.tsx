'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, MessageSquareText, Star } from 'lucide-react';
import type { Booking, Language, UserAccount } from '@/types';
import type { ServiceEntity } from '@/data/servicesData';
import { formatIsoDateForDisplay } from '@/data/serviceBookingData';
import {
  findPendingReviewBookingsForService,
  type ServicePublicReviewItem,
  type ServiceRatingSummary,
} from '@/utils/serviceReviewHelpers';
import type { LiveServiceEntity } from '@/services/animora/serviceApi';
import { useBookingReviewDialog } from '@/hooks/booking/useBookingReviewDialog';
import { ReviewBookingDialog } from '../history/ReviewBookingDialog';
import {
  StaffRoleBadge,
  StarRatingDisplay,
} from '../shared/ReviewUiPrimitives';

interface ServiceReviewsSectionProps {
  lang: Language;
  service: ServiceEntity & Partial<Pick<LiveServiceEntity, 'reviews' | 'ratingAvg' | 'reviewCount'>>;
  bookings: Booking[];
  currentUser: UserAccount | null;
  onUpdateBooking?: (updated: Booking) => void;
  onShowToast?: (text: string) => void;
}

type StarFilter = 'all' | '5' | '4' | '3_or_less';

/**
 * Khối Đánh giá Dịch vụ khép kín trên `/dich-vu/[slug]` đọc trực tiếp từ SQL Server (`dbo.service_reviews`).
 */
export const ServiceReviewsSection = ({
  lang,
  service,
  bookings,
  currentUser,
  onUpdateBooking,
  onShowToast,
}: ServiceReviewsSectionProps) => {
  const isVi = lang === 'vi';
  const [starFilter, setStarFilter] = useState<StarFilter>('all');

  const allReviews: ServicePublicReviewItem[] = useMemo(
    () => (Array.isArray(service.reviews) ? service.reviews : []),
    [service.reviews]
  );

  const summary: ServiceRatingSummary = useMemo(() => {
    const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
      5: 0,
      4: 0,
      3: 0,
      2: 0,
      1: 0,
    };
    for (const r of allReviews) {
      distribution[r.serviceRating] = (distribution[r.serviceRating] || 0) + 1;
    }
    const totalCount = allReviews.length;
    const averageRating =
      totalCount > 0
        ? Number(
            (
              allReviews.reduce((acc, r) => acc + r.serviceRating, 0) / totalCount
            ).toFixed(1)
          )
        : 0;
    return {
      averageRating,
      totalCount,
      distribution,
    };
  }, [allReviews]);

  const filteredReviews = useMemo(() => {
    if (starFilter === 'all') return allReviews;
    if (starFilter === '5') return allReviews.filter((r) => r.serviceRating === 5);
    if (starFilter === '4') return allReviews.filter((r) => r.serviceRating === 4);
    return allReviews.filter((r) => r.serviceRating <= 3);
  }, [allReviews, starFilter]);

  const pendingUserBookings = useMemo(
    () => findPendingReviewBookingsForService(service.slug, bookings, currentUser),
    [service.slug, bookings, currentUser]
  );

  const {
    reviewingBooking,
    openReviewDialog,
    closeReviewDialog,
    handleSubmitReview,
  } = useBookingReviewDialog({
    lang,
    onUpdateBooking: onUpdateBooking || (() => {}),
    onShowToast,
  });

  const canReviewHere =
    Boolean(onUpdateBooking) && pendingUserBookings.length > 0;
  const targetBooking = pendingUserBookings[0] ?? null;

  return (
    <div
      id="service-reviews"
      data-testid="service-reviews-section"
      className="rounded-[20px] border p-6 sm:p-8 space-y-6 scroll-mt-28"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span
            className="text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
            style={{ color: 'var(--primary)' }}
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>
              {isVi ? 'ĐÁNH GIÁ DỊCH VỤ' : 'SERVICE REVIEWS'}
            </span>
          </span>
          <h2
            className="font-heading text-2xl sm:text-3xl font-bold mt-1"
            style={{ color: 'var(--primary)' }}
          >
            {isVi
              ? 'Cảm nhận từ khách hàng đã trải nghiệm'
              : 'Verified customer reviews'}
          </h2>
        </div>
        <span
          className="text-xs font-semibold"
          style={{ color: 'var(--text-muted)' }}
        >
          {isVi
            ? '100% từ lịch hẹn đã hoàn thành tại Animora'
            : '100% from completed Animora appointments'}
        </span>
      </div>

      {/* Rating Summary & 5★ -> 1★ Distribution */}
      <div
        className="p-4 sm:p-5 rounded-2xl border grid grid-cols-1 sm:grid-cols-12 gap-5 items-center"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="sm:col-span-4 text-center sm:border-r sm:pr-4 space-y-1.5" style={{ borderColor: 'var(--border)' }}>
          <div
            data-testid="service-reviews-avg"
            className="font-heading text-4xl font-extrabold leading-none tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {summary.averageRating.toFixed(1)}
            <span className="text-lg font-bold" style={{ color: 'var(--text-muted)' }}>
              /5
            </span>
          </div>
          <div className="flex justify-center">
            <StarRatingDisplay value={summary.averageRating} size="md" />
          </div>
          <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            {summary.totalCount}{' '}
            {isVi ? 'đánh giá đã xác thực' : 'verified reviews'}
          </p>
        </div>

        <div className="sm:col-span-8 space-y-1.5">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = summary.distribution[star];
            const pct =
              summary.totalCount > 0
                ? Math.round((count / summary.totalCount) * 100)
                : 0;
            return (
              <div key={star} className="flex items-center gap-2.5 text-xs">
                <span
                  className="w-8 font-extrabold tabular-nums inline-flex items-center gap-0.5 shrink-0"
                  style={{ color: 'var(--text)' }}
                >
                  {star}
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                </span>
                <div
                  className="flex-1 h-2 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--surface-2)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: '#E8A33D',
                    }}
                  />
                </div>
                <span
                  className="w-8 text-right font-bold tabular-nums shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Automatic CTA for authenticated user with completed unreviewed booking */}
      {canReviewHere && targetBooking && (
        <div
          data-testid="service-detail-write-review-cta"
          className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'rgba(232, 163, 61, 0.10)',
            borderColor: 'rgba(232, 163, 61, 0.45)',
          }}
        >
          <div className="space-y-0.5 min-w-0">
            <p
              className="text-sm font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {isVi
                ? `Bạn đã trải nghiệm ${service.name.vi}`
                : `You completed ${service.name.en}`}
            </p>
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? `Lịch hẹn ${targetBooking.code || targetBooking.id}${targetBooking.petName ? ` · Bé ${targetBooking.petName}` : ''} đã hoàn thành. Hãy chia sẻ đánh giá dịch vụ & chuyên viên!`
                : `Booking ${targetBooking.code || targetBooking.id} is completed. Share your rating for the service & specialist!`}
            </p>
          </div>

          <button
            type="button"
            data-testid="service-detail-write-review-btn"
            onClick={(e) => openReviewDialog(targetBooking, e.currentTarget)}
            className="btn-primary min-h-[42px] px-5 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Star className="w-3.5 h-3.5" />
            <span>{isVi ? 'Viết đánh giá ngay' : 'Write review now'}</span>
          </button>
        </div>
      )}

      {/* Star Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', vi: `Tất cả (${allReviews.length})`, en: `All (${allReviews.length})` },
            { id: '5', vi: `5★ (${summary.distribution[5]})`, en: `5★ (${summary.distribution[5]})` },
            { id: '4', vi: `4★ (${summary.distribution[4]})`, en: `4★ (${summary.distribution[4]})` },
            {
              id: '3_or_less',
              vi: `≤ 3★ (${summary.distribution[3] + summary.distribution[2] + summary.distribution[1]})`,
              en: `≤ 3★ (${summary.distribution[3] + summary.distribution[2] + summary.distribution[1]})`,
            },
          ] as const
        ).map((chip) => {
          const active = starFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              data-testid={`service-reviews-filter-${chip.id}`}
              onClick={() => setStarFilter(chip.id)}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--primary)' : 'var(--bg)',
                borderColor: active ? 'var(--primary)' : 'var(--border)',
                color: active ? 'var(--on-primary)' : 'var(--text)',
              }}
            >
              {isVi ? chip.vi : chip.en}
            </button>
          );
        })}
      </div>

      {/* Reviews List */}
      {filteredReviews.length === 0 ? (
        <div
          className="p-6 rounded-2xl border text-center text-xs font-medium"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--text-muted)',
          }}
        >
          {isVi
            ? 'Không có đánh giá nào ở mức sao này.'
            : 'No reviews match this star filter.'}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredReviews.map((rev) => (
            <article
              key={rev.id}
              data-testid={`service-review-item-${rev.id}`}
              className="p-4 sm:p-5 rounded-2xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-sm font-extrabold"
                      style={{ color: 'var(--text)' }}
                    >
                      {rev.author}
                    </span>
                    {rev.verified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {isVi ? 'Đã trải nghiệm dịch vụ' : 'Verified visit'}
                        </span>
                      </span>
                    )}
                  </div>
                  <p
                    className="text-xs font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {isVi ? rev.petInfoVi : rev.petInfoEn}
                    {rev.date
                      ? ` · ${formatIsoDateForDisplay(rev.date, lang)}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <StarRatingDisplay value={rev.serviceRating} size="sm" />
                  <span
                    className="text-xs font-extrabold tabular-nums"
                    style={{ color: 'var(--primary)' }}
                  >
                    {rev.serviceRating}/5
                  </span>
                </div>
              </div>

              {rev.staffName && rev.staffRole && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>
                    {isVi ? 'Phụ trách:' : 'Specialist:'}
                  </span>
                  <strong style={{ color: 'var(--text)' }}>
                    {rev.staffName}
                  </strong>
                  <StaffRoleBadge role={rev.staffRole} lang={lang} compact />
                  {typeof rev.staffRating === 'number' && (
                    <span
                      className="inline-flex items-center gap-0.5 font-extrabold text-amber-600 dark:text-amber-400"
                    >
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{rev.staffRating}/5</span>
                    </span>
                  )}
                </div>
              )}

              {((rev.serviceTags && rev.serviceTags.length > 0) ||
                (rev.staffTags && rev.staffTags.length > 0)) && (
                <div className="flex flex-wrap gap-1.5">
                  {[...(rev.serviceTags || []), ...(rev.staffTags || [])].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--primary)',
                        }}
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              )}

              <p
                className="text-sm leading-relaxed"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? rev.commentVi : rev.commentEn}
              </p>
            </article>
          ))}
        </div>
      )}

      {/* Reuses the exact same ReviewBookingDialog via useBookingReviewDialog */}
      <ReviewBookingDialog
        booking={reviewingBooking}
        lang={lang}
        onClose={closeReviewDialog}
        onSubmitReview={handleSubmitReview}
      />
    </div>
  );
};

