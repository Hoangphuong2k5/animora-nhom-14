import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Star,
} from 'lucide-react';
import type { Booking, Language, ReviewStaffRole } from '@/types';
import {
  resolveLiveBookingStaffInfo,
  useLiveDoctorsDirectory,
} from '@/sync/liveBookingStaff';
import {
  formatIsoDateForDisplay,
  resolveServiceBySlugOrName,
} from '@/data/serviceBookingData';
import {
  StaffRoleBadge,
  StarRatingDisplay,
} from '../shared/ReviewUiPrimitives';

interface BookingReviewsSectionProps {
  lang: Language;
  pendingBookings: Booking[];
  reviewedBookings: Booking[];
  onOpenReviewDialog: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onOpenDetail: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onRebook: (bk: Booking, e?: React.MouseEvent) => void;
  onNavigateUrl?: (path: string) => void;
}

type RoleFilter = 'all' | ReviewStaffRole;

export const BookingReviewsSection = ({
  lang,
  pendingBookings,
  reviewedBookings,
  onOpenReviewDialog,
  onOpenDetail,
  onRebook,
  onNavigateUrl,
}: BookingReviewsSectionProps) => {
  const isVi = lang === 'vi';
  const [subTab, setSubTab] = useState<'pending' | 'reviewed'>(
    pendingBookings.length > 0 ? 'pending' : 'reviewed'
  );
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const liveDoctors = useLiveDoctorsDirectory();

  const filteredPending = useMemo(
    () =>
      roleFilter === 'all'
        ? pendingBookings
        : pendingBookings.filter((bk) =>
            resolveLiveBookingStaffInfo(bk, liveDoctors).targets.some(
              (t) => t.staffRole === roleFilter
            )
          ),
    [pendingBookings, roleFilter, liveDoctors]
  );

  const filteredReviewed = useMemo(
    () =>
      roleFilter === 'all'
        ? reviewedBookings
        : reviewedBookings.filter((bk) =>
            resolveLiveBookingStaffInfo(bk, liveDoctors).targets.some(
              (t) => t.staffRole === roleFilter
            )
          ),
    [reviewedBookings, roleFilter, liveDoctors]
  );

  return (
    <section data-testid="booking-reviews-section" className="space-y-5">
      {/* Sub-tabs + Role filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1.5 p-1 rounded-full border self-start"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <button
            type="button"
            data-testid="booking-reviews-subtab-pending"
            onClick={() => setSubTab('pending')}
            className="px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                subTab === 'pending' ? 'var(--primary)' : 'transparent',
              color:
                subTab === 'pending' ? 'var(--on-primary)' : 'var(--text-muted)',
            }}
          >
            <Star className="w-3.5 h-3.5" />
            <span>
              {isVi
                ? `Chờ đánh giá (${pendingBookings.length})`
                : `To review (${pendingBookings.length})`}
            </span>
          </button>
          <button
            type="button"
            data-testid="booking-reviews-subtab-reviewed"
            onClick={() => setSubTab('reviewed')}
            className="px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor:
                subTab === 'reviewed' ? 'var(--primary)' : 'transparent',
              color:
                subTab === 'reviewed'
                  ? 'var(--on-primary)'
                  : 'var(--text-muted)',
            }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {isVi
                ? `Đã đánh giá (${reviewedBookings.length})`
                : `Reviewed (${reviewedBookings.length})`}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', vi: 'Tất cả', en: 'All' },
              { id: 'vet', vi: 'Bác sĩ thú y', en: 'Veterinarians' },
              { id: 'care_staff', vi: 'NV chăm sóc', en: 'Care Staff' },
            ] as const
          ).map((chip) => {
            const active = roleFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                data-testid={`booking-reviews-role-${chip.id}`}
                onClick={() => setRoleFilter(chip.id)}
                className="px-3 py-1.5 rounded-full text-[11.5px] font-bold border transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                  borderColor: active ? 'var(--primary)' : 'var(--border)',
                  color: active ? 'var(--on-primary)' : 'var(--text)',
                }}
              >
                {isVi ? chip.vi : chip.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending Bookings */}
      {subTab === 'pending' &&
        (filteredPending.length === 0 ? (
          <div
            className="rounded-[24px] border p-10 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <CheckCircle2 className="w-9 h-9 mx-auto text-emerald-600" />
            <h3
              className="font-heading text-lg font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {isVi
                ? 'Không còn buổi khám / chăm sóc nào chờ đánh giá'
                : 'No completed visits waiting for review'}
            </h3>
            <p
              className="text-xs max-w-md mx-auto"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi
                ? 'Sau khi lịch hẹn của bé hoàn thành, bạn có thể chia sẻ cảm nhận về Bác sĩ, Nhân viên chăm sóc và chất lượng dịch vụ tại đây.'
                : 'Once your pet’s appointment is completed, you can rate our doctors, care staff, and service quality here.'}
            </p>
            {reviewedBookings.length > 0 && (
              <button
                type="button"
                onClick={() => setSubTab('reviewed')}
                className="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
              >
                {isVi ? 'Xem các đánh giá đã gửi' : 'View submitted reviews'}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredPending.map((bk) => {
              const codeStr = bk.code || bk.id;
              const staffInfo = resolveLiveBookingStaffInfo(bk, liveDoctors);
              const srv = resolveServiceBySlugOrName(
                bk.serviceSlug || bk.service
              );
              const isCare = staffInfo.primary.staffRole === 'care_staff';

              return (
                <article
                  key={bk.id}
                  data-testid={`pending-booking-review-card-${codeStr}`}
                  className="rounded-[20px] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    boxShadow: 'var(--shadow)',
                  }}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {staffInfo.primary.avatar ? (
                      <img
                        src={staffInfo.primary.avatar}
                        alt={staffInfo.primary.staffName}
                        className="w-13 h-13 rounded-2xl object-cover border shrink-0"
                        style={{ borderColor: 'var(--border)' }}
                      />
                    ) : (
                      <div
                        className="w-13 h-13 rounded-2xl border flex items-center justify-center shrink-0 font-heading font-extrabold"
                        style={{
                          backgroundColor: 'var(--surface-2)',
                          borderColor: 'var(--border)',
                          color: 'var(--primary)',
                        }}
                      >
                        {staffInfo.primary.staffName.charAt(0)}
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3
                          className="font-heading text-sm sm:text-base font-extrabold leading-snug"
                          style={{ color: 'var(--text)' }}
                        >
                          {staffInfo.primary.staffName}
                        </h3>
                        <StaffRoleBadge
                          role={staffInfo.primary.staffRole}
                          lang={lang}
                          compact
                        />
                      </div>

                      <p
                        className="text-xs sm:text-sm font-bold"
                        style={{ color: 'var(--primary)' }}
                      >
                        {srv.name[lang]}
                        {bk.petName
                          ? ` · ${isVi ? `Bé ${bk.petName}` : bk.petName}`
                          : ''}
                      </p>

                      <div
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-medium"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span className="font-bold">{codeStr}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          {formatIsoDateForDisplay(bk.date, lang)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={(e) => onOpenDetail(bk, e.currentTarget)}
                      className="btn-secondary min-h-[40px] px-3.5 py-2 text-xs font-bold cursor-pointer"
                    >
                      {isVi ? 'Chi tiết' : 'Details'}
                    </button>
                    <button
                      type="button"
                      data-testid={`reviews-tab-rate-btn-${codeStr}`}
                      onClick={(e) => onOpenReviewDialog(bk, e.currentTarget)}
                      className="btn-primary min-h-[40px] px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>
                        {isCare
                          ? isVi
                            ? 'Đánh giá NVCS & Dịch vụ'
                            : 'Rate Care Staff & Service'
                          : isVi
                          ? 'Đánh giá BS & Dịch vụ'
                          : 'Rate Doctor & Service'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ))}

      {/* Submitted Reviews (Read-only) */}
      {subTab === 'reviewed' &&
        (filteredReviewed.length === 0 ? (
          <div
            className="rounded-[24px] border p-10 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <Star className="w-9 h-9 mx-auto" style={{ color: '#E8A33D' }} />
            <h3
              className="font-heading text-lg font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {isVi
                ? 'Bạn chưa gửi đánh giá Bác sĩ / NV chăm sóc nào'
                : 'No specialist or service reviews yet'}
            </h3>
            <p
              className="text-xs max-w-md mx-auto"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi
                ? 'Chọn một buổi khám hoặc spa đã hoàn thành để chia sẻ cảm nhận cùng cộng đồng Animora.'
                : 'Pick a completed visit to share your feedback with the Animora community.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredReviewed.map((bk) => {
              const rev = bk.review!;
              const codeStr = bk.code || bk.id;
              const staffInfo = resolveLiveBookingStaffInfo(bk, liveDoctors);
              const srv = resolveServiceBySlugOrName(
                bk.serviceSlug || bk.service
              );
              const staffRole = rev.staffRole || staffInfo.primary.staffRole;
              const staffName = rev.staffName || staffInfo.primary.staffName;
              const serviceScore = rev.serviceRating ?? rev.rating;

              return (
                <article
                  key={bk.id}
                  data-testid={`submitted-booking-review-card-${codeStr}`}
                  className="rounded-[20px] border p-5 space-y-3.5"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    boxShadow: 'var(--shadow)',
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {staffInfo.primary.avatar && (
                        <img
                          src={staffInfo.primary.avatar}
                          alt={staffName}
                          className="w-11 h-11 rounded-xl object-cover border shrink-0"
                          style={{ borderColor: 'var(--border)' }}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3
                            className="font-heading text-sm font-extrabold truncate"
                            style={{ color: 'var(--text)' }}
                          >
                            {staffName}
                          </h3>
                          <StaffRoleBadge role={staffRole} lang={lang} compact />
                        </div>
                        <p
                          className="text-xs font-semibold truncate"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {srv.name[lang]} · {codeStr} ·{' '}
                          {formatIsoDateForDisplay(
                            (rev.createdAt || bk.date).slice(0, 10),
                            lang
                          )}
                        </p>
                      </div>
                    </div>

                    <span
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0"
                      style={{
                        backgroundColor: 'rgba(16, 185, 129, 0.12)',
                        color: '#047857',
                      }}
                    >
                      {isVi ? 'Đã gửi · Chỉ xem' : 'Submitted · Read-only'}
                    </span>
                  </div>

                  {/* Dual Scores: Staff & Service */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div
                      className="px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <span
                        className="text-xs font-bold"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {staffRole === 'care_staff'
                          ? isVi
                            ? 'NV chăm sóc'
                            : 'Care Staff'
                          : isVi
                          ? 'Bác sĩ thú y'
                          : 'Veterinarian'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StarRatingDisplay value={rev.rating} size="xs" />
                        <span
                          className="text-xs font-extrabold tabular-nums"
                          style={{ color: 'var(--primary)' }}
                        >
                          {rev.rating}/5
                        </span>
                      </div>
                    </div>

                    <div
                      className="px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--bg)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <span
                        className="text-xs font-bold"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {isVi ? 'Chất lượng dịch vụ' : 'Service quality'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StarRatingDisplay value={serviceScore} size="xs" />
                        <span
                          className="text-xs font-extrabold tabular-nums"
                          style={{ color: 'var(--primary)' }}
                        >
                          {serviceScore}/5
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tags */}
                  {((rev.tags && rev.tags.length > 0) ||
                    (rev.serviceTags && rev.serviceTags.length > 0)) && (
                    <div className="flex flex-wrap gap-1.5">
                      {[...(rev.tags || []), ...(rev.serviceTags || [])].map(
                        (tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold border"
                            style={{
                              backgroundColor: 'var(--bg)',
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
                    &ldquo;{rev.comment}&rdquo;
                  </p>

                  <div
                    className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{
                      borderColor: 'var(--border)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>
                      {bk.petName
                        ? `${isVi ? `Bé ${bk.petName}` : bk.petName} · `
                        : ''}
                      <strong style={{ color: 'var(--primary)' }}>
                        {isVi
                          ? 'Đã đồng bộ hồ sơ chuyên viên & trang dịch vụ'
                          : 'Published on specialist & service page'}
                      </strong>
                    </span>

                    <div className="flex items-center gap-3">
                      {onNavigateUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateUrl(
                              `/dich-vu/${encodeURIComponent(srv.slug)}`
                            )
                          }
                          className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                          style={{ color: 'var(--primary)' }}
                        >
                          <span>
                            {isVi ? 'Xem trang dịch vụ' : 'View service'}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => onRebook(bk, e)}
                        className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                        style={{ color: 'var(--coral)' }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Đặt lại' : 'Book again'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ))}
    </section>
  );
};
