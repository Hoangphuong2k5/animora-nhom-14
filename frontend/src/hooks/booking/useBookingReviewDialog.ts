import { useRef, useState } from 'react';
import type {
  Booking,
  BookingReview,
  BookingStaffReviewEntry,
  Language,
  ReviewStaffRole,
} from '@/types';
import { createServiceReviewApi } from '@/services/animora/orderApi';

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
 * Nguồn điều khiển duy nhất (SSOT) cho ReviewBookingDialog — gửi đánh giá dịch vụ trực tiếp tới
 * Backend API (`POST /api/v1/reviews/services`) lưu vào SQL Server `dbo.service_reviews`.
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

  const handleSubmitReview = async (payload: BookingReviewSubmitPayload) => {
    if (!reviewingBooking) return;
    const staffRole: ReviewStaffRole = payload.staffRole || 'vet';
    const numericAppointmentId = Number(reviewingBooking.id);

    if (Number.isInteger(numericAppointmentId) && numericAppointmentId > 0) {
      try {
        await createServiceReviewApi({
          appointmentId: numericAppointmentId,
          rating: payload.serviceRating || payload.rating,
          comment: payload.comment.trim() || undefined,
        });
      } catch (err) {
        onShowToast?.(
          err instanceof Error
            ? err.message
            : isVi
              ? 'Không thể gửi đánh giá dịch vụ lúc này.'
              : 'Could not submit service review right now.'
        );
        return;
      }
    }

    const reviewObj: BookingReview = {
      rating: payload.rating,
      serviceRating: payload.serviceRating,
      staffId: payload.staffId || reviewingBooking.doctorId || 'staff',
      staffName: payload.staffName || reviewingBooking.doctorName || 'Chuyên viên Animora',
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
