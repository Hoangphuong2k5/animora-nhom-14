"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { PetSpecies, UserAccount } from "@/types/animora.type";
import type {
  HealthEntry,
  MedicalRecord,
  Prescription,
  WeightLog as ExpertWeightLog,
} from "@/types/expert.type";
import { useAuth } from "@/hooks/useAuth";
import { safeGetStorage } from "@/utils/cartLogic";
import {
  SEED_HEALTH_ENTRIES,
  SEED_MEDICAL_RECORDS,
  SEED_OWNERS,
  SEED_PRESCRIPTIONS,
} from "@/data/expertPortalData";
import {
  INITIAL_CUSTOMERS,
  type CustomerProfile,
} from "@/components/admin/customers/customersData";
import {
  RECEPTIONIST_SYNC_EVENT,
  loadReceptionistAuditLogs,
  loadWalkInPets,
} from "@/data/receptionistOpsData";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
  PET_SYNC_EVENT,
  readAllVetStores,
  readCustomerAuditLogs,
  readExpertPetsRegistry,
  readLiveBookingsSnapshot,
  restoreHiddenPetFromPetDirectory,
} from "@/utils/clinicalSync";
import {
  buildUnifiedPetAuditLogs,
  buildUnifiedPetDirectory,
  canRestorePetInDirectory,
  collectScopedCustomerPetsFromStorage,
  computePetDirectoryKpiStats,
  filterUnifiedPets,
  type PetDirectoryAuditEntry,
  type PetDirectoryFilterState,
  type PetDirectoryMode,
  type UnifiedPetRecord,
} from "@/utils/petDirectoryPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";

const CUSTOMERS_STORAGE_KEY = "animora_customers_v2";
const USERS_STORAGE_KEY = "animora_users_v2";

export interface UseAdminPetsOptions {
  mode?: PetDirectoryMode;
  initialPetId?: string | null;
  initialOwnerPhone?: string | null;
  initialVisibility?: string | null;
}

