'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  Mail,
  PawPrint,
  Phone,
  Pill,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Star,
  Stethoscope,
  User,
  XCircle,
} from 'lucide-react';
import { Booking, Language, Pet } from '@/types';
import {
  fetchBookingDetailApi,
  type BackendBookingDTO,
} from '@/services/animora/bookingApi';
import { CONTACT_INFO } from '@/constants/contact.constant';
import {
  formatBookingDisplayPrice,
  formatBookingPhoneOnBlur,
  formatIsoDateForDisplay,
  getPetTypeLabel,
  getWeightRangeLabel,
  resolveServiceBySlugOrName,
} from '@/data/serviceBookingData';
import {
  formatBookingDateWithWeekday,
  getBookingModificationPolicy,
  getBookingTabCategory,
  getUpcomingCountdownText,
  isOverdueBooking,
  maskBookingEmail,
  maskBookingPhone,
} from '@/utils/bookingHistoryUtils';
import { ServiceIcon } from '../shared/ServiceIcon';
import { BookingStatusPill } from './BookingStatusPill';
import { BookingAdjustmentBanner } from './BookingAdjustmentBanner';
import { BookingHoldCountdownBanner } from './BookingHoldCountdownBanner';
import {
  resolveLiveBookingStaffInfo,
  useLiveDoctorsDirectory,
} from '@/sync/liveBookingStaff';
import {
  StaffRoleBadge,
  StarRatingDisplay,
} from '../shared/ReviewUiPrimitives';

interface BookingDetailPageViewProps {
  booking: Booking;
  lang: Language;
  darkMode: boolean;
  referenceNow: Date;
  pets?: Pet[];
  copiedCode: string | null;
  isVerifiedOwner: boolean;
  onBack: () => void;
  onCopyCode: (code: string, e?: React.MouseEvent) => void;
  onReschedule: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onCancel: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onDownloadIcs: (bk: Booking, e?: React.MouseEvent) => void;
  onRebook: (bk: Booking, e?: React.MouseEvent) => void;
  onReview?: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onPayHoldBooking?: (bk: Booking) => void;
}

type BannerTone = 'info' | 'warning' | 'success' | 'danger' | 'neutral';

const BANNER_STYLES: Record<
  BannerTone,
  { bg: string; border: string; color: string }
> = {
  info: { bg: '#FDF1EC', border: '#F3C9BC', color: '#7A1F2B' },
  warning: { bg: '#FFF4E5', border: '#FDBA74', color: '#9A4A06' },
  success: { bg: '#EAF7EE', border: '#9AD7AF', color: '#1B6B3A' },
  danger: { bg: '#FDECEC', border: '#F2B1B1', color: '#A32121' },
  neutral: { bg: '#F1EEEA', border: '#D8D1C9', color: '#5B524B' },
};

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h2
    className="text-[13px] font-extrabold uppercase tracking-[0.1em]"
    style={{ color: 'var(--primary)' }}
  >
    {children}
  </h2>
);

const InfoTile = ({
  icon,
  label,
  children,
  testId,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  testId?: string;
}) => (
  <div
    data-testid={testId}
    className="p-4 rounded-2xl border space-y-1.5"
    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
  >
    <span
      className="text-xs font-bold flex items-center gap-1.5"
      style={{ color: 'var(--text-muted)' }}
    >
      <span style={{ color: 'var(--primary)' }}>{icon}</span>
      <span>{label}</span>
    </span>
    {children}
  </div>
);

