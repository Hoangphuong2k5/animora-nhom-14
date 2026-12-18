'use client';

import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Star,
} from 'lucide-react';
import type { Language } from '@/types';
import type { BookingTabCategory } from '@/utils/bookingHistoryUtils';
import type { CustomerViolationAssessment } from '@/data/receptionist/types';

interface BookingOverviewStripProps {
  lang: Language;
  activeTab: BookingTabCategory;
  upcomingCount: number;
  pendingReviewCount: number;
  completedCount: number;
  violationAssessment: CustomerViolationAssessment;
  onSelectTab: (tab: BookingTabCategory) => void;
}

/**
 * Dải tổng quan 4 ô tương tác ở đầu trang Lịch hẹn của tôi:
 * bấm trực tiếp vào Sắp tới / Chờ đánh giá / Đã hoàn thành để chuyển tab nhanh.
 */
export const BookingOverviewStrip = ({
  lang,
  activeTab,
  upcomingCount,
  pendingReviewCount,
  completedCount,
  violationAssessment,
  onSelectTab,
}: BookingOverviewStripProps) => {
  const isVi = lang === 'vi';
  const vCount = violationAssessment.violationCount;
  const isLocked = violationAssessment.isPostpaidLocked;

  return (
    <div
      data-testid="booking-overview-strip"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3"
    >
      {/* 1. Sắp tới */}
      <button
        type="button"
        onClick={() => onSelectTab('upcoming')}
        className="text-left rounded-2xl border p-4 flex items-center gap-3.5 transition-all hover:border-[var(--primary)] cursor-pointer"
        style={{
          backgroundColor:
            activeTab === 'upcoming' ? 'var(--surface-2)' : 'var(--surface)',
          borderColor:
            activeTab === 'upcoming' ? 'var(--primary)' : 'var(--border)',
        }}
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--on-primary)',
          }}
        >
          <CalendarClock className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <span
            className="block text-[11px] font-bold uppercase tracking-wider truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi ? 'Sắp tới' : 'Upcoming'}
          </span>
          <span
            className="font-heading text-2xl font-extrabold leading-tight tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {upcomingCount}
          </span>
        </div>
      </button>

      {/* 2. Chờ đánh giá */}
      <button
        type="button"
        onClick={() => onSelectTab('reviews')}
        className="text-left rounded-2xl border p-4 flex items-center gap-3.5 transition-all hover:border-[var(--primary)] cursor-pointer"
        style={{
          backgroundColor:
            activeTab === 'reviews'
              ? 'var(--surface-2)'
              : pendingReviewCount > 0
              ? 'rgba(232, 163, 61, 0.08)'
              : 'var(--surface)',
          borderColor:
            activeTab === 'reviews'
              ? 'var(--primary)'
              : pendingReviewCount > 0
              ? 'rgba(232, 163, 61, 0.45)'
              : 'var(--border)',
        }}
      >
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            pendingReviewCount > 0 ? 'text-amber-700 dark:text-amber-300' : ''
          }`}
          style={{
            backgroundColor:
              pendingReviewCount > 0
                ? 'rgba(232, 163, 61, 0.2)'
                : 'var(--surface-2)',
            color: pendingReviewCount > 0 ? undefined : 'var(--primary)',
          }}
        >
          <Star
            className={`w-5 h-5 ${
              pendingReviewCount > 0 ? 'fill-amber-400 text-amber-500' : ''
            }`}
          />
        </div>
        <div className="min-w-0">
          <span
            className="block text-[11px] font-bold uppercase tracking-wider truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi ? 'Chờ đánh giá' : 'To review'}
          </span>
          <span
            className="font-heading text-2xl font-extrabold leading-tight tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {pendingReviewCount}
          </span>
        </div>
      </button>

      {/* 3. Đã hoàn thành */}
      <button
        type="button"
        onClick={() => onSelectTab('past')}
        className="text-left rounded-2xl border p-4 flex items-center gap-3.5 transition-all hover:border-[var(--primary)] cursor-pointer"
        style={{
          backgroundColor:
            activeTab === 'past' ? 'var(--surface-2)' : 'var(--surface)',
          borderColor:
            activeTab === 'past' ? 'var(--primary)' : 'var(--border)',
        }}
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-emerald-700 dark:text-emerald-300"
          style={{
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
          }}
        >
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <span
            className="block text-[11px] font-bold uppercase tracking-wider truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi ? 'Hoàn thành' : 'Completed'}
          </span>
          <span
            className="font-heading text-2xl font-extrabold leading-tight tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {completedCount}
          </span>
        </div>
      </button>

      {/* 4. Uy tín 90 ngày */}
      <div
        className="rounded-2xl border p-4 flex items-center gap-3.5"
        style={{
          backgroundColor: isLocked
            ? 'rgba(225, 29, 72, 0.06)'
            : vCount > 0
            ? 'rgba(217, 119, 6, 0.06)'
            : 'var(--surface)',
          borderColor: isLocked
            ? 'rgba(225, 29, 72, 0.35)'
            : vCount > 0
            ? 'rgba(217, 119, 6, 0.35)'
            : 'var(--border)',
        }}
      >
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isLocked
              ? 'text-rose-700 dark:text-rose-300'
              : vCount > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-emerald-700 dark:text-emerald-300'
          }`}
          style={{
            backgroundColor: isLocked
              ? 'rgba(225, 29, 72, 0.14)'
              : vCount > 0
              ? 'rgba(217, 119, 6, 0.16)'
              : 'rgba(16, 185, 129, 0.14)',
          }}
        >
          {isLocked ? (
            <Lock className="w-5 h-5" />
          ) : vCount > 0 ? (
            <AlertTriangle className="w-5 h-5" />
          ) : (
            <ShieldCheck className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0">
          <span
            className="block text-[11px] font-bold uppercase tracking-wider truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi ? 'Uy tín 90 ngày' : '90d Standing'}
          </span>
          <span
            className={`font-heading text-base sm:text-lg font-extrabold leading-tight block truncate tabular-nums ${
              isLocked ? 'text-rose-700 dark:text-rose-300' : ''
            }`}
            style={{
              color: isLocked ? undefined : 'var(--primary)',
            }}
          >
            {isLocked
              ? isVi
                ? 'Khóa trả sau'
                : 'Postpaid locked'
              : isVi
              ? `${vCount}/2 vi phạm`
              : `${vCount}/2 violations`}
          </span>
        </div>
      </div>
    </div>
  );
};

