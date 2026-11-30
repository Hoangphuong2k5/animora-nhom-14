import React from 'react';
import { CreditCard, RefreshCw, ShieldCheck, Truck } from 'lucide-react';
import type { Language } from '@/types';

interface ShopTrustBadgesProps {
  lang: Language;
  fourthLabel?: { vi: string; en: string };
}

export const ShopTrustBadges = ({
  lang,
  fourthLabel = { vi: 'COD', en: 'Cash on delivery' },
}: ShopTrustBadgesProps) => {
  const isVi = lang === 'vi';

  return (
    <div
      className="pt-4 border-t grid grid-cols-2 gap-2.5 text-xs font-bold"
      style={{
        borderColor: 'var(--border)',
        color: 'var(--text-muted)',
      }}
    >
      <div className="flex items-center gap-2">
        <Truck className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
        <span>{isVi ? 'Giao nhanh' : 'Fast delivery'}</span>
      </div>
      <div className="flex items-center gap-2">
        <RefreshCw className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
        <span>{isVi ? 'Đổi trả 7 ngày' : '7-day returns'}</span>
      </div>
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
        <span>{isVi ? 'Hàng chính hãng' : '100% authentic'}</span>
      </div>
      <div className="flex items-center gap-2">
        <CreditCard className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
        <span>{isVi ? fourthLabel.vi : fourthLabel.en}</span>
      </div>
    </div>
  );
};

