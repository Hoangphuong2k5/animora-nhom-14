import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

export const metadata: Metadata = {
  title: 'Đặt lại mật khẩu | Animora - Hệ Sinh Thái Chăm Sóc Thú Cưng',
  description: 'Đặt lại mật khẩu tài khoản Animora qua liên kết khôi phục.',
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
