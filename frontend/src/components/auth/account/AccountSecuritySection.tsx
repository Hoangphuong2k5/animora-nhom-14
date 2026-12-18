'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { Language } from '@/types';
import { translations } from '@/data/translations';
import { PasswordStrengthMeter } from '../shared/PasswordStrengthMeter';

interface PasswordFieldRowProps {
  id: string;
  label: string;
  value: string;
  visible: boolean;
  onChange: (val: string) => void;
  onToggleVisible: () => void;
  toggleAriaLabel: string;
}

const PasswordFieldRow = ({
  id,
  label,
  value,
  visible,
  onChange,
  onToggleVisible,
  toggleAriaLabel,
}: PasswordFieldRowProps) => (
  <div className="w-full rounded-2xl px-4 py-3 border border-[var(--border)] bg-[var(--bg)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 transition-all flex items-center justify-between gap-2">
    <div className="flex-1 min-w-0">
      <label
        htmlFor={id}
        className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1"
      >
        {label}
      </label>
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="••••••••"
        className="w-full bg-transparent text-sm font-bold text-[var(--text)] outline-none"
      />
    </div>
    <button
      type="button"
      onClick={onToggleVisible}
      aria-label={toggleAriaLabel}
      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
    >
      {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  </div>
);

interface AccountSecuritySectionProps {
  lang: Language;
  isOAuthAccount: boolean;
  currentPassInput: string;
  setCurrentPassInput: (val: string) => void;
  newPassInput: string;
  setNewPassInput: (val: string) => void;
  confirmNewPassInput: string;
  setConfirmNewPassInput: (val: string) => void;
  isChangingPassword: boolean;
  onChangePassword: (e: React.FormEvent) => void;
}

/** Tab Đổi mật khẩu & Bảo mật trong trang Tài khoản của tôi. */
export const AccountSecuritySection = ({
  lang,
  isOAuthAccount,
  currentPassInput,
  setCurrentPassInput,
  newPassInput,
  setNewPassInput,
  confirmNewPassInput,
  setConfirmNewPassInput,
  isChangingPassword,
  onChangePassword,
}: AccountSecuritySectionProps) => {
  const isVi = lang === 'vi';
  const t = translations[lang].loginModal;

  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  return (
    <div className="space-y-6">
      <div className="border-b pb-4" style={{ borderColor: 'var(--border)' }}>
        <h2
          className="font-heading text-xl sm:text-2xl font-extrabold"
          style={{ color: 'var(--primary)' }}
        >
          {isVi ? 'Đổi mật khẩu & Bảo mật' : 'Password & Security'}
        </h2>
        <p
          className="text-xs sm:text-sm mt-1"
          style={{ color: 'var(--text-muted)' }}
        >
          {isVi
            ? 'Sử dụng mật khẩu mạnh tối thiểu 6 ký tự kết hợp chữ hoa, chữ thường và chữ số.'
            : 'Use a strong password with at least 6 characters including uppercase, lowercase, and numbers.'}
        </p>
      </div>

      <form onSubmit={onChangePassword} className="space-y-4 max-w-xl">
        {!isOAuthAccount && (
          <PasswordFieldRow
            id="account-current-pass"
            label={t.currentPassLabel}
            value={currentPassInput}
            visible={showCurrentPass}
            onChange={setCurrentPassInput}
            onToggleVisible={() => setShowCurrentPass((prev) => !prev)}
            toggleAriaLabel={
              isVi
                ? showCurrentPass
                  ? 'Ẩn mật khẩu hiện tại'
                  : 'Hiện mật khẩu hiện tại'
                : showCurrentPass
                  ? 'Hide current password'
                  : 'Show current password'
            }
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PasswordFieldRow
            id="account-new-pass"
            label={t.newPassLabel}
            value={newPassInput}
            visible={showNewPass}
            onChange={setNewPassInput}
            onToggleVisible={() => setShowNewPass((prev) => !prev)}
            toggleAriaLabel={
              isVi
                ? showNewPass
                  ? 'Ẩn mật khẩu mới'
                  : 'Hiện mật khẩu mới'
                : showNewPass
                  ? 'Hide new password'
                  : 'Show new password'
            }
          />

          <PasswordFieldRow
            id="account-confirm-pass"
            label={t.confirmPassLabel}
            value={confirmNewPassInput}
            visible={showConfirmPass}
            onChange={setConfirmNewPassInput}
            onToggleVisible={() => setShowConfirmPass((prev) => !prev)}
            toggleAriaLabel={
              isVi
                ? showConfirmPass
                  ? 'Ẩn mật khẩu xác nhận'
                  : 'Hiện mật khẩu xác nhận'
                : showConfirmPass
                  ? 'Hide confirm password'
                  : 'Show confirm password'
            }
          />
        </div>

        {newPassInput.length > 0 && (
          <PasswordStrengthMeter
            lang={lang}
            password={newPassInput}
            confirmPassword={confirmNewPassInput}
          />
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={isChangingPassword}
            className="btn-primary px-7 h-[46px] !rounded-full font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
          >
            {isChangingPassword ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            <span>{isVi ? 'Cập nhật mật khẩu' : 'Update Password'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
