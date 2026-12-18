import React from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Coffee,
  Plus,
  Sun,
  Sunset,
} from 'lucide-react';
import { Booking, Language, Pet } from '@/types';
import { formatServicePrice, ServiceEntity } from '@/data/servicesData';
import { getActivePets } from '@/data/petProfilesData';
import { useSyncedActiveServices } from '@/hooks/booking/useSyncedActiveServices';
import {
  BOOKING_PET_TYPES,
  calculateServiceEndTime,
  estimateServicePrice,
  findNextAvailableDate,
  formatEstimatedPriceText,
  formatIsoDateForDisplay,
  getWeightRangesForSpecies,
  TimeSlotAvailability,
} from '@/data/serviceBookingData';
import { ServiceBookingDraft } from '@/hooks/booking/useServiceBookingWizard';
import type { WizardMultiServicePlan } from '@/hooks/booking/bookingWizardPricing';
import type { LiveDoctorDirectoryItem } from '@/services/animora/doctorApi';
import { ServiceIcon } from '../shared/ServiceIcon';
import { EmptyPetBookingCard } from './EmptyPetBookingCard';
import { MultiServiceCartSection } from './MultiServiceCartSection';
import { PreferredStaffSelector } from './PreferredStaffSelector';

interface QuickDateItem {
  iso: string;
  offset: number;
  closed: boolean;
  allFull: boolean;
  displayShort: string;
}

interface Step1ServiceAndScheduleProps {
  lang: Language;
  isGuest?: boolean;
  formState: ServiceBookingDraft;
  selectedService: ServiceEntity;
  selectedSavedPet?: Pet | null;
  resolvedPetSpecies?: string;
  petWeightKg?: number;
  multiServicePlan?: WizardMultiServicePlan;
  onToggleExtraService?: (slug: string) => void;
  pets: Pet[];
  bookings: Booking[];
  liveDoctors?: LiveDoctorDirectoryItem[];
  todayIso: string;
  maxDateIso: string;
  viDateText: string;
  quickDates: QuickDateItem[];
  timeSlots: TimeSlotAvailability[];
  availableSlotsCount: number;
  step1Submitted: boolean;
  step1Errors: { service?: string; date?: string; timeSlot?: string };
  errorTextColor: string;
  stepHeadingRef: React.RefObject<HTMLHeadingElement | null>;
  serviceGroupRef: React.RefObject<HTMLDivElement | null>;
  dateInputRef: React.RefObject<HTMLInputElement | null>;
  timeSlotGroupRef: React.RefObject<HTMLDivElement | null>;
  onUpdateField: <K extends keyof ServiceBookingDraft>(
    key: K,
    value: ServiceBookingDraft[K]
  ) => void;
  onSelectSavedPet: (pet: Pet | 'new') => void;
  onOpenAddPetModal?: () => void;
  onClearSlotTakenAlert: () => void;
}

