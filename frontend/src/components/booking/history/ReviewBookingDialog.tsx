import React, { useMemo, useState } from 'react';
import { Lock, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  Booking,
  BookingStaffReviewEntry,
  Language,
} from '@/types';
import {
  resolveLiveBookingStaffInfo,
  useLiveDoctorsDirectory,
} from '@/sync/liveBookingStaff';
import { resolveServiceBySlugOrName } from '@/data/serviceBookingData';
import type { BookingReviewSubmitPayload } from '@/hooks/booking/useBookingReviewDialog';
import { ServiceIcon } from '../shared/ServiceIcon';
import {
  SERVICE_QUICK_TAGS,
  STAFF_QUICK_TAGS,
  StaffRoleBadge,
  StarRatingInput,
} from '../shared/ReviewUiPrimitives';

interface ReviewBookingDialogProps {
  booking: Booking | null;
  lang: Language;
  onClose: () => void;
  onSubmitReview: (payload: BookingReviewSubmitPayload) => void;
}

export const ReviewBookingDialog = ({
  booking,
  lang,
  onClose,
  onSubmitReview,
}: ReviewBookingDialogProps) => {
  const isVi = lang === 'vi';
  const [doctorRating, setDoctorRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [comboRatings, setComboRatings] = useState<
    Record<string, 1 | 2 | 3 | 4 | 5>
  >({});
  const [serviceRating, setServiceRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [selectedStaffTags, setSelectedStaffTags] = useState<string[]>([]);
  const [selectedServiceTags, setSelectedServiceTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Reset form state cleanly whenever booking changes
  const bookingKey = booking?.id ?? '';
  const [prevBookingKey, setPrevBookingKey] = useState(bookingKey);
  if (prevBookingKey !== bookingKey) {
    setPrevBookingKey(bookingKey);
    setDoctorRating(5);
    setComboRatings({});
    setServiceRating(5);
    setSelectedStaffTags([]);
    setSelectedServiceTags([]);
    setComment('');
    setError(null);
  }

  const liveDoctors = useLiveDoctorsDirectory();
  const staffInfo = useMemo(
    () => (booking ? resolveLiveBookingStaffInfo(booking, liveDoctors) : null),
    [booking, liveDoctors]
  );
  const resolvedService = useMemo(
    () =>
      booking
        ? resolveServiceBySlugOrName(booking.serviceSlug || booking.service)
        : null,
    [booking]
  );

  const isComboMultiStaff = Boolean(staffInfo && staffInfo.targets.length > 1);
  const primaryTarget = staffInfo?.primary ?? null;
  const staffQuickTags = primaryTarget
    ? STAFF_QUICK_TAGS[primaryTarget.staffRole]
    : STAFF_QUICK_TAGS.vet;

  const toggleTag = (
    label: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(label) ? prev.filter((t) => t !== label) : [...prev, label]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking || !staffInfo) return;

    if (!comment.trim()) {
      setError(
        isVi
          ? 'Vui lòng nhập nhận xét ngắn về buổi khám / chăm sóc.'
          : 'Please enter a short review comment.'
      );
      return;
    }

    let staffReviews: BookingStaffReviewEntry[] | undefined;
    let finalRating: 1 | 2 | 3 | 4 | 5 = doctorRating;

    if (isComboMultiStaff) {
      staffReviews = staffInfo.targets.map((t) => ({
        staffId: t.staffId,
        staffName: t.staffName,
        staffRole: t.staffRole,
        serviceName: t.serviceName,
        rating: comboRatings[t.canonicalExpertId] ?? 5,
      }));
      const avg =
        staffReviews.reduce((s, r) => s + r.rating, 0) / staffReviews.length;
      finalRating = Math.min(5, Math.max(1, Math.round(avg))) as
        | 1
        | 2
        | 3
        | 4
        | 5;
    }

    onSubmitReview({
      rating: finalRating,
      serviceRating,
      staffId: staffInfo.primary.staffId,
      staffName: staffInfo.primary.staffName,
      staffRole: staffInfo.primary.staffRole,
      tags: selectedStaffTags,
      serviceTags: selectedServiceTags,
      staffReviews,
      comment: comment.trim(),
    });
  };

  const dialogTitleText = !primaryTarget
    ? isVi
      ? 'Đánh giá dịch vụ'
      : 'Rate service'
    : isComboMultiStaff
    ? isVi
      ? 'Đánh giá Bác sĩ, NV chăm sóc & Dịch vụ'
      : 'Rate Specialists & Service'
    : primaryTarget.staffRole === 'care_staff'
    ? isVi
      ? 'Đánh giá Nhân viên chăm sóc & Dịch vụ'
      : 'Rate Care Staff & Service'
    : isVi
    ? 'Đánh giá Bác sĩ thú y & Dịch vụ'
    : 'Rate Veterinarian & Service';

  return (
    <Dialog
      open={Boolean(booking)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-testid="review-booking-dialog"
        className="sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-[24px] border p-5 sm:p-6 gap-4"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        {booking && staffInfo && primaryTarget && resolvedService ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <DialogTitle
                  className="font-heading text-lg sm:text-xl font-extrabold leading-snug"
                  style={{ color: 'var(--primary)' }}
                >
                  {dialogTitleText}
                </DialogTitle>
                <DialogDescription
                  className="text-xs font-semibold mt-1"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {booking.code || booking.id} · {resolvedService.name[lang]}
                  {booking.petName
                    ? ` · ${isVi ? `Bé ${booking.petName}` : booking.petName}`
                    : ''}
                </DialogDescription>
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

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* KHỐI 1: ĐÁNH GIÁ BÁC SĨ / NHÂN VIÊN CHĂM SÓC */}
              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <span
                  className="block text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--primary)' }}
                >
                  {isVi
                    ? '1. Đánh giá Bác sĩ / Nhân viên chăm sóc'
                    : '1. Rate Veterinarian / Care Staff'}
                </span>

                {isComboMultiStaff ? (
                  <div className="space-y-3">
                    {staffInfo.targets.map((target, idx) => (
                      <div
                        key={target.canonicalExpertId}
                        className="p-3 rounded-xl border space-y-2"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          {target.avatar && (
                            <img
                              src={target.avatar}
                              alt={target.staffName}
                              className="w-9 h-9 rounded-full object-cover border shrink-0"
                              style={{ borderColor: 'var(--border)' }}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="text-xs font-extrabold truncate"
                                style={{ color: 'var(--text)' }}
                              >
                                {target.staffName}
                              </span>
                              <StaffRoleBadge
                                role={target.staffRole}
                                lang={lang}
                                compact
                              />
                            </div>
                            {target.serviceName && (
                              <span
                                className="block text-[11px] truncate"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {target.serviceName}
                              </span>
                            )}
                          </div>
                        </div>
                        <StarRatingInput
                          value={comboRatings[target.canonicalExpertId] ?? 5}
                          onChange={(val) =>
                            setComboRatings((prev) => ({
                              ...prev,
                              [target.canonicalExpertId]: val,
                            }))
                          }
                          lang={lang}
                          size="sm"
                          testIdPrefix={
                            idx === 0
                              ? 'doctor-rating-star'
                              : `staff-rating-star-${idx}`
                          }
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      {primaryTarget.avatar && (
                        <img
                          src={primaryTarget.avatar}
                          alt={primaryTarget.staffName}
                          className="w-11 h-11 rounded-full object-cover border shrink-0"
                          style={{ borderColor: 'var(--border)' }}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="text-sm font-extrabold truncate"
                            style={{ color: 'var(--text)' }}
                          >
                            {primaryTarget.staffName}
                          </span>
                          <StaffRoleBadge
                            role={primaryTarget.staffRole}
                            lang={lang}
                            compact
                          />
                        </div>
                        <span
                          className="block text-[11px] truncate"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {isVi
                            ? primaryTarget.roleTitleVi
                            : primaryTarget.roleTitleEn}
                        </span>
                      </div>
                    </div>

                    <StarRatingInput
                      value={doctorRating}
                      onChange={setDoctorRating}
                      lang={lang}
                      testIdPrefix="doctor-rating-star"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {staffQuickTags.map((tag) => {
                    const label = isVi ? tag.vi : tag.en;
                    const active = selectedStaffTags.includes(label);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(label, setSelectedStaffTags)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? 'var(--primary)'
                            : 'var(--surface)',
                          borderColor: active
                            ? 'var(--primary)'
                            : 'var(--border)',
                          color: active ? 'var(--on-primary)' : 'var(--text)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* KHỐI 2: ĐÁNH GIÁ CHẤT LƯỢNG DỊCH VỤ */}
              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <span
                  className="block text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--primary)' }}
                >
                  {isVi
                    ? '2. Đánh giá Chất lượng Dịch vụ'
                    : '2. Rate Service Quality'}
                </span>

                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      color: 'var(--primary)',
                    }}
                  >
                    <ServiceIcon type={resolvedService.icon} className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-sm font-extrabold truncate"
                      style={{ color: 'var(--text)' }}
                    >
                      {resolvedService.name[lang]}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {resolvedService.categoryLabel[lang]}
                    </div>
                  </div>
                </div>

                <StarRatingInput
                  value={serviceRating}
                  onChange={setServiceRating}
                  lang={lang}
                  testIdPrefix="service-rating-star"
                />

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {SERVICE_QUICK_TAGS.map((tag) => {
                    const label = isVi ? tag.vi : tag.en;
                    const active = selectedServiceTags.includes(label);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(label, setSelectedServiceTags)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? 'var(--primary)'
                            : 'var(--surface)',
                          borderColor: active
                            ? 'var(--primary)'
                            : 'var(--border)',
                          color: active ? 'var(--on-primary)' : 'var(--text)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* NHẬN XÉT */}
              <div className="space-y-1.5">
                <label
                  htmlFor="booking-review-comment"
                  className="block text-xs font-bold"
                  style={{ color: 'var(--text)' }}
                >
                  {isVi ? 'Nhận xét của bạn *' : 'Your feedback *'}
                </label>
                <textarea
                  id="booking-review-comment"
                  data-testid="booking-review-comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={
                    isVi
                      ? 'Chia sẻ trải nghiệm của bé với bác sĩ/nhân viên và chất lượng dịch vụ...'
                      : 'Share your pet’s experience with our specialist and service...'
                  }
                  className="form-input w-full text-sm resize-none"
                />
                {error && (
                  <p className="text-xs font-bold text-rose-600">{error}</p>
                )}
              </div>

              <div
                className="flex items-center gap-2 text-[11px] font-semibold px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
                <span>
                  {isVi
                    ? 'Mỗi lịch hẹn hoàn thành chỉ gửi đánh giá 1 lần duy nhất và sẽ được hiển thị công khai trên hồ sơ chuyên viên & trang dịch vụ.'
                    : 'Each completed booking can be rated once and will appear on the specialist profile & service page.'}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary min-h-[42px] px-5 py-2 text-xs font-bold cursor-pointer"
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  data-testid="submit-booking-review-btn"
                  className="btn-primary min-h-[42px] px-6 py-2 text-xs font-extrabold cursor-pointer"
                >
                  {isVi ? 'Gửi đánh giá' : 'Submit review'}
                </button>
              </div>
            </form>
          </>
        ) : (
          <DialogTitle className="sr-only">
            {isVi ? 'Đánh giá dịch vụ' : 'Rate service'}
          </DialogTitle>
        )}
      </DialogContent>
    </Dialog>
  );
};
