import React from 'react';
import { Loader2 } from 'lucide-react';
import { AuthMode, Language } from '@/types';
import { translations } from '@/data/translations';

interface AuthForgotPasswordFormProps {
  lang: Language;
  forgotStep: 1 | 2;
  forgotIdentifier: string;
  setForgotIdentifier: (val: string) => void;
  forgotOtp: string;
  setForgotOtp: (val: string) => void;
  forgotNewPass: string;
  setForgotNewPass: (val: string) => void;
  forgotConfirmPass: string;
  setForgotConfirmPass: (val: string) => void;
  isSendingOtp?: boolean;
  isResettingPassword?: boolean;
  onSendOtp: (e: React.FormEvent) => void;
  onResetPassword: (e: React.FormEvent) => void;
  onSwitchMode: (mode: AuthMode) => void;
}

/** Unified 2-step Forgot Password form calling real `/auth/forgot-password` and `/auth/reset-password`. */
export const AuthForgotPasswordForm = ({
  lang,
  forgotStep,
  forgotIdentifier,
  setForgotIdentifier,
  forgotOtp,
  setForgotOtp,
  forgotNewPass,
  setForgotNewPass,
  forgotConfirmPass,
  setForgotConfirmPass,
  isSendingOtp = false,
  isResettingPassword = false,
  onSendOtp,
  onResetPassword,
  onSwitchMode,
}: AuthForgotPasswordFormProps) => {
  const t = translations[lang].loginModal;

  return (
    <div data-testid="forgot-password-screen" className="space-y-4">
      {forgotStep === 1 ? (
        <form onSubmit={onSendOtp} className="space-y-4">
          <div className="w-full rounded-xl px-4 py-2.5 border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--primary)]/50 focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/15 transition-all">
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-0.5">
              {t.emailOnlyLabel}
            </label>
            <input
              type="email"
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              placeholder="name@example.com"
              className="w-full bg-transparent text-[14px] font-semibold text-[var(--text)] outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSendingOtp}
            className="btn-primary w-full h-[48px] !rounded-xl font-heading text-[15px] font-bold shadow-md cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isSendingOtp && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {isSendingOtp
                ? lang === 'vi'
                  ? 'Đang gửi yêu cầu...'
                  : 'Sending...'
                : t.sendOtpBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchMode('login')}
            className="w-full text-center text-xs font-bold text-[var(--primary)] hover:underline pt-2 cursor-pointer"
          >
            {t.backToLogin}
          </button>
        </form>
      ) : (
        <form onSubmit={onResetPassword} className="space-y-4">
          <div className="w-full rounded-xl px-4 py-2.5 border border-[var(--border)] bg-[var(--bg)]">
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-0.5">
              {lang === 'vi'
                ? 'Mã / Token xác thực từ Email'
                : 'Verification Code / Token from Email'}
            </label>
            <input
              type="text"
              value={forgotOtp}
              onChange={(e) => setForgotOtp(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'Dán mã token nhận được trong email'
                  : 'Paste reset token from your email'
              }
              className="w-full bg-transparent text-[14px] font-bold text-[var(--text)] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="w-full rounded-xl px-4 py-2.5 border border-[var(--border)] bg-[var(--bg)]">
              <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-0.5">
                {t.newPassLabel}
              </label>
              <input
                type="password"
                value={forgotNewPass}
                onChange={(e) => setForgotNewPass(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent text-[14px] font-semibold text-[var(--text)] outline-none"
              />
            </div>

            <div className="w-full rounded-xl px-4 py-2.5 border border-[var(--border)] bg-[var(--bg)]">
              <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-0.5">
                {t.confirmPassLabel}
              </label>
              <input
                type="password"
                value={forgotConfirmPass}
                onChange={(e) => setForgotConfirmPass(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent text-[14px] font-semibold text-[var(--text)] outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isResettingPassword}
            className="btn-primary w-full h-[48px] !rounded-xl font-heading text-[15px] font-bold shadow-md cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isResettingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {isResettingPassword
                ? lang === 'vi'
                  ? 'Đang cập nhật...'
                  : 'Updating...'
                : t.resetPassBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchMode('login')}
            className="w-full text-center text-xs font-bold text-[var(--primary)] hover:underline pt-2 cursor-pointer"
          >
            {lang === 'vi' ? 'Hủy & Quay lại Đăng nhập' : 'Cancel & Back to Login'}
          </button>
        </form>
      )}
    </div>
  );
};
