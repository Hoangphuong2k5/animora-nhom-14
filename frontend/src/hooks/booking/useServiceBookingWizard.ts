import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Booking,
  BookingPetTypeId,
  BookingPreferredContact,
  BookingWeightRangeId,
  Language,
  Pet,
  UserAccount,
  Vaccination,
} from '@/types';
import {
  ServiceEntity,
  resolveServicePaymentTiming,
} from '@/data/servicesData';
import { usePublicServicesCatalog } from './useSyncedActiveServices';
import { getActivePets } from '@/data/petProfilesData';
import {
  computeWizardMultiServicePlan,
  evaluateWizardCustomerViolation,
} from './bookingWizardPricing';
import { getScopedBookingDraftStorageKey } from '@/policies/petOwnerScope';
import { canUseVoucherRole } from '@/sync/voucherSync';
import { validateVoucherApi } from '@/services/animora/orderApi';
import {
  fetchPublicDoctors,
  type LiveDoctorDirectoryItem,
} from '@/services/animora/doctorApi';
import {
  createCounterBookingApi,
  createWalkInCustomerApi,
  lookupCustomerByPhoneApi,
  quickCreatePetApi,
} from '@/services/animora/receptionistApi';
import {
  createBookingApi,
  fetchBackendMyPetsForLookup,
  fetchBackendServicesForLookup,
  fetchBookingAvailabilityApi,
  fetchBookingDetailApi,
  mapBackendBookingToFrontend,
  type BackendBookingDTO,
} from '@/services/animora/bookingApi';
import { createPetApi, mapBackendPetToPet, mapSpeciesViToCode } from '@/services/animora/petApi';
import { createPayosPaymentLinkApi } from '@/services/animora/paymentApi';
import { isBusinessConflictOrValidationError } from '@/services/animora/apiClient';
import {
  TIME_SLOT_CONFIG,
  mapWeightStringToRangeId,
  resolveServiceBySlugOrName,
  resolveServiceSlugQuery,
  formatEstimatedPriceText,
  getSafeNow,
  getTodayLocalIso,
  addDaysToIso,
  formatIsoDateForDisplay,
  isDateClosed,
  validateBookingDate,
  getTimeSlotsForDate,
  findNextAvailableDate,
  cleanBookingPhoneDigits,
  validateBookingPhoneDigits,
  validateBookingFullName,
  validateBookingPetName,
  validateBookingPetType,
  resolveSavedPetProfileDetails,
} from '@/data/serviceBookingData';

const QUICK_BOOKING_PREFILL_KEY = 'animora_quick_booking_prefill_v1';
const GUEST_BOOKING_DRAFT_KEY = 'animora_guest_booking_draft_v1';

export interface ServiceBookingDraft {
  serviceSlug: string;
  extraServiceSlugs?: string[];
  doctorId: string;
  doctorName: string;
  isPreferredStaff?: boolean;
  paymentMethod: 'vnpay' | 'bank' | 'counter';
  paymentTiming?: 'prepaid' | 'postpaid';
  selectedSavedPetId: string | 'new';
  petType: BookingPetTypeId;
  weightRange: BookingWeightRangeId;
  date: string;
  timeSlot: string;
  fullName: string;
  phoneDigits: string;
  email: string;
  petName: string;
  petBreed: string;
  petAge: string;
  petWeight: string;
  petAllergies: string;
  preferredContact: BookingPreferredContact;
  note: string;
  consentContact: boolean;
  vaccinatedConfirmed: boolean;
  autoSaveNewPetProfile?: boolean;
  voucherCode?: string;
  step: 1 | 2 | 3;
}

export interface BookingWizardRefs {
  honeypotRef: React.RefObject<HTMLInputElement | null>;
  stepHeadingRef: React.RefObject<HTMLHeadingElement | null>;
  serviceGroupRef: React.RefObject<HTMLDivElement | null>;
  dateInputRef: React.RefObject<HTMLInputElement | null>;
  timeSlotGroupRef: React.RefObject<HTMLDivElement | null>;
  fullNameInputRef: React.RefObject<HTMLInputElement | null>;
  phoneInputRef: React.RefObject<HTMLInputElement | null>;
  emailInputRef: React.RefObject<HTMLInputElement | null>;
  petNameInputRef: React.RefObject<HTMLInputElement | null>;
  consentCheckboxRef: React.RefObject<HTMLButtonElement | null>;
}

export interface CounterBookingContext {
  isCounterChannel: boolean;
  bookingMode: 'scheduled' | 'walk_in_now';
  receptionistId?: string;
  receptionistName: string;
  targetCustomer?: {
    id: string;
    fullName: string;
    phone: string;
    email?: string;
  } | null;
  isPostpaidLocked?: boolean;
  postpaidLockReason?: string | null;
  violationWarning?: string | null;
}

interface UseServiceBookingWizardParams {
  lang: Language;
  bookings: Booking[];
  pets: Pet[];
  currentUser: UserAccount | null;
  initialServiceSlug?: string | null;
  isSuccessRoute: boolean;
  refs: BookingWizardRefs;
  onAddBooking: (booking: Booking) => void;
  onAddPet?: (newPet: Pet, newVaccinations: Vaccination[]) => void;
  onNavigateBookingUrl: (path: string) => void;
  onShowToast?: (text: string) => void;
  onRequireLoginForConfirm?: (
    targetUrl: string,
    serviceSlug: string,
    serviceName: string,
    serviceNameEn: string
  ) => void;
  counterContext?: CounterBookingContext;
}

function applyDefaultActivePetSelection(
  draft: ServiceBookingDraft,
  pets: Pet[],
  lang: Language,
  currentUser: UserAccount | null
): ServiceBookingDraft {
  const activePetsList = getActivePets(pets);
  if (activePetsList.length === 0) return draft;

  const currentMatched = activePetsList.find(
    (p) => p.id === draft.selectedSavedPetId
  );
  if (currentMatched) {
    const details = resolveSavedPetProfileDetails(currentMatched, lang, currentUser);
    return {
      ...draft,
      petType: details.petType,
      petBreed: draft.petBreed || details.breed,
      petAge: draft.petAge || details.age,
      petWeight: draft.petWeight || details.weight,
      petAllergies: draft.petAllergies || details.allergies,
      note: draft.note || details.note,
    };
  }

  const normalizedDraftPetName = draft.petName.trim().toLowerCase();
  const matchedByName =
    draft.selectedSavedPetId === 'new' && normalizedDraftPetName
      ? activePetsList.find(
          (p) => p.name.trim().toLowerCase() === normalizedDraftPetName
        )
      : undefined;

  const targetPet =
    matchedByName ??
    (draft.selectedSavedPetId !== 'new' || !normalizedDraftPetName
      ? activePetsList[0]
      : undefined);

  if (!targetPet) return draft;

  const details = resolveSavedPetProfileDetails(targetPet, lang, currentUser);
  return {
    ...draft,
    selectedSavedPetId: targetPet.id,
    petType: details.petType,
    weightRange: mapWeightStringToRangeId(targetPet.weight),
    petName: targetPet.name,
    petBreed: details.breed,
    petAge: details.age,
    petWeight: details.weight,
    petAllergies: details.allergies,
    note: details.note,
  };
}

