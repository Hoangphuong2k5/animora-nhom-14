'use client';

import React from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Language } from '@/types';
import { translations } from '@/data/translations';

interface AccountProfileSectionProps {
  lang: Language;
  isOAuthAccount: boolean;
  editName: string;
  setEditName: (val: string) => void;
  editPhone: string;
  setEditPhone: (val: string) => void;
  editEmail: string;
  isSavingProfile: boolean;
  onSaveProfile: (e: React.FormEvent) => void;
}

/** Tab Hồ sơ cá nhân trong trang Tài khoản của tôi. */
export const AccountProfileSection = ({
  lang,
  isOAuthAccount,
  editName,
  setEditName,
  editPhone,
  setEditPhone,
  editEmail,
  isSavingProfile,
  onSaveProfile,
}: AccountProfileSectionProps) => {
  const isVi = lang === 'vi';
  const t = translations[lang].loginModal;

  return (
    <div className="space-y-6">
      <div className="border-b pb-4" style={{ borderColor: 'var(--border)' }}>
        <h2
          className="font-heading text-xl sm:text-2xl font-extrabold"
          style={{ color: 'var(--primary)' }}
        >
          {isVi ? 'Thông tin hồ sơ cá nhân' : 'Personal Profile Details'}
        </h2>
        <p
          className="text-xs sm:text-sm mt-1"
          style={{ color: 'var(--text-muted)' }}
        >
          {isVi
            ? 'Thông tin này được tự động điền khi bạn đặt lịch khám/spa hoặc mua sắm tại cửa hàng Animora.'
            : 'Used to pre-fill your contact details during appointment booking and shop checkout.'}
        </p>
      </div>

      <form onSubmit={onSaveProfile} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="w-full rounded-2xl px-4 py-3 border border-[var(--border)] bg-[var(--bg)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 transition-all">
            <label
              htmlFor="account-profile-name"
              className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1"
            >
              {t.fullNameLabel}
            </label>
            <input
              id="account-profile-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder={isVi ? 'Nguyễn Văn A' : 'Alex Nguyen'}
              className="w-full bg-transparent text-sm font-bold text-[var(--text)] outline-none"
            />
          </div>

          <div className="w-full rounded-2xl px-4 py-3 border border-[var(--border)] bg-[var(--bg)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 transition-all">
            <label
              htmlFor="account-profile-phone"
              className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1"
            >
              {t.phoneLabel}
            </label>
            <input
              id="account-profile-phone"
              type="tel"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder="0901 234 567"
              className="w-full bg-transparent text-sm font-bold text-[var(--text)] outline-none"
            />
          </div>
        </div>

        <div className="w-full rounded-2xl px-4 py-3 border border-[var(--border)] bg-[var(--bg)] opacity-75">
          <label
            htmlFor="account-profile-email"
            className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1"
          >
            {t.emailOnlyLabel} ({isVi ? 'không thể thay đổi' : 'read-only'})
          </label>
          <input
            id="account-profile-email"
            type="email"
            value={editEmail}
            readOnly
            className="w-full bg-transparent text-sm font-bold text-[var(--text-muted)] outline-none cursor-not-allowed"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="rounded-2xl px-4 py-3.5 border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between">
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-muted)]">
                {isVi ? 'Phương thức đăng nhập' : 'Sign-in Method'}
              </span>
              <span className="text-xs font-extrabold text-[var(--text)]">
                {isOAuthAccount
                  ? 'Google OAuth 2.0'
                  : isVi
                  ? 'Email & Mật khẩu'
                  : 'Email & Password'}
              </span>
            </div>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>

          <div className="rounded-2xl px-4 py-3.5 border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between">
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-muted)]">
                {isVi ? 'Trạng thái bảo mật' : 'Security Status'}
              </span>
              <span className="text-xs font-extrabold text-[var(--primary)]">
                {isVi ? 'Đã kích hoạt bảo vệ' : 'Active Protection'}
              </span>
            </div>
            <ShieldCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isSavingProfile}
            className="btn-primary px-7 h-[46px] !rounded-full font-extrabold text-sm cursor-pointer shadow-md disabled:opacity-60 inline-flex items-center gap-2"
          >
            {isSavingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isVi ? 'Lưu thay đổi hồ sơ' : 'Save Profile Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
