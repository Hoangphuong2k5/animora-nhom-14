import React from 'react';
import {
  Calendar,
  Clock,
  Mail,
  PawPrint,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { Language, Pet } from '@/types';
import { useLiveClinicSettings } from '@/hooks/portal/useLiveClinicSettings';
import { formatServicePrice, ServiceEntity } from '@/data/servicesData';
import {
  calculateServiceEndTime,
  estimateServicePrice,
  formatIsoDateForDisplay,
  getPetTypeLabel,
} from '@/data/serviceBookingData';
import { ServiceBookingDraft } from '@/hooks/booking/useServiceBookingWizard';
import type { WizardMultiServicePlan } from '@/hooks/booking/bookingWizardPricing';
import { ServiceIcon } from '../shared/ServiceIcon';

interface BookingSummarySidebarProps {
  lang: Language;
  selectedService: ServiceEntity;
  selectedSavedPet?: Pet | null;
  resolvedPetSpecies?: string;
  petWeightKg?: number;
  multiServicePlan?: WizardMultiServicePlan;
  formState: ServiceBookingDraft;
  estimatedPriceDisplay: string;
  appliedVoucherCode?: string;
  voucherDiscountAmount?: number;
}

export const BookingSummarySidebar = ({
  lang,
  selectedService,
  selectedSavedPet,
  resolvedPetSpecies,
  petWeightKg,
  multiServicePlan,
  formState,
  estimatedPriceDisplay,
  appliedVoucherCode = '',
  voucherDiscountAmount = 0,
}: BookingSummarySidebarProps) => {
  const isVi = lang === 'vi';
  const { clinic, policies, phoneHref, mailtoHref } = useLiveClinicSettings();
  const durationMinutes =
    multiServicePlan?.totalDurationMinutes || selectedService.durationMinutes || 45;
  const serviceList =
    multiServicePlan && multiServicePlan.services.length > 0
      ? multiServicePlan.services
      : [selectedService];
  const endTime = formState.timeSlot
    ? calculateServiceEndTime(formState.timeSlot, durationMinutes)
    : '';

  return (
    <aside
      data-testid="booking-summary-sidebar"
      className="hidden min-[960px]:block w-full min-[960px]:w-[38%] min-[960px]:sticky space-y-4"
      style={{ top: 'calc(var(--nav-h) + 20px)' }}
    >
      <div
        className="rounded-[24px] border overflow-hidden"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        {/* Ticket Header Strip */}
        <div
          className="px-5 sm:px-6 py-4 flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--on-primary)',
          }}
        >
          <div>
            <span className="block text-[10.5px] font-bold uppercase tracking-[0.14em] opacity-80">
              {isVi ? 'PHIẾU LỊCH HẸN ANIMORA' : 'ANIMORA APPOINTMENT'}
            </span>
            <h2 className="font-heading text-lg font-extrabold leading-tight">
              {isVi ? 'Tóm tắt lịch hẹn' : 'Booking summary'}
            </h2>
          </div>
          <span
            className="px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1 shrink-0 tabular-nums"
            style={{
              backgroundColor: 'rgba(255,255,255,0.16)',
              color: 'var(--on-primary)',
            }}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              {durationMinutes} {isVi ? 'phút' : 'min'}
            </span>
          </span>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Selected Services List */}
          <div className="space-y-2.5">
            <span
              className="block text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi
                ? `Dịch vụ đã chọn (${serviceList.length})`
                : `Selected services (${serviceList.length})`}
            </span>

            <div className="space-y-2">
              {serviceList.map((srv, idx) => {
                const matchedItem = multiServicePlan?.items.find(
                  (it) => it.serviceSlug === srv.slug
                );
                const linePrice =
                  matchedItem?.basePrice ??
                  estimateServicePrice(
                    srv,
                    formState.weightRange,
                    resolvedPetSpecies ||
                      selectedSavedPet?.species ||
                      formState.petType,
                    petWeightKg
                  );
                return (
                  <div
                    key={srv.slug}
                    className="flex items-center gap-3 p-2.5 rounded-2xl border"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor:
                          idx === 0 ? 'var(--primary)' : 'var(--surface-2)',
                        color: idx === 0 ? 'var(--on-primary)' : 'var(--primary)',
                      }}
                    >
                      <ServiceIcon type={srv.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        data-testid={idx === 0 ? 'summary-service-name' : undefined}
                        className="font-heading text-sm font-bold leading-snug truncate"
                        style={{ color: 'var(--text)' }}
                      >
                        {srv.name[lang]}
                      </h3>
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {srv.duration[lang]}
                      </span>
                    </div>
                    {linePrice > 0 && (
                      <span
                        className="text-xs font-extrabold tabular-nums shrink-0"
                        style={{ color: 'var(--primary)' }}
                      >
                        {formatServicePrice(linePrice)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Core Appointment Metadata */}
          <div
            className="space-y-2.5 pt-3.5 border-t text-xs sm:text-[13px]"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <span
                className="inline-flex items-center gap-1.5 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              >
                <PawPrint className="w-3.5 h-3.5" style={{ color: 'var(--coral)' }} />
                <span>{isVi ? 'Thú cưng' : 'Pet'}</span>
              </span>
              <span
                data-testid="summary-pet-info"
                className="font-bold text-right"
                style={{ color: 'var(--text)' }}
              >
                {(() => {
                  const displaySpecies =
                    selectedSavedPet?.species ||
                    resolvedPetSpecies ||
                    getPetTypeLabel(formState.petType, lang);
                  const weightSuffix = petWeightKg ? ` · ${petWeightKg}kg` : '';
                  if (formState.petName) {
                    return `${formState.petName} · ${displaySpecies}${weightSuffix}`;
                  }
                  return `${displaySpecies}${weightSuffix}`;
                })()}
              </span>
            </div>

            <div className="flex items-start justify-between gap-3">
              <span
                className="inline-flex items-center gap-1.5 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              >
                <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--coral)' }} />
                <span>{isVi ? 'Ngày & giờ' : 'Date & time'}</span>
              </span>
              <div
                data-testid="summary-datetime"
                className="font-bold text-right tabular-nums"
                style={{ color: 'var(--text)' }}
              >
                <div>{formatIsoDateForDisplay(formState.date, lang)}</div>
                {formState.timeSlot ? (
                  <div
                    className="text-xs font-extrabold mt-0.5"
                    style={{ color: 'var(--primary)' }}
                  >
                    {formState.timeSlot} – {endTime}
                  </div>
                ) : (
                  <div
                    className="text-[11px] font-medium italic mt-0.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {isVi ? 'Chưa chọn khung giờ' : 'Select a time slot'}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-start justify-between gap-3">
              <span
                className="inline-flex items-center gap-1.5 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              >
                <Stethoscope className="w-3.5 h-3.5" style={{ color: 'var(--coral)' }} />
                <span>{isVi ? 'Chuyên viên' : 'Specialist'}</span>
              </span>
              <span
                data-testid="summary-specialist"
                className="font-bold text-right"
                style={{ color: 'var(--text)' }}
              >
                {formState.isPreferredStaff && formState.doctorName ? (
                  <>
                    <span>{formState.doctorName}</span>
                    <span className="block text-[10.5px] font-bold text-amber-600 dark:text-amber-300">
                      {isVi ? 'Chọn đích danh (+10%)' : 'Preferred (+10%)'}
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                    <span>{isVi ? 'Tự phân công (0đ)' : 'Auto-assign (0đ)'}</span>
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Transparent Pricing Block */}
          <div
            className="rounded-2xl p-4 space-y-1.5 border"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
            }}
          >
            {multiServicePlan && multiServicePlan.preferredStaffSurcharge > 0 && (
              <div
                className="space-y-1 pb-2 mb-1.5 border-b text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--text-muted)' }}>
                    {isVi ? 'Tạm tính dịch vụ' : 'Services subtotal'}
                  </span>
                  <span className="font-bold tabular-nums" style={{ color: 'var(--text)' }}>
                    {multiServicePlan.baseSubtotal.toLocaleString('vi-VN')}đ
                  </span>
                </div>
                <div className="flex items-center justify-between text-amber-700 dark:text-amber-300">
                  <span>{isVi ? 'Phụ phí đích danh (+10%)' : 'Preferred staff (+10%)'}</span>
                  <span className="font-bold tabular-nums">
                    +{multiServicePlan.preferredStaffSurcharge.toLocaleString('vi-VN')}đ
                  </span>
                </div>
              </div>
            )}
            {appliedVoucherCode && voucherDiscountAmount > 0 && (
              <div
                className="flex items-center justify-between text-xs pb-1.5 text-emerald-700 dark:text-emerald-400 font-bold"
              >
                <span>
                  {isVi
                    ? `Voucher (${appliedVoucherCode})`
                    : `Voucher (${appliedVoucherCode})`}
                </span>
                <span className="tabular-nums">
                  -{voucherDiscountAmount.toLocaleString('vi-VN')}đ
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-2">
              <span
                className="text-xs font-extrabold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {isVi ? 'Chi phí dự kiến' : 'Estimated total'}
              </span>
              <span
                data-testid="summary-estimated-price"
                className="font-heading text-xl sm:text-2xl font-extrabold tabular-nums"
                style={{ color: 'var(--primary)' }}
              >
                {estimatedPriceDisplay}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Giá cuối cùng xác nhận theo cân nặng thực tế của bé tại quầy.'
                : "Final price is confirmed by your pet's actual weight at check-in."}
            </p>
          </div>

          {/* Compact Policy & Support Strip */}
          <div
            className="pt-3 border-t space-y-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text)' }}>
              <RefreshCw className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
              <span>
                {isVi
                  ? `Đổi / hủy miễn phí trước giờ hẹn ≥ ${policies.lateCancelThresholdHours} giờ`
                  : `Free reschedule or cancel ≥ ${policies.lateCancelThresholdHours}h before visit`}
              </span>
            </div>
            <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text)' }}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
              <span>
                {isVi
                  ? 'Hồ sơ y tế & nhắc tiêm đồng bộ tự động'
                  : 'Medical records & vaccine reminders auto-synced'}
              </span>
            </div>

            <div
              className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-bold"
              style={{ color: 'var(--text-muted)' }}
            >
              <a
                href={phoneHref}
                className="inline-flex items-center gap-1.5 hover:underline"
                style={{ color: 'var(--primary)' }}
              >
                <Phone className="w-3.5 h-3.5" style={{ color: 'var(--coral)' }} />
                <span>{clinic.hotline}</span>
              </a>
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-1.5 hover:underline truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--coral)' }} />
                <span className="truncate">{clinic.supportEmail}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
