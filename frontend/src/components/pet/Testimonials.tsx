'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Star, ArrowLeft, ArrowRight, MessageSquareHeart } from 'lucide-react';
import { Language } from '@/types';
import { translations } from '@/data/translations';
import {
  getNextCarouselIndex,
  getPrevCarouselIndex,
  evaluateSwipeGesture,
  getVisibleSlideIndices,
} from '@/utils/testimonialCarousel';
import {
  fetchPublicServiceReviews,
  type PublicPublishedReviewDTO,
} from '@/services/animora/doctorApi';

interface TestimonialsProps {
  lang: Language;
}

export interface TestimonialItem {
  id: string;
  ownerName: string;
  ownerRole: {
    vi: string;
    en: string;
  };
  petName: string;
  petDetails: {
    vi: string;
    en: string;
  };
  serviceUsed: {
    vi: string;
    en: string;
  };
  visitDate: {
    vi: string;
    en: string;
  };
  rating: number;
  quote: {
    vi: string;
    en: string;
  };
  avatar: string;
}

const FALLBACK_PET_AVATARS = [
  '/assets/images/about_fluffy_cat_1793177483392.jpg',
  '/assets/images/hero_golden_retriever_1793177482877.jpg',
  '/assets/images/adopt_french_bulldog_1793177483032.jpg',
  '/assets/images/hero_apricot_puppy_1793180428505.jpg',
  '/assets/images/tabby_waving_kitten_1793182648115.jpg',
];

function formatReviewDateLabel(raw?: string | null): { vi: string; en: string } {
  if (!raw) return { vi: 'Gần đây', en: 'Recent' };
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return { vi: 'Gần đây', en: 'Recent' };
  const month = dt.getMonth() + 1;
  const year = dt.getFullYear();
  const enMonths = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return {
    vi: `Tháng ${month}, ${year}`,
    en: `${enMonths[dt.getMonth()]} ${year}`,
  };
}

function mapReviewToTestimonial(
  dto: PublicPublishedReviewDTO,
  idx: number
): TestimonialItem {
  const speciesLabel = [dto.species_name, dto.breed_name].filter(Boolean).join(' · ');
  const staffLabelVi = dto.staff_name
    ? `Thực hiện bởi ${dto.staff_role === 'NVCS' ? 'Chuyên viên' : 'BS.'} ${dto.staff_name}`
    : 'Khách hàng đã xác thực tại Animora';
  const staffLabelEn = dto.staff_name
    ? `Handled by ${dto.staff_role === 'NVCS' ? 'Care Staff' : 'Dr.'} ${dto.staff_name}`
    : 'Verified Animora Client';
  const serviceLabel = dto.service_name || 'Dịch vụ thú cưng Animora';

  return {
    id: `rev-${dto.review_id}`,
    ownerName: dto.customer_name || 'Khách hàng Animora',
    ownerRole: {
      vi: staffLabelVi,
      en: staffLabelEn,
    },
    petName: dto.pet_name || 'Thú cưng',
    petDetails: {
      vi: speciesLabel || 'Khách hàng Animora',
      en: speciesLabel || 'Animora Pet',
    },
    serviceUsed: {
      vi: serviceLabel,
      en: serviceLabel,
    },
    visitDate: formatReviewDateLabel(dto.created_at),
    rating: Number(dto.rating || 5),
    quote: {
      vi: dto.comment,
      en: dto.comment,
    },
    avatar:
      dto.pet_avatar ||
      dto.customer_avatar ||
      FALLBACK_PET_AVATARS[idx % FALLBACK_PET_AVATARS.length],
  };
}

