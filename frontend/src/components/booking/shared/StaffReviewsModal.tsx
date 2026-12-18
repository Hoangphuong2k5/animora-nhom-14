import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Loader2, MessageSquareText, Star, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Booking, Language } from '@/types';
import type {
  DoctorDirectoryItem,
  StaffPublicReviewItem,
} from '@/data/doctorsDirectory';
import {
  fetchPublicDoctorById,
  type LiveDoctorDirectoryItem,
} from '@/services/animora/doctorApi';
import { formatIsoDateForDisplay } from '@/data/serviceBookingData';
import { StaffRoleBadge, StarRatingDisplay } from './ReviewUiPrimitives';

interface StaffReviewsModalProps {
  staff: (DoctorDirectoryItem & Partial<Pick<LiveDoctorDirectoryItem, 'reviews' | 'staffId'>>) | null;
  bookings: Booking[];
  lang: Language;
  onClose: () => void;
  primaryActionLabel?: string;
  onPrimaryAction?: (staff: DoctorDirectoryItem) => void;
}

/**
 * Modal dùng chung để xem đánh giá thật của Bác sĩ / Nhân viên chăm sóc
 * đọc trực tiếp từ SQL Server (`/api/v1/doctors/:id`).
 */
export const StaffReviewsModal = ({
  staff,
  lang,
  onClose,
  primaryActionLabel,
  onPrimaryAction,
}: StaffReviewsModalProps) => {
  const isVi = lang === 'vi';
  const [loadedReviews, setLoadedReviews] = useState<StaffPublicReviewItem[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);

  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;
      if (!staff) {
        setLoadedReviews([]);
        return;
      }
      if (Array.isArray(staff.reviews) && staff.reviews.length > 0) {
        setLoadedReviews(staff.reviews);
      } else {
        setLoadedReviews([]);
      }
      const targetId = staff.staffId ?? staff.id;
      if (!targetId) return;

      setIsLoadingReviews(true);
      fetchPublicDoctorById(targetId)
        .then((detail) => {
          if (!cancelled && Array.isArray(detail.reviews)) {
            setLoadedReviews(detail.reviews);
          }
        })
        .catch(() => {
          // Keep whatever reviews were already attached on staff object
        })
        .finally(() => {
          if (!cancelled) setIsLoadingReviews(false);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [staff]);

  const reviews = loadedReviews;

  return (
    <Dialog
      open={Boolean(staff)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-testid="staff-reviews-modal"
        className="sm:max-w-lg max-h-[85vh] overflow-y-auto rounded-[24px] border p-5 sm:p-6 gap-5"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        {staff ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 min-w-0">
                <img
                  src={staff.avatar}
                  alt={staff.name}
                  className="w-14 h-14 rounded-2xl object-cover border shrink-0"
                  style={{ borderColor: 'var(--border)' }}
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <DialogTitle
                      className="font-heading text-lg font-extrabold leading-snug"
                      style={{ color: 'var(--primary)' }}
                    >
                      {staff.name}
                    </DialogTitle>
                    <StaffRoleBadge role={staff.staffRole} lang={lang} compact />
                  </div>
                  <DialogDescription
                    className="text-xs font-semibold"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {isVi ? staff.roleTitleVi : staff.roleTitleEn}
                  </DialogDescription>
                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-xs font-bold">
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{staff.rating.toFixed(2)}</span>
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      ({staff.reviewCount} {isVi ? 'đánh giá' : 'reviews'})
                    </span>
                    <span
                      className="inline-flex items-center gap-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Award className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                      <span>
                        {staff.experienceYears} {isVi ? 'năm KN' : 'yrs exp'}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={isVi ? 'Đóng' : 'Close'}
                className="min-h-[38px] min-w-[38px] rounded-full border flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p
              className="text-xs leading-relaxed p-3.5 rounded-2xl border"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              {isVi ? staff.bioVi : staff.bioEn}
            </p>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
                  style={{ color: 'var(--primary)' }}
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>
                    {isVi
                      ? `Nhận xét từ khách hàng (${reviews.length})`
                      : `Customer reviews (${reviews.length})`}
                  </span>
                </span>
              </div>

              {isLoadingReviews && reviews.length === 0 ? (
                <div
                  className="p-6 rounded-2xl border flex items-center justify-center gap-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
                  <span>
                    {isVi ? 'Đang tải đánh giá...' : 'Loading reviews...'}
                  </span>
                </div>
              ) : reviews.length === 0 ? (
                <div
                  className="p-6 rounded-2xl border text-center text-xs"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {isVi
                    ? 'Chưa có nhận xét chi tiết nào gần đây.'
                    : 'No detailed customer reviews yet.'}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="p-3.5 rounded-2xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="text-xs font-extrabold"
                              style={{ color: 'var(--text)' }}
                            >
                              {rev.author}
                            </span>
                            {rev.verified && (
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{isVi ? 'Đã hoàn thành' : 'Verified'}</span>
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[11px] font-medium"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {rev.serviceName}
                            {rev.petName ? ` · ${isVi ? `Bé ${rev.petName}` : rev.petName}` : ''}
                            {rev.date ? ` · ${formatIsoDateForDisplay(rev.date, lang)}` : ''}
                          </div>
                        </div>
                        <StarRatingDisplay value={rev.rating} size="xs" />
                      </div>

                      {rev.tags && rev.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {rev.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-bold border"
                              style={{
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border)',
                                color: 'var(--primary)',
                              }}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: 'var(--text)' }}
                      >
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary min-h-[40px] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                {isVi ? 'Đóng' : 'Close'}
              </button>
              {primaryActionLabel && onPrimaryAction && (
                <button
                  type="button"
                  data-testid="staff-reviews-modal-select-btn"
                  onClick={() => {
                    onPrimaryAction(staff);
                    onClose();
                  }}
                  className="btn-primary min-h-[40px] px-5 py-2 text-xs font-extrabold cursor-pointer"
                >
                  {primaryActionLabel}
                </button>
              )}
            </div>
          </>
        ) : (
          <DialogTitle className="sr-only">
            {isVi ? 'Đánh giá chuyên viên' : 'Specialist reviews'}
          </DialogTitle>
        )}
      </DialogContent>
    </Dialog>
  );
};