const SectionLabel = ({
  index,
  title,
  meta,
}: {
  index: number;
  title: string;
  meta?: string;
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2">
    <div className="flex items-center gap-2">
      <span
        className="w-5 h-5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shrink-0"
        style={{
          backgroundColor: 'var(--primary)',
          color: 'var(--on-primary)',
        }}
      >
        {index}
      </span>
      <span className="text-sm font-extrabold" style={{ color: 'var(--text)' }}>
        {title}
      </span>
    </div>
    {meta && (
      <span className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
        {meta}
      </span>
    )}
  </div>
);

export const Step1ServiceAndSchedule = ({
  lang,
  isGuest = false,
  formState,
  selectedService,
  selectedSavedPet,
  resolvedPetSpecies,
  petWeightKg,
  multiServicePlan,
  onToggleExtraService,
  pets,
  bookings,
  liveDoctors,
  todayIso,
  maxDateIso,
  viDateText,
  quickDates,
  timeSlots,
  availableSlotsCount,
  step1Submitted,
  step1Errors,
  errorTextColor,
  stepHeadingRef,
  serviceGroupRef,
  dateInputRef,
  timeSlotGroupRef,
  onUpdateField,
  onSelectSavedPet,
  onOpenAddPetModal,
  onClearSlotTakenAlert,
}: Step1ServiceAndScheduleProps) => {
  const isVi = lang === 'vi';
  const activeServices = useSyncedActiveServices();
  const activePets = getActivePets(pets);

  const pricingPet =
    selectedSavedPet ??
    activePets.find((p) => p.id === formState.selectedSavedPetId) ??
    null;
  const pricingSpecies =
    pricingPet?.species || resolvedPetSpecies || formState.petType;
  const hasResolvedPet = Boolean(pricingPet) || Boolean(petWeightKg);
  const petPricingBadge = pricingPet
    ? isVi
      ? `Giá cho ${pricingPet.name} (${pricingPet.species}${petWeightKg ? ` · ${petWeightKg}kg` : ''})`
      : `Pricing for ${pricingPet.name} (${pricingPet.species}${petWeightKg ? ` · ${petWeightKg}kg` : ''})`
    : hasResolvedPet
      ? isVi
        ? `Giá tạm tính (${pricingSpecies}${petWeightKg ? ` · ${petWeightKg}kg` : ''})`
        : `Estimated (${pricingSpecies}${petWeightKg ? ` · ${petWeightKg}kg` : ''})`
      : isVi
        ? 'Giá khởi điểm 4 loài · Chọn bé để xem giá chính xác'
        : 'Starting price (4 species) · Select a pet for exact pricing';

  const durationMinutes =
    multiServicePlan?.totalDurationMinutes || selectedService.durationMinutes || 45;
  const selectedEndTime = formState.timeSlot
    ? calculateServiceEndTime(formState.timeSlot, durationMinutes)
    : '';

  const morningSlots = timeSlots.filter(
    (s) => s.time < '12:00' && s.reasonVi !== 'Nghỉ trưa'
  );
  const afternoonSlots = timeSlots.filter(
    (s) => s.time >= '13:00' && s.reasonVi !== 'Nghỉ trưa'
  );

  const renderSlotButton = (slot: TimeSlotAvailability) => {
    const isSelected = !slot.disabled && formState.timeSlot === slot.time;
    const slotEndTime = calculateServiceEndTime(slot.time, durationMinutes);
    const tooltipText = slot.disabled
      ? isVi
        ? slot.reasonVi || 'Hết chỗ'
        : slot.reasonEn || 'Full'
      : isVi
      ? `${slot.time} đến ${slotEndTime} (${durationMinutes} phút)`
      : `${slot.time} to ${slotEndTime} (${durationMinutes} mins)`;

    return (
      <button
        key={slot.time}
        type="button"
        role="radio"
        aria-checked={isSelected}
        disabled={slot.disabled}
        title={tooltipText}
        data-testid={`time-slot-${slot.time}`}
        onClick={() => {
          if (!slot.disabled) {
            onClearSlotTakenAlert();
            onUpdateField('timeSlot', slot.time);
          }
        }}
        className={`h-[44px] px-2 rounded-xl border flex flex-col items-center justify-center transition-all tabular-nums focus-visible:outline-2 focus-visible:outline-[#FF7F6B] focus-visible:outline-offset-2 ${
          slot.disabled
            ? 'opacity-35 cursor-not-allowed line-through'
            : 'cursor-pointer hover:border-(--primary)'
        }`}
        style={{
          backgroundColor: isSelected
            ? 'var(--primary)'
            : slot.disabled
            ? 'var(--surface-2)'
            : 'var(--bg)',
          color: isSelected ? 'var(--on-primary)' : 'var(--text)',
          borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
        }}
      >
        <span className="font-extrabold text-xs sm:text-[13px] leading-tight">
          {slot.time}
        </span>
        {!slot.disabled && (
          <span
            className="text-[9.5px] font-semibold leading-none mt-0.5 tracking-tight"
            style={{
              color: isSelected ? 'var(--on-primary)' : 'var(--text-muted)',
              opacity: isSelected ? 0.85 : 1,
            }}
          >
            – {slotEndTime}
          </span>
        )}
      </button>
    );
  };

  return (
    <div data-testid="booking-step-1" className="space-y-6">
      <div className="border-b pb-3.5" style={{ borderColor: 'var(--border)' }}>
        <h2
          ref={stepHeadingRef}
          tabIndex={-1}
          className="font-heading text-xl sm:text-2xl font-extrabold focus:outline-none"
          style={{ color: 'var(--primary)' }}
        >
          {isVi ? 'Bước 1: Dịch vụ & khung giờ' : 'Step 1: Service & time slot'}
        </h2>
      </div>

      {/* ① Chọn bé cưng */}
      <section className="space-y-2.5">
        <SectionLabel
          index={1}
          title={isGuest ? (isVi ? 'Loài & cân nặng bé cưng' : 'Pet species & weight') : (isVi ? 'Chọn bé cưng' : 'Choose your pet')}
          meta={
            isGuest
              ? isVi
                ? 'Chọn để xem đúng khung giá · Chưa cần đăng nhập'
                : 'Select for accurate pricing · No sign-in required'
              : activePets.length === 0
                ? isVi
                  ? 'Khách mới · Có thể điền nhanh ở Bước 2'
                  : 'New account · Quick fill in Step 2'
                : isVi
                  ? `${activePets.length} bé trong hồ sơ`
                  : `${activePets.length} saved pets`
          }
        />
        {isGuest ? (
          <div
            data-testid="guest-pet-selector"
            className="rounded-2xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex flex-wrap gap-2">
              {BOOKING_PET_TYPES.map((pt) => {
                const active = formState.petType === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    data-testid={`guest-pet-type-${pt.id}`}
                    onClick={() => {
                      onUpdateField('petType', pt.id);
                      const validWeights = getWeightRangesForSpecies(pt.id);
                      if (
                        validWeights.length > 0 &&
                        !validWeights.some((w) => w.id === formState.weightRange)
                      ) {
                        onUpdateField('weightRange', validWeights[0].id);
                      }
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-full border text-xs sm:text-sm font-bold transition-all cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                      color: active ? 'var(--on-primary)' : 'var(--text)',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                    }}
                  >
                    {isVi ? pt.labelVi : pt.labelEn}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="text-xs font-bold mr-1"
                style={{ color: 'var(--text-muted)' }}
              >
                {isVi ? 'Cân nặng ước tính:' : 'Est. weight:'}
              </span>
              {getWeightRangesForSpecies(formState.petType).map((w) => {
                const active = formState.weightRange === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdateField('weightRange', w.id)}
                    className="min-h-[34px] px-3 py-1 rounded-full border text-xs font-bold transition-all cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--surface-2)' : 'var(--surface)',
                      color: active ? 'var(--primary)' : 'var(--text-muted)',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                    }}
                  >
                    {isVi ? w.labelVi : w.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        ) : activePets.length === 0 ? (
          <EmptyPetBookingCard
            lang={lang}
            onOpenAddPetModal={() =>
              onOpenAddPetModal ? onOpenAddPetModal() : onSelectSavedPet('new')
            }
          />
        ) : (
        <div className="flex flex-wrap items-center gap-2">
          {activePets.map((p) => {
            const isSelected = formState.selectedSavedPetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`saved-pet-pill-${p.id}`}
                onClick={() => onSelectSavedPet(p)}
                className="min-h-[42px] pl-1.5 pr-3.5 py-1 rounded-full border text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#FF7F6B] focus-visible:outline-offset-2"
                style={{
                  backgroundColor: isSelected ? 'var(--primary)' : 'var(--bg)',
                  color: isSelected ? 'var(--on-primary)' : 'var(--text)',
                  borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                }}
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={p.photo}
                  alt={p.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src =
                      '/assets/images/about_fluffy_cat_1793177483392.jpg';
                  }}
                  className="w-7 h-7 rounded-full object-cover shrink-0 border"
                  style={{
                    borderColor: isSelected ? 'var(--on-primary)' : 'var(--border)',
                  }}
                />
                <span>{p.name}</span>
                {p.species && (
                  <span
                    className="text-[10.5px] font-semibold opacity-75"
                  >
                    · {p.species}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            data-testid="saved-pet-pill-new"
            onClick={() =>
              onOpenAddPetModal ? onOpenAddPetModal() : onSelectSavedPet('new')
            }
            className="min-h-[42px] px-3.5 py-1 rounded-full border border-dashed text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap hover:border-(--primary)"
            style={{
              backgroundColor:
                formState.selectedSavedPetId === 'new'
                  ? 'var(--primary)'
                  : 'transparent',
              color:
                formState.selectedSavedPetId === 'new'
                  ? 'var(--on-primary)'
                  : 'var(--primary)',
              borderColor: 'var(--primary)',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isVi ? 'Bé mới' : 'New pet'}</span>
          </button>
        </div>
        )}
      </section>

      {/* ② Chọn dịch vụ chăm sóc */}
      <section
        ref={serviceGroupRef}
        tabIndex={-1}
        role="radiogroup"
        aria-labelledby="label-choose-service"
        aria-required="true"
        className="space-y-3 pt-5 border-t"
        style={{ borderColor: 'var(--border)' }}
      >
        <div id="label-choose-service">
          <SectionLabel
            index={2}
            title={isVi ? 'Chọn dịch vụ chăm sóc *' : 'Choose care service *'}
            meta={petPricingBadge}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeServices.map((srv) => {
            const isSelected = formState.serviceSlug === srv.slug;
            const priceText = hasResolvedPet
              ? formatServicePrice(
                  estimateServicePrice(
                    srv,
                    formState.weightRange,
                    pricingSpecies,
                    petWeightKg
                  )
                )
              : formatEstimatedPriceText(srv, undefined, lang);

            return (
              <label
                key={srv.slug}
                data-testid={`service-option-${srv.slug}`}
                className="relative rounded-2xl p-3.5 flex items-center gap-3 transition-all cursor-pointer select-none focus-within:outline-2 focus-within:outline-[#FF7F6B] focus-within:outline-offset-2"
                style={{
                  backgroundColor: isSelected ? 'var(--surface-2)' : 'var(--bg)',
                  border: isSelected
                    ? '2px solid var(--primary)'
                    : '1px solid var(--border)',
                }}
              >
                <input
                  type="radio"
                  name="serviceSlug"
                  value={srv.slug}
                  checked={isSelected}
                  onChange={() => {
                    onUpdateField('serviceSlug', srv.slug);
                    onUpdateField('doctorId', '');
                    onUpdateField('doctorName', '');
                    onUpdateField('isPreferredStaff', false);
                  }}
                  className="sr-only"
                />
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: isSelected ? 'var(--primary)' : 'var(--surface-2)',
                    color: isSelected ? 'var(--on-primary)' : 'var(--primary)',
                  }}
                >
                  <ServiceIcon type={srv.icon} className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0 pr-5">
                  <span
                    className="block font-heading text-sm sm:text-[15px] font-bold leading-snug truncate"
                    style={{ color: 'var(--text)' }}
                  >
                    {srv.name[lang]}
                  </span>
                  <div className="flex items-center gap-2 mt-0.5 text-xs">
                    <span className="font-extrabold" style={{ color: 'var(--primary)' }}>
                      {priceText}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>·</span>
                    <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                      {srv.duration[lang]}
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center absolute top-3 right-3"
                    style={{
                      backgroundColor: 'var(--primary)',
                      color: 'var(--on-primary)',
                    }}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </label>
            );
          })}
        </div>

        {multiServicePlan && onToggleExtraService && (
          <MultiServiceCartSection
            lang={lang}
            primaryServiceSlug={selectedService.slug}
            extraServiceSlugs={formState.extraServiceSlugs ?? []}
            activeServices={activeServices}
            plan={multiServicePlan}
            petSpecies={pricingSpecies}
            weightRange={formState.weightRange}
            petWeightKg={petWeightKg}
            hasResolvedPet={hasResolvedPet}
            onToggleExtraService={onToggleExtraService}
          />
        )}

        {step1Submitted && step1Errors.service && (
          <p
            role="alert"
            aria-live="polite"
            className="text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            style={{ color: errorTextColor }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{step1Errors.service}</span>
          </p>
        )}
      </section>

      {/* ③ Chọn ngày & khung giờ hẹn (chia rõ Ca Sáng / Nghỉ trưa / Ca Chiều) */}
      <section
        ref={timeSlotGroupRef}
        tabIndex={-1}
        className="space-y-3.5 pt-5 border-t"
        style={{ borderColor: 'var(--border)' }}
      >
        <SectionLabel
          index={3}
          title={isVi ? 'Chọn ngày & khung giờ *' : 'Choose date & time *'}
          meta={
            isVi
              ? `Đặt trước ≥ ${selectedService.minAdvanceHours}h · 08:00–17:00 (Nghỉ CN)`
              : `Book ≥ ${selectedService.minAdvanceHours}h ahead · 08:00–17:00 (Sun closed)`
          }
        />

        {selectedService.slug === 'nha-khoa-thu-nho' && (
          <p
            className="text-xs font-semibold px-3 py-2 rounded-xl border"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--primary)',
            }}
          >
            {isVi
              ? 'Lưu ý chuẩn bị: Bé cần nhịn ăn/uống theo hướng dẫn trước giờ hẹn nha khoa.'
              : 'Prep note: Please fast your pet per clinic instructions before dental care.'}
          </p>
        )}

        {/* Date Picker + Quick Dates */}
        <div className="space-y-2">
          <div className="relative rounded-xl focus-within:ring-2 focus-within:ring-[#FF7F6B] focus-within:ring-offset-1">
            <div
              aria-hidden="true"
              className="w-full h-[44px] px-3.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors pointer-events-none"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor:
                  step1Submitted && step1Errors.date
                    ? errorTextColor
                    : 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Calendar className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
                <span
                  data-testid="booking-date-formatted"
                  className="font-bold text-sm tabular-nums truncate"
                >
                  {(() => {
                    const formatted =
                      formatIsoDateForDisplay(formState.date, lang) || viDateText;
                    if (!formState.date) return formatted;
                    const dt = new Date(`${formState.date}T00:00:00`);
                    if (Number.isNaN(dt.getTime())) return formatted;
                    const weekday = dt.toLocaleDateString(
                      isVi ? 'vi-VN' : 'en-US',
                      { weekday: 'long' }
                    );
                    return `${weekday}, ${formatted}`;
                  })()}
                </span>
              </span>
              <span
                className="text-xs font-bold px-2.5 py-1 rounded-full shrink-0"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  color: 'var(--primary)',
                }}
              >
                {isVi ? 'Đổi ngày' : 'Change'}
              </span>
            </div>

            <input
              ref={dateInputRef}
              id="booking-date-input"
              data-testid="booking-date-input"
              type="date"
              lang={lang === 'vi' ? 'vi-VN' : 'en-US'}
              min={todayIso}
              max={maxDateIso}
              value={formState.date}
              aria-label={isVi ? 'Ngày đặt lịch' : 'Appointment date'}
              aria-required="true"
              onChange={(e) => {
                onClearSlotTakenAlert();
                onUpdateField('date', e.target.value);
              }}
              onClick={(e) => {
                const el = e.currentTarget as HTMLInputElement & {
                  showPicker?: () => void;
                };
                el.showPicker?.();
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {quickDates.map((d) => {
              const isSelected = formState.date === d.iso;
              const shortDateLabel = (() => {
                const dt = new Date(`${d.iso}T00:00:00`);
                if (Number.isNaN(dt.getTime())) return d.displayShort;
                return isVi
                  ? `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`
                  : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
              })();
              return (
                <button
                  key={d.iso}
                  type="button"
                  disabled={d.closed}
                  data-testid={`quick-date-${d.offset}`}
                  onClick={() => {
                    onClearSlotTakenAlert();
                    onUpdateField('date', d.iso);
                  }}
                  title={
                    d.closed
                      ? isVi
                        ? 'Ngày nghỉ định kỳ'
                        : 'Closed day'
                      : d.allFull
                      ? isVi
                        ? 'Đã kín lịch'
                        : 'Fully booked'
                      : undefined
                  }
                  className={`h-[34px] px-3 rounded-full border text-xs font-bold shrink-0 whitespace-nowrap transition-all ${
                    d.closed
                      ? 'opacity-40 cursor-not-allowed line-through'
                      : d.allFull && !isSelected
                        ? 'opacity-70 cursor-pointer hover:border-(--primary)'
                        : 'cursor-pointer hover:border-(--primary)'
                  }`}
                  style={{
                    backgroundColor: isSelected ? 'var(--primary)' : 'var(--bg)',
                    color: isSelected ? 'var(--on-primary)' : 'var(--text)',
                    borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                  }}
                >
                  {d.offset === 0
                    ? isVi
                      ? `Hôm nay (${shortDateLabel})`
                      : `Today (${shortDateLabel})`
                    : d.offset === 1
                    ? isVi
                      ? `Ngày mai (${shortDateLabel})`
                      : `Tomorrow (${shortDateLabel})`
                    : shortDateLabel}
                  {d.closed
                    ? isVi
                      ? ' · Nghỉ'
                      : ' · Off'
                    : d.allFull
                      ? isVi
                        ? ' · Kín lịch'
                        : ' · Full'
                      : ''}
                </button>
              );
            })}
          </div>
        </div>

        {step1Submitted && step1Errors.date && (
          <p
            role="alert"
            aria-live="polite"
            className="text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            style={{ color: errorTextColor }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{step1Errors.date}</span>
          </p>
        )}

        {/* AM / Lunch / PM Time Slots */}
        {availableSlotsCount === 0 ? (
          <div
            data-testid="no-slots-message"
            className="rounded-2xl border p-5 text-center space-y-2.5"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
            }}
          >
            <p className="font-bold text-sm sm:text-base" style={{ color: 'var(--text)' }}>
              {isVi
                ? 'Hiện chưa có khung giờ trống trong ngày này'
                : 'No slots available on this day'}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Tất cả khung giờ đã kín lịch hoặc phòng khám nghỉ định kỳ.'
                : 'All time slots are booked or the clinic is closed.'}
            </p>
            <button
              type="button"
              data-testid="try-next-day-btn"
              onClick={() => {
                const nextOpen = findNextAvailableDate(
                  formState.date,
                  bookings,
                  new Date()
                );
                onUpdateField('date', nextOpen);
              }}
              className="btn-primary min-h-[38px] px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>
                {isVi ? 'Chuyển sang ngày trống gần nhất' : 'Jump to next available day'}
              </span>
            </button>
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label={isVi ? 'Giờ hẹn' : 'Time slot'}
            className="space-y-3"
          >
            {morningSlots.length > 0 && (
              <div className="space-y-1.5">
                <div
                  className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>{isVi ? 'Buổi sáng (08:00 – 11:30)' : 'Morning (08:00 – 11:30)'}</span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {morningSlots.map(renderSlotButton)}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              <div className="flex-1 border-t border-dashed" style={{ borderColor: 'var(--border)' }} />
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--surface-2)' }}>
                <Coffee className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                <span>{isVi ? 'Nghỉ trưa 12:00 – 13:00' : 'Lunch break 12:00 – 13:00'}</span>
              </span>
              <div className="flex-1 border-t border-dashed" style={{ borderColor: 'var(--border)' }} />
            </div>

            {afternoonSlots.length > 0 && (
              <div className="space-y-1.5">
                <div
                  className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Sunset className="w-3.5 h-3.5" style={{ color: 'var(--coral)' }} />
                  <span>{isVi ? 'Buổi chiều (13:00 – 16:30)' : 'Afternoon (13:00 – 16:30)'}</span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {afternoonSlots.map(renderSlotButton)}
                </div>
              </div>
            )}
          </div>
        )}

        {formState.timeSlot && (
          <div
            data-testid="selected-schedule-banner"
            className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--text)' }}>
              <Clock className="w-4 h-4 shrink-0" style={{ color: 'var(--coral)' }} />
              <span>
                {isVi ? 'Khung giờ dự kiến:' : 'Scheduled window:'}{' '}
                <strong style={{ color: 'var(--primary)' }}>
                  {formState.timeSlot} – {selectedEndTime}
                </strong>{' '}
                <span className="opacity-75">
                  ({durationMinutes} {isVi ? 'phút' : 'min'})
                </span>
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Vui lòng đưa bé đến trước 10 phút'
                : 'Please arrive 10 mins early'}
            </span>
          </div>
        )}

        {step1Submitted && step1Errors.timeSlot && (
          <p
            role="alert"
            aria-live="polite"
            className="text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            style={{ color: errorTextColor }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{step1Errors.timeSlot}</span>
          </p>
        )}
      </section>

      {/* ④ Phân công Bác sĩ / Chuyên viên */}
      <section
        className="space-y-3 pt-5 border-t"
        style={{ borderColor: 'var(--border)' }}
      >
        <SectionLabel
          index={4}
          title={
            isVi
              ? 'Bác sĩ / Chuyên viên phụ trách'
              : 'Doctor / Specialist assignment'
          }
          meta={isVi ? 'Mặc định 0đ phụ phí' : 'Auto-assign free'}
        />
        <PreferredStaffSelector
          lang={lang}
          selectedService={selectedService}
          bookings={bookings}
          liveDoctors={liveDoctors}
          doctorId={formState.doctorId}
          isPreferredStaff={Boolean(formState.isPreferredStaff)}
          onSelectAutoAssign={() => {
            onUpdateField('isPreferredStaff', false);
            onUpdateField('doctorId', '');
            onUpdateField('doctorName', '');
          }}
          onSelectPreferredDoctor={(docId, docName) => {
            onUpdateField('isPreferredStaff', true);
            onUpdateField('doctorId', docId);
            onUpdateField('doctorName', docName);
          }}
        />
      </section>
    </div>
  );
};
