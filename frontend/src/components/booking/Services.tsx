'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, RefreshCw } from 'lucide-react';
import { Language } from '@/types';
import { translations } from '@/data/translations';
import { formatServicePrice, resolveServiceImage } from '@/data/servicesData';
import { usePublicServicesCatalog } from '@/hooks/booking/useSyncedActiveServices';
import { ServiceIcon } from './shared/ServiceIcon';

interface ServicesProps {
  lang: Language;
  onSelectService: (serviceName: string) => void;
  onOpenDetail?: () => void;
}

export const Services = ({ lang, onSelectService, onOpenDetail }: ServicesProps) => {
  const t = translations[lang].services;
  const isVi = lang === 'vi';
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isManualBrowse, setIsManualBrowse] = useState(false);
  const [isSectionInView, setIsSectionInView] = useState(true);
  const sectionRef = useRef<HTMLElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setIsSectionInView(visible);
      },
      { rootMargin: '120px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isMarqueePaused = isUserPaused || !isSectionInView;

  const handleTogglePlayPause = () => {
    if (isManualBrowse) {
      setIsManualBrowse(false);
      setIsUserPaused(false);
      if (scrollerRef.current) {
        scrollerRef.current.scrollTo({ left: 0, behavior: 'auto' });
      }
      return;
    }
    setIsUserPaused((prev) => !prev);
  };

  const handleStepSlide = (direction: -1 | 1) => {
    const enterManual = !isManualBrowse;
    if (enterManual) {
      setIsManualBrowse(true);
      setIsUserPaused(true);
    }
    const performScroll = () => {
      const el = scrollerRef.current;
      if (!el) return;
      const step = Math.max(320, Math.round(el.clientWidth * 0.55));
      if (direction === -1 && el.scrollLeft <= 12) {
        el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
      } else if (
        direction === 1 &&
        el.scrollLeft + el.clientWidth >= el.scrollWidth - 12
      ) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: direction * step, behavior: 'smooth' });
      }
    };
    if (enterManual) {
      requestAnimationFrame(performScroll);
    } else {
      performScroll();
    }
  };

  const { services, isLoading, error, refetch } = usePublicServicesCatalog();

  const serviceCards = services.map((srv) => ({
    id: srv.slug,
    iconType: srv.icon,
    image: resolveServiceImage(srv),
    title: srv.name[lang],
    desc: srv.shortDescription[lang],
    price:
      srv.priceFrom > 0
        ? isVi
          ? `Từ ${formatServicePrice(srv.priceFrom)}`
          : `From ${formatServicePrice(srv.priceFrom)}`
        : isVi
          ? 'Liên hệ'
          : 'Contact us',
    serviceName: srv.slug,
  }));

  const renderCard = (
    srv: (typeof serviceCards)[0],
    isDuplicate = false,
    cardIndex = 0
  ) => {
    const cardKey = `${srv.id}-${isDuplicate ? 'dup' : 'orig'}-${cardIndex}`;

    return (
      <div
        key={cardKey}
        data-testid={!isDuplicate ? `service-card-${srv.id}` : undefined}
        aria-hidden={isDuplicate ? 'true' : undefined}
        tabIndex={isDuplicate ? -1 : 0}
        className="group shrink-0 rounded-[32px] overflow-hidden flex flex-col justify-between border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)] shadow-md hover:-translate-y-2 hover:shadow-xl focus-within:-translate-y-2 focus-within:shadow-xl transition-[transform,box-shadow] duration-200"
        style={{
          width: 'var(--marquee-card-width)',
          minHeight: '460px',
          backgroundColor:
            'color-mix(in srgb, var(--surface-2) 94%, var(--bg))',
          color: 'var(--text)',
          borderColor: 'var(--border)',
        }}
      >
        <div>
          <div
            className="relative aspect-[16/9] w-full overflow-hidden"
            style={{ backgroundColor: 'var(--surface)' }}
          >
            <img
              src={srv.image}
              alt={isDuplicate ? '' : srv.title}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16,8,10,0.03) 45%, rgba(16,8,10,0.42) 100%)',
              }}
            />
            <div
              className="absolute bottom-3.5 left-6 w-12 h-12 rounded-2xl flex items-center justify-center shadow-md border border-white/25"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <ServiceIcon type={srv.iconType} className="w-6 h-6" />
            </div>
          </div>

          <div className="px-7 sm:px-9 pt-6 space-y-3">
            <h3
              className="card-title text-2xl sm:text-[28px] font-semibold leading-[1.2]"
              style={{ color: 'var(--text)' }}
            >
              {srv.title}
            </h3>

            <p
              className="font-body text-base sm:text-[17px] leading-relaxed line-clamp-3"
              style={{ color: 'var(--text-muted)' }}
            >
              {srv.desc}
            </p>
          </div>
        </div>

        <div className="px-7 sm:px-9 pb-7 sm:pb-8 pt-6">
          <button
            type="button"
            tabIndex={isDuplicate ? -1 : 0}
            onClick={(e) => {
              e.stopPropagation();
              onSelectService(srv.serviceName);
            }}
            className="btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-3 py-3.5 px-7 text-[16px] shadow-md group focus-visible:ring-2 focus-visible:ring-[var(--coral)] cursor-pointer"
            aria-label={
              isVi
                ? `Đặt lịch ${srv.title} — ${srv.price}`
                : `Book ${srv.title} — ${srv.price}`
            }
          >
            <svg
              aria-hidden="true"
              className="w-4 h-4 fill-current transition-transform group-hover:scale-110"
              viewBox="0 0 24 24"
            >
              <path d="M12 14c-2.4 0-4.3 1.7-4.3 3.8 0 1.2.6 2.2 1.6 2.8.7.4 1.7.6 2.7.6s2-.2 2.7-.6c1-.6 1.6-1.6 1.6-2.8 0-2.1-1.9-3.8-4.3-3.8zm-5.5-4c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm11 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-8.8-4.5c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6.6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" />
            </svg>
            <span>
              {isVi ? 'Đặt lịch' : 'Book now'} · {srv.price}
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="services"
      className="py-16 lg:py-24 relative overflow-hidden select-none bg-transparent"
    >

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-10 sm:mb-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <span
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

            <h2
              className="section-title font-heading font-extrabold leading-[1.14] tracking-[-0.02em]"
              style={{
                fontSize: 'clamp(32px, 4vw, 48px)',
                color: 'var(--primary)',
              }}
            >
              {t.title}
            </h2>

            <p
              className="text-[18px] leading-relaxed font-normal"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi
                ? 'Khám định kỳ, tiêm chủng, tẩy giun, xét nghiệm và spa chuẩn Fear-Free cho Chó, Mèo, Thỏ và Chuột cảnh.'
                : 'Preventive checkups, vaccines, deworming, lab tests, and Fear-Free spa for Dogs, Cats, Rabbits & Rodents.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-end shrink-0">
            {serviceCards.length > 1 && (
              <div
                className="inline-flex items-center gap-1.5"
                role="group"
                aria-label={
                  isVi ? 'Điều khiển băng chuyền dịch vụ' : 'Service carousel controls'
                }
              >
                <button
                  type="button"
                  data-testid="services-carousel-prev"
                  onClick={() => handleStepSlide(-1)}
                  aria-label={isVi ? 'Xem dịch vụ trước' : 'Previous service'}
                  className="w-10 h-10 rounded-full border flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--primary)',
                  }}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  data-testid="services-carousel-toggle"
                  onClick={handleTogglePlayPause}
                  aria-pressed={isUserPaused || isManualBrowse}
                  aria-label={
                    isUserPaused || isManualBrowse
                      ? isVi
                        ? 'Tiếp tục cuộn tự động dịch vụ'
                        : 'Resume service auto-scroll'
                      : isVi
                        ? 'Tạm dừng cuộn tự động dịch vụ'
                        : 'Pause service auto-scroll'
                  }
                  className="w-10 h-10 rounded-full border flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--primary)',
                  }}
                >
                  {isUserPaused || isManualBrowse ? (
                    <Play className="w-4 h-4 ml-0.5" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="services-carousel-next"
                  onClick={() => handleStepSlide(1)}
                  aria-label={isVi ? 'Xem dịch vụ tiếp theo' : 'Next service'}
                  className="w-10 h-10 rounded-full border flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--primary)',
                  }}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}

            {onOpenDetail && (
              <button
                type="button"
                data-testid="services-view-all-btn"
                onClick={onOpenDetail}
                className="btn-secondary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
              >
                <span>{isVi ? 'Xem tất cả dịch vụ' : 'View all services'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {isLoading && serviceCards.length === 0 ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-[32px] p-8 border animate-pulse space-y-5 min-h-[340px]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <div
                className="w-[74px] h-[74px] rounded-[20px]"
                style={{ backgroundColor: 'var(--surface-2)' }}
              />
              <div
                className="h-8 w-3/4 rounded-full"
                style={{ backgroundColor: 'var(--surface-2)' }}
              />
              <div
                className="h-4 w-full rounded-full"
                style={{ backgroundColor: 'var(--surface-2)' }}
              />
              <div
                className="h-12 w-40 rounded-full"
                style={{ backgroundColor: 'var(--surface-2)' }}
              />
            </div>
          ))}
        </div>
      ) : error && serviceCards.length === 0 ? (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            className="rounded-3xl border p-8 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <p className="text-sm font-bold text-red-600 dark:text-red-400">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="btn-primary px-5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isVi ? 'Thử tải lại' : 'Retry'}</span>
            </button>
          </div>
        </div>
      ) : serviceCards.length === 0 ? (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            className="rounded-3xl border p-8 text-center text-sm font-semibold"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-muted)',
            }}
          >
            {isVi
              ? 'Hiện chưa có dịch vụ nào đang mở đặt lịch.'
              : 'No active services are available at the moment.'}
          </div>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          className={`w-full overflow-x-auto relative py-4 scrollbar-none ${
            isManualBrowse ? 'px-4 sm:px-6 lg:px-8' : 'lg:overflow-hidden'
          }`}
        >
          {isManualBrowse ? (
            <div className="flex items-stretch gap-[20px] md:gap-[36px] w-max pr-6">
              {serviceCards.map((srv, idx) => renderCard(srv, false, idx))}
            </div>
          ) : (
            <div
              data-testid="services-marquee-track"
              onClick={handleTogglePlayPause}
              title={
                isUserPaused
                  ? isVi
                    ? 'Nhấn để tiếp tục chạy'
                    : 'Click to resume slider'
                  : isVi
                    ? 'Nhấn để tạm dừng'
                    : 'Click to pause slider'
              }
              className={`animate-marquee cursor-pointer gap-[20px] md:gap-[50px] pr-[20px] md:pr-[50px] ${
                isMarqueePaused ? 'animate-marquee-paused' : ''
              }`}
            >
              {serviceCards.map((srv, idx) => renderCard(srv, false, idx))}
              {serviceCards.map((srv, idx) => renderCard(srv, true, idx))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