function buildDefaultDraft(
  srvSlug: string,
  defaultDate: string,
  currentUser: UserAccount | null,
  pets: Pet[] = [],
  lang: Language = 'vi'
): ServiceBookingDraft {
  const activePets = getActivePets(pets);
  const firstPet = activePets[0];
  const firstPetDetails = firstPet
    ? resolveSavedPetProfileDetails(firstPet, lang, currentUser)
    : null;

  const srvEntity = resolveServiceBySlugOrName(srvSlug);
  const defaultTiming = resolveServicePaymentTiming(srvEntity);

  return {
    serviceSlug: srvSlug,
    extraServiceSlugs: [],
    doctorId: '',
    doctorName: '',
    isPreferredStaff: false,
    paymentMethod: defaultTiming === 'prepaid' ? 'vnpay' : 'counter',
    paymentTiming: defaultTiming,
    selectedSavedPetId: firstPet ? firstPet.id : 'new',
    petType: firstPetDetails ? firstPetDetails.petType : 'Chó',
    weightRange: firstPet ? mapWeightStringToRangeId(firstPet.weight) : 'under_5',
    date: defaultDate,
    timeSlot: '10:00',
    fullName: currentUser?.fullName || '',
    phoneDigits: currentUser?.phone
      ? cleanBookingPhoneDigits(currentUser.phone)
      : '',
    email: currentUser?.email || '',
    petName: firstPet ? firstPet.name : '',
    petBreed: firstPetDetails ? firstPetDetails.breed : '',
    petAge: firstPetDetails ? firstPetDetails.age : '',
    petWeight: firstPetDetails ? firstPetDetails.weight : '',
    petAllergies: firstPetDetails ? firstPetDetails.allergies : '',
    preferredContact: 'phone',
    note: firstPetDetails ? firstPetDetails.note : '',
    consentContact: false,
    vaccinatedConfirmed: false,
    autoSaveNewPetProfile: true,
    voucherCode: '',
    step: 1,
  };
}

/**
 * Manages the 3-step service booking wizard state, draft persistence,
 * slot availability, validation, focus management, and submission.
 */
