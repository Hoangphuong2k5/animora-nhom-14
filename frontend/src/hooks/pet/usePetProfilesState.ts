import { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'sonner';
import { Booking, Language, Pet, UserAccount, Vaccination } from '@/types';
import {
  CareRecord,
  CareRecordType,
  PetProfileEntity,
  WeightLog,
  getActivePets,
  getSafeNow,
  computeDaysFromToday,
  formatDisplayDate,
  getNearestReminderForPet,
  sortAndGroupCareRecords,
  computeWeightTrend,
} from '@/data/petProfilesData';
import { triggerTextDownload } from '@/utils/downloadFile';
import {
  PET_SYNC_EVENT,
  getActiveMedicationReminders,
  type MedicationReminderItem,
} from '@/utils/medicationReminders';
import { API_MUTATION_SYNC_EVENT } from '@/services/animora/apiClient';
import { evaluatePetHideGuard } from '@/policies/petHideGuard';
import { exportPetHealthRecordPrintPdf } from '@/utils/petPdfPrint';
import {
  addPetNoteApi,
  createPetApi,
  fetchMyPetsRaw,
  fetchPetDetailApi,
  hidePetApi,
  mapBackendPetClinicalData,
  mapBackendPetToProfileEntity,
  mapSpeciesViToCode,
  updatePetApi,
  uploadPetAvatarApi,
} from '@/services/animora/petApi';
import {
  preparePetImageForUpload,
  validatePetImageFile,
} from '@/components/pet/profiles/petFormShared';
import type { MedicalRecord, Prescription } from '@/types/expert.type';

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

function parseWeightKg(weightStr?: string): number | null {
  if (!weightStr) return null;
  const cleaned = String(weightStr).replace(/[^\d.,]/g, '').replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Manages live pet profiles, weight logs, customer notes, and health schedules
 * backed 100% by `/api/v1/pets` (SQL Server `dbo.pets`, `dbo.pet_weight_logs`,
 * `dbo.pet_customer_notes`, `dbo.pet_health_schedules`).
 */
export function usePetProfilesState({
  lang,
  currentUser = null,
  bookings = [],
  onUpdatePet,
  onAddPet,
  onDeletePet,
  onBookService,
  onAddBooking,
  onShowToast,
}: UsePetProfilesStateParams) {
  const [referenceNow, setReferenceNow] = useState<Date>(() => getSafeNow());
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<PetProfileEntity[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [careRecords, setCareRecords] = useState<CareRecord[]>([]);
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [emailRemindersMap, setEmailRemindersMap] = useState<Record<string, boolean>>({});

  const [activePetId, setActivePetId] = useState<string>('');
  const [isCrossfading, setIsCrossfading] = useState(false);
  const [petSearchQuery, setPetSearchQuery] = useState('');
  const [careFilter, setCareFilter] = useState<'all' | CareRecordType>('all');
  const [showHiddenPets, setShowHiddenPets] = useState(false);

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
  const [editingCareRecord, setEditingCareRecord] = useState<CareRecord | null>(null);
  const [deletingRecordId, setDeletingRecordId] = useState<string | null>(null);
  const [bookingModalService, setBookingModalService] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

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

  const triggerErrorToast = useCallback(
    (msg: string) => {
      if (onShowToast) {
        onShowToast(msg);
      } else {
        toast.error(msg);
      }
    },
    [onShowToast]
  );

  const ownerName = currentUser?.fullName || 'Khách hàng Animora';

  const loadPetsFromApi = useCallback(async () => {
    if (!currentUser) {
      setProfiles([]);
      setWeightLogs([]);
      setCareRecords([]);
      setMedicalRecords([]);
      setPrescriptions([]);
      setActivePetId('');
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const rawList = await fetchMyPetsRaw(true);
      const detailedList = await Promise.all(
        rawList.map(async (item) => {
          try {
            return await fetchPetDetailApi(item.pet_id ?? item.id);
          } catch {
            return item;
          }
        })
      );

      const nextProfiles: PetProfileEntity[] = [];
      const nextWeights: WeightLog[] = [];
      const nextCareRecords: CareRecord[] = [];
      const nextMedicalRecords: MedicalRecord[] = [];
      const nextPrescriptions: Prescription[] = [];
      const nextReminders: Record<string, boolean> = {};

      for (const dto of detailedList) {
        const mapped = mapBackendPetToProfileEntity(dto, ownerName);
        const clinical = mapBackendPetClinicalData(dto);
        nextProfiles.push(mapped.profile);
        nextWeights.push(...mapped.weightLogs);
        nextCareRecords.push(...mapped.careRecords);
        nextMedicalRecords.push(...clinical.medicalRecords);
        nextPrescriptions.push(...clinical.prescriptions);
        nextReminders[mapped.profile.id] = true;
      }

      setProfiles(nextProfiles);
      setWeightLogs(nextWeights);
      setCareRecords(nextCareRecords);
      setMedicalRecords(nextMedicalRecords);
      setPrescriptions(nextPrescriptions);
      setEmailRemindersMap((prev) => ({ ...nextReminders, ...prev }));
      setActivePetId((prev) => {
        if (prev && nextProfiles.some((p) => p.id === prev)) return prev;
        const firstActive = getActivePets(nextProfiles)[0];
        return firstActive?.id || nextProfiles[0]?.id || '';
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể tải danh sách hồ sơ thú cưng từ máy chủ.'
            : 'Failed to load pet profiles from server.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser, lang, ownerName]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setReferenceNow(new Date());
      void loadPetsFromApi();
    });
    const handleSync = () => {
      if (!cancelled) void loadPetsFromApi();
    };
    window.addEventListener(API_MUTATION_SYNC_EVENT, handleSync);
    window.addEventListener(PET_SYNC_EVENT, handleSync);
    return () => {
      cancelled = true;
      window.removeEventListener(API_MUTATION_SYNC_EVENT, handleSync);
      window.removeEventListener(PET_SYNC_EVENT, handleSync);
    };
  }, [loadPetsFromApi]);

  const activeProfiles = getActivePets(profiles);
  const hiddenProfiles = profiles.filter((p) => Boolean(p.isHidden));
  const displayedPool = showHiddenPets ? profiles : activeProfiles;
  const activePet: PetProfileEntity | undefined =
    displayedPool.find((p) => p.id === activePetId) || displayedPool[0];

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

  const petRecords = careRecords.filter((r) => r.pet === activePet?.id);
  const petWeights = weightLogs.filter((w) => w.pet === activePet?.id);
  const syncedMedicalRecords: MedicalRecord[] = activePet
    ? medicalRecords.filter((r) => r.petId === activePet.id)
    : [];
  const syncedPrescriptions: Prescription[] = activePet
    ? prescriptions.filter((rx) => rx.petId === activePet.id)
    : [];

  const weightTrend = computeWeightTrend(petWeights, lang);
  const medicationReminders: MedicationReminderItem[] = getActiveMedicationReminders(
    syncedPrescriptions,
    referenceNow
  );
  const nearestReminder = getNearestReminderForPet(petRecords, lang, referenceNow);
  const {
    filtered: filteredRecords,
    groupedByYear,
    showYearGroups,
  } = sortAndGroupCareRecords(petRecords, careFilter);

  const nextCheckupDays = computeDaysFromToday(
    activePet?.nextCheckupDate,
    referenceNow
  );

  // ==================== REAL API CRUD ACTIONS ====================
  const saveNewPet = async (created: PetProfileEntity) => {
    try {
      const weightKg = parseWeightKg(created.weight);
      const savedDto = await createPetApi({
        name: created.name.trim(),
        species_code: mapSpeciesViToCode(created.species),
        breed: created.breed?.trim() || null,
        gender: created.gender === 'Cái' ? 'FEMALE' : 'MALE',
        birth_date: created.birthDate || null,
        coat_color: created.coatColor || null,
        avatar_url: created.photo || null,
        weight_kg: weightKg,
        allergies:
          created.allergies && created.allergies !== 'Không có'
            ? created.allergies
            : null,
        special_behaviors: created.specialBehavior || null,
        neutered_status: created.neutered ? 'NEUTERED' : 'INTACT',
        notes: created.note || null,
      });

      const mapped = mapBackendPetToProfileEntity(savedDto, ownerName);
      setIsAddPetModalOpen(false);
      await loadPetsFromApi();
      setActivePetId(mapped.profile.id);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PET_SYNC_EVENT));
      }
      if (onAddPet) {
        onAddPet(mapped.profile, []);
      } else {
        triggerToast(
          lang === 'vi'
            ? `Đã thêm hồ sơ mới cho bé ${mapped.profile.name}!`
            : `Added new profile for ${mapped.profile.name}!`
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể tạo hồ sơ thú cưng lúc này.'
            : 'Could not create pet profile.';
      triggerErrorToast(message);
      throw new Error(message);
    }
  };

  const saveEditPet = async (updated: PetProfileEntity) => {
    try {
      const isLocked = Boolean(updated.medicalLocked);
      const weightKg = parseWeightKg(updated.weight);
      const savedDto = await updatePetApi(updated.id, {
        name: updated.name.trim(),
        species_code: mapSpeciesViToCode(updated.species),
        breed: updated.breed?.trim() || null,
        gender: updated.gender === 'Cái' ? 'FEMALE' : 'MALE',
        birth_date: updated.birthDate || null,
        coat_color: updated.coatColor || null,
        avatar_url: updated.photo || null,
        ...(isLocked
          ? {}
          : {
              weight_kg: weightKg,
              allergies:
                updated.allergies && updated.allergies !== 'Không có'
                  ? updated.allergies
                  : null,
              special_behaviors: updated.specialBehavior || null,
              neutered_status: updated.neutered ? 'NEUTERED' : 'INTACT',
            }),
      });
      const mapped = mapBackendPetToProfileEntity(savedDto, ownerName);
      setIsEditPetModalOpen(false);
      await loadPetsFromApi();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PET_SYNC_EVENT));
      }
      if (onUpdatePet) {
        onUpdatePet(mapped.profile, []);
      } else {
        triggerToast(
          lang === 'vi'
            ? `Đã cập nhật thông tin của ${mapped.profile.name}!`
            : `Updated ${mapped.profile.name}'s profile!`
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể cập nhật thông tin thú cưng.'
            : 'Could not update pet profile.';
      triggerErrorToast(message);
      throw new Error(message);
    }
  };

  const updatePetPhoto = async (file: File) => {
    if (!activePet || isUploadingPhoto) return;
    const validation = validatePetImageFile(file, lang);
    if (!validation.valid) {
      triggerErrorToast(
        validation.error ||
          (lang === 'vi' ? 'Tệp ảnh không hợp lệ.' : 'Invalid image file.')
      );
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const optimized = await preparePetImageForUpload(file);
      const uploaded = await uploadPetAvatarApi(optimized);
      const nextUrl = uploaded.avatar_url || uploaded.url;
      const savedDto = await updatePetApi(activePet.id, {
        avatar_url: nextUrl,
      });
      const mapped = mapBackendPetToProfileEntity(savedDto, ownerName);
      await loadPetsFromApi();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PET_SYNC_EVENT));
      }
      if (onUpdatePet) {
        onUpdatePet(mapped.profile, []);
      }
      triggerToast(
        lang === 'vi'
          ? `Đã cập nhật ảnh mới cho bé ${mapped.profile.name}!`
          : `Updated photo for ${mapped.profile.name}!`
      );
    } catch (err) {
      triggerErrorToast(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể cập nhật ảnh thú cưng lúc này.'
            : 'Could not update pet photo right now.'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const hidePet = async (petId: string, reason?: string) => {
    const target = profiles.find((p) => p.id === petId);
    if (!target) return;

    const cleanReason =
      reason?.trim() ||
      (lang === 'vi' ? 'Khách hàng chủ động ẩn hồ sơ' : 'Hidden by owner');
    try {
      await hidePetApi(petId, cleanReason);
      setIsDeletePetModalOpen(false);
      await loadPetsFromApi();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PET_SYNC_EVENT));
      }
      if (onDeletePet) {
        onDeletePet(petId);
      } else {
        triggerToast(
          lang === 'vi'
            ? `Đã ẩn hồ sơ bé ${target.name}. Lịch sử khám vẫn được bảo lưu an toàn.`
            : `Hidden ${target.name}'s profile. Medical records remain preserved.`
        );
      }
    } catch (err) {
      triggerToast(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể ẩn hồ sơ thú cưng lúc này.'
            : 'Cannot hide pet profile right now.'
      );
    }
  };

  const appendCustomerNote = async (content: string) => {
    if (!activePet || !content.trim()) return;
    try {
      await addPetNoteApi(activePet.id, content.trim());
      await loadPetsFromApi();
      triggerToast(
        lang === 'vi'
          ? `Đã gửi ghi chú mới cho Bác sĩ về bé ${activePet.name}!`
          : `Sent supplementary note for ${activePet.name} to your Vet!`
      );
    } catch (err) {
      triggerToast(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể gửi ghi chú lúc này.'
            : 'Could not save note.'
      );
    }
  };

  const addWeightLog = async (log: WeightLog, formattedWeight: string) => {
    if (!activePet) return;
    if (activePet.medicalLocked) {
      triggerToast(
        lang === 'vi'
          ? 'Cân nặng y tế đã được Bác sĩ khóa sau lần khám. Vui lòng để Bác sĩ cập nhật tại phòng khám.'
          : 'Medical weight is locked by your Vet after clinical examination.'
      );
      return;
    }
    try {
      await updatePetApi(activePet.id, { weight_kg: Number(log.kg) });
      await loadPetsFromApi();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PET_SYNC_EVENT));
      }
      triggerToast(
        lang === 'vi'
          ? `Đã lưu cân nặng mới (${formattedWeight}) cho ${activePet.name}!`
          : `Saved new weight (${formattedWeight}) for ${activePet.name}!`
      );
    } catch (err) {
      triggerToast(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể cập nhật cân nặng lúc này.'
            : 'Could not save weight log.'
      );
    }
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

  const saveCareRecord = (_record: CareRecord, _isEdit: boolean) => {
    void _record;
    void _isEdit;
    setIsCareModalOpen(false);
    triggerToast(
      lang === 'vi'
        ? 'Sổ sức khỏe chỉ xem — dữ liệu tiêm chủng/tẩy giun được đồng bộ trực tiếp khi Bác sĩ thú y cập nhật.'
        : 'Health records are read-only and synced directly by your Vet.'
    );
  };

  const handleConfirmDeleteRecord = () => {
    setDeletingRecordId(null);
    triggerToast(
      lang === 'vi'
        ? 'Không thể xóa bản ghi y tế do Bác sĩ đã lưu trên hệ thống.'
        : 'Official clinical records created by your Vet cannot be deleted.'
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
          ? `Đã mở bản in PDF sổ sức khỏe của ${activePet.name}!`
          : `Opened printable PDF health record for ${activePet.name}!`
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
      phone: phone.trim() || currentUser?.phone || '',
      petType: `${activePet.species} (${activePet.name})`,
      service: bookingModalService,
      date,
      createdAt: new Date().toISOString(),
    };
    if (onAddBooking) {
      onAddBooking(newBooking);
    }
    setBookingModalService(null);
  };

  return {
    loading,
    error,
    refetch: loadPetsFromApi,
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
    handleSelectPet,
    saveEditPet,
    saveNewPet,
    updatePetPhoto,
    isUploadingPhoto,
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
