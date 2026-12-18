import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Language } from '@/types';
import { ServiceEntity } from '@/data/servicesData';
import {
  calculateServiceEndTime,
  formatIsoDateForDisplay,
  getPetTypeLabel,
} from '@/data/serviceBookingData';
import { ServiceBookingDraft } from '@/hooks/booking/useServiceBookingWizard';
import type { WizardMultiServicePlan } from '@/hooks/booking/bookingWizardPricing';

interface MobileBookingSummaryBarProps {
  lang: Language;
  selectedService: ServiceEntity;
  multiServicePlan?: WizardMultiServicePlan;
  formState: ServiceBookingDraft;
  estimatedPriceDisplay: string;
  mobileSummaryOpen: boolean;
  onToggleMobileSummary: () => void;
}

export const MobileBookingSummaryBar = ({
  lang,
  selectedService,
  multiServicePlan,
  formState,
  estimatedPriceDisplay,
  mobileSummaryOpen,
  onToggleMobileSummary,
}: MobileBookingSummaryBarProps) => {
  const isVi = lang === 'vi';
  const serviceList =
    multiServicePlan && multiServicePlan.services.length > 0
      ? multiServicePlan.services
      : [selectedService];
  const durationMinutes =
    multiServicePlan?.totalDurationMinutes || selectedService.durationMinutes || 45;
  const timeSlotFormatted = formState.timeSlot
    ? `· ${formState.timeSlot} – ${calculateServiceEndTime(formState.timeSlot, durationMinutes)}`
    : '';
  const serviceTitle =
    serviceList.length > 1
      ? `${selectedService.name[lang]} (+${serviceList.length - 1})`
      : selectedService.name[lang];

  return (
    <div
      data-testid="mobile-booking-summary-bar"
      className="min-[960px]:hidden mt-6 rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: 'var(--surface-2)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span
            suppressHydrationWarning
            className="block text-xs font-bold truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {serviceTitle} · {formatIsoDateForDisplay(formState.date, lang)}{' '}
            {timeSlotFormatted}
          </span>
          <span
            suppressHydrationWarning
            className="font-heading text-lg font-extrabold tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {estimatedPriceDisplay}
          </span>
        </div>

        <button
          type="button"
          data-testid="mobile-summary-toggle-btn"
          aria-expanded={mobileSummaryOpen}
          onClick={onToggleMobileSummary}
          className="min-h-[44px] px-3.5 py-2 rounded-full border text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--primary)',
          }}
        >
          <span>
            {mobileSummaryOpen
              ? isVi
                ? 'Ẩn tóm tắt'
                : 'Hide summary'
              : isVi
                ? 'Xem tóm tắt'
                : 'View summary'}
          </span>
          {mobileSummaryOpen ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>
      </div>

      {mobileSummaryOpen && (
        <div
          className="pt-3 border-t space-y-2 text-xs"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          <div className="flex justify-between gap-2">
            <span style={{ color: 'var(--text-muted)' }}>
              {isVi ? 'Dịch vụ:' : 'Services:'}
            </span>
            <span className="font-bold text-right">
              {serviceList.map((s) => s.name[lang]).join(' + ')}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span style={{ color: 'var(--text-muted)' }}>
              {isVi ? 'Tổng thời lượng:' : 'Total duration:'}
            </span>
            <span className="font-bold tabular-nums">
              {durationMinutes} {isVi ? 'phút' : 'min'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span style={{ color: 'var(--text-muted)' }}>
              {isVi ? 'Thú cưng:' : 'Pet:'}
            </span>
            <span className="font-bold">
              {formState.petName || getPetTypeLabel(formState.petType, lang)}
            </span>
          </div>
          <p className="text-[11px] pt-1" style={{ color: 'var(--text-muted)' }}>
            {isVi
              ? 'Giá cuối cùng xác nhận theo cân nặng thực tế của bé tại quầy.'
              : "Final price is confirmed by your pet's actual weight at check-in."}
          </p>
        </div>
      )}
    </div>
  );
};

