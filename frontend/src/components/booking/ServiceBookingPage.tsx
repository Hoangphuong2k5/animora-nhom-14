import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Booking, Language, PageId, Pet, UserAccount, Vaccination } from '@/types';
import { PetProfileEntity } from '@/data/petProfilesData';
import {
  createPetApi,
  mapBackendPetToProfileEntity,
  mapSpeciesViToCode,
} from '@/services/animora/petApi';
import { PET_SYNC_EVENT } from '@/utils/medicationReminders';
import {
  useServiceBookingWizard,
  type CounterBookingContext,
} from '@/hooks/booking/useServiceBookingWizard';
import { AddPetModal } from '@/components/pet/profiles/modals/AddPetModal';
import { BookingStepperHeader } from './wizard/BookingStepperHeader';
import { Step1ServiceAndSchedule } from './wizard/Step1ServiceAndSchedule';
import { Step2ContactDetails } from './wizard/Step2ContactDetails';
import { Step3ReviewConfirm } from './wizard/Step3ReviewConfirm';
import { BookingSummarySidebar } from './wizard/BookingSummarySidebar';
import { MobileBookingSummaryBar } from './wizard/MobileBookingSummaryBar';
import { BookingSuccessView } from './wizard/BookingSuccessView';

interface ServiceBookingPageProps {
  lang: Language;
  darkMode?: boolean;
  bookings: Booking[];
  pets: Pet[];
  currentUser: UserAccount | null;
  initialServiceSlug?: string | null;
  isSuccessRoute?: boolean;
  onAddBooking: (booking: Booking) => void;
  onAddPet?: (newPet: Pet, newVaccinations: Vaccination[]) => void;
  onNavigate: (page: PageId) => void;
  onNavigateBookingUrl: (path: string) => void;
  onShowToast?: (text: string) => void;
  onRequireLoginForConfirm?: (
    targetUrl: string,
    serviceSlug: string,
    serviceName: string,
    serviceNameEn: string
  ) => void;
  counterContext?: CounterBookingContext;
  embeddedInPortal?: boolean;
}

