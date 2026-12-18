'use client';

import React from 'react';
import { ChevronRight, Star } from 'lucide-react';
import type { Booking, Language } from '@/types';
import {
  resolveLiveBookingStaffInfo,
  useLiveDoctorsDirectory,
} from '@/sync/liveBookingStaff';

interface PendingReviewBannerProps {
  pendingBookings: Booking[];
  lang: Language;
  onOpenReviewsTab: () => void;
  onReviewSingle?: (bk: Booking, triggerEl?: HTMLElement | null) => void;
}

export const PendingReviewBanner = ({
  pendingBookings,
  lang,
  onOpenReviewsTab,
  onReviewSingle,
}: PendingReviewBannerProps) => {
  const liveDoctors = useLiveDoctorsDirectory();
  if (pendingBookings.length === 0) return null;
  const isVi = lang === 'vi';
  const latest = pendingBookings[0];
  const staffInfo = resolveLiveBookingStaffInfo(latest, liveDoctors);

  return (
    <div
      data-testid="pending-review-banner"
      className="rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: 'rgba(232, 163, 61, 0.08)',
        borderColor: 'rgba(232, 163, 61, 0.45)',
      }}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'rgba(232, 163, 61, 0.2)',
            color: '#B45309',
          }}
        >
          <Star className="w-4.5 h-4.5 fill-amber-400 text-amber-500" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-extrabold leading-snug" style={{ color: 'var(--primary)' }}>
            {isVi
              ? `${pendingBookings.length} buổi hẹn chờ đánh giá`
              : `${pendingBookings.length} ${pendingBookings.length === 1 ? 'visit' : 'visits'} to rate`}
          </p>
          <p className="text-xs font-medium leading-snug" style={{ color: 'var(--text-muted)' }}>
            {isVi
              ? `Gần nhất: ${latest.service} cùng ${staffInfo.primary.staffName}`
              : `Latest: ${latest.service} with ${staffInfo.primary.staffName}`}
          </p>
        </div>
      </div>

      <button
        type="button"
        data-testid="pending-review-banner-cta"
        onClick={(e) => {
          if (pendingBookings.length === 1 && onReviewSingle) {
            onReviewSingle(latest, e.currentTarget);
          } else {
            onOpenReviewsTab();
          }
        }}
        className="btn-primary w-full min-h-[40px] px-4 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Star className="w-3.5 h-3.5" />
        <span>
          {pendingBookings.length === 1
            ? isVi
              ? 'Đánh giá ngay'
              : 'Rate now'
            : isVi
            ? 'Mở mục Đánh giá'
            : 'Open Reviews'}
        </span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

