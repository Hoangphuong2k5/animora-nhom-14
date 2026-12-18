'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';
import { ROUTES } from '@/constants/config.constant';
import { resetPasswordUser } from '@/services/animora/authApi';
import { AuthFeedbackBanners } from './shared/AuthFeedbackBanners';
import { PasswordStrengthMeter } from './shared/PasswordStrengthMeter';

/** Form đặt lại mật khẩu từ token email khôi phục, tái sử dụng PasswordStrengthMeter và AuthFeedbackBanners. */
export const ResetPasswordForm = () => {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [succeeded, setSucceeded] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!token) {
      setError(
        'Liên kết đặt lại mật khẩu thiếu mã xác thực (token). Vui lòng yêu cầu gửi lại email.'
      );
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu mới cần có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      await resetPasswordUser(token, password, confirmPassword);
      setSucceeded(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Đã có lỗi xảy ra khi đặt lại mật khẩu.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4 py-12"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      <div
        className="w-full max-w-md rounded-3xl border p-6 sm:p-8 space-y-6 shadow-sm"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="space-y-2 text-center">
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
            style={{
              backgroundColor: 'var(--surface-2)',
              color: 'var(--primary)',
            }}
          >
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold">Đặt lại mật khẩu</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Nhập mật khẩu mới cho tài khoản Animora của bạn.
          </p>
        </div>

        {succeeded ? (
          <div className="space-y-4 text-center">
            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-start gap-2.5 text-left">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <span>
                Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay với mật
                khẩu mới.
              </span>
            </div>
            <Link
              href={ROUTES.LOGIN}
              className="inline-flex items-center justify-center w-full py-3 rounded-xl font-bold text-white"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Đi đến trang đăng nhập
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!token && (
              <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Không tìm thấy mã xác thực trên đường dẫn. Vui lòng mở lại
                  đúng liên kết từ email khôi phục.
                </span>
              </div>
            )}

            <AuthFeedbackBanners errorMsg={error} successBanner="" />

            <div className="space-y-1.5">
              <label className="text-xs font-bold block">Mật khẩu mới</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                  }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 opacity-70 hover:opacity-100"
                  aria-label="Hiện/ẩn mật khẩu"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <PasswordStrengthMeter
              lang="vi"
              password={password}
              confirmPassword={confirmPassword}
            />

            <div className="space-y-1.5">
              <label className="text-xs font-bold block">
                Xác nhận mật khẩu mới
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !token}
              className="w-full py-3 rounded-xl font-bold text-white transition-opacity disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {submitting ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
            </button>

            <div className="text-center pt-1">
              <Link
                href={ROUTES.LOGIN}
                className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                style={{ color: 'var(--text-muted)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Quay lại đăng nhập
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