export const ServiceBookingPage = ({
  lang,
  darkMode = false,
  bookings,
  pets,
  currentUser,
  initialServiceSlug,
  isSuccessRoute = false,
  onAddBooking,
  onAddPet,
  onNavigate,
  onNavigateBookingUrl,
  onShowToast,
  onRequireLoginForConfirm,
  counterContext,
  embeddedInPortal = false,
}: ServiceBookingPageProps) => {
  const isVi = lang === 'vi';
  const errorTextColor = darkMode ? '#FDA29B' : '#B42318';
  const [isAddPetModalOpen, setIsAddPetModalOpen] = useState(false);

  const honeypotRef = useRef<HTMLInputElement | null>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const serviceGroupRef = useRef<HTMLDivElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const timeSlotGroupRef = useRef<HTMLDivElement | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const petNameInputRef = useRef<HTMLInputElement | null>(null);
  const consentCheckboxRef = useRef<HTMLButtonElement | null>(null);

  const wizard = useServiceBookingWizard({
    lang,
    bookings,
    pets,
    currentUser,
    initialServiceSlug,
    isSuccessRoute,
    refs: {
      honeypotRef,
      stepHeadingRef,
      serviceGroupRef,
      dateInputRef,
      timeSlotGroupRef,
      fullNameInputRef,
      phoneInputRef,
      emailInputRef,
      petNameInputRef,
      consentCheckboxRef,
    },
    onAddBooking,
    onAddPet,
    onNavigateBookingUrl,
    onShowToast,
    onRequireLoginForConfirm,
    counterContext,
  });

  if (wizard.isOnSuccessPath) {
    return (
      <BookingSuccessView
        lang={lang}
        confirmedBooking={wizard.confirmedBooking}
        selectedService={wizard.selectedService}
        formState={wizard.formState}
        currentUser={currentUser}
        copiedCode={wizard.copiedCode}
        onCopyBookingCode={wizard.handleCopyBookingCode}
        onClearDraft={wizard.handleClearDraft}
        onNavigate={onNavigate}
        onNavigateBookingUrl={onNavigateBookingUrl}
      />
    );
  }

  return (
    <div
      data-testid="page-service-booking"
      className={
        embeddedInPortal
          ? 'pb-12'
          : 'min-h-screen pt-24 sm:pt-28 pb-32 min-[960px]:pb-24 shared-container'
      }
    >
      <input
        ref={honeypotRef}
        type="text"
        name="animora_company_hp"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '-9999px',
          opacity: 0,
          pointerEvents: 'none',
        }}
      />

      {counterContext?.isCounterChannel && (
        <div
          data-testid="counter-booking-acting-banner"
          className="mb-6 rounded-2xl border-2 border-[#6B1F2E]/30 dark:border-[#FF7F6B]/40 bg-[#FBF6F7] dark:bg-card p-4 shadow-sm space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="font-bold text-zinc-900 dark:text-foreground flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950">
                Đặt tại quầy
              </span>
              <span>
                Đang đặt cho:{' '}
                <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
                  {counterContext.targetCustomer
                    ? `${counterContext.targetCustomer.fullName} (${counterContext.targetCustomer.phone})`
                    : wizard.formState.fullName
                    ? `${wizard.formState.fullName} (${wizard.formState.phoneDigits})`
                    : 'Chưa chọn khách hàng — Vui lòng tra cứu SĐT ở trên'}
                </strong>
              </span>
            </div>
            <div className="text-xs font-semibold text-zinc-600 dark:text-muted-foreground">
              Kênh: <strong>Tại quầy</strong> • Chế độ:{' '}
              <strong>
                {counterContext.bookingMode === 'walk_in_now'
                  ? 'Làm ngay (Trạng thái đầu: Đã đến)'
                  : 'Hẹn giờ (Trạng thái đầu: Đã xác nhận)'}
              </strong>{' '}
              • Người thao tác: <strong>{counterContext.receptionistName}</strong>
            </div>
          </div>

          {counterContext.violationWarning && (
            <div
              data-testid="counter-violation-warning"
              className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{counterContext.violationWarning}</span>
            </div>
          )}

          {counterContext.isPostpaidLocked && counterContext.postpaidLockReason && (
            <div
              data-testid="counter-postpaid-lock-notice"
              className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{counterContext.postpaidLockReason}</span>
            </div>
          )}
        </div>
      )}

      <header className="mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <span
            data-testid="booking-eyebrow"
            className="inline-flex items-center gap-1.5 uppercase font-bold"
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: 'var(--primary)',
            }}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>{isVi ? 'ĐẶT LỊCH HẸN TRỰC TUYẾN' : 'ONLINE APPOINTMENT'}</span>
          </span>
          <h1
            data-testid="booking-page-title"
            className="font-heading font-extrabold leading-[1.15] tracking-[-0.02em]"
            style={{
              fontSize: 'clamp(26px, 3.2vw, 38px)',
              color: 'var(--primary)',
            }}
          >
            {isVi ? 'Đặt lịch chăm sóc cho bé' : 'Book care for your pet'}
          </h1>
          <p
            data-testid="booking-page-subtitle"
            className="text-sm sm:text-[15px] leading-relaxed font-normal"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi
              ? 'Chọn thú cưng, dịch vụ và khung giờ phù hợp chỉ trong 3 bước gọn nhẹ.'
              : 'Pick your pet, care services, and preferred time slot in 3 quick steps.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--coral)' }} />
            <span>
              {isVi ? '08:00–17:00 (T2–T7 · Nghỉ trưa 12–13h)' : '08:00–17:00 (Mon–Sat · Lunch 12–13h)'}
            </span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
            <span>{isVi ? 'Đổi/hủy miễn phí ≥ 3h' : 'Free change/cancel ≥ 3h'}</span>
          </span>
        </div>
      </header>

      {wizard.draftRestored && (
        <div
          data-testid="booking-draft-banner"
          role="status"
          aria-live="polite"
          className="mb-6 rounded-2xl border px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
            <span>
              {isVi
                ? 'Đã khôi phục bản nháp của bạn'
                : 'Restored your saved booking draft'}
            </span>
          </div>
          <button
            type="button"
            data-testid="clear-booking-draft-btn"
            onClick={wizard.handleClearDraft}
            className="min-h-[36px] px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 underline cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
            style={{ color: 'var(--primary)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isVi ? 'Xóa bản nháp' : 'Clear draft'}</span>
          </button>
        </div>
      )}

      <div className="flex flex-col min-[960px]:flex-row items-start gap-8">
        <div className="w-full min-[960px]:w-[62%] shrink-0">
          <div
            className="rounded-[24px] border p-[20px] sm:p-[32px]"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <BookingStepperHeader
              lang={lang}
              currentStep={wizard.formState.step}
              onGoToStep={wizard.goToStep}
            />

            {wizard.slotTakenAlert && (
              <div
                role="alert"
                aria-live="assertive"
                className="mb-6 p-4 rounded-2xl border flex items-start gap-2.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  borderColor: errorTextColor,
                  color: errorTextColor,
                }}
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{wizard.slotTakenAlert}</span>
              </div>
            )}

            <form onSubmit={wizard.handleFinalSubmit} noValidate>
              {wizard.formState.step === 1 && (
                <Step1ServiceAndSchedule
                  lang={lang}
                  isGuest={!currentUser && !counterContext?.isCounterChannel}
                  formState={wizard.formState}
                  selectedService={wizard.selectedService}
                  selectedSavedPet={wizard.selectedSavedPet}
                  resolvedPetSpecies={wizard.resolvedPetSpecies}
                  petWeightKg={wizard.parsedPetWeightKg}
                  multiServicePlan={wizard.multiServicePlan}
                  onToggleExtraService={wizard.toggleExtraService}
                  pets={pets}
                  bookings={bookings}
                  liveDoctors={wizard.liveDoctors}
                  todayIso={wizard.todayIso}
                  maxDateIso={wizard.maxDateIso}
                  viDateText={wizard.viDateText}
                  quickDates={wizard.quickDates}
                  timeSlots={wizard.timeSlots}
                  availableSlotsCount={wizard.availableSlotsCount}
                  step1Submitted={wizard.step1Submitted}
                  step1Errors={wizard.step1Errors}
                  errorTextColor={errorTextColor}
                  stepHeadingRef={stepHeadingRef}
                  serviceGroupRef={serviceGroupRef}
                  dateInputRef={dateInputRef}
                  timeSlotGroupRef={timeSlotGroupRef}
                  onUpdateField={wizard.updateField}
                  onSelectSavedPet={wizard.handleSelectSavedPet}
                  onOpenAddPetModal={() => setIsAddPetModalOpen(true)}
                  onClearSlotTakenAlert={() => wizard.setSlotTakenAlert(null)}
                />
              )}

              {wizard.formState.step === 2 && (
                <Step2ContactDetails
                  lang={lang}
                  formState={wizard.formState}
                  selectedSavedPet={
                    pets.find((p) => p.id === wizard.formState.selectedSavedPetId) ?? null
                  }
                  isPhoneFocused={wizard.isPhoneFocused}
                  touched={wizard.touched}
                  step2Submitted={wizard.step2Submitted}
                  step2Errors={wizard.step2Errors}
                  errorTextColor={errorTextColor}
                  stepHeadingRef={stepHeadingRef}
                  fullNameInputRef={fullNameInputRef}
                  phoneInputRef={phoneInputRef}
                  emailInputRef={emailInputRef}
                  petNameInputRef={petNameInputRef}
                  onChangePet={() => wizard.goToStep(1)}
                  onOpenAddPetModal={
                    currentUser ? () => setIsAddPetModalOpen(true) : undefined
                  }
                  onUpdateField={wizard.updateField}
                  onMarkTouched={(field) =>
                    wizard.setTouched((prev) => ({ ...prev, [field]: true }))
                  }
                  onPhoneChange={wizard.handlePhoneChange}
                  onPhonePaste={wizard.handlePhonePaste}
                  onPhoneFocus={wizard.handlePhoneFocus}
                  onPhoneBlur={wizard.handlePhoneBlur}
                />
              )}

              {wizard.formState.step === 3 && (
                <Step3ReviewConfirm
                  lang={lang}
                  formState={wizard.formState}
                  selectedService={wizard.selectedService}
                  multiServicePlan={wizard.multiServicePlan}
                  estimatedPriceDisplay={wizard.estimatedPriceDisplay}
                  submitError={wizard.submitError}
                  step3Submitted={wizard.step3Submitted}
                  errorTextColor={errorTextColor}
                  stepHeadingRef={stepHeadingRef}
                  consentCheckboxRef={consentCheckboxRef}
                  onGoToStep={wizard.goToStep}
                  onUpdateField={wizard.updateField}
                  isPostpaidLocked={wizard.effectiveIsPostpaidLocked}
                  postpaidLockReason={wizard.effectivePostpaidLockReason}
                  violationAssessment={wizard.violationAssessment}
                  currentUser={currentUser}
                  customerPhone={wizard.customerPhoneForViolation}
                  appliedVoucherCode={wizard.appliedVoucherCode}
                  voucherDiscountAmount={wizard.voucherDiscountAmount}
                  onBehalfOfCustomer={Boolean(counterContext?.isCounterChannel)}
                />
              )}

              <MobileBookingSummaryBar
                lang={lang}
                selectedService={wizard.selectedService}
                multiServicePlan={wizard.multiServicePlan}
                formState={wizard.formState}
                estimatedPriceDisplay={wizard.estimatedPriceDisplay}
                mobileSummaryOpen={wizard.mobileSummaryOpen}
                onToggleMobileSummary={() =>
                  wizard.setMobileSummaryOpen((prev) => !prev)
                }
              />

              <div
                className="mt-6 pt-5 border-t flex flex-wrap items-center justify-between gap-3"
                style={{ borderColor: 'var(--border)' }}
              >
                {wizard.formState.step > 1 ? (
                  <button
                    type="button"
                    data-testid="wizard-back-btn"
                    onClick={() =>
                      wizard.goToStep((wizard.formState.step - 1) as 1 | 2)
                    }
                    className="btn-secondary min-h-[44px] px-5 py-2.5 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{isVi ? 'Quay lại' : 'Back'}</span>
                  </button>
                ) : (
                  <div />
                )}

                {wizard.formState.step === 1 && (
                  <button
                    type="button"
                    data-testid="wizard-continue-step-1"
                    onClick={wizard.handleContinueFromStep1}
                    className="btn-primary min-h-[46px] px-7 py-2.5 text-sm sm:text-[15px] font-bold inline-flex items-center gap-2 shadow-md cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
                  >
                    <span>{isVi ? 'Tiếp tục: Thông tin liên hệ' : 'Continue: Your details'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {wizard.formState.step === 2 && (
                  <button
                    type="button"
                    data-testid="wizard-continue-step-2"
                    onClick={wizard.handleContinueFromStep2}
                    className="btn-primary min-h-[46px] px-7 py-2.5 text-sm sm:text-[15px] font-bold inline-flex items-center gap-2 shadow-md cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
                  >
                    <span>{isVi ? 'Tiếp tục: Xác nhận lịch' : 'Continue: Review'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {wizard.formState.step === 3 && (
                  <button
                    type="submit"
                    data-testid="wizard-submit-btn"
                    disabled={wizard.isSubmitting}
                    className="btn-primary min-h-[46px] px-8 py-2.5 text-sm sm:text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
                  >
                    {wizard.isSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>
                      {!currentUser && !counterContext?.isCounterChannel
                        ? isVi
                          ? 'Đăng nhập & xác nhận lịch'
                          : 'Sign in & confirm booking'
                        : !counterContext?.isCounterChannel &&
                            (wizard.formState.paymentTiming ||
                              wizard.selectedService.defaultPaymentTiming) === 'prepaid'
                          ? wizard.isSubmitting
                            ? isVi
                              ? 'Đang chuyển sang PayOS...'
                              : 'Redirecting to PayOS...'
                            : isVi
                              ? 'Xác nhận & Thanh toán PayOS'
                              : 'Confirm & Pay via PayOS'
                          : wizard.isSubmitting
                            ? isVi
                              ? 'Đang xác nhận...'
                              : 'Confirming...'
                            : isVi
                              ? 'Xác nhận đặt lịch'
                              : 'Confirm booking'}
                    </span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        <BookingSummarySidebar
          lang={lang}
          selectedService={wizard.selectedService}
          selectedSavedPet={wizard.selectedSavedPet}
          resolvedPetSpecies={wizard.resolvedPetSpecies}
          petWeightKg={wizard.parsedPetWeightKg}
          multiServicePlan={wizard.multiServicePlan}
          formState={wizard.formState}
          estimatedPriceDisplay={wizard.estimatedPriceDisplay}
          appliedVoucherCode={wizard.appliedVoucherCode}
          voucherDiscountAmount={wizard.voucherDiscountAmount}
        />
      </div>

      <AddPetModal
        open={isAddPetModalOpen}
        lang={lang}
        onOpenChange={setIsAddPetModalOpen}
        onAddNewPet={async (created: PetProfileEntity) => {
          if (!currentUser) {
            throw new Error(
              isVi
                ? 'Vui lòng đăng nhập để tạo và lưu hồ sơ thú cưng vào tài khoản.'
                : 'Please sign in to create and save a pet profile to your account.'
            );
          }

          const weightNum = Number.parseFloat(
            String(created.weight || '').replace(/[^\d.,]/g, '').replace(',', '.')
          );

          try {
            const savedDto = await createPetApi({
              name: created.name.trim(),
              species_code: mapSpeciesViToCode(created.species),
              breed: created.breed?.trim() || null,
              gender: created.gender === 'Cái' ? 'FEMALE' : 'MALE',
              birth_date: created.birthDate || null,
              coat_color: created.coatColor || null,
              avatar_url: created.photo || null,
              weight_kg: Number.isFinite(weightNum) && weightNum > 0 ? weightNum : null,
              allergies:
                created.allergies && created.allergies !== 'Không có'
                  ? created.allergies
                  : null,
              special_behaviors: created.specialBehavior || null,
              neutered_status: created.neutered ? 'NEUTERED' : 'INTACT',
              notes: created.note || null,
            });
            const resolvedPet = mapBackendPetToProfileEntity(
              savedDto,
              currentUser.fullName || 'Khách hàng Animora'
            ).profile;
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new Event(PET_SYNC_EVENT));
            }
            onAddPet?.(resolvedPet, []);
            wizard.handleSelectSavedPet(resolvedPet);
            setIsAddPetModalOpen(false);
          } catch (err) {
            const message =
              err instanceof Error && err.message
                ? err.message
                : isVi
                  ? 'Không thể lưu hồ sơ thú cưng lên máy chủ. Vui lòng thử lại.'
                  : 'Could not save the pet profile to the server. Please try again.';
            onShowToast?.(message);
            throw new Error(message);
          }
        }}
      />
    </div>
  );
};
