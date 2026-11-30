import { useRef, useState } from 'react';
import type {
  Booking,
  BookingReview,
  BookingStaffReviewEntry,
  Language,
  ReviewStaffRole,
} from '@/types';
import { resolveBookingStaffInfo } from '@/data/doctorsDirectory';
import { syncCustomerReviewToExpertStore } from '@/utils/clinicalSync';

export interface BookingReviewSubmitPayload {
  rating: 1 | 2 | 3 | 4 | 5;
  serviceRating: 1 | 2 | 3 | 4 | 5;
  staffId?: string;
  staffName?: string;
  staffRole?: ReviewStaffRole;
  tags?: string[];
  serviceTags?: string[];
  staffReviews?: BookingStaffReviewEntry[];
  comment: string;
}

interface UseBookingReviewDialogParams {
  lang: Language;
  onUpdateBooking: (updated: Booking) => void;
  onShowToast?: (text: string) => void;
}

/**
 * Nguồn điều khiển duy nhất (SSOT) cho việc mở/đóng ReviewBookingDialog và gửi đánh giá
 * Bác sĩ / Nhân viên chăm sóc + Dịch vụ. Dùng chung giữa `/lich-hen` và `/dich-vu/[slug]`.
 */
export function useBookingReviewDialog({
  lang,
  onUpdateBooking,
  onShowToast,
}: UseBookingReviewDialogParams) {
  const isVi = lang === 'vi';
  const [reviewingBooking, setReviewingBooking] = useState<Booking | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const openReviewDialog = (bk: Booking, triggerEl?: HTMLElement | null) => {
    if (bk.status !== 'Hoàn thành' || bk.review) return;
    if (triggerEl) triggerRef.current = triggerEl;
    setReviewingBooking(bk);
  };

  const closeReviewDialog = () => {
    setReviewingBooking(null);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  const handleSubmitReview = (payload: BookingReviewSubmitPayload) => {
    if (!reviewingBooking) return;
    const staffInfo = resolveBookingStaffInfo(reviewingBooking);
    const staffRole = payload.staffRole || staffInfo.primary.staffRole;

    const reviewObj: BookingReview = {
      rating: payload.rating,
      serviceRating: payload.serviceRating,
      staffId: payload.staffId || staffInfo.primary.staffId,
      staffName: payload.staffName || staffInfo.primary.staffName,
      staffRole,
      ...(payload.tags && payload.tags.length > 0 ? { tags: payload.tags } : {}),
      ...(payload.serviceTags && payload.serviceTags.length > 0
        ? { serviceTags: payload.serviceTags }
        : {}),
      ...(payload.staffReviews && payload.staffReviews.length > 0
        ? { staffReviews: payload.staffReviews }
        : {}),
      comment: payload.comment.trim(),
      createdAt: new Date().toISOString(),
    };

    const updated: Booking = {
      ...reviewingBooking,
      review: reviewObj,
    };

    onUpdateBooking(updated);
    syncCustomerReviewToExpertStore(updated, reviewObj);
    setReviewingBooking(null);

    const roleTextVi =
      staffRole === 'care_staff' ? 'Nhân viên chăm sóc' : 'Bác sĩ';
    const roleTextEn =
      staffRole === 'care_staff' ? 'care staff' : 'doctor';

    onShowToast?.(
      isVi
        ? `Cảm ơn bạn đã gửi đánh giá ${roleTextVi} và dịch vụ!`
        : `Thank you for rating our ${roleTextEn} and service!`
    );

    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  return {
    reviewingBooking,
    openReviewDialog,
    closeReviewDialog,
    handleSubmitReview,
  };
}