export function useAdminPets(options: UseAdminPetsOptions = {}) {
  const mode: PetDirectoryMode = options.mode ?? "readonly";
  const { user } = useAuth();

  const [pets, setPets] = useState<UnifiedPetRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<PetDirectoryAuditEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState(
    () => options.initialOwnerPhone?.trim() || ""
  );
  const [filterSpecies, setFilterSpecies] = useState<"all" | PetSpecies>("all");
  const [filterMedicalSource, setFilterMedicalSource] =
    useState<PetDirectoryFilterState["medicalSource"]>("all");
  const [filterStatusAlert, setFilterStatusAlert] =
    useState<PetDirectoryFilterState["statusAlert"]>(() =>
      options.initialVisibility === "hidden"
        ? "hidden"
        : options.initialVisibility === "active"
        ? "active"
        : "all"
    );

  const [selectedPetId, setSelectedPetId] = useState<string | null>(
    () => options.initialPetId || null
  );
  const [restoreModalPet, setRestoreModalPet] =
    useState<UnifiedPetRecord | null>(null);
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);

  const actorName =
    user?.fullName ||
    (mode === "manager" ? "Animora Manager" : "Animora Admin");
  const actorId = user?.id ?? (mode === "manager" ? "manager-01" : "admin-01");

  const loadSyncedPets = useCallback(() => {
    const scopedCustomer = collectScopedCustomerPetsFromStorage();
    const walkInPets = loadWalkInPets();
    const expertPets = readExpertPetsRegistry();

    const savedCustomers = safeGetStorage<CustomerProfile[]>(
      CUSTOMERS_STORAGE_KEY,
      []
    );
    const customerSeeds =
      Array.isArray(savedCustomers) && savedCustomers.length > 0
        ? savedCustomers
        : INITIAL_CUSTOMERS;
    const webUsers = safeGetStorage<UserAccount[]>(USERS_STORAGE_KEY, []);

    // Hợp nhất hồ sơ y tế, đơn thuốc, cân nặng & sổ chăm sóc từ tất cả Bác sĩ + seed
    const medicalMap = new Map<string, MedicalRecord>();
    const rxMap = new Map<string, Prescription>();
    const healthMap = new Map<string, HealthEntry>();
    const expertWeightMap = new Map<string, ExpertWeightLog>();

    for (const m of SEED_MEDICAL_RECORDS) medicalMap.set(m.id, m);
    for (const r of SEED_PRESCRIPTIONS) rxMap.set(r.id, r);
    for (const h of SEED_HEALTH_ENTRIES) healthMap.set(h.id, h);

    for (const { store } of readAllVetStores()) {
      for (const m of store.medicalRecords) medicalMap.set(m.id, m);
      for (const r of store.prescriptions) rxMap.set(r.id, r);
      for (const h of store.healthEntries) healthMap.set(h.id, h);
      for (const w of store.weightLogs) {
        expertWeightMap.set(`${w.petId}|${w.date}|${w.weightKg}`, w);
      }
    }

    const liveBookings =
      readLiveBookingsSnapshot() as unknown as ExtendedBooking[];

    const unified = buildUnifiedPetDirectory({
      webProfiles: scopedCustomer.webProfiles,
      walkInPets,
      expertPets,
      expertOwners: SEED_OWNERS,
      customerSeeds,
      webUsers: Array.isArray(webUsers) ? webUsers : [],
      weightLogs: scopedCustomer.weightLogs,
      expertWeightLogs: Array.from(expertWeightMap.values()),
      careRecords: scopedCustomer.careRecords,
      healthEntries: Array.from(healthMap.values()),
      medicalRecords: Array.from(medicalMap.values()),
      prescriptions: Array.from(rxMap.values()),
      bookings: liveBookings,
      now: new Date(),
    });

    const unifiedAuditLogs = buildUnifiedPetAuditLogs({
      pets: unified,
      customerAuditLogs: readCustomerAuditLogs(),
      receptionistAuditLogs: loadReceptionistAuditLogs(),
    });

    setPets(unified);
    setAuditLogs(unifiedAuditLogs);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      loadSyncedPets();
    });

    const handleSync = () => loadSyncedPets();
    window.addEventListener(PET_SYNC_EVENT, handleSync);
    window.addEventListener(EXPERT_SYNC_EVENT, handleSync);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, handleSync);
    window.addEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, handleSync);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(PET_SYNC_EVENT, handleSync);
      window.removeEventListener(EXPERT_SYNC_EVENT, handleSync);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, handleSync);
      window.removeEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, handleSync);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [loadSyncedPets]);

  const selectedPet = useMemo(() => {
    if (!selectedPetId) return null;
    return pets.find((p) => p.id === selectedPetId) ?? null;
  }, [pets, selectedPetId]);

  const setSelectedPet = useCallback((pet: UnifiedPetRecord | null) => {
    setSelectedPetId(pet ? pet.id : null);
  }, []);

  const kpis = useMemo(() => computePetDirectoryKpiStats(pets), [pets]);

  const filterState: PetDirectoryFilterState = useMemo(
    () => ({
      searchQuery,
      species: filterSpecies,
      medicalSource: filterMedicalSource,
      statusAlert: filterStatusAlert,
    }),
    [searchQuery, filterSpecies, filterMedicalSource, filterStatusAlert]
  );

  const filteredPets = useMemo(
    () => filterUnifiedPets(pets, filterState),
    [pets, filterState]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    filterSpecies !== "all" ||
    filterMedicalSource !== "all" ||
    filterStatusAlert !== "all";

  const resetFilters = useCallback(() => {
    setSearchQuery("");
    setFilterSpecies("all");
    setFilterMedicalSource("all");
    setFilterStatusAlert("all");
  }, []);

  const requestRestorePet = useCallback(
    (pet: UnifiedPetRecord) => {
      const guard = canRestorePetInDirectory(mode, pet);
      if (!guard.allowed) {
        toast.error(guard.reason || "Không thể khôi phục hồ sơ thú cưng này.");
        return;
      }
      setRestoreModalPet(pet);
    },
    [mode]
  );

  const confirmRestorePet = useCallback(
    (pet: UnifiedPetRecord, reason: string) => {
      const res = restoreHiddenPetFromPetDirectory({
        mode,
        pet: {
          id: pet.id,
          name: pet.name,
          species: pet.species,
          breed: pet.breed,
          age: pet.age,
          isHidden: pet.isHidden,
          hiddenReason: pet.hiddenReason,
          ownerName: pet.ownerName,
          ownerPhone: pet.ownerPhone,
        },
        reason,
        actorId,
        actorName,
      });

      if (!res.ok) {
        toast.error(res.error || "Không thể khôi phục hồ sơ thú cưng.");
        return;
      }

      setRestoreModalPet(null);
      loadSyncedPets();
      toast.success(
        `Đã khôi phục hồ sơ bé ${pet.name} đồng bộ sang tài khoản khách & luồng đặt lịch (đã ghi Audit Log)!`
      );
    },
    [actorId, actorName, loadSyncedPets, mode]
  );

  return {
    pets,
    filteredPets,
    kpis,
    auditLogs,
    searchQuery,
    setSearchQuery,
    filterSpecies,
    setFilterSpecies,
    filterMedicalSource,
    setFilterMedicalSource,
    filterStatusAlert,
    setFilterStatusAlert,
    hasActiveFilters,
    resetFilters,
    selectedPet,
    setSelectedPet,
    restoreModalPet,
    setRestoreModalPet,
    requestRestorePet,
    confirmRestorePet,
    isAuditDrawerOpen,
    setIsAuditDrawerOpen,
  };
}
