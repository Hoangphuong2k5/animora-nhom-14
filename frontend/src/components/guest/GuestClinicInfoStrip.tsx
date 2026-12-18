'use client';

import React from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  Clock,
  PawPrint,
  Phone,
  UtensilsCrossed,
} from 'lucide-react';
import type { Language } from '@/types';
import { useLiveClinicSettings } from '@/hooks/portal/useLiveClinicSettings';

interface GuestClinicInfoStripProps {
  lang: Language;
  onOpenServices: () => void;
  onOpenLoginForBooking: () => void;
}

/**
 * Thanh thông tin nhanh phòng khám v1.5 dành riêng cho Khách Guest trên Trang chủ
 * (thay thế hoàn toàn khối QuickBooking vốn không áp dụng cho khách chưa đăng nhập).
 */
export const GuestClinicInfoStrip = ({
  lang,
  onOpenServices,
  onOpenLoginForBooking,
}: GuestClinicInfoStripProps) => {
  const isVi = lang === 'vi';
  const {
    clinic,
    policies,
    phoneHref,
    openingHoursShortVi,
    openingHoursShortEn,
    lunchWindowLabel,
  } = useLiveClinicSettings();

  const infoItems = [
    {
      icon: PawPrint,
      label: isVi ? '4 loài chuyên sâu' : '4 Supported Species',
      value: isVi ? 'Chó · Mèo · Thỏ · Chuột cảnh' : 'Dogs · Cats · Rabbits · Rodents',
    },
    {
      icon: Clock,
      label: isVi ? 'Giờ mở cửa' : 'Opening Hours',
      value: isVi ? openingHoursShortVi : openingHoursShortEn,
    },
    {
      icon: UtensilsCrossed,
      label: isVi ? 'Giờ nghỉ trưa' : 'Lunch Break',
      value: isVi ? `${lunchWindowLabel} hằng ngày` : `${lunchWindowLabel} daily`,
    },
    {
      icon: CalendarClock,
      label: isVi ? 'Chính sách lịch hẹn' : 'Booking Policy',
      value: isVi
        ? `Đặt & đổi/hủy miễn phí ≥ ${policies.lateCancelThresholdHours} giờ`
        : `Book & free cancel/reschedule ≥ ${policies.lateCancelThresholdHours}h`,
    },
  ];

  return (
    <section
      data-testid="guest-clinic-info-strip"
      className="relative z-20 -mt-12 sm:-mt-16 pb-10"
    >
      <div className="shared-container">
        <div
          className="rounded-[28px] border p-5 sm:p-7 shadow-lg space-y-5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {infoItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="p-3.5 rounded-2xl border flex items-start gap-3"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      color: 'var(--primary)',
                    }}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-[11px] font-extrabold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {item.label}
                    </div>
                    <div
                      className="text-xs sm:text-[13px] font-bold mt-0.5 leading-snug"
                      style={{ color: 'var(--text)' }}
                    >
                      {item.value}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
              <Phone className="w-4 h-4 shrink-0" style={{ color: 'var(--coral)' }} />
              <span>
                {isVi ? 'Cần tư vấn hoặc ghé trực tiếp tại quầy? Hotline: ' : 'Need help or walk-in counter visit? Hotline: '}
                <a
                  href={phoneHref}
                  className="font-extrabold hover:underline"
                  style={{ color: 'var(--primary)' }}
                >
                  {clinic.hotline}
                </a>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                data-testid="guest-strip-services-btn"
                onClick={onOpenServices}
                className="btn-secondary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{isVi ? 'Xem dịch vụ & bảng giá' : 'Explore services & pricing'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-testid="guest-strip-login-btn"
                onClick={onOpenLoginForBooking}
                className="btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>{isVi ? 'Đặt lịch & xem giờ trống' : 'Book & check slots'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

