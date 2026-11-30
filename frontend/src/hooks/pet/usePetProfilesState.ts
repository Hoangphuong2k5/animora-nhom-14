import { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'sonner';
import { Booking, Language, Pet, UserAccount, Vaccination } from '@/types';
import {
  getScopedPetProfilesStorageKey,
  loadScopedCareRecordsForUser,
  loadScopedEmailRemindersForUser,
  loadScopedPetProfilesForUser,
  loadScopedWeightLogsForUser,
  saveScopedCareRecordsForUser,
  saveScopedEmailRemindersForUser,
  saveScopedPetProfilesForUser,
  saveScopedWeightLogsForUser,
} from '@/utils/petOwnerScope';
import {
  CareRecord,
  CareRecordType,
  PetProfileEntity,
  WeightLog,
  INITIAL_WEIGHT_LOGS,
  INITIAL_CARE_RECORDS,
  createInitialPetProfiles,
  createInitialWeightLogs,
  createInitialCareRecords,
  getActivePets,
  getSafeNow,
  computeDaysFromToday,
  formatDisplayDate,
  getNearestReminderForPet,
  sortAndGroupCareRecords,
  computeWeightTrend,
  formatWeightNumber,
} from '@/data/petProfilesData';
import { triggerTextDownload } from '@/utils/downloadFile';
import {
  EXPERT_SYNC_EVENT,
  PET_SYNC_EVENT,
  appendCustomerNoteToExpertPet,
  getActiveMedicationReminders,
  getDoctorCareRecordsForCustomerPet,
  getDoctorWeightLogsForCustomerPet,
  getSyncedMedicalRecordsForCustomerPet,
  getSyncedPetMedicalStateForCustomerPet,
  getSyncedPrescriptionsForCustomerPet,
  syncCustomerPetToExpertRegistry,
} from '@/utils/clinicalSync';
import { evaluatePetHideGuard } from '@/utils/petHideGuard';
import { exportPetHealthRecordPrintPdf } from '@/utils/petPdfPrint';
import type { MedicalRecord, Prescription } from '@/types/expert.type';

const STORAGE_KEYS = {
  PROFILES: 'animora_pet_profiles_v3',
  WEIGHTS: 'animora_pet_weights_v3',
  RECORDS: 'animora_pet_care_records_v3',
  EMAIL_REMINDERS: 'animora_pet_email_reminders_v3',
};

interface UsePetProfilesStateParams {
  lang: Language;
  currentUser?: UserAccount | null;
  isDemoMode?: boolean;
  bookings?: Booking[];
  onUpdateBooking?: (updatedBooking: Booking) => void;
  onUpdatePet?: (updatedPet: Pet, updatedVaccinations: Vaccination[]) => void;
  onAddPet?: (newPet: Pet, newVaccinations: Vaccination[]) => void;
  onDeletePet?: (petId: string) => void;
  onBookService?: (serviceName: string) => void;
  onAddBooking?: (booking: Booking) => void;
  onShowToast?: (text: string) => void;
}

/**
 * Manages pet profiles, weight logs, care history records, email reminders,
 * localStorage hydration/persistence, and modal triggers.
 */
export function usePetProfilesState({
  lang,
  currentUser = null,
  isDemoMode = false,
  bookings = [],
  onUpdateBooking,
  onUpdatePet,
  onAddPet,
  onDeletePet,
  onBookService,
  onAddBooking,
  onShowToast,
}: UsePetProfilesStateParams) {
  const [isStorageHydrated, setIsStorageHydrated] = useState(false);
  const loadedProfileScopeKeyRef = useRef<string | null>(null);
  const [referenceNow, setReferenceNow] = useState<Date>(() => getSafeNow());

  const [profiles, setProfiles] = useState<PetProfileEntity[]>([]);
  const [weightLogs, setWeightLogs] =
    useState<WeightLog[]>(INITIAL_WEIGHT_LOGS);
  const [careRecords, setCareRecords] =
    useState<CareRecord[]>(INITIAL_CARE_RECORDS);
  const [emailRemindersMap, setEmailRemindersMap] = useState<
    Record<string, boolean>
  >({
    'pet-1': true,
    'pet-2': true,
    'pet-3': true,
    'pet-6': true,
  });

  const [activePetId, setActivePetId] = useState<string>('');
  const [isCrossfading, setIsCrossfading] = useState(false);
  const [petSearchQuery, setPetSearchQuery] = useState('');
  const [careFilter, setCareFilter] = useState<'all' | CareRecordType>('all');

  // Selector scroll edges
  const selectorScrollerRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Modals state
  const [isEditPetModalOpen, setIsEditPetModalOpen] = useState(false);
  const [isAddPetModalOpen, setIsAddPetModalOpen] = useState(false);
  const [isDeletePetModalOpen, setIsDeletePetModalOpen] = useState(false);
  const [isWeightModalOpen, setIsWeightModalOpen] = useState(false);
  const [isCareModalOpen, setIsCareModalOpen] = useState(false);
  const [careModalDefaultType, setCareModalDefaultType] =
    useState<CareRecordType>('vaccine');
  const [editingCareRecord, setEditingCareRecord] = useState<CareRecord | null>(
    null
  );
  const [deletingRecordId, setDeletingRecordId] = useState<string | null>(null);
  const [bookingModalService, setBookingModalService] = useState<string | null>(
    null
  );
  const [syncRevision, setSyncRevision] = useState(0);

  useEffect(() => {
    const bump = () => setSyncRevision((v) => v + 1);
    window.addEventListener(PET_SYNC_EVENT, bump);
    window.addEventListener(EXPERT_SYNC_EVENT, bump);
    return () => {
      window.removeEventListener(PET_SYNC_EVENT, bump);
      window.removeEventListener(EXPERT_SYNC_EVENT, bump);
    };
  }, []);

  const triggerToast = useCallback(
    (msg: string) => {
      if (onShowToast) {
        onShowToast(msg);
      } else {
        toast.success(msg);
      }
    },
    [onShowToast]
  );

  // Hydrate from localStorage after mount (scoped theo từng tài khoản)
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const realNow = new Date();
      setReferenceNow(realNow);

      const demoProfiles = createInitialPetProfiles(realNow);
      const demoWeights = createInitialWeightLogs(realNow);
      const demoCareRecords = createInitialCareRecords(realNow);
      const demoReminders: Record<string, boolean> = {
        'pet-1': true,
        'pet-2': true,
        'pet-3': true,
        'pet-6': true,
      };
      const profileScopeKey = isDemoMode
        ? STORAGE_KEYS.PROFILES
        : currentUser
          ? getScopedPetProfilesStorageKey(currentUser)
          : null;
      loadedProfileScopeKeyRef.current = profileScopeKey;

      const resolvedProfiles = isDemoMode
        ? demoProfiles
        : loadScopedPetProfilesForUser(currentUser, demoProfiles);
      setProfiles(resolvedProfiles);
      setActivePetId((prev) =>
        resolvedProfiles.some((p) => p.id === prev)
          ? prev
          : resolvedProfiles[0]?.id || ''
      );

      setWeightLogs(
        isDemoMode
          ? demoWeights
          : loadScopedWeightLogsForUser(currentUser, demoWeights)
      );

      const rawRecords = isDemoMode
        ? demoCareRecords
        : loadScopedCareRecordsForUser(currentUser, demoCareRecords);
      const sanitizedRecords = rawRecords.map((rec) => {
        const lowerName = `${rec.name || ''} ${rec.nameEn || ''}`.toLowerCase();
        if (
          rec.id === 'care-501' ||
          rec.id === 'care-502' ||
          lowerName.includes('polyomavirus') ||
          lowerName.includes('vẹt') ||
          lowerName.includes('avian') ||
          lowerName.includes('dưỡng mỏ')
        ) {
          if (rec.id === 'care-502' || lowerName.includes('beak') || lowerName.includes('mỏ')) {
            return {
              ...rec,
              name: 'Kiểm tra răng cửa & cắt móng định kỳ cho thỏ',
              nameEn: 'Rabbit Incisor Check & Nail Trim',
              notes: 'Răng mọc đều đẹp, bé rất hợp tác với bác sĩ.',
              notesEn: 'Even incisor wear, very calm during grooming.',
            };
          }
          return {
            ...rec,
            name: 'Vắc-xin phòng Xuất huyết Thỏ (RHDV2)',
            nameEn: 'Rabbit Hemorrhagic Disease RHDV2 Vaccine',
            notes: 'Bộ lông mềm mượt, nhịp thở và tiêu hóa ổn định.',
            notesEn: 'Soft coat, clear respiration and healthy digestion.',
          };
        }
        return rec;
      });
      setCareRecords(sanitizedRecords);

      setEmailRemindersMap(
        isDemoMode
          ? demoReminders
          : loadScopedEmailRemindersForUser(currentUser, demoReminders)
      );

      setIsStorageHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser, isDemoMode]);

  // Sync back to localStorage (đúng scope user hiện tại, tránh ghi đè chéo giữa các tài khoản)
  useEffect(() => {
    if (!isStorageHydrated || isDemoMode || !currentUser) return;
    const scopeKey = getScopedPetProfilesStorageKey(currentUser);
    if (loadedProfileScopeKeyRef.current !== scopeKey) return;
    try {
      saveScopedPetProfilesForUser(currentUser, profiles);
      window.dispatchEvent(new Event(PET_SYNC_EVENT));
    } catch {
      // ignore
    }
  }, [profiles, isStorageHydrated, currentUser, isDemoMode]);

  useEffect(() => {
    if (!isStorageHydrated || isDemoMode || !currentUser) return;
    const scopeKey = getScopedPetProfilesStorageKey(currentUser);
    if (loadedProfileScopeKeyRef.current !== scopeKey) return;
    try {
      saveScopedWeightLogsForUser(currentUser, weightLogs);
      window.dispatchEvent(new Event(PET_SYNC_EVENT));
    } catch {
      // ignore
    }
  }, [weightLogs, isStorageHydrated, currentUser, isDemoMode]);

  useEffect(() => {
    if (!isStorageHydrated || isDemoMode || !currentUser) return;
    const scopeKey = getScopedPetProfilesStorageKey(currentUser);
    if (loadedProfileScopeKeyRef.current !== scopeKey) return;
    try {
      saveScopedCareRecordsForUser(currentUser, careRecords);
      window.dispatchEvent(new Event(PET_SYNC_EVENT));
    } catch {
      // ignore
    }
  }, [careRecords, isStorageHydrated, currentUser, isDemoMode]);

  useEffect(() => {
    if (!isStorageHydrated || isDemoMode || !currentUser) return;
    const scopeKey = getScopedPetProfilesStorageKey(currentUser);
    if (loadedProfileScopeKeyRef.current !== scopeKey) return;
    try {
      saveScopedEmailRemindersForUser(currentUser, emailRemindersMap);
    } catch {
      // ignore
    }
  }, [emailRemindersMap, isStorageHydrated, currentUser, isDemoMode]);

  const activeProfiles = getActivePets(profiles);
  const hiddenProfiles = profiles.filter((p) => Boolean(p.isHidden));
  const [showHiddenPets, setShowHiddenPets] = useState(false);

  const displayedPool = showHiddenPets ? profiles : activeProfiles;
  const rawActivePet =
    displayedPool.find((p) => p.id === activePetId) || displayedPool[0];

  // Đồng bộ 2 chiều trạng thái khóa y tế (medicalLocked) và customerNotes từ Expert Store
  const syncedMedical =
    isStorageHydrated && rawActivePet
      ? (() => {
          void syncRevision;
          return getSyncedPetMedicalStateForCustomerPet(
            rawActivePet.id,
            rawActivePet.name
          );
        })()
      : null;

  const activePet: PetProfileEntity | undefined = rawActivePet
    ? (() => {
        const mergedNotesMap = new Map(
          (rawActivePet.customerNotes ?? []).map((n) => [n.id, n])
        );
        for (const n of syncedMedical?.customerNotes ?? []) {
          mergedNotesMap.set(n.id, n);
        }
        const mergedNotes = Array.from(mergedNotesMap.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        const syncedWeightStr =
          typeof syncedMedical?.weightKg === 'number'
            ? `${formatWeightNumber(syncedMedical.weightKg, lang)} kg`
            : rawActivePet.weight;
        return {
          ...rawActivePet,
          medicalLocked: Boolean(
            rawActivePet.medicalLocked || syncedMedical?.medicalLocked
          ),
          weight: syncedMedical?.medicalLocked ? syncedWeightStr : rawActivePet.weight,
          allergies:
            syncedMedical?.medicalLocked && syncedMedical.allergies
              ? syncedMedical.allergies
              : rawActivePet.allergies,
          specialBehavior:
            syncedMedical?.medicalLocked && syncedMedical.specialBehavior
              ? syncedMedical.specialBehavior
              : rawActivePet.specialBehavior,
          neutered:
            syncedMedical?.medicalLocked &&
            typeof syncedMedical.neutered === 'boolean'
              ? syncedMedical.neutered
              : rawActivePet.neutered,
          customerNotes: mergedNotes,
        };
      })()
    : undefined;

  const hidePetGuard = activePet
    ? evaluatePetHideGuard(activePet, bookings, referenceNow, currentUser?.phone)
    : null;

  const updateSelectorScrollEdges = useCallback(() => {
    const el = selectorScrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateSelectorScrollEdges();
    window.addEventListener('resize', updateSelectorScrollEdges);
    return () => window.removeEventListener('resize', updateSelectorScrollEdges);
  }, [profiles.length, petSearchQuery, updateSelectorScrollEdges]);

  const handleSelectPet = (petId: string) => {
    if (petId === activePetId) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setActivePetId(petId);
    if (!prefersReduced) {
      setIsCrossfading(true);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setIsCrossfading(false);
        });
      });
    }

    const scroller = selectorScrollerRef.current;
    const btn = pillRefs.current[petId];
    if (scroller && btn) {
      const targetLeft =
        btn.offsetLeft - scroller.clientWidth / 2 + btn.clientWidth / 2;
      scroller.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }
  };

  const visibleSelectorPets = displayedPool.filter((p) => {
    if (!petSearchQuery.trim()) return true;
    const q = petSearchQuery.toLowerCase().trim();
    return (
      p.name.toLowerCase().includes(q) ||
      p.species.toLowerCase().includes(q) ||
      p.breed.toLowerCase().includes(q)
    );
  });

  const doctorCareRecords: CareRecord[] =
    isStorageHydrated && activePet
      ? getDoctorCareRecordsForCustomerPet(activePet.id, activePet.name)
      : [];
  const basePetRecords = careRecords.filter((r) => r.pet === activePet?.id);
  const petRecords = [
    ...doctorCareRecords.filter(
      (dr) => !basePetRecords.some((br) => br.id === dr.id)
    ),
    ...basePetRecords,
  ];

  const doctorWeights: WeightLog[] =
    isStorageHydrated && activePet
      ? getDoctorWeightLogsForCustomerPet(activePet.id, activePet.name)
      : [];
  const basePetWeights = weightLogs.filter((w) => w.pet === activePet?.id);
  const petWeights = [
    ...basePetWeights,
    ...doctorWeights.filter(
      (dw) => !basePetWeights.some((bw) => bw.date === dw.date && bw.kg === dw.kg)
    ),
  ];

  const syncedMedicalRecords: MedicalRecord[] =
    isStorageHydrated && activePet
      ? (() => {
          void syncRevision;
          return getSyncedMedicalRecordsForCustomerPet(activePet.id, activePet.name);
        })()
      : [];
  const syncedPrescriptions: Prescription[] =
    isStorageHydrated && activePet
      ? (() => {
          void syncRevision;
          return getSyncedPrescriptionsForCustomerPet(activePet.id, activePet.name);
        })()
      : [];

  const weightTrend = computeWeightTrend(petWeights, lang);
  const medicationReminders = getActiveMedicationReminders(
    syncedPrescriptions,
    referenceNow
  );
  const nearestReminder = getNearestReminderForPet(
    petRecords,
    lang,
    referenceNow
  );
  const {
    filtered: filteredRecords,
    groupedByYear,
    showYearGroups,
  } = sortAndGroupCareRecords(petRecords, careFilter);

  const nextCheckupDays = computeDaysFromToday(
    activePet?.nextCheckupDate,
    referenceNow
  );

  // Actions
  const saveEditPet = (updated: PetProfileEntity) => {
    setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    syncCustomerPetToExpertRegistry({
      id: updated.id,
      name: updated.name,
      species: updated.species,
      breed: updated.breed,
      gender: updated.gender,
      age: updated.age,
      weight: updated.weight,
      photo: updated.photo,
      allergies: updated.allergies,
      specialBehavior: updated.specialBehavior,
      neutered: updated.neutered,
      notes: updated.note,
    });
    if (onUpdatePet) {
      onUpdatePet(updated, []);
    } else {
      triggerToast(
        lang === 'vi'
          ? `Đã cập nhật thông tin của ${updated.name}!`
          : `Updated ${updated.name}'s profile!`
      );
    }
    setIsEditPetModalOpen(false);
  };

  const saveNewPet = (created: PetProfileEntity, initialLog: WeightLog) => {
    setProfiles((prev) => [...prev, created]);
    setWeightLogs((prev) => [...prev, initialLog]);
    syncCustomerPetToExpertRegistry({
      id: created.id,
      name: created.name,
      species: created.species,
      breed: created.breed,
      gender: created.gender,
      age: created.age,
      weight: created.weight,
      photo: created.photo,
      allergies: created.allergies,
      specialBehavior: created.specialBehavior,
      neutered: created.neutered,
      notes: created.note,
    });
    if (onAddPet) {
      onAddPet(created, []);
    } else {
      triggerToast(
        lang === 'vi'
          ? `Đã thêm hồ sơ mới cho bé ${created.name}!`
          : `Added new profile for ${created.name}!`
      );
    }
    setActivePetId(created.id);
    setIsAddPetModalOpen(false);
  };

  const hidePet = (petId: string, reason?: string) => {
    const target = profiles.find((p) => p.id === petId);
    if (!target) return;

    const guard = evaluatePetHideGuard(
      target,
      bookings,
      new Date(),
      currentUser?.phone
    );
    if (!guard.canHide) {
      triggerToast(
        guard.hardBlockReasons[0] ||
          (lang === 'vi'
            ? 'Không thể ẩn thú cưng khi đang có lịch hẹn hoặc hóa đơn chưa hoàn tất.'
            : 'Cannot hide pet while active visits or unpaid invoices exist.')
      );
      return;
    }

    // Hủy toàn bộ lịch hẹn sắp tới liên quan theo đúng chính sách v1.5 SSOT
    if (onUpdateBooking && guard.affectedUpcomingBookings.length > 0) {
      const cancelledAt = new Date().toISOString();
      for (const { booking, assessment } of guard.affectedUpcomingBookings) {
        onUpdateBooking({
          ...booking,
          status: 'Đã hủy',
          cancelledAt,
          cancellationFee: assessment.feeAmount,
          refundAmount: assessment.refundAmount,
          paymentState:
            assessment.feeAmount > 0
              ? 'partial_fee'
              : assessment.refundAmount > 0
              ? 'refunded'
              : booking.paymentState,
          cancelReason: `Tự động hủy do ẩn hồ sơ thú cưng ${target.name} — ${assessment.label}`,
        });
      }
    }

    const nowIso = new Date().toISOString();
    const nextProfiles = profiles.map((p) =>
      p.id === petId
        ? {
            ...p,
            isHidden: true,
            hiddenAt: nowIso,
            hiddenReason:
              reason?.trim() ||
              (lang === 'vi' ? 'Khách hàng chủ động ẩn hồ sơ' : 'Hidden by owner'),
          }
        : p
    );
    setProfiles(nextProfiles);

    const remainingActive = getActivePets(nextProfiles);
    if (activePetId === petId && !showHiddenPets) {
      setActivePetId(remainingActive[0]?.id || '');
    }
    // Đồng bộ trạng thái ẩn sang kho thú cưng BS/NVCS qua hàm SSOT (bảo toàn khóa y tế BS)
    syncCustomerPetToExpertRegistry({
      id: target.id,
      name: target.name,
      species: target.species,
      breed: target.breed,
      gender: target.gender,
      weight: target.weight,
      isHidden: true,
      hiddenAt: nowIso,
    });
    if (onUpdatePet) {
      const hiddenEntity = nextProfiles.find((p) => p.id === petId);
      if (hiddenEntity) onUpdatePet(hiddenEntity, []);
    } else if (onDeletePet) {
      onDeletePet(petId);
    }
    triggerToast(
      lang === 'vi'
        ? `Đã ẩn hồ sơ bé ${target.name}. Lịch sử khám và đơn thuốc vẫn được bảo lưu an toàn.`
        : `Hidden ${target.name}'s profile. Medical records are safely preserved.`
    );
    setIsDeletePetModalOpen(false);
  };

  const appendCustomerNote = (content: string) => {
    if (!activePet || !content.trim()) return;
    const createdNote = appendCustomerNoteToExpertPet(
      activePet.id,
      activePet.name,
      content,
      {
        id: activePet.id,
        name: activePet.name,
        species: activePet.species,
        breed: activePet.breed,
        gender: activePet.gender,
        age: activePet.age,
        weight: activePet.weight,
        photo: activePet.photo,
        allergies: activePet.allergies,
        specialBehavior: activePet.specialBehavior,
        neutered: activePet.neutered,
        notes: activePet.note,
        isHidden: activePet.isHidden,
        hiddenAt: activePet.hiddenAt,
      }
    );
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === activePet.id
          ? { ...p, customerNotes: [createdNote, ...(p.customerNotes ?? [])] }
          : p
      )
    );
    triggerToast(
      lang === 'vi'
        ? `Đã gửi ghi chú mới cho Bác sĩ về bé ${activePet.name}!`
        : `Sent supplementary note for ${activePet.name} to your Vet!`
    );
  };

  const addWeightLog = (log: WeightLog, formattedWeight: string) => {
    if (!activePet) return;
    if (activePet.medicalLocked) {
      triggerToast(
        lang === 'vi'
          ? 'Cân nặng y tế đã được Bác sĩ khóa sau lần khám. Vui lòng để Bác sĩ cập nhật tại phòng khám.'
          : 'Medical weight is locked by your Vet after clinical examination.'
      );
      return;
    }
    setWeightLogs((prev) => [...prev, log]);
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === activePet.id ? { ...p, weight: formattedWeight } : p
      )
    );
    triggerToast(
      lang === 'vi'
        ? `Đã lưu cân nặng mới (${formattedWeight}) cho ${activePet.name}!`
        : `Saved new weight (${formattedWeight}) for ${activePet.name}!`
    );
  };

  const openAddCareModal = (defaultType: CareRecordType = 'vaccine') => {
    setEditingCareRecord(null);
    setCareModalDefaultType(defaultType);
    setIsCareModalOpen(true);
  };

  const openEditCareModal = (rec: CareRecord) => {
    setEditingCareRecord(rec);
    setCareModalDefaultType(rec.type);
    setIsCareModalOpen(true);
  };

  const saveCareRecord = (record: CareRecord, isEdit: boolean) => {
    if (!activePet) return;
    if (isEdit) {
      setCareRecords((prev) =>
        prev.map((r) => (r.id === record.id ? record : r))
      );
      triggerToast(
        lang === 'vi'
          ? 'Đã cập nhật lịch sử chăm sóc thành công!'
          : 'Care record updated successfully!'
      );
    } else {
      setCareRecords((prev) => [record, ...prev]);
      triggerToast(
        lang === 'vi'
          ? `Đã thêm lịch chăm sóc mới cho ${activePet.name}!`
          : `Added new care record for ${activePet.name}!`
      );
    }
    setIsCareModalOpen(false);
  };

  const handleConfirmDeleteRecord = () => {
    if (!deletingRecordId) return;
    setCareRecords((prev) => prev.filter((r) => r.id !== deletingRecordId));
    setDeletingRecordId(null);
    triggerToast(
      lang === 'vi' ? 'Đã xóa mục lịch sử chăm sóc.' : 'Deleted care record.'
    );
  };

  const handleDownloadAttachment = (rec: CareRecord) => {
    if (!activePet) return;
    const filename =
      rec.attachmentName ||
      `phieu-cham-soc-${activePet.name.toLowerCase().replace(/\s+/g, '-')}-${rec.date}.txt`;
    const content = [
      `ANIMORA VETERINARY & PET CARE — CHỨNG NHẬN CHĂM SÓC`,
      `====================================================`,
      `Bé cưng / Pet: ${activePet.name} (${activePet.species} · ${activePet.breed})`,
      `Hạng mục / Record: ${rec.name}`,
      `Ngày thực hiện / Date: ${formatDisplayDate(rec.date, lang)}`,
      rec.nextDueDate
        ? `Ngày nhắc tiếp theo / Next Due: ${formatDisplayDate(rec.nextDueDate, lang)}`
        : '',
      rec.notes ? `Ghi chú bác sĩ / Notes: ${rec.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    triggerTextDownload(
      filename.endsWith('.pdf') ? filename.replace('.pdf', '.txt') : filename,
      content,
      'text/plain;charset=utf-8'
    );

    triggerToast(
      lang === 'vi'
        ? `Đang tải tệp đính kèm: ${rec.attachmentName || filename}`
        : `Downloading attachment: ${rec.attachmentName || filename}`
    );
  };

  const isEmailReminderOn = Boolean(emailRemindersMap[activePet?.id || '']);

  const handleToggleEmailReminder = () => {
    if (!activePet) return;
    const nextVal = !isEmailReminderOn;
    setEmailRemindersMap((prev) => ({ ...prev, [activePet.id]: nextVal }));
    triggerToast(
      nextVal
        ? lang === 'vi'
          ? `Đã bật nhắc lịch qua email cho bé ${activePet.name}.`
          : `Enabled email reminders for ${activePet.name}.`
        : lang === 'vi'
        ? `Đã tắt nhắc lịch qua email cho bé ${activePet.name}.`
        : `Disabled email reminders for ${activePet.name}.`
    );
  };

  const handleExportPdf = () => {
    if (!activePet) return;
    const opened = exportPetHealthRecordPrintPdf({
      pet: activePet,
      lang,
      weightTrend,
      petRecords,
      medicalRecords: syncedMedicalRecords,
      prescriptions: syncedPrescriptions,
    });
    triggerToast(
      opened
        ? lang === 'vi'
          ? `Đã mở bản in PDF sổ sức khỏe của ${activePet.name} (đã ẩn thông tin chủ nuôi)!`
          : `Opened printable PDF health record for ${activePet.name} (owner info hidden)!`
        : lang === 'vi'
        ? 'Trình duyệt đang chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up để xuất PDF.'
        : 'Pop-up blocked. Please allow pop-ups to export PDF.'
    );
  };

  const handleOpenReminderBooking = (serviceName: string) => {
    setBookingModalService(serviceName);
    if (onBookService) {
      onBookService(serviceName);
    }
  };

  const submitReminderBooking = (
    customerName: string,
    phone: string,
    date: string
  ) => {
    if (!bookingModalService || !activePet) return;
    const newBooking: Booking = {
      id: 'bk-' + Date.now(),
      fullName: customerName.trim() || activePet.owner || 'Khách hàng Animora',
      phone: phone.trim() || '0901234567',
      petType: `${activePet.species} (${activePet.name})`,
      service: bookingModalService,
      date,
      createdAt: new Date().toISOString(),
    };
    if (onAddBooking) {
      onAddBooking(newBooking);
    } else {
      triggerToast(
        lang === 'vi'
          ? `Đã đặt lịch "${bookingModalService}" cho bé ${activePet.name}!`
          : `Booked "${bookingModalService}" for ${activePet.name}!`
      );
    }
    setBookingModalService(null);
  };

  return {
    referenceNow,
    profiles: displayedPool,
    hiddenProfilesCount: hiddenProfiles.length,
    showHiddenPets,
    setShowHiddenPets,
    activePet,
    hidePetGuard,
    isCrossfading,
    petSearchQuery,
    setPetSearchQuery,
    careFilter,
    setCareFilter,
    selectorScrollerRef,
    pillRefs,
    canScrollLeft,
    canScrollRight,
    updateSelectorScrollEdges,
    visibleSelectorPets,
    careRecords,
    petRecords,
    syncedMedicalRecords,
    syncedPrescriptions,
    weightTrend,
    medicationReminders,
    nearestReminder,
    filteredRecords,
    groupedByYear,
    showYearGroups,
    nextCheckupDays,
    isEmailReminderOn,
    // Modals
    isEditPetModalOpen,
    setIsEditPetModalOpen,
    isAddPetModalOpen,
    setIsAddPetModalOpen,
    isDeletePetModalOpen,
    setIsDeletePetModalOpen,
    isWeightModalOpen,
    setIsWeightModalOpen,
    isCareModalOpen,
    setIsCareModalOpen,
    careModalDefaultType,
    editingCareRecord,
    deletingRecordId,
    setDeletingRecordId,
    bookingModalService,
    setBookingModalService,
    // Actions
    handleSelectPet,
    saveEditPet,
    saveNewPet,
    hidePet,
    appendCustomerNote,
    addWeightLog,
    openAddCareModal,
    openEditCareModal,
    saveCareRecord,
    handleConfirmDeleteRecord,
    handleDownloadAttachment,
    handleToggleEmailReminder,
    handleExportPdf,
    handleOpenReminderBooking,
    submitReminderBooking,
  };
}