export const Testimonials = ({ lang }: TestimonialsProps) => {
  const t = translations[lang].testimonials;
  const isVi = lang === 'vi';

  const [items, setItems] = useState<TestimonialItem[]>([]);
  const [totalReviewsCount, setTotalReviewsCount] = useState<number>(0);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const gestureStartRef = useRef<{
    x: number;
    y: number;
    time: number;
    pointerId: number | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicServiceReviews(12)
      .then((res) => {
        if (!active) return;
        const mapped = res.items.map(mapReviewToTestimonial);
        setItems(mapped);
        setTotalReviewsCount(res.total_reviews);
        setAverageRating(res.average_rating);
        setActiveIndex(0);
      })
      .catch(() => {
        if (!active) return;
        setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const total = items.length;

  const handleNext = () => {
    if (total <= 1) return;
    setActiveIndex((prev) => getNextCarouselIndex(prev, total));
  };

  const handlePrev = () => {
    if (total <= 1) return;
    setActiveIndex((prev) => getPrevCarouselIndex(prev, total));
  };

  const handleSelectSlide = (idx: number) => {
    setActiveIndex(idx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || total <= 1) return;

    gestureStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
      pointerId: e.pointerId,
    };
    setIsDragging(true);
    setDragOffsetX(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !gestureStartRef.current) return;
    const deltaX = e.clientX - gestureStartRef.current.x;
    const deltaY = e.clientY - gestureStartRef.current.y;

    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      const clampedOffset = Math.max(-140, Math.min(140, deltaX));
      setDragOffsetX(clampedOffset);
    }
  };

  const finishGesture = (clientX: number, clientY: number) => {
    if (!gestureStartRef.current) return;
    const deltaX = clientX - gestureStartRef.current.x;
    const deltaY = clientY - gestureStartRef.current.y;
    const durationMs = Date.now() - gestureStartRef.current.time;

    const direction = evaluateSwipeGesture({
      deltaX,
      deltaY,
      durationMs,
    });

    if (direction === 'next') {
      handleNext();
    } else if (direction === 'prev') {
      handlePrev();
    }

    gestureStartRef.current = null;
    setIsDragging(false);
    setDragOffsetX(0);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    finishGesture(e.clientX, e.clientY);
  };

  const handlePointerCancel = () => {
    gestureStartRef.current = null;
    setIsDragging(false);
    setDragOffsetX(0);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isDragging || total <= 1) return;
    const touch = e.touches[0];
    if (!touch) return;
    gestureStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      pointerId: null,
    };
    setIsDragging(true);
    setDragOffsetX(0);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging || !gestureStartRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const deltaX = touch.clientX - gestureStartRef.current.x;
    const deltaY = touch.clientY - gestureStartRef.current.y;
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      setDragOffsetX(Math.max(-140, Math.min(140, deltaX)));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!gestureStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) {
      handlePointerCancel();
      return;
    }
    finishGesture(touch.clientX, touch.clientY);
  };

  const visibleCount = Math.min(3, total);
  const visibleIndices =
    total > 0 ? getVisibleSlideIndices(activeIndex, total, visibleCount) : [];

  const liveSummaryText =
    totalReviewsCount > 0
      ? isVi
        ? `${averageRating.toFixed(1)} / 5.0 · Từ ${totalReviewsCount} đánh giá thực tế đã xác thực tại Animora`
        : `${averageRating.toFixed(1)} / 5.0 · Based on ${totalReviewsCount} verified Animora reviews`
      : t.ratingSummary;

  return (
    <section
      id="testimonials"
      data-testid="testimonials-section"
      aria-label={t.title}
      onKeyDown={handleKeyDown}
      className="py-16 lg:py-24 relative overflow-hidden select-none"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header + Navigation Controls */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span className="eyebrow-label block mb-3">
              {t.eyebrow}
            </span>

            <h2
              className="section-title font-heading text-[34px] sm:text-[46px] lg:text-[54px] font-extrabold leading-[1.12] tracking-[-0.02em] [text-wrap:balance]"
              style={{ color: 'var(--primary)' }}
            >
              {t.title}
            </h2>

            <p
              className="mt-3 text-base sm:text-lg leading-relaxed max-w-xl [text-wrap:balance]"
              style={{ color: 'var(--text-muted)' }}
            >
              {t.subtitle}
            </p>

            {/* Live Quantitative Proof Line */}
            <div
              className="mt-4 flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold tabular-nums"
              style={{ color: 'var(--primary)' }}
            >
              <div className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className="w-4 h-4 fill-[#FF9F68] text-[#FF9F68]"
                  />
                ))}
              </div>
              <span>{liveSummaryText}</span>
            </div>
          </div>

          {/* Carousel Prev / Next Controls + Counter */}
          {total > 1 && (
            <div className="flex items-center gap-3 self-start md:self-end shrink-0">
              <span
                data-testid="testimonial-counter"
                className="text-sm font-bold tabular-nums mr-1"
                style={{ color: 'var(--text-muted)' }}
              >
                {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>

              <button
                type="button"
                data-testid="testimonial-prev"
                onClick={handlePrev}
                aria-label={t.prevLabel}
                className="w-11 h-11 rounded-full border-2 flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                style={{
                  borderColor: 'var(--primary)',
                  color: 'var(--primary)',
                  backgroundColor: 'var(--surface)',
                }}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                data-testid="testimonial-next"
                onClick={handleNext}
                aria-label={t.nextLabel}
                className="w-11 h-11 rounded-full flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                style={{
                  backgroundColor: 'var(--primary)',
                  color: 'var(--on-primary)',
                }}
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* Loading / Empty / Live Published Cards */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
            {[0, 1, 2].map((skeletonIdx) => (
              <div
                key={skeletonIdx}
                className="rounded-[28px] p-8 min-h-[300px] animate-pulse border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              />
            ))}
          </div>
        ) : total === 0 ? (
          <div
            className="rounded-[28px] border p-10 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <MessageSquareHeart
              className="w-9 h-9 mx-auto"
              style={{ color: 'var(--coral)' }}
            />
            <p className="text-base font-bold" style={{ color: 'var(--primary)' }}>
              {isVi
                ? 'Chưa có đánh giá dịch vụ nào được xuất bản.'
                : 'No published service reviews yet.'}
            </p>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Mọi đánh giá sau khi hoàn tất khám & chăm sóc tại Animora sẽ hiển thị trực tiếp tại đây.'
                : 'Verified client reviews after completed visits will appear live here.'}
            </p>
          </div>
        ) : (
          <>
            <div
              data-testid="testimonial-carousel-track"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7 touch-pan-y ${
                total > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
              }`}
              style={{
                transform: `translate3d(${dragOffsetX}px, 0, 0)`,
                transition: isDragging
                  ? 'none'
                  : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {visibleIndices.map((itemIdx, slotIdx) => {
                const item = items[itemIdx];
                if (!item) return null;
                const visibilityClass =
                  slotIdx === 1
                    ? 'hidden md:flex'
                    : slotIdx === 2
                    ? 'hidden lg:flex'
                    : 'flex';

                return (
                  <article
                    key={`${item.id}-slot-${slotIdx}`}
                    data-testid={`testimonial-card-${slotIdx}`}
                    data-review-id={item.id}
                    className={`${visibilityClass} dark-glass-card rounded-[28px] p-7 sm:p-8 flex-col justify-between min-h-[340px] relative overflow-hidden transition-transform duration-200 hover:-translate-y-1`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 rounded-full"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(244, 182, 194, 0.16) 0%, rgba(244, 182, 194, 0) 70%)',
                      }}
                    />

                    <div className="relative z-10 space-y-5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          <div className="flex items-center gap-0.5" aria-hidden="true">
                            {Array.from({ length: 5 }).map((_, starIdx) => (
                              <Star
                                key={starIdx}
                                className={`w-4 h-4 ${
                                  starIdx < Math.round(item.rating)
                                    ? 'fill-[#FF9F68] text-[#FF9F68]'
                                    : 'text-[#E5BFC4]/40'
                                }`}
                              />
                            ))}
                          </div>
                          <span
                            className="text-xs font-bold tabular-nums ml-1"
                            style={{ color: '#FFF4E8' }}
                          >
                            {item.rating.toFixed(1)}
                          </span>
                        </div>

                        <div
                          className="text-xs font-medium flex items-center gap-1.5 truncate"
                          style={{ color: '#E5BFC4' }}
                        >
                          <span className="truncate">{item.serviceUsed[lang]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{item.visitDate[lang]}</span>
                        </div>
                      </div>

                      <blockquote
                        className="text-[15.5px] sm:text-[16.5px] leading-[1.7] font-normal"
                        style={{ color: '#FFF4E8' }}
                      >
                        “{item.quote[lang]}”
                      </blockquote>
                    </div>

                    <div
                      className="relative z-10 pt-5 mt-6 border-t flex items-center gap-4"
                      style={{ borderColor: 'rgba(244, 182, 194, 0.2)' }}
                    >
                      <div
                        className="w-13 h-13 rounded-full overflow-hidden border-2 shrink-0"
                        style={{
                          borderColor: '#F4B6C2',
                          backgroundColor: '#4A1A27',
                        }}
                      >
                        <img
                          loading="lazy"
                          decoding="async"
                          src={item.avatar}
                          alt={`${item.petName} - ${item.ownerName}`}
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className="w-full h-full object-cover select-none"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3
                          className="font-heading text-lg font-bold leading-snug truncate"
                          style={{ color: '#FFF4E8' }}
                        >
                          {item.ownerName}
                        </h3>
                        <p
                          className="text-xs font-semibold truncate"
                          style={{ color: '#F4B6C2' }}
                        >
                          {item.petName} <span aria-hidden="true">·</span> {item.petDetails[lang]}
                        </p>
                        <p
                          className="text-[11.5px] truncate mt-0.5"
                          style={{ color: 'rgba(229, 191, 196, 0.82)' }}
                        >
                          {item.ownerRole[lang]}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {total > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
                <p
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {t.swipeHint}
                </p>

                <div
                  className="flex items-center gap-2"
                  role="tablist"
                  aria-label={t.title}
                >
                  {items.map((item, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`${t.goToSlide} ${idx + 1} - ${item.ownerName}`}
                        data-testid={`testimonial-dot-${idx}`}
                        onClick={() => handleSelectSlide(idx)}
                        className="h-2.5 rounded-full transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                        style={{
                          width: isActive ? '28px' : '10px',
                          backgroundColor: isActive
                            ? 'var(--primary)'
                            : 'color-mix(in srgb, var(--primary) 28%, transparent)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
