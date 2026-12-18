import React, { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Clock, Plus, X } from 'lucide-react';
import type { BookingWeightRangeId, Language } from '@/types';
import { formatServicePrice, type ServiceEntity } from '@/data/servicesData';
import { estimateServicePrice } from '@/data/serviceBookingData';
import type { WizardMultiServicePlan } from '@/hooks/booking/bookingWizardPricing';

interface MultiServiceCartSectionProps {
  lang: Language;
  primaryServiceSlug: string;
  extraServiceSlugs: string[];
  activeServices: ServiceEntity[];
  plan: WizardMultiServicePlan;
  petSpecies?: string;
  weightRange?: BookingWeightRangeId;
  petWeightKg?: number;
  hasResolvedPet?: boolean;
  onToggleExtraService: (slug: string) => void;
}

/**
 * Nghiệp vụ v1.5 Module 2.3 — Giỏ nhiều dịch vụ trong 1 lần đặt:
 * Thu gọn mặc định thành 1 dòng "+ Kết hợp thêm dịch vụ cùng buổi" để giảm độ dài Bước 1,
 * tự động mở khi người dùng bấm vào hoặc đã chọn dịch vụ cộng thêm.
 */
export const MultiServiceCartSection = ({
  lang,
  primaryServiceSlug,
  extraServiceSlugs,
  activeServices,
  plan,
  petSpecies,
  weightRange,
  petWeightKg,
  hasResolvedPet = false,
  onToggleExtraService,
}: MultiServiceCartSectionProps) => {
  const isVi = lang === 'vi';
  const [expanded, setExpanded] = useState(extraServiceSlugs.length > 0);
  const otherServices = activeServices.filter((s) => s.slug !== primaryServiceSlug);

  if (otherServices.length === 0) return null;

  const isOpen = expanded;

  return (
    <div
      data-testid="multi-service-cart-section"
      className="rounded-2xl border overflow-hidden"
      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-90 transition-opacity"
      >
        <span className="text-xs font-bold inline-flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isVi
              ? extraServiceSlugs.length > 0
                ? `Đang kết hợp thêm ${extraServiceSlugs.length} dịch vụ cùng buổi`
                : 'Kết hợp thêm dịch vụ trong cùng buổi hẹn (tùy chọn)'
              : extraServiceSlugs.length > 0
              ? `Adding ${extraServiceSlugs.length} extra service(s) in this session`
              : 'Combine extra services in the same visit (optional)'}
          </span>
        </span>
        <span className="inline-flex items-center gap-2 shrink-0 text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
          <span className="inline-flex items-center gap-1 tabular-nums" style={{ color: 'var(--primary)' }}>
            <Clock className="w-3 h-3" />
            {plan.totalDurationMinutes} {isVi ? 'phút' : 'min'}
          </span>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {isOpen && (
        <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="flex flex-wrap gap-1.5 pt-2">
            {otherServices.map((srv) => {
              const added = extraServiceSlugs.includes(srv.slug);
              const chipPrice = hasResolvedPet
                ? estimateServicePrice(srv, weightRange, petSpecies, petWeightKg)
                : estimateServicePrice(srv, undefined, undefined, undefined);
              const chipPriceText = hasResolvedPet
                ? formatServicePrice(chipPrice)
                : `${isVi ? 'Từ' : 'From'} ${formatServicePrice(chipPrice)}`;
              return (
                <button
                  key={srv.slug}
                  type="button"
                  data-testid={`extra-service-chip-${srv.slug}`}
                  onClick={() => onToggleExtraService(srv.slug)}
                  className="px-3 py-1.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                  style={{
                    backgroundColor: added ? 'var(--primary)' : 'var(--surface)',
                    color: added ? 'var(--on-primary)' : 'var(--text)',
                    borderColor: added ? 'var(--primary)' : 'var(--border)',
                  }}
                >
                  {added ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                  <span>{srv.name[lang]}</span>
                  <span className="opacity-75">
                    ({srv.durationMinutes}
                    {isVi ? 'p' : 'm'} · {chipPriceText})
                  </span>
                </button>
              );
            })}
          </div>

          {plan.items.length > 1 && (
            <div className="space-y-1 pt-2 border-t text-xs" style={{ borderColor: 'var(--border)' }}>
              {plan.items.map((item, idx) => (
                <div key={item.id} className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: 'var(--text)' }}>
                    {idx + 1}. {item.serviceName} ({item.startTime} – {item.endTime})
                  </span>
                  <span className="font-bold tabular-nums" style={{ color: 'var(--primary)' }}>
                    {item.finalPrice.toLocaleString('vi-VN')}đ
                  </span>
                </div>
              ))}
            </div>
          )}

          {plan.scheduleError && (
            <div
              role="alert"
              className="p-2.5 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{plan.scheduleError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
