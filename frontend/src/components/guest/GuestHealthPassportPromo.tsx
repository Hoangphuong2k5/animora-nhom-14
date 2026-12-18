'use client';

import React from 'react';
import {
  CalendarCheck,
  FileHeart,
  LogIn,
  Pill,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type { Language } from '@/types';

interface GuestHealthPassportPromoProps {
  lang: Language;
  onOpenRegister: () => void;
  onOpenLoginForPets: () => void;
}

/**
 * Khối giới thiệu Sổ sức khỏe điện tử & Đồng bộ Khách vãng lai từ quầy (v1.5 Module 4.1 #5)
 * hiển thị trên Trang chủ thay thế hoàn toàn cho danh sách hồ sơ thú cưng mẫu khi là Guest.
 */
export const GuestHealthPassportPromo = ({
  lang,
  onOpenRegister,
  onOpenLoginForPets,
}: GuestHealthPassportPromoProps) => {
  const isVi = lang === 'vi';

  const highlights = [
    {
      icon: FileHeart,
      title: isVi ? 'Bệnh án chuẩn y khoa' : 'Verified Medical Records',
      desc: isVi
        ? 'Bác sĩ trực tiếp cập nhật cân nặng, chẩn đoán, dị ứng và khóa an toàn sau mỗi lần khám.'
        : 'Vets directly record weight, diagnoses, and allergies with clinical lock protection.',
    },
    {
      icon: CalendarCheck,
      title: isVi ? 'Nhắc tiêm phòng tự động' : 'Smart Vaccine Reminders',
      desc: isVi
        ? 'Theo dõi phác đồ tiêm chủng, tẩy giun và lịch tái khám định kỳ cho chó, mèo, thỏ và chuột cảnh.'
        : 'Track vaccinations, deworming, and checkup schedules for dogs, cats, rabbits, and rodents.',
    },
    {
      icon: Pill,
      title: isVi ? 'Mua thuốc theo đơn Bác sĩ' : 'Prescription Refills',
      desc: isVi
        ? 'Đặt mua lại đúng loại thuốc kê đơn ngay trong sổ sức khỏe theo đúng chỉ định của Bác sĩ.'
        : 'Safely order doctor-prescribed medications directly from your pet health record.',
    },
  ];

  return (
    <section
      id="pet-profiles"
      data-testid="guest-health-passport-promo"
      className="py-16 lg:py-24 relative"
    >
      <div className="shared-container space-y-8">
        <div className="space-y-2.5 max-w-2xl">
          <span
            className="block uppercase font-bold"
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: '13px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: 'var(--primary)',
            }}
          >
            {isVi ? 'SỔ SỨC KHỎE ĐIỆN TỬ' : 'DIGITAL HEALTH PASSPORT'}
          </span>
          <h2
            className="font-heading font-extrabold leading-[1.14] tracking-[-0.02em]"
            style={{
              fontSize: 'clamp(30px, 3.8vw, 44px)',
              color: 'var(--primary)',
            }}
          >
            {isVi
              ? 'Lưu trọn đời hồ sơ sức khỏe cho bé cưng'
              : 'Lifelong digital health passport for your pet'}
          </h2>
          <p
            className="text-base sm:text-lg leading-relaxed"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi
              ? 'Tạo tài khoản Animora miễn phí để quản lý sổ tiêm chủng, theo dõi lịch hẹn, đơn thuốc và nhận tư vấn từ Trợ lý AI chăm sóc thú cưng.'
              : 'Create a free Animora account to manage vaccine logs, appointments, prescriptions, and access our AI Pet Care Assistant.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-3xl border p-6 space-y-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    color: 'var(--primary)',
                  }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-heading text-lg font-bold" style={{ color: 'var(--text)' }}>
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>

        {/* Banner nâng cấp khách vãng lai đã khám tại quầy (v1.5 Module 4.1 #5) */}
        <div
          className="rounded-3xl border p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-start gap-3.5 max-w-2xl">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-heading text-base sm:text-lg font-extrabold flex items-center gap-2" style={{ color: 'var(--primary)' }}>
                <ShieldCheck className="w-4.5 h-4.5 shrink-0" />
                <span>
                  {isVi
                    ? 'Bạn đã từng đưa bé khám trực tiếp tại quầy Animora?'
                    : 'Already visited our clinic counter as a walk-in guest?'}
                </span>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {isVi
                  ? 'Chỉ cần đăng ký tài khoản bằng đúng số điện thoại 10 số đã cung cấp cho Lễ tân — hệ thống sẽ tự động đồng bộ toàn bộ thú cưng, bệnh án và lịch sử khám của bé.'
                  : 'Simply sign up using the exact phone number registered at reception — all pets, medical records, and visit history will sync automatically.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              data-testid="guest-passport-register-btn"
              onClick={onOpenRegister}
              className="btn-primary px-6 py-3 text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isVi ? 'Đăng ký mở sổ miễn phí' : 'Create free account'}</span>
            </button>
            <button
              type="button"
              data-testid="guest-passport-login-btn"
              onClick={onOpenLoginForPets}
              className="btn-secondary px-5 py-3 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{isVi ? 'Đăng nhập' : 'Sign in'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

