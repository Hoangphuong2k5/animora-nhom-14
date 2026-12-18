import React from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { BookingStatus, Language } from '@/types';

interface BookingStatusPillProps {
  status?: BookingStatus;
  lang: Language;
  darkMode?: boolean;
}

export const BookingStatusPill = ({
  status = 'Mới',
  lang,
  darkMode = false,
}: BookingStatusPillProps) => {
  const isVi = lang === 'vi';

  switch (status) {
    case 'Giữ chỗ':
      return (
        <span
          data-testid="booking-status-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/35"
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Giữ chỗ (10p)' : 'On Hold (10m)'}</span>
        </span>
      );
    case 'Hết hạn giữ chỗ':
      return (
        <span
          data-testid="booking-status-pill"
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border ${
            darkMode
              ? 'bg-gray-700 text-gray-200 border-gray-600'
              : 'bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600'
          }`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Hết hạn giữ chỗ' : 'Hold Expired'}</span>
        </span>
      );
    case 'Đã đến':
      return (
        <span
          data-testid="booking-status-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/35"
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Đã đến' : 'Checked in'}</span>
        </span>
      );
    case 'Đang làm':
      return (
        <span
          data-testid="booking-status-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border bg-violet-50 text-violet-800 border-violet-300 dark:bg-violet-500/15 dark:text-violet-200 dark:border-violet-400/35"
        >
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Đang làm' : 'In progress'}</span>
        </span>
      );
    case 'Cần điều phối':
      return (
        <span
          data-testid="booking-status-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/40"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Cần điều phối' : 'Reassigning'}</span>
        </span>
      );
    case 'Mới':
      return (
        <span
          data-testid="booking-status-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border"
          style={{
            backgroundColor: 'var(--surface-2)',
            color: 'var(--text)',
            borderColor: 'var(--border)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Mới' : 'New'}</span>
        </span>
      );
    case 'Đã xác nhận':
      return (
        <span
          data-testid="booking-status-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border"
          style={{
            backgroundColor: '#F4B6C2',
            color: '#3A0F1B',
            borderColor: '#E59AA8',
          }}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Đã xác nhận' : 'Confirmed'}</span>
        </span>
      );
    case 'Hoàn thành':
      return (
        <span
          data-testid="booking-status-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border-2"
          style={{
            backgroundColor: 'var(--surface)',
            color: 'var(--primary)',
            borderColor: 'var(--primary)',
          }}
        >
          <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
          <span>{isVi ? 'Hoàn thành' : 'Completed'}</span>
        </span>
      );
    case 'Đã hủy':
      return (
        <span
          data-testid="booking-status-pill"
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border ${
            darkMode
              ? 'bg-gray-700 text-gray-100 border-gray-600'
              : 'bg-gray-200 text-gray-800 border-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600'
          }`}
        >
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Đã hủy' : 'Cancelled'}</span>
        </span>
      );
    case 'Không đến':
      return (
        <span
          data-testid="booking-status-pill"
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border ${
            darkMode
              ? 'bg-gray-700 text-gray-100 border-gray-600'
              : 'bg-gray-200 text-gray-800 border-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{isVi ? 'Không đến' : 'No-show'}</span>
        </span>
      );
  }
};

