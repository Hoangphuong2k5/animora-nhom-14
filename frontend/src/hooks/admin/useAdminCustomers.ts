"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { UserAccount } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import {
  INITIAL_CUSTOMERS,
  type CustomerProfile,
} from "@/components/admin/customers/customersData";
import type { PetProfileEntity } from "@/data/petProfilesData";
import {
  INITIAL_WALK_IN_PETS,
  RECEPTIONIST_SYNC_EVENT,
  loadWalkInCustomers,
  loadWalkInPets,
  saveWalkInPets,
} from "@/data/receptionistOpsData";
import { ORDERS_SYNC_EVENT, readOrdersFromStorage } from "@/utils/orderSync";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  PET_SYNC_EVENT,
  addCustomerInternalNoteWithAudit,
  readCustomerAuditLogs,
  readCustomerInternalNotes,
  readCustomerLockMetaMap,
  readLiveBookingsSnapshot,
  restoreHiddenPetWithAudit,
  toggleWebAccountLockWithAudit,
} from "@/utils/clinicalSync";
import {
  buildUnifiedCustomerDirectory,
  canRestoreHiddenPet,
  canToggleCustomerAccountLock,
  computeCustomerDirectoryKpis,
  filterUnifiedCustomers,
  type CustomerAuditLogEntry,
  type CustomerWorkspaceMode,
  type UnifiedCustomerFilterState,
  type UnifiedCustomerPet,
  type UnifiedCustomerProfile,
} from "@/utils/customerPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";

const CUSTOMERS_STORAGE_KEY = "animora_customers_v2";
const USERS_STORAGE_KEY = "animora_users_v2";
const PET_PROFILES_STORAGE_KEY = "animora_pet_profiles_v3";
const CUSTOMER_V15_MIGRATION_KEY = "animora_customer_v15_seed_ver";
const CUSTOMER_V15_MIGRATION_VER = "v15_2";

export interface RestorePetModalTarget {
  customer: UnifiedCustomerProfile;
  pet: UnifiedCustomerPet;
}

/**
 * Manages live unified customer directory (Web + Walk-in + Live Bookings + Shop Orders + Active/Hidden Pets),
 * strict Manager vs. Admin RBAC actions, Audit Log Drawer, and cross-portal event sync.
 */
