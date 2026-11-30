'use client';

import React from 'react';
import { Phone, ShieldCheck } from 'lucide-react';
import type { Booking, Language } from '@/types';
import type { BookingTabCategory } from '@/utils/bookingHistoryUtils';
import type { CustomerViolationAssessment } from '@/data/receptionist/types';
import { CONTACT_INFO } from '@/constants/contact.constant';
import { CustomerViolationStatusCard } from '../shared/CustomerViolationStatusCard';
import { UpcomingReminderBanner } from './UpcomingReminderBanner';
import { PendingReviewBanner } from './PendingReviewBanner';

interface BookingSupportSidebarProps {
  lang: Language;
  activeTab: BookingTabCategory;
  userBookings: Booking[];
  pendingReviewBookings: Booking[];
  referenceNow: Date;
  violationAssessment: CustomerViolationAssessment;
  onOpenDetail: (bk: Booking, triggerEl?: HTMLElement | null) => void;
  onOpenReviewsTab: () => void;
  onReviewSingle: (bk: Booking, triggerEl?: HTMLElement | null) => void;
}

/**
 * Cột phải sticky (4/12) trên trang Lịch hẹn của tôi:
 * gom gọn Nhắc lịch 24h, Mời đánh giá, Uy tín đặt lịch và Chính sách đổi/hủy nhanh.
 */
export const BookingSupportSidebar = ({
  lang,
  activeTab,
  userBookings,
  pendingReviewBookings,
  referenceNow,
  violationAssessment,
  onOpenDetail,
  onOpenReviewsTab,
  onReviewSingle,
}: BookingSupportSidebarProps) => {
  const isVi = lang === 'vi';

  return (
    <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-4">
      <UpcomingReminderBanner
        bookings={userBookings}
        lang={lang}
        referenceNow={referenceNow}
        onOpenDetail={onOpenDetail}
      />

      {activeTab !== 'reviews' && (
        <PendingReviewBanner
          pendingBookings={pendingReviewBookings}
          lang={lang}
          onOpenReviewsTab={onOpenReviewsTab}
          onReviewSingle={onReviewSingle}
        />
      )}

      <CustomerViolationStatusCard
        lang={lang}
        assessment={violationAssessment}
      />

      {/* Quick Policy & Support Card */}
      <section
        className="rounded-2xl border p-5 space-y-3"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider"
          style={{ color: 'var(--primary)' }}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {isVi ? 'Chính sách đổi & hủy nhanh' : 'Quick reschedule & cancel policy'}
          </span>
        </div>

        <ul
          className="space-y-2 text-xs leading-relaxed font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          <li className="flex items-start gap-2">
            <span
              className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
              style={{ backgroundColor: 'var(--coral)' }}
            />
            <span>
              {isVi
                ? 'Đổi giờ hoặc hủy miễn phí khi còn ≥ 3 giờ (hoàn 100% đơn trả trước).'
                : 'Free reschedule or cancellation ≥ 3h in advance (100% refund if prepaid).'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span
              className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
              style={{ backgroundColor: 'var(--coral)' }}
            />
            <span>
              {isVi
                ? 'Dưới 3 giờ: khóa đổi online; hủy trả trước giữ 30%, hủy trả sau +1 vi phạm.'
                : 'Under 3h: online reschedule locked; prepaid retains 30%, postpaid records +1 violation.'}
            </span>
          </li>
        </ul>

        <a
          href={CONTACT_INFO.phoneHref}
          className="btn-secondary w-full min-h-[42px] px-4 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>
            {isVi
              ? `Hỗ trợ nhanh: ${CONTACT_INFO.phoneDisplay}`
              : `Hotline: ${CONTACT_INFO.phoneDisplay}`}
          </span>
        </a>
      </section>
    </aside>
  );
};

