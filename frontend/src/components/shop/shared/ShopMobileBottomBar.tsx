import React from 'react';
import type { Language } from '@/types';
import { formatVnd } from '@/policies/cartLogic';

interface ShopMobileBottomBarProps {
  lang: Language;
  total: number;
  ctaLabel: string;
  ctaIcon?: React.ReactNode;
  subtitle?: string;
  disabled?: boolean;
  formId?: string;
  onClick?: () => void;
  testIds?: {
    bar?: string;
    total?: string;
    cta?: string;
  };
}

export const ShopMobileBottomBar = ({
  lang,
  total,
  ctaLabel,
  ctaIcon,
  subtitle,
  disabled = false,
  formId,
  onClick,
  testIds,
}: ShopMobileBottomBarProps) => {
  return (
    <div
      data-testid={testIds?.bar}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-2xl"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-4">
        <div className="min-w-0">
          <span
            className="text-xs font-bold block truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {subtitle || (lang === 'vi' ? 'Tổng thanh toán' : 'Total')}
          </span>
          <span
            data-testid={testIds?.total}
            className="font-heading text-xl font-extrabold tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {formatVnd(total)}
          </span>
        </div>

        <button
          type={formId ? 'submit' : 'button'}
          form={formId}
          disabled={disabled}
          data-testid={testIds?.cta}
          onClick={formId ? undefined : onClick}
          className={`btn-primary min-h-[48px] px-6 rounded-full text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 ${
            disabled
              ? 'opacity-50 cursor-not-allowed'
              : 'shadow-md focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer'
          }`}
        >
          {ctaIcon}
          <span>{ctaLabel}</span>
        </button>
      </div>
    </div>
  );
};

