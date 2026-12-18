import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Booking, Language, PageId, UserAccount } from '@/types';
import {
  ServiceCategoryId,
  ServiceEntity,
} from '@/data/servicesData';
import { usePublicServicesCatalog } from '@/hooks/booking/useSyncedActiveServices';
import {
  fetchPublicServiceBySlugOrId,
  type LiveServiceEntity,
} from '@/services/animora/serviceApi';
import { ApiError } from '@/services/animora/apiClient';
import { ServiceNotFoundView } from './services/ServiceNotFoundView';
import { ServiceDetailView } from './services/ServiceDetailView';
import { ServiceCatalogView } from './services/ServiceCatalogView';

interface ServicesPageProps {
  lang: Language;
  bookings: Booking[];
  currentUser?: UserAccount | null;
  onAddBooking: (booking: Booking) => void;
  onUpdateBooking?: (booking: Booking) => void;
  onShowToast?: (text: string) => void;
  onNavigate: (page: PageId) => void;
  onBookService: (serviceSlug?: string, doctorId?: string) => void;
  initialSelectedService?: string;
}

function parseSlugFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/dich-vu\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export const ServicesPage = ({
  lang,
  bookings,
  currentUser = null,
  onUpdateBooking,
  onShowToast,
  onBookService,
}: ServicesPageProps) => {
  const isVi = lang === 'vi';
  const [activeSlug, setActiveSlug] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseSlugFromPath(window.location.pathname) : null
  );
  const [selectedCategory, setSelectedCategory] =
    useState<ServiceCategoryId>('all');
  const listScrollYRef = useRef<number>(0);

  const {
    services: activeServices,
    isLoading: isListLoading,
    error: listError,
    refetch: refetchList,
  } = usePublicServicesCatalog();

  const [detailService, setDetailService] = useState<LiveServiceEntity | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotFound, setDetailNotFound] = useState(false);

  const loadDetailBySlug = useCallback(async (slug: string) => {
    setIsDetailLoading(true);
    setDetailError(null);
    setDetailNotFound(false);
    try {
      const fresh = await fetchPublicServiceBySlugOrId(slug);
      setDetailService(fresh);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setDetailNotFound(true);
        setDetailService(null);
      } else {
        setDetailError(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin chi tiết dịch vụ từ máy chủ.'
        );
      }
    } finally {
      setIsDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const applyLocationState = () => {
      setActiveSlug(parseSlugFromPath(window.location.pathname));
    };

    applyLocationState();
    window.addEventListener('popstate', applyLocationState);
    return () => window.removeEventListener('popstate', applyLocationState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (!activeSlug) {
        setDetailService(null);
        setDetailError(null);
        setDetailNotFound(false);
        return;
      }
      void loadDetailBySlug(activeSlug);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSlug, loadDetailBySlug]);

  const handleOpenServiceDetail = (slug: string, e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!activeSlug) {
      listScrollYRef.current = window.scrollY;
    }
    setActiveSlug(slug);
    window.history.pushState({ serviceSlug: slug }, '', `/dich-vu/${slug}`);
    window.scrollTo({ top: 0, left: 0 });
  };

  const handleBackToList = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    const savedY = listScrollYRef.current;
    setActiveSlug(null);
    window.history.pushState({}, '', '/dich-vu');
    requestAnimationFrame(() => {
      window.scrollTo({ top: savedY, left: 0 });
    });
  };

  const handleBookFromDetail = (srv: ServiceEntity, doctorId?: string) => {
    onBookService(srv.slug, doctorId);
  };

  const filteredServices = activeServices.filter((srv) =>
    selectedCategory === 'all' ? true : srv.category === selectedCategory
  );

  if (activeSlug !== null) {
    const matchedFromList = activeServices.find(
      (s) =>
        s.slug === activeSlug ||
        s.serviceCode?.toLowerCase() === activeSlug.toLowerCase() ||
        String(s.serviceId) === activeSlug
    );
    const resolvedService = detailService ?? matchedFromList ?? null;

    if (isDetailLoading && !resolvedService) {
      return (
        <div className="pt-32 pb-24 min-h-screen flex flex-col items-center justify-center gap-3 text-sm font-semibold text-[var(--text-muted)]">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--primary)]" />
          <span>
            {isVi ? 'Đang tải chi tiết dịch vụ...' : 'Loading service details...'}
          </span>
        </div>
      );
    }

    if (detailError && !resolvedService) {
      return (
        <div className="pt-32 pb-24 min-h-screen max-w-xl mx-auto px-4 text-center space-y-4">
          <p className="text-sm font-bold text-red-600 dark:text-red-400">
            {detailError}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadDetailBySlug(activeSlug)}
              className="btn-primary px-5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isVi ? 'Thử lại' : 'Retry'}</span>
            </button>
            <button
              type="button"
              onClick={handleBackToList}
              className="btn-secondary px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer"
            >
              {isVi ? 'Quay lại danh sách' : 'Back to services'}
            </button>
          </div>
        </div>
      );
    }

    if (detailNotFound || !resolvedService) {
      return (
        <ServiceNotFoundView lang={lang} onBackToList={handleBackToList} />
      );
    }

    return (
      <ServiceDetailView
        lang={lang}
        activeService={resolvedService}
        bookings={bookings}
        currentUser={currentUser}
        onUpdateBooking={onUpdateBooking}
        onShowToast={onShowToast}
        onBackToList={handleBackToList}
        onBookFromDetail={handleBookFromDetail}
        onOpenServiceDetail={handleOpenServiceDetail}
      />
    );
  }

  return (
    <ServiceCatalogView
      lang={lang}
      bookings={bookings}
      selectedCategory={selectedCategory}
      filteredServices={filteredServices}
      isLoading={isListLoading}
      error={listError}
      onRetry={() => void refetchList()}
      onSelectCategory={setSelectedCategory}
      onOpenServiceDetail={handleOpenServiceDetail}
      onBookService={onBookService}
    />
  );
};
