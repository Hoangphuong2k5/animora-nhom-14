import React, { useEffect, useState } from 'react';
import {
  ArrowRightCircle,
  CalendarCheck,
  CreditCard,
  ShoppingBag,
} from 'lucide-react';
import type { AuthMode, Language } from '@/types/animora.type';
import {
  getPendingAuthActionBannerText,
  readPendingAuthAction,
  type PendingAuthAction,
} from '@/utils/pendingAuthAction';

interface PendingAuthActionBannerProps {
  lang: Language;
  mode: AuthMode;
}

/**
 * Thẻ thông báo ngữ cảnh dùng chung cho AuthPage và LoginModal,
 * giúp khách chưa đăng nhập biết hệ thống đang ghi nhớ thao tác vừa chọn.
 */
export const PendingAuthActionBanner = ({
  lang,
  mode,
}: PendingAuthActionBannerProps) => {
  const [pendingAction, setPendingAction] = useState<PendingAuthAction | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setPendingAction(readPendingAuthAction());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  if (!pendingAction || (mode !== 'login' && mode !== 'register')) {
    return null;
  }

  const Icon =
    pendingAction.type === 'add_to_cart' || pendingAction.type === 'open_cart'
      ? ShoppingBag
      : pendingAction.type === 'buy_now'
        ? CreditCard
        : pendingAction.type === 'book_service'
          ? CalendarCheck
          : ArrowRightCircle;

  const message = getPendingAuthActionBannerText(pendingAction, lang, mode);

  return (
    <div
      data-testid="pending-auth-action-banner"
      data-action-type={pendingAction.type}
      role="status"
      aria-live="polite"
      className="mb-3.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-start gap-2.5 leading-relaxed animate-fadeIn"
      style={{
        backgroundColor: 'var(--surface-2)',
        borderColor: 'color-mix(in srgb, var(--primary) 26%, var(--border))',
        color: 'var(--text)',
      }}
    >
      <Icon
        className="w-4 h-4 shrink-0 mt-0.5"
        style={{ color: 'var(--primary)' }}
      />
      <span>{message}</span>
    </div>
  );
};

