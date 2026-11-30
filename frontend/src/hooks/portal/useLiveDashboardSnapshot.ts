"use client";

import { useEffect, useMemo, useState } from "react";
import { safeGetStorage } from "@/utils/cartLogic";
import { autoExpireAndMarkNoShowBookings } from "@/utils/bookingPolicy";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
  PET_SYNC_EVENT,
  SALARY_SYNC_EVENT,
  STAFF_AUDIT_SYNC_EVENT,
  readAllExpertShiftRequests,
  readAllVetStores,
  readCustomerAuditLogs,
  readExpertPetsRegistry,
  readSalaryAuditLogs,
  readStaffAuditLogs,
} from "@/utils/clinicalSync";
import {
  RECEPTIONIST_STORAGE_KEYS,
  RECEPTIONIST_SYNC_EVENT,
  loadReceptionistBookings,
  loadWalkInPets,
  readReceptionistLeaveRequests,
  type ManualRefundCompensationEntry,
  type ReceptionistAuditLogEntry,
  type ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";
import {
  MANAGER_STORAGE_KEYS,
  MANAGER_SYNC_EVENT,
  SEED_PURCHASE_ORDERS,
  migrateLegacySeedPurchaseOrders,
  type PurchaseOrder,
} from "@/data/managerOpsData";
import {
  ORDERS_SYNC_EVENT,
  readOrdersFromStorage,
  readReturnsFromStorage,
} from "@/utils/orderSync";
import {
  SHOP_PRODUCTS_STORAGE_KEY,
  SUPPLIER_SYNC_EVENT,
  loadSupplierCatalogMeta,
} from "@/data/supplierPortalData";
import { initialProducts } from "@/data/mockData";
import { stripUnsupportedCatalogProducts } from "@/data/shopData";
import {
  STOCK_LEDGER_SYNC_EVENT,
  readStockMovements,
} from "@/utils/stockLedger";
import {
  MEDICINE_BOX_SYNC_EVENT,
  readMedicineBoxRequests,
} from "@/utils/medicineBoxSync";
import {
  VOUCHERS_SYNC_EVENT,
  readVoucherAuditLogs,
  readVouchersFromStorage,
  type ShopVoucher,
} from "@/utils/voucherSync";
import {
  SERVICE_PRICING_SYNC_EVENT,
  readManagerBookingAuditLogs,
} from "@/utils/servicePricingSync";
import {
  buildUnifiedPetAuditLogs,
  buildUnifiedPetDirectory,
  collectScopedCustomerPetsFromStorage,
} from "@/utils/petDirectoryPolicy";
import { buildUnifiedCustomerDirectory } from "@/utils/customerPolicy";
import {
  INITIAL_CUSTOMERS,
  type CustomerProfile,
} from "@/components/admin/customers/customersData";
import {
  SEED_HEALTH_ENTRIES,
  SEED_MEDICAL_RECORDS,
  SEED_OWNERS,
  SEED_PRESCRIPTIONS,
} from "@/data/expertPortalData";
import type {
  HealthEntry,
  MedicalRecord,
  Prescription,
  WeightLog as ExpertWeightLog,
} from "@/types/expert.type";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import type { CustomerOrder, ReturnRefundRequest } from "@/types/order.type";
import type { Booking, UserAccount } from "@/types/animora.type";
import type { PetProfileEntity } from "@/data/petProfilesData";
import {
  ADMIN_USERS_STORAGE_KEY,
  ADMIN_USERS_SYNC_EVENT,
  DEFAULT_ADMIN_7_ROLES_ACCOUNTS,
  buildDashboardSnapshot,
  type DashboardAccountRecord,
  type DashboardPeriodKey,
  type DashboardSnapshot,
} from "@/utils/dashboardPolicy";
import {
  USER_ACCOUNT_AUDIT_SYNC_EVENT,
  readUserAccountAuditLogs,
} from "@/utils/userAccountPolicy";
import {
  SYSTEM_SETTINGS_SYNC_EVENT,
  readSystemSettingsAuditLogs,
} from "@/utils/systemSettingsPolicy";

export interface LiveDashboardEntities {
  bookings: ExtendedBooking[];
  orders: CustomerOrder[];
  purchaseOrders: PurchaseOrder[];
  vouchers: ShopVoucher[];
  customers: Array<{
    id: string;
    fullName: string;
    phone: string;
    displayPhone?: string;
    accountType?: string;
  }>;
  pets: Array<{
    id: string;
    name: string;
    species: string;
    breed?: string;
    ownerName?: string;
    ownerPhone?: string;
  }>;
}

const ALL_DASHBOARD_SYNC_EVENTS = [
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
  RECEPTIONIST_SYNC_EVENT,
  ORDERS_SYNC_EVENT,
  MANAGER_SYNC_EVENT,
  STOCK_LEDGER_SYNC_EVENT,
  MEDICINE_BOX_SYNC_EVENT,
  SUPPLIER_SYNC_EVENT,
  VOUCHERS_SYNC_EVENT,
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  PET_SYNC_EVENT,
  STAFF_AUDIT_SYNC_EVENT,
  SALARY_SYNC_EVENT,
  SERVICE_PRICING_SYNC_EVENT,
  ADMIN_USERS_SYNC_EVENT,
  USER_ACCOUNT_AUDIT_SYNC_EVENT,
  SYSTEM_SETTINGS_SYNC_EVENT,
] as const;

export function useLiveDashboardSnapshot(period: DashboardPeriodKey = "30d"): {
  snapshot: DashboardSnapshot | null;
  entities: LiveDashboardEntities;
  hydrated: boolean;
} {
  const [tick, setTick] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const triggerRefresh = () => {
      if (cancelled) return;
      queueMicrotask(() => {
        if (cancelled) return;
        setTick((t) => t + 1);
        setHydrated(true);
      });
    };

    triggerRefresh();
    for (const evt of ALL_DASHBOARD_SYNC_EVENTS) {
      window.addEventListener(evt, triggerRefresh);
    }
    window.addEventListener("storage", triggerRefresh);
    return () => {
      cancelled = true;
      for (const evt of ALL_DASHBOARD_SYNC_EVENTS) {
        window.removeEventListener(evt, triggerRefresh);
      }
      window.removeEventListener("storage", triggerRefresh);
    };
  }, []);

  const computed = useMemo(() => {
    if (!hydrated || typeof window === "undefined") {
      return {
        snapshot: null,
        entities: {
          bookings: [],
          orders: [],
          purchaseOrders: [],
          vouchers: [],
          customers: [],
          pets: [],
        } as LiveDashboardEntities,
      };
    }

    // EC-DSH-05: Tự động quét hết hạn giữ chỗ 10p & quá 15p chưa check-in -> Không đến
    const rawBookings = loadReceptionistBookings() as unknown as ExtendedBooking[];
    const autoResult = autoExpireAndMarkNoShowBookings(
      rawBookings as unknown as Booking[],
      new Date()
    );
    const liveBookings =
      (autoResult.updatedBookings as unknown as ExtendedBooking[]) || rawBookings;

    const liveOrders = readOrdersFromStorage();
    const liveReturns: ReturnRefundRequest[] = readReturnsFromStorage();
    const liveInvoices = safeGetStorage<ServiceInvoiceRecord[]>(
      RECEPTIONIST_STORAGE_KEYS.invoices,
      []
    );
    const liveManualLedgers = safeGetStorage<ManualRefundCompensationEntry[]>(
      RECEPTIONIST_STORAGE_KEYS.manualLedgers,
      []
    );
    const rawPos = safeGetStorage<PurchaseOrder[]>(
      MANAGER_STORAGE_KEYS.purchaseOrders,
      SEED_PURCHASE_ORDERS
    );
    const livePurchaseOrders = migrateLegacySeedPurchaseOrders(
      Array.isArray(rawPos) && rawPos.length > 0 ? rawPos : SEED_PURCHASE_ORDERS
    ).migrated;

    const savedProducts = safeGetStorage<ExtendedProduct[]>(
      SHOP_PRODUCTS_STORAGE_KEY,
      []
    );
    const liveProducts = stripUnsupportedCatalogProducts(
      Array.isArray(savedProducts) && savedProducts.length > 0
        ? savedProducts
        : (initialProducts as ExtendedProduct[])
    );
    const meta = loadSupplierCatalogMeta(liveProducts);
    const supplierByProductId: Record<string, string> = {};
    for (const [pid, info] of Object.entries(meta)) {
      if (info?.supplierName) supplierByProductId[pid] = info.supplierName;
    }

    const liveStockMovements = readStockMovements();
    const expertShiftRequests = readAllExpertShiftRequests().map((item) => ({
      expertId: item.expertId,
      request: item.request,
    }));
    const receptionistLeaveRequests = readReceptionistLeaveRequests();
    const medicineBoxRequests = readMedicineBoxRequests();
    const liveVouchers = readVouchersFromStorage();

    const savedAccounts = safeGetStorage<DashboardAccountRecord[]>(
      ADMIN_USERS_STORAGE_KEY,
      []
    );
    const accounts =
      Array.isArray(savedAccounts) && savedAccounts.length >= 7
        ? savedAccounts
        : DEFAULT_ADMIN_7_ROLES_ACCOUNTS;

    // Khách hàng hợp nhất (đếm khách khóa Trả sau 90N + dữ liệu tìm Ctrl+K)
    const savedCustomers = safeGetStorage<CustomerProfile[]>(
      "animora_customers_v2",
      []
    );
    const customerSeeds =
      Array.isArray(savedCustomers) && savedCustomers.length > 0
        ? savedCustomers
        : INITIAL_CUSTOMERS;
    const webUsers = safeGetStorage<UserAccount[]>("animora_users_v2", []);
    const livePetProfiles = safeGetStorage<PetProfileEntity[]>(
      "animora_pet_profiles_v3",
      []
    );
    const walkInPets = loadWalkInPets();
    const unifiedCustomers = buildUnifiedCustomerDirectory({
      seedCustomers: customerSeeds,
      webUsers,
      walkInCustomers: safeGetStorage(RECEPTIONIST_STORAGE_KEYS.walkInCustomers, []),
      walkInPets,
      petProfiles: livePetProfiles,
      bookings: liveBookings,
      shopOrders: liveOrders,
    });
    const lockedPostpaidCustomerCount = unifiedCustomers.filter(
      (c) => c.violationLevel === "locked_postpaid"
    ).length;

    // Thú cưng hợp nhất (đếm bé quá hạn tiêm + Audit Log thú cưng + dữ liệu tìm Ctrl+K)
    const scopedCustomer = collectScopedCustomerPetsFromStorage();
    const expertPets = readExpertPetsRegistry();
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

    const unifiedPets = buildUnifiedPetDirectory({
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
    const overdueVaccinePetCount = unifiedPets.filter(
      (p) => !p.isHidden && p.overdueCareCount > 0
    ).length;

    const customerAuditLogs = readCustomerAuditLogs();
    const receptionistAuditLogs = safeGetStorage<ReceptionistAuditLogEntry[]>(
      RECEPTIONIST_STORAGE_KEYS.auditLogs,
      []
    );
    const petAuditLogs = buildUnifiedPetAuditLogs({
      pets: unifiedPets,
      customerAuditLogs,
      receptionistAuditLogs,
    });

    const snapshot = buildDashboardSnapshot({
      period,
      now: new Date(),
      bookings: liveBookings,
      shopOrders: liveOrders,
      returnRequests: liveReturns,
      invoices: liveInvoices,
      manualLedgers: liveManualLedgers,
      purchaseOrders: livePurchaseOrders,
      products: liveProducts,
      supplierByProductId,
      stockMovements: liveStockMovements,
      expertShiftRequests,
      receptionistLeaveRequests,
      medicineBoxRequests,
      accounts,
      lockedPostpaidCustomerCount,
      overdueVaccinePetCount,
      bookingAuditLogs: readManagerBookingAuditLogs(),
      staffAuditLogs: readStaffAuditLogs(),
      salaryAuditLogs: readSalaryAuditLogs(),
      customerAuditLogs,
      petAuditLogs,
      voucherAuditLogs: readVoucherAuditLogs(),
      userAccountAuditLogs: readUserAccountAuditLogs(),
      systemSettingsAuditLogs: readSystemSettingsAuditLogs(),
    });

    const entities: LiveDashboardEntities = {
      bookings: liveBookings,
      orders: liveOrders,
      purchaseOrders: livePurchaseOrders,
      vouchers: liveVouchers,
      customers: unifiedCustomers.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        phone: c.phone,
        displayPhone: c.displayPhone,
        accountType: c.accountType,
      })),
      pets: unifiedPets.map((p) => ({
        id: p.id,
        name: p.name,
        species: p.species,
        breed: p.breed,
        ownerName: p.ownerName,
        ownerPhone: p.ownerPhone,
      })),
    };

    return { snapshot, entities };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, period, tick]);

  return {
    snapshot: computed.snapshot,
    entities: computed.entities,
    hydrated,
  };
}