export function useServiceBookingWizard({
  lang,
  bookings,
  pets,
  currentUser,
  initialServiceSlug,
  isSuccessRoute,
  refs,
  onAddBooking,
  onAddPet,
  onNavigateBookingUrl,
  onShowToast,
  onRequireLoginForConfirm,
  counterContext,
}: UseServiceBookingWizardParams) {
  const isVi = lang === 'vi';
  const { services: activeServices } = usePublicServicesCatalog();
  const [referenceNow, setReferenceNow] = useState<Date>(() => getSafeNow());
  const todayIso = useMemo(() => getTodayLocalIso(referenceNow), [referenceNow]);
  const defaultDateIso = useMemo(() => addDaysToIso(todayIso, 1), [todayIso]);
  const maxDateIso = useMemo(
    () => addDaysToIso(todayIso, TIME_SLOT_CONFIG.maxAdvanceDays),
    [todayIso]
  );

  const resolvedInitialServiceSlug = useMemo(
    () => resolveServiceSlugQuery(initialServiceSlug, activeServices),
    [initialServiceSlug, activeServices]
  );

  const [draftRestored, setDraftRestored] = useState(false);
  const [isClientSuccessPath, setIsClientSuccessPath] = useState(false);
  const [formState, setFormState] = useState<ServiceBookingDraft>(() =>
    buildDefaultDraft(
      resolvedInitialServiceSlug,
      defaultDateIso,
      currentUser,
      pets,
      lang
    )
  );
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isPhoneFocused, setIsPhoneFocused] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [step1Submitted, setStep1Submitted] = useState(false);
  const [step2Submitted, setStep2Submitted] = useState(false);
  const [step3Submitted, setStep3Submitted] = useState(false);
  const [slotTakenAlert, setSlotTakenAlert] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [apiBusySlots, setApiBusySlots] = useState<
    Array<{ start_at: string; end_at: string; source: string }>
  >([]);
  const [leaveBlockedStaffIds, setLeaveBlockedStaffIds] = useState<number[]>([]);
  const [blockedShifts, setBlockedShifts] = useState<
    Array<{ staffId: number; startTime: string; endTime: string }>
  >([]);
  const [liveDoctors, setLiveDoctors] = useState<LiveDoctorDirectoryItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchPublicDoctors()
      .then((rows) => {
        if (!cancelled) setLiveDoctors(rows);
      })
      .catch(() => {
        if (!cancelled) setLiveDoctors([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const draftStorageKey = getScopedBookingDraftStorageKey(currentUser);
  const loadedDraftKeyRef = useRef<string | null>(null);
  const mountTimeRef = useRef<number>(0);
  const submittingRef = useRef<boolean>(false);

  useEffect(() => {
    mountTimeRef.current = Date.now();
  }, []);

  // Hydrate client date, route state, last booking, and saved draft on mount (scoped theo tài khoản)
  useEffect(() => {
    let cancelled = false;
    loadedDraftKeyRef.current = draftStorageKey;
    queueMicrotask(() => {
      if (cancelled) return;
      const realNow = new Date();
      setReferenceNow(realNow);
      const realDefaultDate = addDaysToIso(getTodayLocalIso(realNow), 1);

      setIsClientSuccessPath(
        window.location.pathname.replace(/\/+$/, '') === '/dat-lich/thanh-cong'
      );

      if (!isSuccessRoute) {
        try {
          const params = new URLSearchParams(window.location.search);
          const isResumeConfirm = params.get('resume_confirm') === '1';
          const rawGuest =
            currentUser && !counterContext?.isCounterChannel
              ? localStorage.getItem(GUEST_BOOKING_DRAFT_KEY)
              : null;
          const raw =
            (isResumeConfirm && rawGuest) ||
            (currentUser && rawGuest) ||
            localStorage.getItem(draftStorageKey);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<ServiceBookingDraft>;
            if (rawGuest && currentUser) {
              localStorage.removeItem(GUEST_BOOKING_DRAFT_KEY);
            }
            if (
              parsed &&
              (parsed.petName || parsed.phoneDigits || parsed.fullName || parsed.note)
            ) {
              setDraftRestored(true);
            }
            const urlServiceParam = params.get('service');
            const realTodayIso = getTodayLocalIso(realNow);
            const validDraftDate =
              parsed.date && parsed.date >= realTodayIso
                ? parsed.date
                : realDefaultDate;
            setFormState((prev) =>
              applyDefaultActivePetSelection(
                {
                  ...prev,
                  ...parsed,
                  date: validDraftDate,
                  serviceSlug: urlServiceParam
                    ? resolveServiceSlugQuery(urlServiceParam, activeServices)
                    : parsed.serviceSlug || prev.serviceSlug,
                  phoneDigits: cleanBookingPhoneDigits(
                    parsed.phoneDigits || currentUser?.phone || prev.phoneDigits
                  ),
                  fullName: parsed.fullName || currentUser?.fullName || prev.fullName,
                  email: parsed.email || currentUser?.email || prev.email,
                  step: isResumeConfirm
                    ? 3
                    : parsed.step === 2 || parsed.step === 3
                      ? parsed.step
                      : 1,
                },
                pets,
                lang,
                currentUser
              )
            );
            return;
          }
        } catch {
          // ignore storage errors
        }
      }

      setDraftRestored(false);
      setFormState(
        buildDefaultDraft(
          resolvedInitialServiceSlug,
          realDefaultDate,
          currentUser,
          pets,
          lang
        )
      );
    });
    return () => {
      cancelled = true;
    };
  }, [isSuccessRoute, draftStorageKey]);

  // Hydrate confirmed booking from URL ?code= / ?id= or live bookings when viewing /dat-lich/thanh-cong
  useEffect(() => {
    if (!isSuccessRoute && !isClientSuccessPath) return;
    if (confirmedBooking || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('id')?.trim();
    const targetCode = params.get('code')?.trim();
    if (!targetId && !targetCode) return;

    const fromBookings = bookings.find(
      (b) =>
        (targetId && String(b.id) === targetId) ||
        (targetCode && b.code?.toLowerCase() === targetCode.toLowerCase())
    );
    if (fromBookings) {
      queueMicrotask(() => setConfirmedBooking(fromBookings));
      return;
    }

    let cancelled = false;
    const lookupKey = targetId || targetCode;
    if (!lookupKey) return;
    void fetchBookingDetailApi(lookupKey)
      .then((dto) => {
        if (!cancelled && dto) {
          setConfirmedBooking(mapBackendBookingToFrontend(dto));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isSuccessRoute, isClientSuccessPath, confirmedBooking, bookings]);

  // Sync URL ?service={slug}&pet={pet}
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const params = new URLSearchParams(window.location.search);
      const serviceParam = params.get('service');
      const petParam = params.get('pet');
      const dateParam = params.get('date');

      let quickPrefill: Partial<ServiceBookingDraft> | null = null;
      try {
        const rawQuick = sessionStorage.getItem(QUICK_BOOKING_PREFILL_KEY);
        if (rawQuick) {
          quickPrefill = JSON.parse(rawQuick) as Partial<ServiceBookingDraft>;
          sessionStorage.removeItem(QUICK_BOOKING_PREFILL_KEY);
        }
      } catch {
        // ignore storage errors
      }

      setFormState((prev) => {
        let next = { ...prev };
        if (quickPrefill) {
          if (quickPrefill.serviceSlug) {
            next.serviceSlug = resolveServiceSlugQuery(quickPrefill.serviceSlug, activeServices);
          }
          if (quickPrefill.date && quickPrefill.date >= todayIso) {
            next.date = quickPrefill.date;
          }
          if (quickPrefill.petType) {
            next.petType = quickPrefill.petType;
          }
          if (quickPrefill.fullName) {
            next.fullName = quickPrefill.fullName;
          }
          if (quickPrefill.phoneDigits) {
            next.phoneDigits = cleanBookingPhoneDigits(quickPrefill.phoneDigits);
          }
        }
        if (serviceParam) {
          next.serviceSlug = resolveServiceSlugQuery(serviceParam, activeServices);
        } else if (initialServiceSlug) {
          next.serviceSlug = resolveServiceSlugQuery(initialServiceSlug, activeServices);
        }
        if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam >= todayIso) {
          next.date = dateParam;
        }

        if (petParam && petParam.trim()) {
          const cleanPet = petParam.trim().toLowerCase();
          const activePetsList = getActivePets(pets);
          const matchedSavedPet = activePetsList.find(
            (p) =>
              p.name.trim().toLowerCase() === cleanPet ||
              p.id.trim().toLowerCase() === cleanPet
          );
          if (matchedSavedPet) {
            const details = resolveSavedPetProfileDetails(matchedSavedPet, lang, currentUser);
            next = {
              ...next,
              selectedSavedPetId: matchedSavedPet.id,
              petType: details.petType,
              weightRange: mapWeightStringToRangeId(matchedSavedPet.weight),
              petName: matchedSavedPet.name,
              petBreed: details.breed,
              petAge: details.age,
              petWeight: details.weight,
              petAllergies: details.allergies,
              note: details.note,
            };
          } else {
            next = {
              ...next,
              selectedSavedPetId: 'new',
              petName: petParam.trim(),
            };
          }
        } else {
          // Ensure first active pet (or name-matched draft pet) is active once pets load,
          // without wiping selectedSavedPetId to 'new' while pets are still empty/hydrating.
          next = applyDefaultActivePetSelection(next, pets, lang, currentUser);
        }

        const doctorParam = params.get('doctor');
        if (doctorParam && doctorParam.trim()) {
          const cleanDoc = doctorParam.trim();
          const matchedDoc = liveDoctors.find(
            (d) => String(d.id) === cleanDoc || d.id === cleanDoc
          );
          if (matchedDoc) {
            next = {
              ...next,
              doctorId: matchedDoc.id,
              doctorName: matchedDoc.name,
              isPreferredStaff: true,
            };
          } else {
            next = {
              ...next,
              doctorId: cleanDoc,
              isPreferredStaff: true,
            };
          }
        }

        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [initialServiceSlug, pets, lang, liveDoctors, activeServices]);

  // Prefill logged-in user details if fields are empty (or sync target customer in counter mode)
  useEffect(() => {
    if (counterContext?.isCounterChannel) {
      if (!counterContext.targetCustomer) return;
      const target = counterContext.targetCustomer;
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        setFormState((prev) => ({
          ...prev,
          fullName: target.fullName || prev.fullName,
          phoneDigits: target.phone
            ? cleanBookingPhoneDigits(target.phone)
            : prev.phoneDigits,
          email: target.email ?? prev.email,
          date:
            counterContext.bookingMode === 'walk_in_now'
              ? todayIso
              : prev.date,
          paymentTiming: counterContext.isPostpaidLocked
            ? 'prepaid'
            : prev.paymentTiming,
          consentContact: true,
        }));
      });
      return () => {
        cancelled = true;
      };
    }
    if (!currentUser) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setFormState((prev) => ({
        ...prev,
        fullName: prev.fullName || currentUser.fullName || '',
        phoneDigits:
          prev.phoneDigits ||
          (currentUser.phone ? cleanBookingPhoneDigits(currentUser.phone) : ''),
        email: prev.email || currentUser.email || '',
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [
    currentUser,
    counterContext?.isCounterChannel,
    counterContext?.targetCustomer,
    counterContext?.bookingMode,
    counterContext?.isPostpaidLocked,
    todayIso,
  ]);

  // Save draft to localStorage (scoped theo tài khoản)
  useEffect(() => {
    if (isSuccessRoute || !hasUnsavedChanges) return;
    if (loadedDraftKeyRef.current !== draftStorageKey) return;
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(formState));
    } catch {
      // ignore storage quota errors
    }
  }, [formState, hasUnsavedChanges, isSuccessRoute, draftStorageKey]);

  // Warn before leaving when dirty
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges && !isSuccessRoute) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, isSuccessRoute]);

  const emptyServicePlaceholder: ServiceEntity = useMemo(
    () => ({
      id: 'checkup',
      slug: '',
      name: { vi: 'Đang tải dịch vụ...', en: 'Loading service...' },
      category: 'vet',
      categoryLabel: { vi: 'Thú y', en: 'Veterinary' },
      icon: 'checkup',
      shortDescription: { vi: '', en: '' },
      description: { vi: [], en: [] },
      duration: { vi: '45 phút', en: '45 mins' },
      durationMinutes: 45,
      priceFrom: 0,
      dependsOnWeight: false,
      defaultPaymentTiming: 'postpaid',
      minAdvanceHours: 3,
      suitablePets: { vi: 'Chó, Mèo, Thỏ, Chuột', en: 'Dog, Cat, Rabbit, Rodent' },
      included: { vi: [], en: [] },
      steps: [],
      priceTable: [],
      tips: { vi: [], en: [] },
      faq: [],
    }),
    []
  );

  const selectedService: ServiceEntity = useMemo(
    () =>
      activeServices.find((s) => s.slug === formState.serviceSlug) ||
      activeServices[0] ||
      emptyServicePlaceholder,
    [activeServices, emptyServicePlaceholder, formState.serviceSlug]
  );

  const topDoctorForService = useMemo(() => {
    const isSpa = selectedService.category === 'spa';
    const matching = liveDoctors
      .filter((d) => (isSpa ? d.staffRole === 'care_staff' : d.staffRole === 'vet'))
      .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    return matching[0];
  }, [liveDoctors, selectedService.category]);

  const effectiveDoctorId = formState.isPreferredStaff
    ? formState.doctorId
    : '';
  const effectiveDoctorName = formState.isPreferredStaff
    ? formState.doctorName
    : '';

  const customerPhoneForViolation =
    counterContext?.targetCustomer?.phone ||
    formState.phoneDigits ||
    currentUser?.phone ||
    '';

  const violationAssessment = useMemo(
    () =>
      evaluateWizardCustomerViolation(
        customerPhoneForViolation,
        bookings,
        referenceNow
      ),
    [customerPhoneForViolation, bookings, referenceNow]
  );

  const effectiveIsPostpaidLocked = Boolean(
    counterContext?.isPostpaidLocked || violationAssessment.isPostpaidLocked
  );
  const effectivePostpaidLockReason =
    counterContext?.postpaidLockReason || violationAssessment.lockReasonMessage;

  const extraServiceSlugs = useMemo(
    () =>
      (formState.extraServiceSlugs ?? []).filter(
        (slug) => slug && slug !== selectedService.slug
      ),
    [formState.extraServiceSlugs, selectedService.slug]
  );

  const multiServiceTotalDuration = useMemo(() => {
    const extraMins = extraServiceSlugs.reduce((sum, slug) => {
      const found = activeServices.find((s) => s.slug === slug);
      return sum + (found?.durationMinutes || 45);
    }, 0);
    return (selectedService.durationMinutes || 45) + extraMins;
  }, [activeServices, extraServiceSlugs, selectedService.durationMinutes]);

  const selectedBackendServiceIds = useMemo(() => {
    const slugs = [selectedService.slug, ...extraServiceSlugs];
    return slugs
      .map((slug) => {
        const directMatch = activeServices.find((s) => s.slug === slug);
        if (directMatch) return Number(directMatch.serviceId);
        const srvObj = resolveServiceBySlugOrName(slug, activeServices);
        const matched = activeServices.find(
          (s) => s.name.vi.trim().toLowerCase() === srvObj.name.vi.trim().toLowerCase()
        );
        return matched ? Number(matched.serviceId) : null;
      })
      .filter((id): id is number => Boolean(id && Number.isInteger(id) && id > 0));
  }, [selectedService.slug, extraServiceSlugs, activeServices]);
  const selectedBackendServiceIdsKey = selectedBackendServiceIds.join(',');

  useEffect(() => {
    let cancelled = false;
    if (!formState.date) return;
    const numericPetId = Number(formState.selectedSavedPetId);
    const numericExpertId = Number(effectiveDoctorId);
    fetchBookingAvailabilityApi({
      date: formState.date,
      petId: Number.isInteger(numericPetId) && numericPetId > 0 ? numericPetId : undefined,
      expertId: Number.isInteger(numericExpertId) && numericExpertId > 0 ? numericExpertId : undefined,
      serviceIds: selectedBackendServiceIds,
    })
      .then((res) => {
        if (cancelled) return;
        setApiBusySlots(Array.isArray(res?.busy_slots) ? res.busy_slots : []);
        setLeaveBlockedStaffIds(
          Array.isArray(res?.leave_blocked_staff_ids) ? res.leave_blocked_staff_ids : []
        );
        setBlockedShifts(
          Array.isArray(res?.staff_locked_shifts)
            ? res.staff_locked_shifts.map((s) => ({
                staffId: Number(s.staff_user_id),
                startTime: s.start_time,
                endTime: s.end_time,
              }))
            : []
        );
      })
      .catch(() => {
        if (!cancelled) {
          setApiBusySlots([]);
          setLeaveBlockedStaffIds([]);
          setBlockedShifts([]);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.date, formState.selectedSavedPetId, effectiveDoctorId, selectedBackendServiceIdsKey]);

  const slotAvailabilityContext = useMemo(
    () => ({
      petName: formState.petName,
      doctorId: effectiveDoctorId,
      userId: counterContext?.targetCustomer?.id || currentUser?.id,
      minAdvanceHours: counterContext?.isCounterChannel
        ? 0
        : selectedService.minAdvanceHours,
      durationMinutes: multiServiceTotalDuration || 60,
      busySlotsFromApi: apiBusySlots,
      isCounterChannel: Boolean(counterContext?.isCounterChannel),
      isWalkInImmediate:
        Boolean(counterContext?.isCounterChannel) &&
        counterContext?.bookingMode === 'walk_in_now',
    }),
    [
      formState.petName,
      effectiveDoctorId,
      counterContext?.targetCustomer?.id,
      counterContext?.isCounterChannel,
      counterContext?.bookingMode,
      currentUser?.id,
      selectedService.minAdvanceHours,
      multiServiceTotalDuration,
      apiBusySlots,
    ]
  );

  const timeSlots = useMemo(
    () =>
      getTimeSlotsForDate(
        formState.date,
        bookings,
        referenceNow,
        TIME_SLOT_CONFIG,
        slotAvailabilityContext
      ),
    [formState.date, bookings, referenceNow, slotAvailabilityContext]
  );

  const availableSlotsCount = useMemo(
    () => timeSlots.filter((s) => !s.disabled).length,
    [timeSlots]
  );

  // Derive a valid active timeSlot if current one is disabled on the chosen date
  const effectiveTimeSlot = useMemo(() => {
    if (timeSlots.length === 0) return formState.timeSlot;
    const currentObj = timeSlots.find((s) => s.time === formState.timeSlot);
    if (!currentObj || currentObj.disabled) {
      const firstOpen = timeSlots.find((s) => !s.disabled);
      return firstOpen ? firstOpen.time : '';
    }
    return formState.timeSlot;
  }, [formState.timeSlot, timeSlots]);

  const effectiveFormState: ServiceBookingDraft = useMemo(() => {
    const lockedTiming =
      effectiveIsPostpaidLocked && formState.paymentTiming !== 'prepaid'
        ? 'prepaid'
        : formState.paymentTiming;
    const lockedMethod =
      effectiveIsPostpaidLocked && formState.paymentMethod === 'counter'
        ? 'vnpay'
        : formState.paymentMethod;

    if (
      effectiveTimeSlot === formState.timeSlot &&
      effectiveDoctorId === formState.doctorId &&
      effectiveDoctorName === formState.doctorName &&
      lockedTiming === formState.paymentTiming &&
      lockedMethod === formState.paymentMethod
    ) {
      return formState;
    }
    return {
      ...formState,
      timeSlot: effectiveTimeSlot,
      doctorId: effectiveDoctorId,
      doctorName: effectiveDoctorName,
      paymentTiming: lockedTiming,
      paymentMethod: lockedMethod,
    };
  }, [
    formState,
    effectiveTimeSlot,
    effectiveDoctorId,
    effectiveDoctorName,
    effectiveIsPostpaidLocked,
  ]);

  const activePets = useMemo(() => getActivePets(pets), [pets]);
  const selectedSavedPet = useMemo(
    () =>
      activePets.find((p) => p.id === effectiveFormState.selectedSavedPetId) ??
      null,
    [activePets, effectiveFormState.selectedSavedPetId]
  );
  const resolvedPetSpecies =
    selectedSavedPet?.species || effectiveFormState.petType;

  const parsedPetWeightKg = useMemo(() => {
    const rawWeight =
      effectiveFormState.petWeight || selectedSavedPet?.weight || '';
    const m = String(rawWeight)
      .replace(',', '.')
      .match(/(\d+(\.\d+)?)/);
    if (!m) return undefined;
    const kg = parseFloat(m[1]);
    return Number.isFinite(kg) && kg > 0 ? kg : undefined;
  }, [effectiveFormState.petWeight, selectedSavedPet?.weight]);

  const multiServicePlan = useMemo(
    () =>
      computeWizardMultiServicePlan({
        primaryServiceSlug: selectedService.slug,
        extraServiceSlugs,
        activeServices,
        petType: resolvedPetSpecies,
        weightRange: effectiveFormState.weightRange,
        petWeightKg: parsedPetWeightKg,
        dateIso: effectiveFormState.date,
        startTime: effectiveFormState.timeSlot,
        isPreferredStaff: Boolean(effectiveFormState.isPreferredStaff),
        preferredStaffId: effectiveFormState.doctorId || undefined,
        allBookings: bookings,
        liveDoctors,
        leaveBlockedStaffIds,
        blockedShifts,
      }),
    [
      selectedService.slug,
      extraServiceSlugs,
      activeServices,
      resolvedPetSpecies,
      effectiveFormState.weightRange,
      parsedPetWeightKg,
      effectiveFormState.date,
      effectiveFormState.timeSlot,
      effectiveFormState.isPreferredStaff,
      effectiveFormState.doctorId,
      bookings,
      liveDoctors,
      leaveBlockedStaffIds,
      blockedShifts,
    ]
  );

  const toggleExtraService = (slug: string) => {
    if (!slug || slug === selectedService.slug) return;
    setHasUnsavedChanges(true);
    setFormState((prev) => {
      const current = prev.extraServiceSlugs ?? [];
      const next = current.includes(slug)
        ? current.filter((s) => s !== slug)
        : [...current, slug];
      return { ...prev, extraServiceSlugs: next };
    });
  };

  const [liveVoucherEval, setLiveVoucherEval] = useState<{
    key: string;
    appliedVoucherCode: string;
    voucherDiscountAmount: number;
  }>({ key: '', appliedVoucherCode: '', voucherDiscountAmount: 0 });

  const normalizedDraftVoucher = (effectiveFormState.voucherCode || '').trim().toUpperCase();
  const voucherEvalKey = `${normalizedDraftVoucher}|${multiServicePlan.grandTotal}|${customerPhoneForViolation || ''}|${counterContext?.isCounterChannel ? 'pos' : 'web'}`;

  useEffect(() => {
    if (!normalizedDraftVoucher || multiServicePlan.grandTotal <= 0) {
      return;
    }
    const canValidate = Boolean(
      counterContext?.isCounterChannel ||
        (currentUser && canUseVoucherRole(currentUser, false))
    );
    if (!canValidate) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await validateVoucherApi({
          code: normalizedDraftVoucher,
          subtotal: multiServicePlan.grandTotal,
          scope: 'service',
          customerPhone: customerPhoneForViolation || null,
        });
        if (cancelled) return;
        setLiveVoucherEval({
          key: voucherEvalKey,
          appliedVoucherCode: res.voucher?.code || normalizedDraftVoucher,
          voucherDiscountAmount: Number(res.discountAmount || 0),
        });
      } catch {
        if (cancelled) return;
        setLiveVoucherEval({
          key: voucherEvalKey,
          appliedVoucherCode: '',
          voucherDiscountAmount: 0,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    normalizedDraftVoucher,
    multiServicePlan.grandTotal,
    customerPhoneForViolation,
    counterContext?.isCounterChannel,
    currentUser,
    voucherEvalKey,
  ]);

  const appliedVoucherCode =
    normalizedDraftVoucher && liveVoucherEval.key === voucherEvalKey
      ? liveVoucherEval.appliedVoucherCode
      : '';
  const voucherDiscountAmount =
    normalizedDraftVoucher && liveVoucherEval.key === voucherEvalKey
      ? liveVoucherEval.voucherDiscountAmount
      : 0;
  const finalEstimatedTotal = Math.max(
    0,
    multiServicePlan.grandTotal - voucherDiscountAmount
  );

  const viDateText = formatIsoDateForDisplay(formState.date, 'vi');

  const updateField = <K extends keyof ServiceBookingDraft>(
    key: K,
    value: ServiceBookingDraft[K]
  ) => {
    setHasUnsavedChanges(true);
    setFormState((prev) => {
      if (key === 'serviceSlug') {
        const nextSlug = value as string;
        const nextService =
          activeServices.find((s) => s.slug === nextSlug) ||
          activeServices[0] ||
          emptyServicePlaceholder;
        const nextIsSpa = nextService.category === 'spa';
        const nextTopDoctor = liveDoctors
          .filter((d) => (nextIsSpa ? d.staffRole === 'care_staff' : d.staffRole === 'vet'))
          .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)[0];
        const nextTopDoctorId = nextTopDoctor
          ? String(nextTopDoctor.userId || nextTopDoctor.id)
          : '';
        const currentSelectedDoc = prev.doctorId
          ? liveDoctors.find(
              (d) => String(d.userId) === prev.doctorId || d.id === prev.doctorId
            )
          : undefined;
        const keepPreferredDoc = Boolean(
          prev.isPreferredStaff &&
            currentSelectedDoc &&
            (nextIsSpa
              ? currentSelectedDoc.staffRole === 'care_staff'
              : currentSelectedDoc.staffRole === 'vet')
        );
        const nextCtx = {
          petName: prev.petName,
          doctorId: keepPreferredDoc ? prev.doctorId : nextTopDoctorId,
          userId: currentUser?.id,
          minAdvanceHours: nextService.minAdvanceHours,
        };
        const currentDateSlots = getTimeSlotsForDate(
          prev.date,
          bookings,
          referenceNow,
          TIME_SLOT_CONFIG,
          nextCtx
        );
        const nextDate = currentDateSlots.some((s) => !s.disabled)
          ? prev.date
          : findNextAvailableDate(
              prev.date,
              bookings,
              referenceNow,
              TIME_SLOT_CONFIG,
              nextCtx
            );
        return {
          ...prev,
          serviceSlug: nextSlug,
          date: nextDate,
          ...(keepPreferredDoc
            ? {}
            : { isPreferredStaff: false, doctorId: '', doctorName: '' }),
        };
      }
      if (key === 'date') {
        const nextDate = value as string;
        const nextSlots = getTimeSlotsForDate(
          nextDate,
          bookings,
          referenceNow,
          TIME_SLOT_CONFIG,
          {
            petName: prev.petName,
            doctorId:
              prev.doctorId ||
              (topDoctorForService
                ? String(topDoctorForService.userId || topDoctorForService.id)
                : ''),
            userId: currentUser?.id,
            minAdvanceHours: selectedService.minAdvanceHours,
          }
        );
        const curSlotObj = nextSlots.find((s) => s.time === prev.timeSlot);
        const resolvedSlot =
          !curSlotObj || curSlotObj.disabled
            ? nextSlots.find((s) => !s.disabled)?.time || ''
            : prev.timeSlot;
        return { ...prev, date: nextDate, timeSlot: resolvedSlot };
      }
      return { ...prev, [key]: value };
    });
  };

  const handleClearDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore
    }
    setDraftRestored(false);
    setHasUnsavedChanges(false);
    setTouched({});
    setStep1Submitted(false);
    setStep2Submitted(false);
    setStep3Submitted(false);
    setSlotTakenAlert(null);
    setSubmitError(null);
    setFormState(
      buildDefaultDraft(
        resolvedInitialServiceSlug,
        defaultDateIso,
        currentUser,
        pets,
        lang
      )
    );
  };

  const handleSelectSavedPet = (pet: Pet | 'new') => {
    setHasUnsavedChanges(true);
    if (pet === 'new') {
      setFormState((prev) => ({
        ...prev,
        selectedSavedPetId: 'new',
        petName: '',
        petBreed: '',
        petAge: '',
        petWeight: '',
        petAllergies: '',
        note: '',
      }));
      return;
    }
    const details = resolveSavedPetProfileDetails(pet, lang, currentUser);
    setFormState((prev) => ({
      ...prev,
      selectedSavedPetId: pet.id,
      petType: details.petType,
      weightRange: mapWeightStringToRangeId(pet.weight),
      petName: pet.name,
      petBreed: details.breed,
      petAge: details.age,
      petWeight: details.weight,
      petAllergies: details.allergies,
      note: details.note,
    }));
  };

  const getStep1Errors = () => {
    const errs: { service?: string; date?: string; timeSlot?: string } = {};
    if (!effectiveFormState.serviceSlug) {
      errs.service = isVi ? 'Vui lòng chọn một dịch vụ' : 'Please choose a service';
    }

    const dateCheck = validateBookingDate(effectiveFormState.date, todayIso);
    if (!dateCheck.valid) {
      if (dateCheck.reason === 'empty') {
        errs.date = isVi ? 'Vui lòng chọn ngày hẹn' : 'Please select an appointment date';
      } else if (dateCheck.reason === 'past') {
        errs.date = isVi
          ? 'Không thể chọn ngày trong quá khứ'
          : 'Cannot select a date in the past';
      } else if (dateCheck.reason === 'too_far') {
        errs.date = isVi
          ? 'Chỉ nhận đặt lịch trước tối đa 60 ngày'
          : 'Appointments can only be booked up to 60 days ahead';
      } else if (dateCheck.reason === 'closed') {
        errs.date = isVi
          ? 'Trung tâm nghỉ bảo dưỡng định kỳ vào ngày này, vui lòng chọn ngày khác'
          : 'The center is closed on this date, please choose another day';
      }
    }

    if (!errs.date) {
      const chosenSlot = timeSlots.find(
        (s) => s.time === effectiveFormState.timeSlot
      );
      if (!effectiveFormState.timeSlot || !chosenSlot) {
        errs.timeSlot = isVi
          ? 'Vui lòng chọn khung giờ hẹn'
          : 'Please choose a time slot';
      } else if (chosenSlot.disabled) {
        errs.timeSlot = isVi
          ? 'Khung giờ này đã hết chỗ, vui lòng chọn giờ khác'
          : 'This time slot is unavailable, please select another';
      }
    }

    return errs;
  };

  const getStep2Errors = () => {
    const errs: {
      fullName?: string;
      phone?: string;
      email?: string;
      petName?: string;
      petType?: string;
    } = {};

    const nameErr = validateBookingFullName(effectiveFormState.fullName, lang);
    if (nameErr) errs.fullName = nameErr;

    const phoneErr = validateBookingPhoneDigits(
      effectiveFormState.phoneDigits,
      lang
    );
    if (phoneErr) errs.phone = phoneErr;

    const petNameErr = validateBookingPetName(effectiveFormState.petName, lang);
    if (petNameErr) errs.petName = petNameErr;

    const petTypeErr = validateBookingPetType(effectiveFormState.petType, lang);
    if (petTypeErr) errs.petType = petTypeErr;

    return errs;
  };

  const step1Errors = getStep1Errors();
  const step2Errors = getStep2Errors();

  const goToStep = (targetStep: 1 | 2 | 3) => {
    updateField('step', targetStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    requestAnimationFrame(() => {
      refs.stepHeadingRef.current?.focus();
    });
  };

  const handleContinueFromStep1 = () => {
    setStep1Submitted(true);
    setSlotTakenAlert(null);
    const errs = getStep1Errors();
    if (Object.keys(errs).length > 0) {
      if (errs.service) refs.serviceGroupRef.current?.focus();
      else if (errs.date) refs.dateInputRef.current?.focus();
      else if (errs.timeSlot) refs.timeSlotGroupRef.current?.focus();
      return;
    }
    goToStep(2);
  };

  const handleContinueFromStep2 = () => {
    setStep2Submitted(true);
    const errs = getStep2Errors();
    if (Object.keys(errs).length > 0) {
      if (errs.fullName) refs.fullNameInputRef.current?.focus();
      else if (errs.phone) refs.phoneInputRef.current?.focus();
      else if (errs.petName) refs.petNameInputRef.current?.focus();
      return;
    }
    goToStep(3);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateField('phoneDigits', cleanBookingPhoneDigits(e.target.value));
  };

  const handlePhonePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text');
    updateField('phoneDigits', cleanBookingPhoneDigits(pastedText));
  };

  const handlePhoneFocus = () => setIsPhoneFocused(true);

  const handlePhoneBlur = () => {
    setIsPhoneFocused(false);
    setTouched((prev) => ({ ...prev, phone: true }));
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setStep3Submitted(true);
    setSubmitError(null);

    if (refs.honeypotRef.current && refs.honeypotRef.current.value) {
      return;
    }

    if (!effectiveFormState.consentContact) {
      refs.consentCheckboxRef.current?.focus();
      return;
    }

    const s1Errs = getStep1Errors();
    if (Object.keys(s1Errs).length > 0) {
      setStep1Submitted(true);
      goToStep(1);
      return;
    }
    const s2Errs = getStep2Errors();
    if (Object.keys(s2Errs).length > 0) {
      setStep2Submitted(true);
      goToStep(2);
      return;
    }

    const latestSlots = getTimeSlotsForDate(
      effectiveFormState.date,
      bookings,
      new Date(),
      TIME_SLOT_CONFIG,
      {
        petName: effectiveFormState.petName,
        doctorId: effectiveFormState.doctorId,
        userId: counterContext?.targetCustomer?.id || currentUser?.id,
        minAdvanceHours: counterContext?.isCounterChannel
          ? 0
          : selectedService.minAdvanceHours,
        durationMinutes: multiServiceTotalDuration || 60,
        busySlotsFromApi: apiBusySlots,
        isCounterChannel: Boolean(counterContext?.isCounterChannel),
        isWalkInImmediate:
          Boolean(counterContext?.isCounterChannel) &&
          counterContext?.bookingMode === 'walk_in_now',
      }
    );
    const targetSlot = latestSlots.find(
      (s) => s.time === effectiveFormState.timeSlot
    );
    if (!targetSlot || targetSlot.disabled) {
      setSlotTakenAlert(
        isVi
          ? targetSlot?.reasonVi === 'Bé đã có lịch'
            ? 'Bé đã có lịch hẹn ở khung giờ này, vui lòng chọn giờ khác'
            : targetSlot?.reasonVi === 'Bác sĩ bận'
            ? 'Bác sĩ đã có lịch ở khung giờ này, vui lòng chọn giờ khác'
            : targetSlot?.reasonVi === 'Kín lịch nhân sự'
            ? 'Không còn nhân sự rảnh trong khung giờ này, vui lòng chọn giờ khác'
            : 'Khung giờ này vừa có người đặt, vui lòng chọn giờ khác'
          : targetSlot?.reasonEn === 'Pet already booked'
          ? 'This pet already has an appointment at this time, please choose another slot'
          : targetSlot?.reasonEn === 'No staff free'
          ? 'No staff available in this slot, please select another time'
          : 'This time slot was just booked, please choose another time'
      );
      goToStep(1);
      return;
    }

    if (!currentUser && !counterContext?.isCounterChannel) {
      try {
        localStorage.setItem(
          GUEST_BOOKING_DRAFT_KEY,
          JSON.stringify({ ...effectiveFormState, step: 3 })
        );
      } catch {
        // ignore storage errors
      }
      onShowToast?.(
        isVi
          ? 'Vui lòng đăng nhập hoặc đăng ký để hoàn tất xác nhận lịch hẹn — thông tin bạn vừa điền đã được giữ nguyên.'
          : 'Please sign in or register to confirm your appointment — all your details are saved.'
      );
      if (onRequireLoginForConfirm) {
        onRequireLoginForConfirm(
          '/dat-lich?resume_confirm=1',
          selectedService.slug,
          selectedService.name.vi,
          selectedService.name.en
        );
      } else {
        onNavigateBookingUrl(
          `/login?continue=${encodeURIComponent('/dat-lich?resume_confirm=1')}`
        );
      }
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    const elapsed = Date.now() - mountTimeRef.current;
    const waitMs = elapsed < 3000 ? Math.min(800, 3000 - elapsed) : 250;
    await new Promise((resolve) => setTimeout(resolve, waitMs));

    try {
      if (multiServicePlan.scheduleError) {
        submittingRef.current = false;
        setIsSubmitting(false);
        setSlotTakenAlert(multiServicePlan.scheduleError);
        goToStep(1);
        return;
      }

      const paymentTiming =
        effectiveFormState.paymentTiming ||
        resolveServicePaymentTiming(selectedService);
      const paymentTimingDb: 'PREPAID' | 'POSTPAID' =
        paymentTiming === 'prepaid' ? 'PREPAID' : 'POSTPAID';

      // Counter POS portal flow -> persist directly to SQL Server via Receptionist APIs
      if (counterContext?.isCounterChannel) {
        const backendServices = await fetchBackendServicesForLookup();
        const cleanedPhone = cleanBookingPhoneDigits(
          counterContext.targetCustomer?.phone || effectiveFormState.phoneDigits
        );

        let resolvedCustomerId = Number(counterContext.targetCustomer?.id);
        let lookedUpPets: Array<{ petId: number; petName: string }> = [];

        if (!Number.isInteger(resolvedCustomerId) || resolvedCustomerId <= 0) {
          if (cleanedPhone) {
            const lookup = await lookupCustomerByPhoneApi(cleanedPhone).catch(() => null);
            if (lookup?.found && lookup.data?.customerId) {
              resolvedCustomerId = Number(lookup.data.customerId);
              lookedUpPets = lookup.data.pets || [];
            }
          }
          if (!Number.isInteger(resolvedCustomerId) || resolvedCustomerId <= 0) {
            const createdWalkIn = await createWalkInCustomerApi({
              fullName: effectiveFormState.fullName.trim() || 'Khách vãng lai',
              phoneNumber: cleanedPhone,
            });
            resolvedCustomerId = Number(createdWalkIn.customer_id);
          }
        } else if (cleanedPhone) {
          const lookup = await lookupCustomerByPhoneApi(cleanedPhone).catch(() => null);
          if (lookup?.found && lookup.data?.pets) {
            lookedUpPets = lookup.data.pets;
          }
        }

        const numericCounterPetId = Number(effectiveFormState.selectedSavedPetId);
        let resolvedCounterPetId: number | null =
          Number.isInteger(numericCounterPetId) && numericCounterPetId > 0
            ? numericCounterPetId
            : lookedUpPets.find(
                (p) =>
                  p.petName.trim().toLowerCase() ===
                  effectiveFormState.petName.trim().toLowerCase()
              )?.petId ?? null;

        if (!resolvedCounterPetId) {
          const weightNum = Number.parseFloat(
            String(effectiveFormState.petWeight || '')
              .replace(/[^\d.,]/g, '')
              .replace(',', '.')
          );
          const createdCounterPet = await quickCreatePetApi({
            customerId: resolvedCustomerId,
            petName: effectiveFormState.petName.trim() || 'Thú cưng',
            speciesCode: mapSpeciesViToCode(effectiveFormState.petType),
            customBreedName: effectiveFormState.petBreed.trim() || undefined,
            weightKg: Number.isFinite(weightNum) && weightNum > 0 ? weightNum : 4,
            allergies: effectiveFormState.petAllergies.trim() || undefined,
          });
          resolvedCounterPetId = Number(createdCounterPet.pet_id);
        }

        const selectedSlugs = [
          selectedService.slug,
          ...(effectiveFormState.extraServiceSlugs || []),
        ];
        const numericExpertId = Number(effectiveFormState.doctorId);
        const validStaffId =
          Number.isInteger(numericExpertId) && numericExpertId > 0 ? numericExpertId : null;

        const counterServicesPayload = selectedSlugs
          .map((slug) => {
            const srvObj = resolveServiceBySlugOrName(slug);
            const matched =
              backendServices.find((s) => s.slug === slug) ||
              backendServices.find(
                (s) => s.name.trim().toLowerCase() === srvObj.name.vi.trim().toLowerCase()
              );
            return matched
              ? {
                  serviceId: matched.id,
                  isPreferredStaff: Boolean(effectiveFormState.isPreferredStaff && validStaffId),
                  preferredStaffUserId: validStaffId,
                }
              : null;
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        if (counterServicesPayload.length === 0) {
          const fallbackSrvId = backendServices[0]?.id;
          if (!fallbackSrvId) {
            throw new Error(
              isVi
                ? 'Không tìm thấy dịch vụ hợp lệ trên máy chủ.'
                : 'No active service found on server.'
            );
          }
          counterServicesPayload.push({
            serviceId: fallbackSrvId,
            isPreferredStaff: Boolean(effectiveFormState.isPreferredStaff && validStaffId),
            preferredStaffUserId: validStaffId,
          });
        }

        const createdCounterDto = (await createCounterBookingApi({
          customerId: resolvedCustomerId,
          petId: resolvedCounterPetId,
          counterMode:
            counterContext.bookingMode === 'walk_in_now' ? 'WALK_IN_NOW' : 'SCHEDULED',
          scheduledDate: effectiveFormState.date,
          startTime: effectiveFormState.timeSlot,
          services: counterServicesPayload,
          customerNote: effectiveFormState.note.trim() || undefined,
          voucherCode: appliedVoucherCode || null,
        })) as BackendBookingDTO;

        const counterBooking = mapBackendBookingToFrontend(createdCounterDto);
        onAddBooking(counterBooking);
        setConfirmedBooking(counterBooking);
        try {
          localStorage.removeItem(draftStorageKey);
        } catch {
          // ignore storage errors
        }
        setHasUnsavedChanges(false);
        setDraftRestored(false);
        submittingRef.current = false;
        setIsSubmitting(false);
        const successQuery = new URLSearchParams();
        if (counterBooking.code) successQuery.set('code', counterBooking.code);
        if (counterBooking.id) successQuery.set('id', counterBooking.id);
        const successUrl = successQuery.toString()
          ? `/dat-lich/thanh-cong?${successQuery.toString()}`
          : '/dat-lich/thanh-cong';
        onNavigateBookingUrl(successUrl);
        return;
      }

      const [backendServices, backendPets] = await Promise.all([
        fetchBackendServicesForLookup(),
        fetchBackendMyPetsForLookup(),
      ]);

      const numericPetId = Number(effectiveFormState.selectedSavedPetId);
      let resolvedPetId: number | null =
        (Number.isInteger(numericPetId) && numericPetId > 0
          ? backendPets.find((p) => p.id === numericPetId)?.id
          : undefined) ??
        backendPets.find(
          (p) =>
            p.name.trim().toLowerCase() ===
            effectiveFormState.petName.trim().toLowerCase()
        )?.id ??
        null;

      // Auto-create pet in SQL Server when customer chose "new pet"
      if (!resolvedPetId && effectiveFormState.petName.trim()) {
        const weightNum = Number.parseFloat(
          String(effectiveFormState.petWeight || '').replace(/[^\d.,]/g, '').replace(',', '.')
        );
        const createdPetDto = await createPetApi({
          name: effectiveFormState.petName.trim(),
          species_code: mapSpeciesViToCode(effectiveFormState.petType),
          breed: effectiveFormState.petBreed.trim() || null,
          weight_kg: Number.isFinite(weightNum) && weightNum > 0 ? weightNum : 4,
          allergies: effectiveFormState.petAllergies.trim() || null,
          notes: effectiveFormState.note.trim() || null,
        });
        resolvedPetId = Number(createdPetDto.pet_id ?? createdPetDto.id);
        onAddPet?.(
          mapBackendPetToPet(createdPetDto, currentUser?.fullName || 'Khách hàng Animora'),
          []
        );
      }

      if (!resolvedPetId) {
        submittingRef.current = false;
        setIsSubmitting(false);
        setSubmitError(
          isVi
            ? 'Vui lòng chọn hoặc nhập thông tin thú cưng để đặt lịch.'
            : 'Please select or enter a pet profile before booking.'
        );
        goToStep(2);
        return;
      }

      const selectedSlugs = [
        selectedService.slug,
        ...(effectiveFormState.extraServiceSlugs || []),
      ];
      const numericExpertId = Number(effectiveFormState.doctorId);
      const validStaffId =
        Number.isInteger(numericExpertId) && numericExpertId > 0 ? numericExpertId : null;

      const resolvedServicesPayload = selectedSlugs
        .map((slug) => {
          const srvObj = resolveServiceBySlugOrName(slug);
          const matched =
            backendServices.find((s) => s.slug === slug) ||
            backendServices.find(
              (s) => s.name.trim().toLowerCase() === srvObj.name.vi.trim().toLowerCase()
            );
          return matched
            ? {
                service_id: matched.id,
                is_preferred_staff: Boolean(effectiveFormState.isPreferredStaff && validStaffId),
                preferred_staff_user_id: validStaffId,
                quantity: 1,
              }
            : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const primaryServiceId =
        resolvedServicesPayload[0]?.service_id || backendServices[0]?.id;
      if (!primaryServiceId) {
        throw new Error(
          isVi
            ? 'Không tìm thấy dịch vụ hợp lệ trên máy chủ.'
            : 'No active service found on server.'
        );
      }

      const scheduledIso = `${effectiveFormState.date}T${effectiveFormState.timeSlot}:00+07:00`;
      const backendDto = await createBookingApi({
        pet_id: resolvedPetId,
        service_id: primaryServiceId,
        services:
          resolvedServicesPayload.length > 0
            ? resolvedServicesPayload
            : [
                {
                  service_id: primaryServiceId,
                  is_preferred_staff: Boolean(effectiveFormState.isPreferredStaff && validStaffId),
                  preferred_staff_user_id: validStaffId,
                  quantity: 1,
                },
              ],
        expert_id: validStaffId,
        preferred_staff_user_id: validStaffId,
        is_preferred_staff: Boolean(effectiveFormState.isPreferredStaff && validStaffId),
        scheduled_at: scheduledIso,
        payment_timing: paymentTimingDb,
        voucher_code: appliedVoucherCode || null,
        customer_note: effectiveFormState.note.trim() || null,
      });

      const createdBackendId = Number(backendDto.appointment_id ?? backendDto.id);
      const newBooking = mapBackendBookingToFrontend(backendDto);

      onAddBooking(newBooking);
      setConfirmedBooking(newBooking);

      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore storage errors
      }

      setHasUnsavedChanges(false);
      setDraftRestored(false);

      if (createdBackendId > 0 && paymentTiming === 'prepaid') {
        try {
          const origin =
            typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
          const encodedBookingCode = encodeURIComponent(newBooking.code || '');
          const paymentRes = await createPayosPaymentLinkApi({
            appointment_id: createdBackendId,
            return_url: `${origin}/payment-result?provider=payos&type=booking&bookingId=${createdBackendId}&bookingCode=${encodedBookingCode}`,
            cancel_url: `${origin}/payment-result?provider=payos&type=booking&cancel=true&bookingId=${createdBackendId}&bookingCode=${encodedBookingCode}`,
          });
          const redirectUrl = paymentRes?.checkoutUrl || paymentRes?.checkout_url;
          if (redirectUrl && typeof window !== 'undefined') {
            onShowToast?.(
              isVi
                ? `Đang chuyển sang cổng thanh toán PayOS cho lịch hẹn ${newBooking.code || createdBackendId}...`
                : `Redirecting to PayOS for booking ${newBooking.code || createdBackendId}...`
            );
            window.location.assign(redirectUrl);
            return;
          }
          onShowToast?.(
            isVi
              ? `Đã giữ chỗ lịch hẹn ${newBooking.code || createdBackendId}. Vui lòng bấm "Thanh toán ngay để giữ lịch" để mở PayOS.`
              : `Slot held for ${newBooking.code || createdBackendId}. Please click "Pay now to confirm" to open PayOS.`
          );
        } catch (payosErr) {
          onShowToast?.(
            payosErr instanceof Error
              ? `Đã giữ chỗ lịch hẹn ${newBooking.code || createdBackendId}, nhưng chưa mở được trang PayOS: ${payosErr.message}`
              : isVi
                ? `Đã giữ chỗ lịch hẹn ${newBooking.code || createdBackendId}, vui lòng thanh toán PayOS trong chi tiết lịch hẹn.`
                : `Slot held for ${newBooking.code || createdBackendId}. Please complete PayOS payment from booking details.`
          );
        }
        submittingRef.current = false;
        setIsSubmitting(false);
        onNavigateBookingUrl(
          `/lich-hen/${encodeURIComponent(newBooking.code || String(createdBackendId))}`
        );
        return;
      }

      submittingRef.current = false;
      setIsSubmitting(false);
      const successQuery = new URLSearchParams();
      if (newBooking.code) successQuery.set('code', newBooking.code);
      if (newBooking.id) successQuery.set('id', newBooking.id);
      const successUrl = successQuery.toString()
        ? `/dat-lich/thanh-cong?${successQuery.toString()}`
        : '/dat-lich/thanh-cong';
      onNavigateBookingUrl(successUrl);
    } catch (apiErr) {
      submittingRef.current = false;
      setIsSubmitting(false);
      if (isBusinessConflictOrValidationError(apiErr)) {
        if (apiErr.statusCode === 409) {
          setSlotTakenAlert(apiErr.message);
          const numericPetId = Number(formState.selectedSavedPetId);
          const numericExpertId = Number(effectiveDoctorId);
          void fetchBookingAvailabilityApi({
            date: formState.date,
            petId: Number.isInteger(numericPetId) && numericPetId > 0 ? numericPetId : undefined,
            expertId: Number.isInteger(numericExpertId) && numericExpertId > 0 ? numericExpertId : undefined,
            serviceIds: selectedBackendServiceIds,
          })
            .then((res) => {
              if (Array.isArray(res?.busy_slots)) {
                setApiBusySlots(res.busy_slots);
              }
            })
            .catch(() => {});
          goToStep(1);
        } else {
          setSubmitError(apiErr.message);
        }
        return;
      }
      setSubmitError(
        apiErr instanceof Error
          ? apiErr.message
          : isVi
            ? 'Không thể lưu lịch hẹn lúc này. Vui lòng thử lại.'
            : 'Could not save your appointment right now. Please try again.'
      );
    }
  };

  const handleCopyBookingCode = async (code: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2400);
    }
  };

  const estimatedPriceDisplay =
    multiServicePlan.grandTotal > 0
      ? `${finalEstimatedTotal.toLocaleString('vi-VN')}đ`
      : formatEstimatedPriceText(
          selectedService,
          selectedService.dependsOnWeight ? effectiveFormState.weightRange : undefined,
          lang,
          resolvedPetSpecies,
          parsedPetWeightKg
        );

  const quickDates = useMemo(() => {
    return [0, 1, 2, 3, 4, 5, 6].map((offset) => {
      const iso = addDaysToIso(todayIso, offset);
      const closed = isDateClosed(iso, todayIso);
      const slots = getTimeSlotsForDate(iso, bookings, referenceNow);
      const allFull = !closed && slots.length > 0 && slots.every((s) => s.disabled);
      return {
        iso,
        offset,
        closed,
        allFull,
        displayShort: formatIsoDateForDisplay(iso, lang),
      };
    });
  }, [todayIso, bookings, lang, referenceNow]);

  const isOnSuccessPath = isSuccessRoute || isClientSuccessPath;

  return {
    todayIso,
    maxDateIso,
    draftRestored,
    formState: effectiveFormState,
    confirmedBooking,
    isPhoneFocused,
    viDateText,
    touched,
    setTouched,
    step1Submitted,
    step2Submitted,
    step3Submitted,
    step1Errors,
    step2Errors,
    slotTakenAlert,
    setSlotTakenAlert,
    submitError,
    isSubmitting,
    mobileSummaryOpen,
    setMobileSummaryOpen,
    copiedCode,
    selectedService,
    selectedSavedPet,
    resolvedPetSpecies,
    parsedPetWeightKg,
    liveDoctors,
    multiServicePlan,
    violationAssessment,
    effectiveIsPostpaidLocked,
    effectivePostpaidLockReason,
    timeSlots,
    availableSlotsCount,
    estimatedPriceDisplay,
    appliedVoucherCode,
    voucherDiscountAmount,
    customerPhoneForViolation,
    quickDates,
    isOnSuccessPath,
    updateField,
    toggleExtraService,
    goToStep,
    handleClearDraft,
    handleSelectSavedPet,
    handleContinueFromStep1,
    handleContinueFromStep2,
    handlePhoneChange,
    handlePhonePaste,
    handlePhoneFocus,
    handlePhoneBlur,
    handleFinalSubmit,
    handleCopyBookingCode,
  };
}