export function useAdminCustomers(
  mode: CustomerWorkspaceMode = "manager",
  initialSearchQuery?: string | null
) {
  const { user } = useAuth();
  const [customers, setCustomers] = useState<UnifiedCustomerProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<CustomerAuditLogEntry[]>([]);

  const [searchQuery, setSearchQuery] = useState(
    () => initialSearchQuery?.trim() || ""
  );
  const [accountTypeFilter, setAccountTypeFilter] = useState<
    "all" | "web" | "walk_in"
  >("all");
  const [violationFilter, setViolationFilter] = useState<
    "all" | "normal" | "warning" | "locked_postpaid"
  >("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "locked" | "has_hidden_pets"
  >("all");

  const [selectedCustomerPhone, setSelectedCustomerPhone] = useState<
    string | null
  >(null);
  const [lockModalCustomer, setLockModalCustomer] =
    useState<UnifiedCustomerProfile | null>(null);
  const [restorePetModalTarget, setRestorePetModalTarget] =
    useState<RestorePetModalTarget | null>(null);
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);

  const actorName =
    user?.fullName ||
    (mode === "admin" ? "Animora Admin" : "Animora Manager");
  const actorId = user?.id ?? (mode === "admin" ? "admin-01" : "manager-01");

  const hydrateLiveDirectory = useCallback(() => {
    const migrationVer = safeGetStorage<string>(CUSTOMER_V15_MIGRATION_KEY, "");
    const savedCustomers = safeGetStorage<CustomerProfile[]>(
      CUSTOMERS_STORAGE_KEY,
      []
    );
    let seedCustomers = INITIAL_CUSTOMERS;
    if (Array.isArray(savedCustomers) && savedCustomers.length > 0) {
      if (migrationVer !== CUSTOMER_V15_MIGRATION_VER) {
        // Bổ sung 1 lần duy nhất metadata cân nặng khóa & thú cưng ẩn mẫu v1.5 cho localStorage cũ
        const seedById = new Map(INITIAL_CUSTOMERS.map((c) => [c.id, c]));
        seedCustomers = savedCustomers.map((c) => {
          const seedRef = seedById.get(c.id);
          if (!seedRef) return c;
          const mergedPets = (c.pets || []).map((p) => {
            const seedPet = seedRef.pets.find((sp) => sp.id === p.id);
            if (!seedPet) return p;
            return {
              ...seedPet,
              ...p,
              weightLabel: p.weightLabel ?? seedPet.weightLabel,
              weightLocked: p.weightLocked ?? seedPet.weightLocked,
              isHidden: p.restoredAt ? false : p.isHidden ?? seedPet.isHidden,
              hiddenAt: p.restoredAt ? undefined : p.hiddenAt ?? seedPet.hiddenAt,
              hiddenReason: p.restoredAt
                ? undefined
                : p.hiddenReason ?? seedPet.hiddenReason,
            };
          });
          return { ...c, pets: mergedPets };
        });
        // Bổ sung các hồ sơ Web seed mới (vd: cus-6 Đặng Quốc Minh) nếu localStorage cũ chưa có
        const existingIds = new Set(seedCustomers.map((c) => c.id));
        const existingPhones = new Set(
          seedCustomers.map((c) => (c.phone || "").replace(/\D/g, ""))
        );
        const missingSeeds = INITIAL_CUSTOMERS.filter(
          (sc) =>
            !existingIds.has(sc.id) &&
            !existingPhones.has((sc.phone || "").replace(/\D/g, ""))
        );
        if (missingSeeds.length > 0) {
          seedCustomers = [...seedCustomers, ...missingSeeds];
        }
        safeSetStorage(CUSTOMERS_STORAGE_KEY, seedCustomers);
      } else {
        seedCustomers = savedCustomers;
      }
    } else {
      safeSetStorage(CUSTOMERS_STORAGE_KEY, INITIAL_CUSTOMERS);
    }

    const walkInCustomers = loadWalkInCustomers();
    let walkInPets = loadWalkInPets();
    if (migrationVer !== CUSTOMER_V15_MIGRATION_VER) {
      const hiddenSeedPet = INITIAL_WALK_IN_PETS.find((p) => p.id === "wpet-3");
      if (hiddenSeedPet && !walkInPets.some((p) => p.id === hiddenSeedPet.id)) {
        walkInPets = [...walkInPets, hiddenSeedPet];
        saveWalkInPets(walkInPets);
      }
      safeSetStorage(CUSTOMER_V15_MIGRATION_KEY, CUSTOMER_V15_MIGRATION_VER);
    }
    const webUsers = safeGetStorage<UserAccount[]>(USERS_STORAGE_KEY, []);
    const petProfiles = safeGetStorage<PetProfileEntity[]>(
      PET_PROFILES_STORAGE_KEY,
      []
    );
    const liveBookings =
      readLiveBookingsSnapshot() as unknown as ExtendedBooking[];
    const shopOrders = readOrdersFromStorage();
    const internalNotes = readCustomerInternalNotes();
    const lockMetaByPhone = readCustomerLockMetaMap();

    const unified = buildUnifiedCustomerDirectory({
      seedCustomers,
      walkInCustomers,
      webUsers: Array.isArray(webUsers) ? webUsers : [],
      petProfiles: Array.isArray(petProfiles) ? petProfiles : [],
      walkInPets,
      bookings: liveBookings,
      shopOrders,
      internalNotes,
      lockMetaByPhone,
      now: new Date(),
    });

    setCustomers(unified);
    setAuditLogs(readCustomerAuditLogs());
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      hydrateLiveDirectory();
    });

    const onSync = () => hydrateLiveDirectory();
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, onSync);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, onSync);
    window.addEventListener(PET_SYNC_EVENT, onSync);
    window.addEventListener(ORDERS_SYNC_EVENT, onSync);
    window.addEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, onSync);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, onSync);
      window.removeEventListener(PET_SYNC_EVENT, onSync);
      window.removeEventListener(ORDERS_SYNC_EVENT, onSync);
      window.removeEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [hydrateLiveDirectory]);

  const selectedCustomer = useMemo(() => {
    if (!selectedCustomerPhone) return null;
    return customers.find((c) => c.phone === selectedCustomerPhone) || null;
  }, [customers, selectedCustomerPhone]);

  const setSelectedCustomer = useCallback(
    (customer: UnifiedCustomerProfile | null) => {
      setSelectedCustomerPhone(customer ? customer.phone : null);
    },
    []
  );

  const filterState: UnifiedCustomerFilterState = useMemo(
    () => ({
      searchQuery,
      accountType: accountTypeFilter,
      violationFilter,
      statusFilter,
    }),
    [searchQuery, accountTypeFilter, violationFilter, statusFilter]
  );

  const filteredCustomers = useMemo(
    () => filterUnifiedCustomers(customers, filterState),
    [customers, filterState]
  );

  const kpis = useMemo(
    () => computeCustomerDirectoryKpis(customers),
    [customers]
  );

  const resetFilters = useCallback(() => {
    setSearchQuery("");
    setAccountTypeFilter("all");
    setViolationFilter("all");
    setStatusFilter("all");
  }, []);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    accountTypeFilter !== "all" ||
    violationFilter !== "all" ||
    statusFilter !== "all";

  const requestToggleWebAccountLock = useCallback(
    (customer: UnifiedCustomerProfile) => {
      const guard = canToggleCustomerAccountLock(mode, customer);
      if (!guard.allowed) {
        toast.error(guard.reason || "Bạn không có quyền thao tác này.");
        return;
      }
      setLockModalCustomer(customer);
    },
    [mode]
  );

  const confirmToggleWebAccountLock = useCallback(
    (reason: string): boolean => {
      if (!lockModalCustomer) return false;
      const res = toggleWebAccountLockWithAudit({
        mode,
        customer: lockModalCustomer,
        reason,
        actorId,
        actorName,
      });
      if (!res.ok) {
        toast.error(res.error || "Không thể cập nhật trạng thái tài khoản.");
        return false;
      }
      if (res.nextStatus === "locked") {
        toast.warning(
          `Đã khóa tài khoản Web: ${lockModalCustomer.fullName} (đã ghi Audit Log).`
        );
      } else {
        toast.success(
          `Đã mở khóa tài khoản Web: ${lockModalCustomer.fullName} (đã ghi Audit Log).`
        );
      }
      setLockModalCustomer(null);
      hydrateLiveDirectory();
      return true;
    },
    [lockModalCustomer, mode, actorId, actorName, hydrateLiveDirectory]
  );

  const requestRestoreHiddenPet = useCallback(
    (customer: UnifiedCustomerProfile, pet: UnifiedCustomerPet) => {
      const guard = canRestoreHiddenPet(mode, pet);
      if (!guard.allowed) {
        toast.error(guard.reason || "Bạn không có quyền khôi phục thú cưng.");
        return;
      }
      setRestorePetModalTarget({ customer, pet });
    },
    [mode]
  );

  const confirmRestoreHiddenPet = useCallback(
    (reason: string): boolean => {
      if (!restorePetModalTarget) return false;
      const res = restoreHiddenPetWithAudit({
        mode,
        customer: restorePetModalTarget.customer,
        pet: restorePetModalTarget.pet,
        reason,
        actorId,
        actorName,
      });
      if (!res.ok) {
        toast.error(res.error || "Không thể khôi phục hồ sơ thú cưng.");
        return false;
      }
      toast.success(
        `Đã khôi phục bé ${restorePetModalTarget.pet.name} cho khách ${restorePetModalTarget.customer.fullName} (đồng bộ lại luồng đặt lịch & ghi Audit Log).`
      );
      setRestorePetModalTarget(null);
      hydrateLiveDirectory();
      return true;
    },
    [restorePetModalTarget, mode, actorId, actorName, hydrateLiveDirectory]
  );

  const handleAddInternalNote = useCallback(
    (customer: UnifiedCustomerProfile, content: string): boolean => {
      const res = addCustomerInternalNoteWithAudit({
        mode,
        customer,
        content,
        actorId,
        actorName,
      });
      if (!res.ok) {
        toast.error(res.error || "Không thể thêm ghi chú chăm sóc nội bộ.");
        return false;
      }
      toast.success(
        `Đã lưu ghi chú chăm sóc cho ${customer.fullName} (đồng bộ hiển thị tại quầy Lễ tân).`
      );
      hydrateLiveDirectory();
      return true;
    },
    [mode, actorId, actorName, hydrateLiveDirectory]
  );

  return {
    mode,
    customers,
    filteredCustomers,
    kpis,
    auditLogs,
    searchQuery,
    setSearchQuery,
    accountTypeFilter,
    setAccountTypeFilter,
    violationFilter,
    setViolationFilter,
    statusFilter,
    setStatusFilter,
    hasActiveFilters,
    resetFilters,
    selectedCustomer,
    setSelectedCustomer,
    lockModalCustomer,
    setLockModalCustomer,
    requestToggleWebAccountLock,
    confirmToggleWebAccountLock,
    restorePetModalTarget,
    setRestorePetModalTarget,
    requestRestoreHiddenPet,
    confirmRestoreHiddenPet,
    handleAddInternalNote,
    isAuditDrawerOpen,
    setIsAuditDrawerOpen,
  };
}