export const BookingDetailPageView = ({
  booking: bk,
  lang,
  darkMode,
  referenceNow,
  copiedCode,
  isVerifiedOwner,
  onBack,
  onCopyCode,
  onReschedule,
  onCancel,
  onDownloadIcs,
  onRebook,
  onReview,
  onPayHoldBooking,
}: BookingDetailPageViewProps) => {
  const isVi = lang === 'vi';
  const srv = resolveServiceBySlugOrName(bk.serviceSlug || bk.service);
  const codeStr = bk.code || bk.id;
  const policy = getBookingModificationPolicy(bk, referenceNow);
  const tabCat = getBookingTabCategory(bk, referenceNow);
  const overdue = isOverdueBooking(bk, referenceNow);
  const isLockedWithin24h = policy.reason === 'within_24h';
  const isCompleted = bk.status === 'Hoàn thành';
  const canReview = isCompleted && !bk.review && Boolean(onReview);
  const hasManageActions = policy.canReschedule || policy.canCancel;
  const liveDoctors = useLiveDoctorsDirectory();
  const staffInfo = resolveLiveBookingStaffInfo(bk, liveDoctors);
  const isCareStaff = staffInfo.primary.staffRole === 'care_staff';

  const numericBookingId = Number(bk.id);
  const [detailDto, setDetailDto] = useState<BackendBookingDTO | null>(null);

  useEffect(() => {
    if (!isVerifiedOwner || !Number.isInteger(numericBookingId) || numericBookingId <= 0) {
      return;
    }
    let cancelled = false;
    void fetchBookingDetailApi(numericBookingId).then((res) => {
      if (!cancelled && res) setDetailDto(res);
    });
    return () => {
      cancelled = true;
    };
  }, [numericBookingId, isVerifiedOwner]);

  const activeDetailDto =
    isVerifiedOwner && detailDto && Number(detailDto.appointment_id) === numericBookingId
      ? detailDto
      : null;
  const clinicalMedicalRecord = activeDetailDto?.medical_record ?? null;
  const clinicalPrescriptions = activeDetailDto?.prescriptions ?? [];
  const clinicalInvoice = activeDetailDto?.invoice ?? null;

  const createdDateStr = formatIsoDateForDisplay(
    (bk.createdAt || '').slice(0, 10) || bk.date,
    lang
  );
  const checkedInAtRaw = (bk as Booking & { checkedInAt?: string }).checkedInAt;
  const checkedInDateStr = checkedInAtRaw
    ? formatIsoDateForDisplay(checkedInAtRaw.slice(0, 10), lang)
    : bk.status === 'Đã đến' || bk.status === 'Đang làm' || bk.status === 'Hoàn thành'
      ? formatIsoDateForDisplay(bk.date, lang)
      : null;
  const isConfirmedOrFurther =
    bk.status !== 'Mới' &&
    bk.status !== 'Giữ chỗ' &&
    bk.status !== 'Hết hạn giữ chỗ';
  const confirmedDateStr = bk.confirmedAt
    ? formatIsoDateForDisplay(bk.confirmedAt.slice(0, 10), lang)
    : isConfirmedOrFurther
      ? createdDateStr
      : null;
  const completedDateStr = bk.completedAt
    ? formatIsoDateForDisplay(bk.completedAt.slice(0, 10), lang)
    : bk.status === 'Hoàn thành'
      ? formatIsoDateForDisplay(bk.date, lang)
      : null;

  const resolvedDurationMinutes =
    bk.durationMinutes && bk.durationMinutes > 0
      ? bk.durationMinutes
      : srv.durationMinutes;

  // ---- Context banner ----
  let bannerTone: BannerTone = 'info';
  let bannerIcon = <Clock className="w-5 h-5" />;
  let bannerTitle = '';
  let bannerText = '';

  if (bk.status === 'Đã hủy') {
    bannerTone = 'danger';
    bannerIcon = <XCircle className="w-5 h-5" />;
    bannerTitle = isVi ? 'Lịch hẹn đã được hủy' : 'This appointment was cancelled';
    bannerText = bk.cancelReason
      ? `${isVi ? 'Lý do' : 'Reason'}: ${bk.cancelReason}`
      : isVi
      ? 'Bạn có thể đặt lại dịch vụ này bất cứ lúc nào.'
      : 'You can book this service again at any time.';
  } else if (bk.status === 'Hết hạn giữ chỗ') {
    bannerTone = 'neutral';
    bannerIcon = <Clock className="w-5 h-5" />;
    bannerTitle = isVi ? 'Hết thời gian giữ chỗ thanh toán Online' : 'Hold time expired';
    bannerText = isVi
      ? 'Khung giờ đã được mở lại. Bạn có thể đặt lại một lịch hẹn mới bất cứ lúc nào.'
      : 'This slot has been released. You can book a new appointment anytime.';
  } else if (bk.status === 'Không đến') {
    bannerTone = 'neutral';
    bannerIcon = <AlertTriangle className="w-5 h-5" />;
    bannerTitle = isVi ? 'Bé chưa đến buổi hẹn' : 'Appointment was missed';
    bannerText = isVi
      ? 'Bạn có thể đặt lại một lịch hẹn mới phù hợp hơn.'
      : 'You can book a new appointment that suits you better.';
  } else if (isCompleted) {
    bannerTone = 'success';
    bannerIcon = <CheckCircle2 className="w-5 h-5" />;
    bannerTitle = isVi ? 'Buổi hẹn đã hoàn thành' : 'Appointment completed';
    bannerText = bk.review
      ? isVi
        ? 'Cảm ơn bạn đã đánh giá dịch vụ của Animora.'
        : 'Thank you for rating Animora.'
      : isVi
      ? 'Hãy chia sẻ trải nghiệm để chúng tôi phục vụ bé tốt hơn.'
      : 'Share your experience so we can care for your pet even better.';
  } else if (bk.status === 'Đang làm') {
    bannerTone = 'info';
    bannerIcon = <Stethoscope className="w-5 h-5" />;
    bannerTitle = isVi ? 'Bé đang được phục vụ' : 'Service in progress';
    bannerText = isVi
      ? 'Bác sĩ / Nhân viên chăm sóc đang thực hiện dịch vụ cho bé.'
      : 'Your specialist is currently caring for your pet.';
  } else if (bk.status === 'Đã đến') {
    bannerTone = 'success';
    bannerIcon = <CheckCircle2 className="w-5 h-5" />;
    bannerTitle = isVi ? 'Bé đã check-in tại quầy' : 'Checked in at reception';
    bannerText = isVi
      ? 'Lễ tân đã tiếp nhận bé tại quầy. Vui lòng chờ đến lượt phục vụ.'
      : 'Your pet has checked in at the reception counter and is ready for service.';
  } else if (overdue) {
    bannerTone = 'warning';
    bannerIcon = <AlertTriangle className="w-5 h-5" />;
    bannerTitle = isVi
      ? 'Quá giờ hẹn – chờ phòng khám xử lý'
      : 'Past appointment time – awaiting clinic';
    bannerText = isVi
      ? 'Lịch chưa được ghi nhận hoàn thành. Bạn có thể đổi sang thời gian mới hoặc hủy lịch miễn phí.'
      : 'This appointment has not been marked as completed. You can reschedule or cancel it for free.';
  } else {
    const countdown = getUpcomingCountdownText(bk, lang, referenceNow);
    bannerTone = 'info';
    bannerTitle = countdown
      ? countdown
      : isVi
      ? 'Lịch hẹn sắp tới'
      : 'Upcoming appointment';
    bannerText = isVi
      ? 'Vui lòng đưa bé đến đúng giờ. Mang theo mã đặt lịch để check-in nhanh tại quầy.'
      : 'Please arrive on time and bring your booking code for quick check-in.';
  }
  const bannerStyle = BANNER_STYLES[bannerTone];

  // ---- Policy note by context ----
  let policyNote: string;
  if (overdue) {
    policyNote = isVi
      ? 'Lịch hẹn đã qua giờ bắt đầu. Vui lòng liên hệ Lễ tân tại quầy để được hỗ trợ.'
      : 'This appointment time has passed. Please contact reception for assistance.';
  } else if (tabCat === 'upcoming') {
    policyNote = isVi
      ? 'Đổi giờ hoặc hủy miễn phí khi còn ≥ 3 giờ (hoàn 100% nếu trả trước). Dưới 3 giờ: khóa đổi giờ online; hủy trả trước giữ 30% / hoàn 70%, hủy trả sau 0đ nhưng +1 vi phạm.'
      : 'Free reschedule/cancel ≥ 3h in advance (100% refund if prepaid). Under 3h: online reschedule locked; prepaid retains 30%/refunds 70%, postpaid records +1 violation.';
  } else {
    policyNote = isVi
      ? 'Lịch hẹn này không còn thao tác đổi giờ hoặc hủy. Bạn có thể đặt lại dịch vụ bất cứ lúc nào.'
      : 'Reschedule and cancel are no longer available. You can book this service again anytime.';
  }

  // ---- Timeline ----
  const isCheckedInOrBeyond =
    bk.status === 'Đã đến' ||
    bk.status === 'Đang làm' ||
    bk.status === 'Hoàn thành';
  const isTerminalClosed =
    bk.status === 'Đã hủy' ||
    bk.status === 'Không đến' ||
    bk.status === 'Hết hạn giữ chỗ';
  const finalLabelVi =
    bk.status === 'Đã hủy'
      ? 'Đã hủy lịch'
      : bk.status === 'Không đến'
        ? 'Không đến'
        : bk.status === 'Hết hạn giữ chỗ'
          ? 'Hết hạn giữ chỗ'
          : 'Hoàn thành';
  const finalLabelEn =
    bk.status === 'Đã hủy'
      ? 'Cancelled'
      : bk.status === 'Không đến'
        ? 'No-show'
        : bk.status === 'Hết hạn giữ chỗ'
          ? 'Hold expired'
          : 'Completed';

  const steps: Array<{
    key: string;
    label: string;
    subtext: string;
    done: boolean;
    active?: boolean;
  }> = [
    {
      key: 'sent',
      label: isVi ? 'Đã gửi yêu cầu' : 'Submitted',
      subtext: createdDateStr,
      done: true,
    },
    {
      key: 'confirmed',
      label: isVi ? 'Đã xác nhận' : 'Confirmed',
      subtext:
        confirmedDateStr ||
        (bk.status === 'Giữ chỗ'
          ? isVi
            ? 'Chờ thanh toán'
            : 'Awaiting payment'
          : isVi
            ? 'Chờ xác nhận'
            : 'Pending'),
      done: isConfirmedOrFurther && bk.status !== 'Đã hủy' && bk.status !== 'Không đến',
      active: bk.status === 'Đã xác nhận' || bk.status === 'Giữ chỗ',
    },
    ...(isTerminalClosed && !isCheckedInOrBeyond
      ? []
      : [
          {
            key: 'in_clinic',
            label: isVi ? 'Check-in & Phục vụ' : 'Check-in & Care',
            subtext:
              bk.status === 'Đang làm'
                ? isVi
                  ? 'Đang thực hiện'
                  : 'In progress'
                : bk.status === 'Đã đến'
                  ? isVi
                    ? `Đã check-in (${checkedInDateStr})`
                    : `Checked in (${checkedInDateStr})`
                  : checkedInDateStr || (isVi ? 'Chờ đến quầy' : 'Awaiting arrival'),
            done: isCheckedInOrBeyond,
            active: bk.status === 'Đã đến' || bk.status === 'Đang làm',
          },
        ]),
    {
      key: 'completed',
      label: isVi ? finalLabelVi : finalLabelEn,
      subtext:
        (bk.status === 'Đã hủy' && bk.cancelledAt
          ? formatIsoDateForDisplay(bk.cancelledAt.slice(0, 10), lang)
          : completedDateStr) || (isVi ? 'Chờ hoàn tất' : 'Upcoming'),
      done: bk.status === 'Hoàn thành' || isTerminalClosed,
      active: false,
    },
  ];

  const cardStyle: React.CSSProperties = {
    backgroundColor: 'var(--surface)',
    borderColor: 'var(--border)',
    boxShadow: 'var(--shadow)',
  };

  // ---- Primary action in the right column ----
  const rebookButton = (primary: boolean) => (
    <button
      type="button"
      data-testid={`detail-rebook-btn-${codeStr}`}
      onClick={(e) => onRebook(bk, e)}
      className={`${
        primary ? 'btn-primary' : 'btn-secondary'
      } w-full min-h-[48px] px-4 py-2.5 !rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer`}
    >
      <RotateCcw className="w-4 h-4" />
      <span>{isVi ? 'Đặt lại dịch vụ này' : 'Book this service again'}</span>
    </button>
  );

  return (
    <div data-testid="booking-detail-view" className="space-y-6">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-sm font-semibold"
        style={{ color: 'var(--text-muted)' }}
      >
        <button
          type="button"
          data-testid="mobile-detail-back-btn"
          onClick={onBack}
          className="hover:underline cursor-pointer font-bold"
          style={{ color: 'var(--primary)' }}
        >
          {isVi ? 'Lịch hẹn của tôi' : 'My bookings'}
        </button>
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
        <span className="tabular-nums">{codeStr}</span>
      </nav>

      <BookingHoldCountdownBanner
        booking={bk}
        lang={lang}
        onPayNow={onPayHoldBooking}
      />

      <BookingAdjustmentBanner booking={bk} lang={lang} />

      {/* Header */}
      <header
        className="rounded-[26px] border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
        style={cardStyle}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--surface-2)',
              color: 'var(--primary)',
            }}
          >
            <ServiceIcon type={srv.icon} className="w-8 h-8" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="font-heading text-2xl sm:text-[32px] font-extrabold leading-tight"
                style={{ color: 'var(--primary)' }}
              >
                {bk.items && bk.items.length > 1
                  ? bk.items.map((it) => it.serviceName).join(' + ')
                  : srv.name[lang]}
              </h1>
              <BookingStatusPill
                status={bk.status}
                lang={lang}
                darkMode={darkMode}
              />
              {overdue && (
                <span
                  data-testid="detail-overdue-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border"
                  style={{
                    backgroundColor: '#FFF1E6',
                    color: '#B45309',
                    borderColor: '#FDBA74',
                  }}
                >
                  <Clock className="w-3 h-3" />
                  <span>{isVi ? 'Quá giờ hẹn' : 'Overdue'}</span>
                </span>
              )}
            </div>
            <p
              className="text-sm font-semibold flex flex-wrap items-center gap-2"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>
                {isVi ? 'Mã đặt lịch:' : 'Booking code:'}{' '}
                <strong
                  data-testid="detail-booking-code"
                  className="tabular-nums"
                  style={{ color: 'var(--primary)' }}
                >
                  {codeStr}
                </strong>
              </span>
              <button
                type="button"
                onClick={(e) => onCopyCode(codeStr, e)}
                className="px-2.5 py-0.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--primary)',
                }}
              >
                {copiedCode === codeStr ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>{isVi ? 'Đã sao chép' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>{isVi ? 'Sao chép mã' : 'Copy code'}</span>
                  </>
                )}
              </button>
            </p>
          </div>
        </div>

        <div
          className="sm:text-right shrink-0 px-4 py-3 rounded-2xl border"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
        >
          <span
            className="block text-xs font-bold"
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
            className="font-heading text-2xl font-extrabold tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {formatBookingDisplayPrice(bk, srv, lang)}
          </span>
          {((bk.subtotalBeforeVoucher ?? 0) > 0 &&
            ((bk.preferredStaffSurcharge ?? 0) > 0 ||
              (bk.voucherDiscountAmount ?? 0) > 0 ||
              (bk.pa1CompensationDiscount15 ?? 0) > 0 ||
              (bk.differenceAmount ?? 0) !== 0 ||
              (bk.paidAmount ?? 0) > 0)) && (
            <div
              className="mt-1 space-y-0.5 text-[11px] font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              <div>
                {isVi ? 'Giá gốc:' : 'Base:'}{' '}
                {(bk.subtotalBeforeVoucher ?? 0).toLocaleString('vi-VN')}đ
              </div>
              {(bk.preferredStaffSurcharge ?? 0) > 0 && (
                <div>
                  {isVi ? 'Chọn đích danh (+10%):' : 'Preferred (+10%):'} +
                  {(bk.preferredStaffSurcharge ?? 0).toLocaleString('vi-VN')}đ
                </div>
              )}
              {(bk.voucherDiscountAmount ?? 0) > 0 && (
                <div>
                  {isVi ? 'Giảm voucher:' : 'Voucher:'} -
                  {(bk.voucherDiscountAmount ?? 0).toLocaleString('vi-VN')}đ
                </div>
              )}
              {(bk.pa1CompensationDiscount15 ?? 0) > 0 && (
                <div>
                  {isVi ? 'Giảm bù PA1:' : 'PA1 discount:'} -
                  {(bk.pa1CompensationDiscount15 ?? 0).toLocaleString('vi-VN')}đ
                </div>
              )}
              {(bk.differenceAmount ?? 0) !== 0 && (
                <div
                  className={
                    (bk.differenceAmount ?? 0) < 0 ? 'text-sky-600 dark:text-sky-400' : 'text-amber-600 dark:text-amber-400'
                  }
                >
                  {isVi ? 'Điều chỉnh cân nặng:' : 'Weight adjustment:'}{' '}
                  {(bk.differenceAmount ?? 0) > 0 ? '+' : ''}
                  {(bk.differenceAmount ?? 0).toLocaleString('vi-VN')}đ
                </div>
              )}
              {(bk.paidAmount ?? 0) > 0 && (
                <div>
                  {isVi ? 'Đã thanh toán:' : 'Paid:'}{' '}
                  {(bk.paidAmount ?? 0).toLocaleString('vi-VN')}đ
                </div>
              )}
              {(bk.serviceRefundDue ?? 0) > 0 && (
                <div className="font-extrabold text-sky-600 dark:text-sky-400">
                  {isVi ? 'Chờ hoàn tại quầy:' : 'Refund due:'}{' '}
                  {(bk.serviceRefundDue ?? 0).toLocaleString('vi-VN')}đ
                </div>
              )}
              {(bk.refundAmount ?? 0) > 0 && (bk.serviceRefundDue ?? 0) === 0 && (
                <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  {isVi ? 'Đã hoàn:' : 'Refunded:'}{' '}
                  {(bk.refundAmount ?? 0).toLocaleString('vi-VN')}đ
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Context banner */}
      <div
        data-testid="detail-context-banner"
        role="status"
        className="rounded-2xl border px-4 py-3.5 flex items-start gap-3"
        style={{
          backgroundColor: bannerStyle.bg,
          borderColor: bannerStyle.border,
          color: bannerStyle.color,
        }}
      >
        <span className="mt-0.5 shrink-0">{bannerIcon}</span>
        <div className="space-y-0.5">
          <p className="font-extrabold text-sm sm:text-base">{bannerTitle}</p>
          <p className="text-xs sm:text-sm font-semibold opacity-90">
            {bannerText}
          </p>
        </div>
      </div>

      {/* 2 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT */}
        <div className="lg:col-span-8 space-y-6">
          {/* Timeline */}
          <section
            data-testid="detail-status-timeline"
            className="rounded-[26px] border p-5 sm:p-6 space-y-5"
            style={cardStyle}
          >
            <SectionTitle>
              {isVi ? 'Tiến trình lịch hẹn' : 'Appointment timeline'}
            </SectionTitle>
            <ol
              className={`grid grid-cols-1 gap-3 ${
                steps.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
              }`}
            >
              {steps.map((step) => (
                <li
                  key={step.key}
                  className="flex items-center gap-3 p-3.5 rounded-2xl border transition-colors"
                  style={{
                    backgroundColor: step.done ? 'var(--bg)' : 'transparent',
                    borderColor: step.active
                      ? 'var(--coral)'
                      : step.done
                        ? 'var(--primary)'
                        : 'var(--border)',
                  }}
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: step.done
                        ? 'var(--primary)'
                        : 'var(--surface-2)',
                      color: step.done
                        ? 'var(--on-primary)'
                        : 'var(--text-muted)',
                    }}
                  >
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span
                      className="block text-sm font-extrabold"
                      style={{ color: 'var(--text)' }}
                    >
                      {step.label}
                    </span>
                    <span
                      className="block text-xs font-semibold tabular-nums truncate"
                      style={{ color: step.active ? 'var(--primary)' : 'var(--text-muted)' }}
                    >
                      {step.subtext}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Appointment info */}
          <section
            className="rounded-[26px] border p-5 sm:p-6 space-y-4"
            style={cardStyle}
          >
            <SectionTitle>
              {isVi ? 'Thông tin buổi hẹn' : 'Appointment details'}
            </SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoTile
                icon={<Calendar className="w-4 h-4" />}
                label={isVi ? 'Ngày & giờ hẹn' : 'Date & time'}
              >
                <div
                  className="font-bold text-base tabular-nums"
                  style={{ color: 'var(--text)' }}
                >
                  {formatBookingDateWithWeekday(bk.date, bk.timeSlot, lang)}
                </div>
                <div
                  className="text-xs font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {isVi ? 'Thời lượng dự kiến:' : 'Duration:'}{' '}
                  {resolvedDurationMinutes} {isVi ? 'phút' : 'mins'}
                </div>
                {bk.rescheduledFrom && bk.rescheduledFrom.length > 0 && (
                  <div
                    className="text-xs font-bold pt-0.5"
                    style={{ color: 'var(--primary)' }}
                  >
                    {isVi ? 'Đã dời lịch từ:' : 'Rescheduled from:'}{' '}
                    {formatIsoDateForDisplay(
                      bk.rescheduledFrom[bk.rescheduledFrom.length - 1]
                        .fromDate,
                      lang
                    )}{' '}
                    ·{' '}
                    {bk.rescheduledFrom[bk.rescheduledFrom.length - 1]
                      .fromTimeSlot || '09:00'}
                  </div>
                )}
              </InfoTile>

              <InfoTile
                icon={<Stethoscope className="w-4 h-4" />}
                label={
                  isCareStaff
                    ? isVi
                      ? 'Nhân viên chăm sóc'
                      : 'Care staff'
                    : isVi
                    ? 'Bác sĩ thú y'
                    : 'Veterinarian'
                }
              >
                <div className="flex items-center gap-2.5">
                  {staffInfo.primary.avatar && (
                    <img
                      src={staffInfo.primary.avatar}
                      alt={staffInfo.primary.staffName}
                      className="w-10 h-10 rounded-full object-cover border shrink-0"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="font-bold text-base"
                        style={{ color: 'var(--text)' }}
                      >
                        {bk.doctorName || staffInfo.primary.staffName}
                      </span>
                      <StaffRoleBadge
                        role={staffInfo.primary.staffRole}
                        lang={lang}
                        compact
                      />
                    </div>
                    <div
                      className="text-xs font-semibold mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {bk.isPreferredStaff
                        ? isVi
                          ? 'Chọn đích danh (+10% phụ phí)'
                          : 'Preferred staff (+10% fee)'
                        : isVi
                          ? 'Hệ thống tự phân công (0đ phụ phí)'
                          : 'Auto-assigned (0đ fee)'}
                    </div>
                  </div>
                </div>
              </InfoTile>
            </div>
          </section>

          {/* Pet & owner */}
          <section
            className="rounded-[26px] border p-5 sm:p-6 space-y-4"
            style={cardStyle}
          >
            <SectionTitle>
              {isVi ? 'Thú cưng & chủ nuôi' : 'Pet & owner'}
            </SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoTile
                icon={<PawPrint className="w-4 h-4" />}
                label={isVi ? 'Thông tin của bé' : 'Pet details'}
              >
                <div
                  className="font-bold text-base"
                  style={{ color: 'var(--text)' }}
                >
                  {bk.petName
                    ? `${isVi ? 'Bé ' : ''}${bk.petName}`
                    : getPetTypeLabel(bk.petType, lang)}{' '}
                  · {getPetTypeLabel(bk.petType, lang)}
                  {bk.weightRange && !bk.declaredWeightKg
                    ? ` (${getWeightRangeLabel(bk.weightRange, lang)})`
                    : ''}
                </div>
                {(bk.declaredWeightKg != null || bk.actualWeightKg != null || bk.petBreed) && (
                  <div
                    className="text-xs font-semibold flex flex-wrap items-center gap-x-2 gap-y-0.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {bk.petBreed && <span>{bk.petBreed}</span>}
                    {bk.declaredWeightKg != null && (
                      <span>
                        {isVi ? 'Khai báo:' : 'Declared:'} {bk.declaredWeightKg} kg
                      </span>
                    )}
                    {bk.actualWeightKg != null && bk.actualWeightKg !== bk.declaredWeightKg && (
                      <span className="font-bold" style={{ color: 'var(--primary)' }}>
                        → {isVi ? 'Thực tế:' : 'Actual:'} {bk.actualWeightKg} kg
                      </span>
                    )}
                  </div>
                )}
              </InfoTile>

              <InfoTile
                icon={<User className="w-4 h-4" />}
                label={isVi ? 'Thông tin liên hệ' : 'Contact details'}
              >
                <div
                  data-testid="detail-owner-phone"
                  className="font-bold text-base tabular-nums"
                  style={{ color: 'var(--text)' }}
                >
                  {bk.fullName} ·{' '}
                  {isVerifiedOwner
                    ? formatBookingPhoneOnBlur(bk.phone)
                    : maskBookingPhone(bk.phone)}
                </div>
                {bk.email && (
                  <div
                    data-testid="detail-owner-email"
                    className="text-xs font-semibold"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {isVerifiedOwner ? bk.email : maskBookingEmail(bk.email)}
                  </div>
                )}
              </InfoTile>
            </div>

            {bk.note && (
              <div
                className="p-4 rounded-2xl border space-y-1"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <span
                  className="block text-xs font-bold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {isVi ? 'Ghi chú của bạn' : 'Your note'}
                </span>
                <p
                  className="text-sm font-semibold"
                  style={{ color: 'var(--text)' }}
                >
                  {bk.note}
                </p>
              </div>
            )}

            {/* Kết quả khám & Đơn thuốc của Bác sĩ (Đồng bộ trực tiếp SQL Server) */}
            {(clinicalMedicalRecord || clinicalPrescriptions.length > 0 || clinicalInvoice) && (
              <div
                data-testid="detail-clinical-summary"
                className="p-4 sm:p-5 rounded-2xl border space-y-4"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-2 text-sm font-extrabold"
                    style={{ color: 'var(--primary)' }}
                  >
                    <Stethoscope className="w-4 h-4" />
                    <span>
                      {isVi
                        ? 'Kết quả khám & Đơn thuốc từ Bác sĩ'
                        : 'Clinical Exam & Doctor Prescriptions'}
                    </span>
                  </div>
                  {clinicalMedicalRecord?.record_code && (
                    <span
                      className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--surface-2)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {clinicalMedicalRecord.record_code}
                    </span>
                  )}
                </div>

                {clinicalMedicalRecord && (
                  <div
                    className="p-3.5 rounded-xl border space-y-2 text-xs"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-sm" style={{ color: 'var(--text)' }}>
                        {isVi ? 'Chẩn đoán: ' : 'Diagnosis: '}
                        {clinicalMedicalRecord.assessment_diagnosis}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          String(clinicalMedicalRecord.severity_level).toUpperCase() === 'SEVERE'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        }`}
                      >
                        {String(clinicalMedicalRecord.severity_level).toUpperCase() === 'SEVERE'
                          ? isVi
                            ? 'Bệnh nặng — Cần tái khám'
                            : 'Severe'
                          : isVi
                            ? 'Nhẹ / Theo dõi'
                            : 'Mild'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ color: 'var(--text-muted)' }}>
                      {clinicalMedicalRecord.doctor_name && (
                        <span>
                          {isVi ? 'Bác sĩ: ' : 'Doctor: '}
                          <strong style={{ color: 'var(--text)' }}>
                            {clinicalMedicalRecord.doctor_name}
                          </strong>
                        </span>
                      )}
                      {clinicalMedicalRecord.actual_weight_kg != null && (
                        <span>
                          {isVi ? 'Cân khám: ' : 'Weight: '}
                          <strong style={{ color: 'var(--text)' }}>
                            {clinicalMedicalRecord.actual_weight_kg} kg
                          </strong>
                        </span>
                      )}
                      {clinicalMedicalRecord.temperature_c != null && (
                        <span>
                          {isVi ? 'Thân nhiệt: ' : 'Temp: '}
                          <strong style={{ color: 'var(--text)' }}>
                            {clinicalMedicalRecord.temperature_c}°C
                          </strong>
                        </span>
                      )}
                      {clinicalMedicalRecord.follow_up_date && (
                        <span className="font-bold" style={{ color: 'var(--primary)' }}>
                          {isVi ? 'Hẹn tái khám: ' : 'Follow-up: '}
                          {formatIsoDateForDisplay(
                            String(clinicalMedicalRecord.follow_up_date).slice(0, 10),
                            lang
                          )}
                        </span>
                      )}
                    </div>

                    {clinicalMedicalRecord.subjective_symptoms && (
                      <p style={{ color: 'var(--text-muted)' }}>
                        <strong style={{ color: 'var(--text)' }}>
                          {isVi ? 'Triệu chứng: ' : 'Symptoms: '}
                        </strong>
                        {clinicalMedicalRecord.subjective_symptoms}
                      </p>
                    )}

                    {(clinicalMedicalRecord.doctor_advice || clinicalMedicalRecord.plan_treatment) && (
                      <p
                        className="p-2.5 rounded-lg"
                        style={{
                          backgroundColor: 'var(--surface-2)',
                          color: 'var(--text)',
                        }}
                      >
                        <strong>{isVi ? 'Lời dặn bác sĩ: ' : 'Doctor advice: '}</strong>
                        {clinicalMedicalRecord.doctor_advice || clinicalMedicalRecord.plan_treatment}
                      </p>
                    )}
                  </div>
                )}

                {clinicalPrescriptions.length > 0 && (
                  <div className="space-y-2.5">
                    {clinicalPrescriptions.map((rx) => {
                      const isRxPaid =
                        String(rx.counter_payment_status || '').toUpperCase() === 'PAID_AT_COUNTER';
                      return (
                        <div
                          key={rx.prescription_id}
                          className="p-3.5 rounded-xl border space-y-2.5 text-xs"
                          style={{
                            backgroundColor: 'var(--surface)',
                            borderColor: 'var(--border)',
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Pill className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                              <span
                                className="font-mono font-extrabold text-xs"
                                style={{ color: 'var(--primary)' }}
                              >
                                {rx.prescription_code}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isRxPaid
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                }`}
                              >
                                {isRxPaid
                                  ? isVi
                                    ? 'Tiền thuốc: Đã thanh toán tại quầy'
                                    : 'Medicine: Paid at counter'
                                  : isVi
                                    ? 'Tiền thuốc: Chờ thanh toán tại quầy'
                                    : 'Medicine: Pending payment at counter'}
                              </span>
                            </div>
                            <span
                              className="font-mono font-extrabold text-sm"
                              style={{ color: 'var(--primary)' }}
                            >
                              {Number(rx.total_amount || 0).toLocaleString('vi-VN')}đ
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {(rx.items || []).map((item) => (
                              <div
                                key={item.prescription_item_id}
                                className="p-2.5 rounded-xl border flex items-start justify-between gap-2"
                                style={{
                                  backgroundColor: 'var(--surface-2)',
                                  borderColor: 'var(--border)',
                                }}
                              >
                                <div>
                                  <div className="font-bold" style={{ color: 'var(--text)' }}>
                                    {item.product_name}{' '}
                                    <span
                                      className="font-extrabold"
                                      style={{ color: 'var(--primary)' }}
                                    >
                                      × {item.quantity} {item.unit || (isVi ? 'đơn vị' : 'unit')}
                                    </span>
                                  </div>
                                  <div style={{ color: 'var(--text-muted)' }}>
                                    {isVi ? 'Liều dùng: ' : 'Dosage: '}
                                    <strong>{item.dosage}</strong>
                                    {item.duration_days
                                      ? ` • ${item.duration_days} ${isVi ? 'ngày' : 'days'}`
                                      : ''}
                                  </div>
                                  {item.instructions && (
                                    <div
                                      className="text-[11px] font-medium mt-0.5"
                                      style={{ color: 'var(--primary)' }}
                                    >
                                      {item.instructions}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className="font-mono font-bold shrink-0"
                                  style={{ color: 'var(--text)' }}
                                >
                                  {Number(item.line_total || 0).toLocaleString('vi-VN')}đ
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {clinicalInvoice && (
                  <div
                    className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--text)' }}>
                      <Receipt className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                      <span>
                        {isVi ? 'Hóa đơn quầy' : 'Clinic Invoice'} {clinicalInvoice.invoice_code}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono">
                      <span style={{ color: 'var(--text-muted)' }}>
                        {isVi ? 'Dịch vụ' : 'Service'}:{' '}
                        <strong>{clinicalInvoice.service_total.toLocaleString('vi-VN')}đ</strong>
                      </span>
                      {clinicalInvoice.prescription_total > 0 && (
                        <span style={{ color: 'var(--text-muted)' }}>
                          {isVi ? 'Thuốc' : 'Medicine'}:{' '}
                          <strong>
                            {clinicalInvoice.prescription_total.toLocaleString('vi-VN')}đ
                          </strong>
                        </span>
                      )}
                      <span className="font-extrabold" style={{ color: 'var(--primary)' }}>
                        {isVi ? 'Tổng' : 'Total'}:{' '}
                        {clinicalInvoice.grand_total.toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {bk.review && (
              <div
                data-testid="detail-review-summary"
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 text-sm font-extrabold"
                    style={{ color: 'var(--primary)' }}
                  >
                    <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                    <span>
                      {isVi ? 'Đánh giá của bạn' : 'Your review'}
                    </span>
                  </div>
                  <StaffRoleBadge
                    role={bk.review.staffRole || staffInfo.primary.staffRole}
                    lang={lang}
                    compact
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div
                    className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <span
                      className="text-xs font-bold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {isCareStaff
                        ? isVi
                          ? 'NV chăm sóc'
                          : 'Care Staff'
                        : isVi
                        ? 'Bác sĩ thú y'
                        : 'Veterinarian'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StarRatingDisplay value={bk.review.rating} size="xs" />
                      <span
                        className="text-xs font-extrabold tabular-nums"
                        style={{ color: 'var(--primary)' }}
                      >
                        {bk.review.rating}/5
                      </span>
                    </div>
                  </div>
                  <div
                    className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--surface)',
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
                      <StarRatingDisplay
                        value={bk.review.serviceRating ?? bk.review.rating}
                        size="xs"
                      />
                      <span
                        className="text-xs font-extrabold tabular-nums"
                        style={{ color: 'var(--primary)' }}
                      >
                        {bk.review.serviceRating ?? bk.review.rating}/5
                      </span>
                    </div>
                  </div>
                </div>

                {((bk.review.tags && bk.review.tags.length > 0) ||
                  (bk.review.serviceTags &&
                    bk.review.serviceTags.length > 0)) && (
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      ...(bk.review.tags || []),
                      ...(bk.review.serviceTags || []),
                    ].map((tag) => (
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
                    ))}
                  </div>
                )}

                <p
                  className="text-sm italic leading-relaxed"
                  style={{ color: 'var(--text-muted)' }}
                >
                  &ldquo;{bk.review.comment}&rdquo;
                </p>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT (sticky) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-5">
          <section
            data-testid="detail-actions-card"
            className="rounded-[26px] border p-5 sm:p-6 space-y-4"
            style={cardStyle}
          >
            <SectionTitle>
              {isVi ? 'Thao tác' : 'Actions'}
            </SectionTitle>

            {/* Primary */}
            {bk.paymentTiming === 'prepaid' &&
              (bk.serviceRefundDue ?? 0) > 0 &&
              bk.status !== 'Đã hủy' &&
              bk.status !== 'Không đến' && (
                <div
                  className="p-3.5 rounded-2xl border space-y-1.5 text-xs"
                  style={{
                    backgroundColor: '#EFF6FF',
                    borderColor: '#93C5FD',
                    color: '#1E40AF',
                  }}
                >
                  <div className="font-extrabold flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span>
                      {isVi
                        ? `Chờ hoàn chênh lệch ${(bk.serviceRefundDue ?? 0).toLocaleString('vi-VN')}đ`
                        : `Refund due: ${(bk.serviceRefundDue ?? 0).toLocaleString('vi-VN')}đ`}
                    </span>
                  </div>
                  <p className="font-semibold leading-relaxed opacity-90">
                    {isVi
                      ? `Bạn đã trả trước ${(bk.paidAmount ?? 0).toLocaleString('vi-VN')}đ. Sau cân thực tế tại quầy, tổng chi phí giảm còn ${(bk.adjustedPrice ?? bk.estimatedPrice ?? 0).toLocaleString('vi-VN')}đ — vui lòng nhận lại ${(bk.serviceRefundDue ?? 0).toLocaleString('vi-VN')}đ tại quầy Lễ tân.`
                      : `Paid ${(bk.paidAmount ?? 0).toLocaleString('vi-VN')}đ upfront. Adjusted total is ${(bk.adjustedPrice ?? bk.estimatedPrice ?? 0).toLocaleString('vi-VN')}đ — please collect your ${(bk.serviceRefundDue ?? 0).toLocaleString('vi-VN')}đ refund at reception.`}
                  </p>
                </div>
              )}

            {bk.paymentTiming === 'prepaid' &&
              (bk.paidAmount ?? 0) > 0 &&
              (bk.serviceBalanceDue ?? 0) > 0 &&
              bk.status !== 'Đã hủy' &&
              bk.status !== 'Không đến' &&
              onPayHoldBooking && (
                <div
                  className="p-3.5 rounded-2xl border space-y-2.5 text-xs"
                  style={{
                    backgroundColor: '#FFF7ED',
                    borderColor: '#FDBA74',
                    color: '#9A3412',
                  }}
                >
                  <div className="font-extrabold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {isVi
                        ? `Cần thanh toán bổ sung ${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ`
                        : `Additional payment required: ${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ`}
                    </span>
                  </div>
                  <p className="font-semibold leading-relaxed opacity-90">
                    {isVi
                      ? `Đã trả trước ${(bk.paidAmount ?? 0).toLocaleString('vi-VN')}đ. Sau cân thực tế tại quầy, vui lòng thanh toán bù phần chênh lệch trước khi ca hoàn thành.`
                      : `Paid ${(bk.paidAmount ?? 0).toLocaleString('vi-VN')}đ upfront. Please pay the weight-adjustment balance before completion.`}
                  </p>
                  <button
                    type="button"
                    data-testid={`detail-pay-balance-btn-${codeStr}`}
                    onClick={() => onPayHoldBooking(bk)}
                    className="btn-primary w-full min-h-[44px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {isVi
                        ? `Thanh toán bù (${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ)`
                        : `Pay balance (${(bk.serviceBalanceDue ?? 0).toLocaleString('vi-VN')}đ)`}
                    </span>
                  </button>
                </div>
              )}

            {canReview && onReview ? (
              <button
                type="button"
                data-testid={`detail-review-btn-${codeStr}`}
                onClick={(e) => onReview(bk, e.currentTarget)}
                className="btn-primary w-full min-h-[48px] px-4 py-2.5 !rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Star className="w-4 h-4" />
                <span>
                  {isCareStaff
                    ? isVi
                      ? 'Đánh giá NV chăm sóc & dịch vụ'
                      : 'Rate care staff & service'
                    : isVi
                    ? 'Đánh giá bác sĩ & dịch vụ'
                    : 'Rate doctor & service'}
                </span>
              </button>
            ) : policy.canReschedule ? (
              <button
                type="button"
                data-testid={`detail-reschedule-btn-${codeStr}`}
                onClick={(e) => onReschedule(bk, e.currentTarget)}
                className="btn-primary w-full min-h-[48px] px-4 py-2.5 !rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{isVi ? 'Đổi ngày / giờ hẹn' : 'Reschedule'}</span>
              </button>
            ) : isLockedWithin24h ? (
              <a
                href={CONTACT_INFO.phoneHref}
                data-testid={`detail-hotline-btn-${codeStr}`}
                className="btn-primary w-full min-h-[48px] px-4 py-2.5 !rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Phone className="w-4 h-4" />
                <span>
                  {isVi
                    ? `Gọi hotline ${CONTACT_INFO.phoneDisplay}`
                    : `Call ${CONTACT_INFO.phoneDisplay}`}
                </span>
              </a>
            ) : (
              rebookButton(true)
            )}

            {/* Secondary */}
            <div className="grid grid-cols-1 gap-2.5">
              {policy.canCancel && (
                <button
                  type="button"
                  data-testid={`detail-cancel-btn-${codeStr}`}
                  onClick={(e) => onCancel(bk, e.currentTarget)}
                  className="min-h-[46px] px-4 py-2.5 rounded-2xl text-sm font-extrabold border inline-flex items-center justify-center gap-2 transition-colors hover:bg-red-500/10 cursor-pointer"
                  style={{
                    borderColor: 'rgba(220, 38, 38, 0.35)',
                    color: darkMode ? '#FDA29B' : '#B42318',
                    backgroundColor: 'var(--bg)',
                  }}
                >
                  <XCircle className="w-4 h-4" />
                  <span>
                    {isVi ? 'Hủy lịch hẹn' : 'Cancel booking'}
                  </span>
                </button>
              )}

              {hasManageActions && tabCat === 'upcoming' && (
                <button
                  type="button"
                  data-testid={`detail-ics-btn-${codeStr}`}
                  onClick={(e) => onDownloadIcs(bk, e)}
                  className="btn-secondary min-h-[46px] px-4 py-2 !rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isVi ? 'Thêm vào lịch (.ics)' : 'Add to calendar'}</span>
                </button>
              )}

              {(canReview || policy.canReschedule || isLockedWithin24h) &&
                rebookButton(false)}
            </div>
          </section>

          {/* Policy */}
          <section
            data-testid="detail-cancellation-policy"
            className="rounded-[22px] border p-4 space-y-1.5 text-xs"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-muted)',
            }}
          >
            <div
              className="font-extrabold flex items-center gap-1.5 text-sm"
              style={{ color: 'var(--primary)' }}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {isVi ? 'Chính sách đổi & hủy lịch' : 'Reschedule & cancel policy'}
              </span>
            </div>
            <p className="leading-relaxed font-semibold">{policyNote}</p>
          </section>

          {/* Support */}
          <section
            className="rounded-[22px] border p-4 space-y-2"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
            }}
          >
            <span
              className="block text-[13px] font-extrabold uppercase tracking-[0.1em]"
              style={{ color: 'var(--primary)' }}
            >
              {isVi ? 'Cần hỗ trợ trực tiếp?' : 'Need direct assistance?'}
            </span>
            <div className="flex flex-col gap-2 text-sm font-bold">
              <a
                href={CONTACT_INFO.phoneHref}
                className="inline-flex items-center gap-2 hover:underline"
                style={{ color: 'var(--primary)' }}
              >
                <Phone
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--coral)' }}
                />
                <span>
                  {isVi
                    ? `Gọi ${CONTACT_INFO.phoneDisplay}`
                    : `Call ${CONTACT_INFO.phoneDisplay}`}
                </span>
              </a>
              <a
                href={CONTACT_INFO.mailtoHref}
                className="inline-flex items-center gap-2 hover:underline break-all"
                style={{ color: 'var(--primary)' }}
              >
                <Mail
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--coral)' }}
                />
                <span>{CONTACT_INFO.email}</span>
              </a>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
