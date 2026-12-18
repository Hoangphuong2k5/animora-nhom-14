import React from 'react';
import {
  Check,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  PawPrint,
  RefreshCw,
  RotateCcw,
  Star,
  XCircle,
} from 'lucide-react';
import { Booking, Language, Pet } from '@/types';
import { ServiceEntity } from '@/data/servicesData';
import {
  formatBookingDisplayPrice,
  getPetTypeLabel,
  resolveServiceBySlugOrName,
} from '@/data/serviceBookingData';
import {
  getBookingModificationPolicy,
  getBookingTabCategory,
  getUpcomingCountdownText,
  isOverdueBooking,
} from '@/utils/bookingHistoryUtils';
import {
  resolveLiveBookingStaffInfo,
  useLiveDoctorsDirectory,
} from '@/sync/liveBookingStaff';
import { ServiceIcon } from '../shared/ServiceIcon';
import { StaffRoleBadge } from '../shared/ReviewUiPrimitives';
import { BookingStatusPill } from './BookingStatusPill';

interface BookingCardProps {
  booking: Booking;
  lang: Language;
  darkMode: boolean;
  referenceNow: Date;
  pets?: Pet[];
  copiedCode: string | null;
  onOpenDetail: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onCopyCode: (code: string, e?: React.MouseEvent) => void;
  onReschedule: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onCancel: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onDownloadIcs?: (bk: Booking, e?: React.MouseEvent) => void;
  onRebook: (bk: Booking, e?: React.MouseEvent) => void;
  onReview?: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onPayHoldBooking?: (bk: Booking) => void;
}

function parseDateTileParts(
  isoDate: string,
  timeSlot: string | undefined,
  lang: Language
): {
  weekdayShort: string;
  dayNum: string;
  monthShort: string;
  startTime: string;
} {
  const startTime = (timeSlot || '09:00').split(' - ')[0].trim();
  const match = (isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return {
      weekdayShort: lang === 'vi' ? 'Lịch' : 'Date',
      dayNum: '--',
      monthShort: '',
      startTime,
    };
  }
  const [, yyyy, mm, dd] = match;
  const dt = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  const weekdaysVi = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const weekdaysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthsEn = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const monthIdx = Math.max(0, Math.min(11, Number(mm) - 1));
  return {
    weekdayShort:
      lang === 'vi' ? weekdaysVi[dt.getDay()] : weekdaysEn[dt.getDay()],
    dayNum: dd,
    monthShort: lang === 'vi' ? `Th${Number(mm)}` : monthsEn[monthIdx],
    startTime,
  };
}

/**
 * Thẻ lịch hẹn phong cách Calendar Ticket Card:
 * - Khối Ngày/Giờ nổi bật bên trái giúp quét mắt tức thì.
 * - Thông tin dịch vụ, bé cưng, avatar & vai trò BS/NVCS và mã đặt lịch ở giữa.
 * - Chân thẻ gọn 1 hàng: Giá dự kiến + cụm nút thao tác rõ phân cấp.
 */
export const BookingCard = ({
  booking: bk,
  lang,
  darkMode,
  referenceNow,
  copiedCode,
  onOpenDetail,
  onCopyCode,
  onReschedule,
  onCancel,
  onRebook,
  onReview,
  onPayHoldBooking,
}: BookingCardProps) => {
  const isVi = lang === 'vi';
  const srv: ServiceEntity = resolveServiceBySlugOrName(
    bk.serviceSlug || bk.service
  );
  const tabCat = getBookingTabCategory(bk, referenceNow);
  const countdown =
    tabCat === 'upcoming'
      ? getUpcomingCountdownText(bk, lang, referenceNow)
      : null;
  const policy = getBookingModificationPolicy(bk, referenceNow);
  const isOverdue = isOverdueBooking(bk, referenceNow);
  const codeStr = bk.code || bk.id;
  const liveDoctors = useLiveDoctorsDirectory();
  const staffInfo = resolveLiveBookingStaffInfo(bk, liveDoctors);
  const isCareStaff = staffInfo.primary.staffRole === 'care_staff';
  const dateParts = parseDateTileParts(bk.date, bk.timeSlot, lang);

  const isUnder3hFee =
    (policy.reason === 'under_3h_fee_30' ||
      policy.reason === 'under_3h_postpaid_violation') &&
    tabCat === 'upcoming';
  const under3hNotice =
    policy.reason === 'under_3h_fee_30'
      ? isVi
        ? `Dưới 3 giờ: Khóa đổi giờ online. Hủy trả trước giữ 30% (${policy.feeAmount.toLocaleString('vi-VN')}đ), hoàn 70%.`
        : `Under 3h: Online reschedule locked. Prepaid cancel retains 30% (${policy.feeAmount.toLocaleString('vi-VN')}đ), refunds 70%.`
      : isVi
      ? 'Dưới 3 giờ: Khóa đổi giờ online. Hủy trả sau miễn phí 0đ nhưng ghi nhận +1 vi phạm.'
      : 'Under 3h: Online reschedule locked. Postpaid cancel is 0đ but records +1 violation.';

  const isUpcomingHighlight = tabCat === 'upcoming' && !isOverdue;

  return (
    <article
      data-testid={`booking-card-${codeStr}`}
      className="rounded-[22px] border p-4 sm:p-5 space-y-4 transition-all hover:shadow-lg"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Top Body: Date Tile + Core Details */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
        {/* Left: Prominent Calendar Date/Time Tile */}
        <div
          className="sm:w-[92px] rounded-2xl border px-3.5 py-2.5 sm:py-3 flex sm:flex-col items-center justify-between sm:justify-center text-center shrink-0 gap-2 sm:gap-0.5"
          style={{
            backgroundColor: isUpcomingHighlight
              ? 'var(--surface-2)'
              : 'var(--bg)',
            borderColor: isUpcomingHighlight
              ? 'rgba(107, 31, 46, 0.25)'
              : 'var(--border)',
          }}
        >
          <div className="flex sm:flex-col items-baseline sm:items-center gap-1.5 sm:gap-0">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: 'var(--coral)' }}
            >
              {dateParts.weekdayShort}
            </span>
            <span
              className="font-heading text-2xl sm:text-[28px] font-extrabold leading-none tabular-nums"
              style={{ color: 'var(--primary)' }}
            >
              {dateParts.dayNum}
            </span>
            <span
              className="text-[11px] font-bold"
              style={{ color: 'var(--text-muted)' }}
            >
              {dateParts.monthShort}
            </span>
          </div>

          <span
            className="px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums inline-flex items-center gap-1 sm:mt-1.5"
            style={{
              backgroundColor: 'var(--surface)',
              color: 'var(--primary)',
            }}
          >
            <Clock className="w-3 h-3 shrink-0" />
            <span>{dateParts.startTime}</span>
          </span>
        </div>

        {/* Right: Service, Status, Pet, Specialist & Code */}
        <div className="flex-1 min-w-0 space-y-2.5">
          {/* Row 1: Service Title + Status & Countdown */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <button
              type="button"
              data-testid={`booking-card-header-${codeStr}`}
              onClick={(e) => onOpenDetail(bk, e.currentTarget)}
              className="text-left inline-flex items-center gap-2.5 group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-lg min-w-0"
            >
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  color: 'var(--primary)',
                }}
              >
                <ServiceIcon type={srv.icon} className="w-4 h-4" />
              </span>
              <h3
                className="font-heading text-lg sm:text-[19px] font-extrabold leading-snug group-hover:underline truncate"
                style={{ color: 'var(--primary)' }}
              >
                {bk.items && bk.items.length > 1
                  ? bk.items.map((it) => it.serviceName).join(' + ')
                  : srv.name[lang]}
              </h3>
            </button>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {isOverdue ? (
                <span
                  data-testid={`booking-overdue-${codeStr}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border"
                  style={{
                    backgroundColor: '#FFF1E6',
                    color: '#B45309',
                    borderColor: '#FDBA74',
                  }}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{isVi ? 'Quá giờ hẹn' : 'Overdue'}</span>
                </span>
              ) : (
                <BookingStatusPill
                  status={bk.status}
                  lang={lang}
                  darkMode={darkMode}
                />
              )}
              {countdown && (
                <span
                  data-testid={`booking-countdown-${codeStr}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border"
                  style={{
                    backgroundColor: 'var(--bg)',
                    color: 'var(--primary)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <span>{countdown}</span>
                </span>
              )}
            </div>
          </div>

          {/* Row 2: Pet + Specialist */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-bold">
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: 'var(--text)' }}
            >
              <PawPrint
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: 'var(--coral)' }}
              />
              <span>
                {isVi
                  ? `Bé ${bk.petName || 'Cưng'} · ${getPetTypeLabel(bk.petType, lang)}`
                  : `${bk.petName || 'Pet'} · ${getPetTypeLabel(bk.petType, lang)}`}
              </span>
            </span>

            <span aria-hidden="true" style={{ color: 'var(--border)' }}>
              |
            </span>

            <span className="inline-flex flex-wrap items-center gap-1.5 min-w-0">
              {staffInfo.primary.avatar && (
                <img
                  src={staffInfo.primary.avatar}
                  alt={staffInfo.primary.staffName}
                  className="w-5 h-5 rounded-full object-cover border shrink-0"
                  style={{ borderColor: 'var(--border)' }}
                />
              )}
              <span className="truncate" style={{ color: 'var(--text)' }}>
                {bk.doctorName || staffInfo.primary.staffName}
              </span>
              <StaffRoleBadge
                role={staffInfo.primary.staffRole}
                lang={lang}
                compact
              />
            </span>
          </div>

          {/* Row 3: Booking Code + Copy + Payment Timing */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className="font-bold tabular-nums"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi ? 'Mã:' : 'Code:'}{' '}
              <strong style={{ color: 'var(--text)' }}>{codeStr}</strong>
            </span>

            <button
              type="button"
              data-testid={`copy-code-btn-${codeStr}`}
              onClick={(e) => onCopyCode(codeStr, e)}
              aria-label={
                isVi
                  ? `Sao chép mã đặt lịch ${codeStr}`
                  : `Copy booking code ${codeStr}`
              }
              className="min-h-[30px] px-2.5 py-0.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--primary)',
              }}
            >
              {copiedCode === codeStr ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>{isVi ? 'Đã chép' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>{isVi ? 'Sao chép' : 'Copy'}</span>
                </>
              )}
            </button>

            {bk.paymentTiming && (
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--primary)',
                }}
              >
                {bk.paymentTiming === 'prepaid'
                  ? bk.paymentState === 'paid' &&
                    (bk.serviceBalanceDue ?? 0) <= 0 &&
                    (bk.serviceRefundDue ?? 0) <= 0
                    ? (bk.refundAmount ?? 0) > 0
                      ? isVi
                        ? `Đã trả · Đã hoàn ${(bk.refundAmount ?? 0).toLocaleString('vi-VN')}đ`
                        : `Paid · Refunded ${(bk.refundAmount ?? 0).toLocaleString('vi-VN')}đ`
                      : isVi
                        ? 'Đã trả trước'
                        : 'Prepaid'
                    : (bk.serviceRefundDue ?? 0) > 0
                      ? isVi
                        ? `Chờ hoàn -${(bk.serviceRefundDue ?? 0).toLocaleString('vi-VN')}đ (giảm cân)`
                        : `Refund due -${(bk.serviceRefundDue ?? 0).toLocaleString('vi-VN')}đ`
                      : (bk.paidAmount ?? 0) > 0 && (bk.serviceBalanceDue ?? 0) > 0
                        ? isVi
                          ? `Thiếu phụ thu +${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ`
                          : `Balance due +${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ`
                        : isVi
                          ? 'Trả trước'
                          : 'Prepay'
                  : isVi
                  ? 'Trả sau'
                  : 'Postpaid'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Footer: Price + Actions in one balanced row */}
      <div
        className="pt-3.5 border-t flex flex-wrap items-center justify-between gap-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <div>
          <span
            className="block text-[10.5px] font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {(bk.adjustedPrice ?? bk.estimatedPrice ?? 0) > 0
              ? isVi
                ? 'Tổng chi phí'
                : 'Total cost'
              : isVi
                ? 'Chi phí dự kiến'
                : 'Estimated cost'}
          </span>
          <span
            className="font-heading text-lg font-extrabold tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {formatBookingDisplayPrice(bk, srv, lang)}
          </span>
          {((bk.preferredStaffSurcharge ?? 0) > 0 || (bk.voucherDiscountAmount ?? 0) > 0) && (
            <span
              className="block text-[11px] font-semibold mt-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              {(bk.preferredStaffSurcharge ?? 0) > 0
                ? isVi
                  ? `Gồm +${(bk.preferredStaffSurcharge ?? 0).toLocaleString('vi-VN')}đ chọn đích danh`
                  : `Incl. +${(bk.preferredStaffSurcharge ?? 0).toLocaleString('vi-VN')}đ preferred`
                : ''}
              {(bk.preferredStaffSurcharge ?? 0) > 0 && (bk.voucherDiscountAmount ?? 0) > 0
                ? ' · '
                : ''}
              {(bk.voucherDiscountAmount ?? 0) > 0
                ? isVi
                  ? `Voucher -${(bk.voucherDiscountAmount ?? 0).toLocaleString('vi-VN')}đ`
                  : `Voucher -${(bk.voucherDiscountAmount ?? 0).toLocaleString('vi-VN')}đ`
                : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(bk.status === 'Giữ chỗ' ||
            (bk.paymentTiming === 'prepaid' &&
              (bk.paidAmount ?? 0) > 0 &&
              (bk.serviceBalanceDue ?? 0) > 0 &&
              bk.status !== 'Đã hủy' &&
              bk.status !== 'Không đến')) &&
            onPayHoldBooking && (
            <button
              type="button"
              data-testid={`pay-hold-btn-${codeStr}`}
              onClick={() => onPayHoldBooking(bk)}
              className="btn-primary min-h-[40px] px-4 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {(bk.paidAmount ?? 0) > 0 && (bk.serviceBalanceDue ?? 0) > 0
                  ? isVi
                    ? `Thanh toán bù (${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ)`
                    : `Pay balance (${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ)`
                  : isVi
                    ? 'Thanh toán ngay'
                    : 'Pay now'}
              </span>
            </button>
          )}
          {tabCat === 'upcoming' && (
            <>
              <button
                type="button"
                data-testid={`view-detail-btn-${codeStr}`}
                onClick={(e) => onOpenDetail(bk, e.currentTarget)}
                className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isVi ? 'Chi tiết' : 'Details'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              {policy.canReschedule && (
                <button
                  type="button"
                  data-testid={`reschedule-btn-${codeStr}`}
                  onClick={(e) => onReschedule(bk, e.currentTarget)}
                  className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Đổi giờ' : 'Reschedule'}</span>
                </button>
              )}

              {policy.canCancel && (
                <button
                  type="button"
                  data-testid={`cancel-btn-${codeStr}`}
                  onClick={(e) => onCancel(bk, e.currentTarget)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-full border text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors hover:bg-red-500/10 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: darkMode ? '#FDA29B' : '#B42318',
                  }}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Hủy lịch' : 'Cancel'}</span>
                </button>
              )}
            </>
          )}

          {tabCat === 'past' && (
            <>
              <button
                type="button"
                data-testid={`view-detail-btn-${codeStr}`}
                onClick={(e) => onOpenDetail(bk, e.currentTarget)}
                className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isVi ? 'Chi tiết' : 'Details'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                data-testid={`rebook-btn-${codeStr}`}
                onClick={(e) => onRebook(bk, e)}
                className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isVi ? 'Đặt lại' : 'Book again'}</span>
              </button>

              {bk.status === 'Hoàn thành' &&
                (bk.review ? (
                  <span
                    data-testid={`reviewed-badge-${codeStr}`}
                    className="min-h-[38px] px-3 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 border"
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      color: 'var(--primary)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    <span>
                      {isVi
                        ? `Đã đánh giá ${bk.review.rating}★`
                        : `Rated ${bk.review.rating}★`}
                    </span>
                  </span>
                ) : (
                  onReview && (
                    <button
                      type="button"
                      data-testid={`review-booking-btn-${codeStr}`}
                      onClick={(e) => onReview(bk, e.currentTarget)}
                      className="btn-primary min-h-[40px] px-4 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>
                        {isCareStaff
                          ? isVi
                            ? 'Đánh giá NVCS & dịch vụ'
                            : 'Rate care staff & service'
                          : isVi
                          ? 'Đánh giá BS & dịch vụ'
                          : 'Rate doctor & service'}
                      </span>
                    </button>
                  )
                ))}
            </>
          )}

          {tabCat === 'cancelled' && (
            <>
              <button
                type="button"
                data-testid={`view-detail-btn-${codeStr}`}
                onClick={(e) => onOpenDetail(bk, e.currentTarget)}
                className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isVi ? 'Chi tiết' : 'Details'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                data-testid={`rebook-btn-${codeStr}`}
                onClick={(e) => onRebook(bk, e)}
                className="btn-primary min-h-[40px] px-4 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isVi ? 'Đặt lại' : 'Book again'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isUnder3hFee && (
        <p
          data-testid={`under-3h-notice-${codeStr}`}
          className="text-xs font-semibold flex items-center gap-1.5 pt-0.5"
          style={{ color: darkMode ? '#FDA29B' : '#B42318' }}
        >
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{under3hNotice}</span>
        </p>
      )}
    </article>
  );
};
