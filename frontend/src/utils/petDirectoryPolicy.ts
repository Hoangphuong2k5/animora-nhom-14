import type {
  Booking,
  CustomerPetNote,
  PetSpecies,
  UserAccount,
} from "@/types/animora.type";
import type {
  DiseaseSeverity,
  ExpertPet,
  ExpertPetOwner,
  HealthEntry,
  MedicalRecord,
  PetMedicalAuditLogEntry,
  Prescription,
  WeightLog as ExpertWeightLog,
} from "@/types/expert.type";
import {
  type CareRecord,
  type ComputedCareStatus,
  type PetProfileEntity,
  type WeightLog,
  createInitialCareRecords,
  createInitialPetProfiles,
  createInitialWeightLogs,
  evaluateCareRecordDue,
} from "@/data/petProfilesData";
import { MEDICINE_CATALOG } from "@/data/medicineCatalog";
import { SEED_EXPERTS } from "@/data/expertPortalData";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import type {
  ReceptionistAuditLogEntry,
  WalkInPetRecord,
} from "@/data/receptionist/types";
import type { CustomerProfile } from "@/components/admin/customers/customersData";
import type { CustomerAuditLogEntry } from "@/utils/customerPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import { safeGetStorage } from "@/utils/cartLogic";
import { getTodayLocalIso } from "@/utils/dateFormat";

export type PetDirectoryMode = "manager" | "readonly";
export type PetSourceChannel = "web" | "walk_in";

export const ALLOWED_PET_SPECIES_V15: readonly PetSpecies[] = [
  "Chó",
  "Mèo",
  "Chuột",
  "Thỏ",
] as const;

export interface PetWeightHistoryPoint {
  id: string;
  date: string;
  kg: number;
  source: "customer" | "vet" | "counter";
  note?: string;
}

export interface PetWeightComparison {
  declaredWeightKg: number | null;
  vetLockedWeightKg: number | null;
  counterActualWeightKg: number | null;
  counterBookingCode?: string;
  counterWeighedAt?: string;
  displayWeightKg: number;
  history: PetWeightHistoryPoint[];
}

export interface PetCareItemRecord {
  id: string;
  name: string;
  type: CareRecord["type"];
  date: string;
  nextDueDate?: string;
  doctor: string;
  notes?: string;
  computedStatus: ComputedCareStatus;
  daysDiff: number | null;
}

export interface PetMedicalExamEntry {
  id: string;
  date: string;
  doctorName: string;
  appointmentCode?: string;
  symptoms: string;
  diagnosis: string;
  severity: DiseaseSeverity;
  weightKg: number;
  temperatureC: number;
  note?: string;
  revisitDate?: string;
  prescriptionId?: string;
}

export interface PetPrescriptionLineView {
  medicineId: string;
  medicineName: string;
  dosage: string;
  days: number;
  instruction: string;
}

export interface PetPrescriptionEntry {
  id: string;
  code: string;
  issuedAt: string;
  doctorName: string;
  diagnosis: string;
  severity: DiseaseSeverity;
  refillsAllowed: number;
  refillsUsed: number;
  note?: string;
  lines: PetPrescriptionLineView[];
}

export interface PetBookingHistoryEntry {
  id: string;
  code: string;
  date: string;
  timeSlot: string;
  service: string;
  staffName: string;
  channel: "online" | "counter";
  status: string;
  paymentState: string;
  paymentTiming: string;
  estimatedPrice: number;
  adjustedPrice?: number;
  actualWeightKg?: number;
  note?: string;
}

/**
 * Hồ sơ thú cưng hợp nhất SSOT (Animora v1.5 Module 1):
 * - Chỉ giữ 4 loài chuẩn (`Chó, Mèo, Chuột, Thỏ`)
 * - Loại bỏ hoàn toàn trường `microchip`
 */
export interface UnifiedPetRecord {
  id: string;
  name: string;
  photo: string;
  species: PetSpecies;
  breed: string;
  age: string;
  birthDate: string;
  gender: "Đực" | "Cái";
  neutered: boolean;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  sourceChannel: PetSourceChannel;
  allergies: string;
  behaviorNotes: string;
  medicalLocked: boolean;
  medicalLockedBy?: string;
  isHidden: boolean;
  hiddenAt?: string;
  hiddenReason?: string;
  restoredAt?: string;
  restoredBy?: string;
  restoredReason?: string;
  customerNotes: CustomerPetNote[];
  unconfirmedCustomerNotesCount: number;
  weight: number;
  weightComparison: PetWeightComparison;
  vaccines: PetCareItemRecord[];
  deworms: PetCareItemRecord[];
  upcomingReminders: PetCareItemRecord[];
  overdueCareCount: number;
  dueSoonCareCount: number;
  medicalHistory: PetMedicalExamEntry[];
  prescriptions: PetPrescriptionEntry[];
  bookings: PetBookingHistoryEntry[];
  medicalAuditLogs: PetMedicalAuditLogEntry[];
  lastVisit: string;
  /** Dữ liệu gốc phục vụ xuất Sổ Sức Khỏe PDF chuẩn A4 không microchip */
  pdfPayload: {
    profile: PetProfileEntity;
    weightLogs: WeightLog[];
    careRecords: CareRecord[];
    medicalRecords: MedicalRecord[];
    prescriptions: Prescription[];
  };
}

export type PetDirectoryAuditCategory =
  | "medical_update"
  | "customer_note_confirm"
  | "pet_restore"
  | "walkin_pet_create";

export interface PetDirectoryAuditEntry {
  id: string;
  category: PetDirectoryAuditCategory;
  actionLabel: string;
  actorName: string;
  actorRole: "vet" | "manager" | "receptionist" | "system";
  petId?: string;
  petName: string;
  ownerName?: string;
  ownerPhone?: string;
  sourceLabel?: string;
  beforeState: string;
  afterState: string;
  reason?: string;
  createdAt: string;
}

export interface PetDirectoryKpiStats {
  totalPets: number;
  activePets: number;
  hiddenPets: number;
  vetLockedPets: number;
  customerDeclaredPets: number;
  walkInPets: number;
  overdueCarePets: number;
  dueSoonCarePets: number;
  careAttentionPets: number;
  petsWithUnconfirmedNotes: number;
  totalUnconfirmedNotes: number;
  operationalAttentionCount: number;
}

export interface PetDirectoryFilterState {
  searchQuery: string;
  species: "all" | PetSpecies;
  medicalSource: "all" | "vet_locked" | "customer_declared" | "walk_in";
  statusAlert:
    | "all"
    | "active"
    | "hidden"
    | "overdue_care"
    | "due_soon_care"
    | "pending_notes";
}

/**
 * Chuẩn hóa loài thú cưng theo phạm vi Animora v1.5 (4 loài: Chó, Mèo, Chuột, Thỏ).
 * Trả về `null` nếu loài nằm ngoài phạm vi (Chim, Vẹt, Bò sát, Rùa...).
 */
export function normalizePetSpeciesV15(raw?: string | null): PetSpecies | null {
  const s = (raw || "").trim().toLowerCase();
  if (!s) return null;
  if (
    s.includes("chim") ||
    s.includes("bird") ||
    s.includes("vẹt") ||
    s.includes("parrot") ||
    s.includes("bò sát") ||
    s.includes("reptile") ||
    s.includes("rùa") ||
    s.includes("cá")
  ) {
    return null;
  }
  if (s === "dog" || s.includes("chó")) return "Chó";
  if (s === "cat" || s.includes("mèo")) return "Mèo";
  if (s === "rabbit" || s.includes("thỏ")) return "Thỏ";
  if (
    s === "hamster" ||
    s === "rodent" ||
    s.includes("chuột") ||
    s.includes("hamster") ||
    s.includes("bọ ú")
  ) {
    return "Chuột";
  }
  return null;
}

export function getFallbackPetPhotoV15(species: PetSpecies): string {
  if (species === "Mèo") return "/assets/images/about_fluffy_cat_1793177483392.jpg";
  if (species === "Chó") return "/assets/images/hero_golden_retriever_1793177482877.jpg";
  if (species === "Thỏ") return "/assets/adoption/tuyet-nhung-1.jpg";
  return "/assets/adoption/banh-quy-1.jpg";
}

function resolvePetPhoto(photo: string | undefined, species: PetSpecies): string {
  if (!photo || photo.startsWith("blob:")) {
    return getFallbackPetPhotoV15(species);
  }
  return photo;
}

export function parsePetWeightKg(raw?: string | number | null): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Number(raw.toFixed(2));
  }
  if (!raw) return null;
  const match = String(raw)
    .replace(",", ".")
    .match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const parsed = parseFloat(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(2)) : null;
}

function normalizeNameKey(raw?: string | null): string {
  return (raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * RBAC Guard (BR-PET-04 / EC-PET-06):
 * Chỉ Quản lý (`mode === "manager"`) được khôi phục thú cưng đang ẩn (`isHidden = true`).
 * Admin (`mode === "readonly"`) tuyệt đối chỉ xem.
 */
export function canRestorePetInDirectory(
  mode: PetDirectoryMode,
  pet: Pick<UnifiedPetRecord, "isHidden">
): { allowed: boolean; reason?: string } {
  if (mode !== "manager") {
    return {
      allowed: false,
      reason: "Chỉ Quản lý phòng khám mới có quyền khôi phục thú cưng đã ẩn (Admin chỉ xem).",
    };
  }
  if (!pet.isHidden) {
    return {
      allowed: false,
      reason: "Hồ sơ thú cưng này đang hoạt động bình thường.",
    };
  }
  return { allowed: true };
}

/**
 * Ánh xạ ID thú cưng seed cũ giữa Khách hàng (pet-1..6) và Chuyên viên (pet-001..008)
 */
const LEGACY_CUSTOMER_TO_EXPERT_IDS: Record<string, string[]> = {
  "pet-1": ["pet-002", "pet-006", "pet-008"],
  "pet-2": ["pet-001", "pet-005"],
  "pet-3": ["pet-004"],
  "pet-6": ["pet-003", "pet-007"],
};

export interface ScopedCustomerStorageSnapshot {
  webProfiles: Array<PetProfileEntity & { ownerEmail?: string; scopeKey?: string }>;
  weightLogs: WeightLog[];
  careRecords: CareRecord[];
}

/**
 * Quét toàn bộ dữ liệu thú cưng phía Khách hàng trên localStorage:
 * gồm mọi bucket tách theo tài khoản (`animora_pet_profiles_u_*`) + bucket legacy (`animora_pet_profiles_v3`),
 * tự động fallback sang seed nếu chưa có dữ liệu nào.
 */
export function collectScopedCustomerPetsFromStorage(): ScopedCustomerStorageSnapshot {
  if (typeof window === "undefined") {
    return {
      webProfiles: createInitialPetProfiles(),
      weightLogs: createInitialWeightLogs(),
      careRecords: createInitialCareRecords(),
    };
  }

  const profileMap = new Map<
    string,
    PetProfileEntity & { ownerEmail?: string; scopeKey?: string }
  >();
  const weightMap = new Map<string, WeightLog>();
  const careMap = new Map<string, CareRecord>();

  const ingestProfile = (
    p: PetProfileEntity,
    scopeKey: string,
    ownerEmail?: string
  ) => {
    const key = `${p.id}|${normalizeVietnamPhone(p.ownerPhone || "")}|${normalizeNameKey(
      p.name
    )}`;
    const prev = profileMap.get(key);
    // Ưu tiên bản ghi từ bucket scoped user (`_u_`) hơn legacy v3
    if (!prev || scopeKey.includes("_u_")) {
      profileMap.set(key, {
        ...prev,
        ...p,
        ownerEmail: ownerEmail || prev?.ownerEmail,
        scopeKey,
        isHidden: p.restoredAt ? false : p.isHidden ?? prev?.isHidden,
      });
    }
  };

  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k) keys.push(k);
    }

    // 1. Bucket legacy v3 (nạp trước để scoped user ghi đè nếu mới hơn)
    const legacyProfiles = safeGetStorage<PetProfileEntity[]>(
      "animora_pet_profiles_v3",
      []
    );
    if (Array.isArray(legacyProfiles)) {
      for (const p of legacyProfiles) {
        ingestProfile(p, "animora_pet_profiles_v3");
      }
    }
    const legacyWeights = safeGetStorage<WeightLog[]>(
      "animora_pet_weights_v3",
      []
    );
    if (Array.isArray(legacyWeights)) {
      for (const w of legacyWeights) {
        weightMap.set(`${w.pet}|${w.date}|${w.kg}`, w);
      }
    }
    const legacyCare = safeGetStorage<CareRecord[]>(
      "animora_pet_care_records_v3",
      []
    );
    if (Array.isArray(legacyCare)) {
      for (const c of legacyCare) {
        careMap.set(`${c.pet}|${c.id}`, c);
      }
    }

    // 2. Các bucket scoped theo từng tài khoản (`animora_pet_profiles_u_*`)
    for (const k of keys) {
      if (k.startsWith("animora_pet_profiles_u_")) {
        const scopeSuffix = k.replace("animora_pet_profiles_u_", "");
        const inferredEmail = scopeSuffix.includes("@") ? scopeSuffix : undefined;
        const list = safeGetStorage<PetProfileEntity[]>(k, []);
        if (Array.isArray(list)) {
          for (const p of list) {
            ingestProfile(p, k, inferredEmail);
          }
        }
      } else if (k.startsWith("animora_pet_weights_u_")) {
        const list = safeGetStorage<WeightLog[]>(k, []);
        if (Array.isArray(list)) {
          for (const w of list) {
            weightMap.set(`${w.pet}|${w.date}|${w.kg}`, w);
          }
        }
      } else if (k.startsWith("animora_pet_care_records_u_")) {
        const list = safeGetStorage<CareRecord[]>(k, []);
        if (Array.isArray(list)) {
          for (const c of list) {
            careMap.set(`${c.pet}|${c.id}`, c);
          }
        }
      }
    }
  } catch {
    // ignore storage iteration errors
  }

  if (profileMap.size === 0) {
    for (const p of createInitialPetProfiles()) {
      ingestProfile(p, "seed_fallback");
    }
  }
  if (weightMap.size === 0) {
    for (const w of createInitialWeightLogs()) {
      weightMap.set(`${w.pet}|${w.date}|${w.kg}`, w);
    }
  }
  if (careMap.size === 0) {
    for (const c of createInitialCareRecords()) {
      careMap.set(`${c.pet}|${c.id}`, c);
    }
  }

  return {
    webProfiles: Array.from(profileMap.values()),
    weightLogs: Array.from(weightMap.values()),
    careRecords: Array.from(careMap.values()),
  };
}

export interface BuildUnifiedPetDirectoryInput {
  webProfiles: Array<PetProfileEntity & { ownerEmail?: string }>;
  walkInPets: WalkInPetRecord[];
  expertPets: ExpertPet[];
  expertOwners: ExpertPetOwner[];
  customerSeeds: CustomerProfile[];
  webUsers: UserAccount[];
  weightLogs: WeightLog[];
  expertWeightLogs: ExpertWeightLog[];
  careRecords: CareRecord[];
  healthEntries: HealthEntry[];
  medicalRecords: MedicalRecord[];
  prescriptions: Prescription[];
  bookings: Array<ExtendedBooking | Booking>;
  now?: Date;
}

interface RawPetCandidate {
  id: string;
  altIds: Set<string>;
  name: string;
  species: PetSpecies;
  breed: string;
  age: string;
  birthDate: string;
  gender: "Đực" | "Cái";
  neutered: boolean;
  photo: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  sourceChannel: PetSourceChannel;
  declaredWeightKg: number | null;
  allergies: string;
  behaviorNotes: string;
  medicalLocked: boolean;
  medicalLockedBy?: string;
  isHidden: boolean;
  hiddenAt?: string;
  hiddenReason?: string;
  restoredAt?: string;
  restoredBy?: string;
  restoredReason?: string;
  customerNotes: Map<string, CustomerPetNote>;
  rawProfile?: PetProfileEntity;
}

function resolveOwnerContact(params: {
  ownerName?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  petName?: string;
  customerSeeds: CustomerProfile[];
  webUsers: UserAccount[];
  expertOwners: ExpertPetOwner[];
}): { ownerName: string; ownerPhone: string; ownerEmail?: string } {
  const normPhone = normalizeVietnamPhone(params.ownerPhone || "");
  const cleanEmail = (params.ownerEmail || "").trim().toLowerCase();
  const cleanName = normalizeNameKey(params.ownerName);
  const cleanPetName = normalizeNameKey(params.petName);

  // 1. Khớp theo SĐT chuẩn hóa hoặc email
  const matchedUser = params.webUsers.find(
    (u) =>
      (normPhone && normalizeVietnamPhone(u.phone) === normPhone) ||
      (cleanEmail && u.email.trim().toLowerCase() === cleanEmail) ||
      (cleanName && normalizeNameKey(u.fullName) === cleanName)
  );

  const matchedCustomer = params.customerSeeds.find(
    (c) =>
      (normPhone && normalizeVietnamPhone(c.phone) === normPhone) ||
      (cleanEmail && c.email.trim().toLowerCase() === cleanEmail) ||
      (cleanName && normalizeNameKey(c.fullName) === cleanName) ||
      (cleanPetName &&
        !normPhone &&
        !cleanName &&
        (c.pets || []).some((p) => normalizeNameKey(p.name) === cleanPetName))
  );

  const matchedExpertOwner = params.expertOwners.find(
    (o) =>
      (normPhone && normalizeVietnamPhone(o.phone) === normPhone) ||
      (cleanEmail && o.email.trim().toLowerCase() === cleanEmail) ||
      (cleanName && normalizeNameKey(o.fullName) === cleanName)
  );

  return {
    ownerName:
      params.ownerName?.trim() ||
      matchedUser?.fullName ||
      matchedCustomer?.fullName ||
      matchedExpertOwner?.fullName ||
      "Khách hàng Animora",
    ownerPhone:
      normPhone ||
      normalizeVietnamPhone(matchedUser?.phone || "") ||
      normalizeVietnamPhone(matchedCustomer?.phone || "") ||
      normalizeVietnamPhone(matchedExpertOwner?.phone || "") ||
      "",
    ownerEmail:
      cleanEmail ||
      matchedUser?.email ||
      matchedCustomer?.email ||
      matchedExpertOwner?.email ||
      undefined,
  };
}

function resolveMedicineName(medicineId: string): string {
  const found = MEDICINE_CATALOG.find((m) => m.id === medicineId);
  return found ? found.name : medicineId;
}

/**
 * BR-PET-01..03, BR-PET-06..07:
 * Hợp nhất dữ liệu sống từ Web (`u_*` + `v3`), Quầy Lễ tân (`walkInPets`),
 * Kho Y tế Bác sĩ (`expertPets`, `medicalRecords`, `prescriptions`, `healthEntries`, `expertWeightLogs`)
 * và Lịch hẹn (`bookings`) thành tập hồ sơ thú cưng SSOT không trùng lặp, không `microchip`.
 */
export function buildUnifiedPetDirectory(
  input: BuildUnifiedPetDirectoryInput
): UnifiedPetRecord[] {
  const now = input.now ?? new Date();
  const candidates: RawPetCandidate[] = [];

  const findMatchingCandidate = (params: {
    id?: string;
    name: string;
    ownerPhone?: string;
    ownerName?: string;
  }): RawPetCandidate | undefined => {
    const cleanName = normalizeNameKey(params.name);
    const normPhone = normalizeVietnamPhone(params.ownerPhone || "");
    const cleanOwner = normalizeNameKey(params.ownerName);

    return candidates.find((c) => {
      if (params.id && (c.id === params.id || c.altIds.has(params.id))) {
        return true;
      }
      if (normalizeNameKey(c.name) !== cleanName) return false;
      if (normPhone && c.ownerPhone && normPhone === c.ownerPhone) return true;
      if (cleanOwner && normalizeNameKey(c.ownerName) === cleanOwner) return true;
      return false;
    });
  };

  // 1. Nạp hồ sơ Web (`webProfiles`)
  for (const profile of input.webProfiles) {
    const species = normalizePetSpeciesV15(profile.species);
    if (!species) continue; // EC-PET-08: lọc bỏ loài ngoài 4 loài v1.5

    const owner = resolveOwnerContact({
      ownerName: profile.owner,
      ownerPhone: profile.ownerPhone,
      ownerEmail: profile.ownerEmail,
      petName: profile.name,
      customerSeeds: input.customerSeeds,
      webUsers: input.webUsers,
      expertOwners: input.expertOwners,
    });

    const existing = findMatchingCandidate({
      id: profile.id,
      name: profile.name,
      ownerPhone: owner.ownerPhone,
      ownerName: owner.ownerName,
    });

    const noteMap = existing?.customerNotes ?? new Map<string, CustomerPetNote>();
    for (const n of profile.customerNotes ?? []) {
      noteMap.set(n.id, {
        ...n,
        content: n.content || n.text,
        text: n.text || n.content,
      });
    }

    if (existing) {
      existing.altIds.add(profile.id);
      if (profile.isHidden !== undefined && !profile.restoredAt) {
        existing.isHidden = Boolean(profile.isHidden);
        existing.hiddenAt = profile.hiddenAt || existing.hiddenAt;
        existing.hiddenReason = profile.hiddenReason || existing.hiddenReason;
      }
      if (profile.restoredAt) {
        existing.isHidden = false;
        existing.restoredAt = profile.restoredAt;
        existing.restoredBy = profile.restoredBy;
        existing.restoredReason = profile.restoredReason;
      }
      if (profile.medicalLocked) existing.medicalLocked = true;
      existing.rawProfile = existing.rawProfile || profile;
      continue;
    }

    const altIds = new Set<string>([
      profile.id,
      ...(LEGACY_CUSTOMER_TO_EXPERT_IDS[profile.id] ?? []),
    ]);

    candidates.push({
      id: profile.id,
      altIds,
      name: profile.name.trim(),
      species,
      breed: profile.breed?.trim() || "Chưa rõ giống",
      age: profile.age?.trim() || "Chưa rõ",
      birthDate: profile.birthDate || "",
      gender: profile.gender === "Đực" ? "Đực" : "Cái",
      neutered: Boolean(profile.neutered),
      photo: resolvePetPhoto(profile.photo, species),
      ownerName: owner.ownerName,
      ownerPhone: owner.ownerPhone,
      ownerEmail: owner.ownerEmail,
      sourceChannel: "web",
      declaredWeightKg: parsePetWeightKg(profile.weight),
      allergies: profile.allergies?.trim() || "Không có",
      behaviorNotes: profile.specialBehavior?.trim() || "Chưa ghi nhận",
      medicalLocked: Boolean(profile.medicalLocked || profile.weightLocked),
      medicalLockedBy: profile.medicalLockedBy,
      isHidden: Boolean(profile.isHidden && !profile.restoredAt),
      hiddenAt: profile.hiddenAt,
      hiddenReason: profile.hiddenReason,
      restoredAt: profile.restoredAt,
      restoredBy: profile.restoredBy,
      restoredReason: profile.restoredReason,
      customerNotes: noteMap,
      rawProfile: profile,
    });
  }

  // 2. Nạp thú cưng vãng lai từ Quầy Lễ tân (`walkInPets`) — chống trùng khi đã nâng cấp Web
  for (const wp of input.walkInPets) {
    const species = normalizePetSpeciesV15(wp.species);
    if (!species) continue;

    const owner = resolveOwnerContact({
      ownerName: wp.ownerName,
      ownerPhone: wp.ownerPhone,
      petName: wp.name,
      customerSeeds: input.customerSeeds,
      webUsers: input.webUsers,
      expertOwners: input.expertOwners,
    });

    const existing = findMatchingCandidate({
      id: wp.id,
      name: wp.name,
      ownerPhone: owner.ownerPhone,
      ownerName: owner.ownerName,
    });

    if (existing) {
      existing.altIds.add(wp.id);
      if (!existing.ownerPhone && owner.ownerPhone) {
        existing.ownerPhone = owner.ownerPhone;
      }
      if (wp.restoredAt) {
        existing.isHidden = false;
        existing.restoredAt = wp.restoredAt;
        existing.restoredBy = wp.restoredBy;
        existing.restoredReason = wp.restoredReason;
      } else if (wp.isHidden) {
        existing.isHidden = true;
        existing.hiddenAt = wp.hiddenAt || existing.hiddenAt;
        existing.hiddenReason = wp.hiddenReason || existing.hiddenReason;
      }
      continue;
    }

    const hasWebAccount = input.webUsers.some(
      (u) =>
        owner.ownerPhone &&
        normalizeVietnamPhone(u.phone) === owner.ownerPhone
    );

    candidates.push({
      id: wp.id,
      altIds: new Set<string>([wp.id]),
      name: wp.name.trim(),
      species,
      breed: wp.breed?.trim() || "Lai",
      age: wp.age?.trim() || "Chưa rõ",
      birthDate: "",
      gender: wp.gender === "Đực" ? "Đực" : "Cái",
      neutered: Boolean(wp.neutered),
      photo: getFallbackPetPhotoV15(species),
      ownerName: owner.ownerName,
      ownerPhone: owner.ownerPhone,
      ownerEmail: owner.ownerEmail,
      sourceChannel: hasWebAccount ? "web" : "walk_in",
      declaredWeightKg: parsePetWeightKg(wp.weightKg),
      allergies: wp.allergies?.trim() || "Chưa ghi nhận (Do khách khai)",
      behaviorNotes: wp.behaviorNote?.trim() || "Chưa ghi nhận",
      medicalLocked: Boolean(wp.lockedByVet || wp.declarationSource === "vet_locked"),
      isHidden: Boolean(wp.isHidden && !wp.restoredAt),
      hiddenAt: wp.hiddenAt,
      hiddenReason: wp.hiddenReason,
      restoredAt: wp.restoredAt,
      restoredBy: wp.restoredBy,
      restoredReason: wp.restoredReason,
      customerNotes: new Map(),
    });
  }

  // 3. Bổ sung hồ sơ pet ẩn / hoạt động từ `customerSeeds` nếu chưa có trong 2 nguồn trên
  for (const cus of input.customerSeeds) {
    const normPhone = normalizeVietnamPhone(cus.phone);
    for (const sp of cus.pets || []) {
      const species = normalizePetSpeciesV15(sp.species);
      if (!species) continue;
      const existing = findMatchingCandidate({
        id: sp.id,
        name: sp.name,
        ownerPhone: normPhone,
        ownerName: cus.fullName,
      });
      if (existing) {
        existing.altIds.add(sp.id);
        if (!existing.ownerPhone && normPhone) existing.ownerPhone = normPhone;
        if (sp.restoredAt) {
          existing.isHidden = false;
          existing.restoredAt = sp.restoredAt;
          existing.restoredBy = sp.restoredBy;
          existing.restoredReason = sp.restoredReason;
        } else if (sp.isHidden && !existing.restoredAt) {
          existing.isHidden = true;
          existing.hiddenAt = sp.hiddenAt || existing.hiddenAt;
          existing.hiddenReason = sp.hiddenReason || existing.hiddenReason;
        }
        continue;
      }

      candidates.push({
        id: sp.id,
        altIds: new Set<string>([sp.id]),
        name: sp.name.trim(),
        species,
        breed: sp.breed?.trim() || "Chưa rõ giống",
        age: sp.age?.trim() || "Chưa rõ",
        birthDate: "",
        gender: "Cái",
        neutered: false,
        photo: getFallbackPetPhotoV15(species),
        ownerName: cus.fullName,
        ownerPhone: normPhone,
        ownerEmail: cus.email || undefined,
        sourceChannel: "web",
        declaredWeightKg: parsePetWeightKg(sp.weightLabel),
        allergies: sp.allergies?.trim() || "Không có",
        behaviorNotes: "Chưa ghi nhận",
        medicalLocked: Boolean(sp.weightLocked),
        isHidden: Boolean(sp.isHidden && !sp.restoredAt),
        hiddenAt: sp.hiddenAt,
        hiddenReason: sp.hiddenReason,
        restoredAt: sp.restoredAt,
        restoredBy: sp.restoredBy,
        restoredReason: sp.restoredReason,
        customerNotes: new Map(),
      });
    }
  }

  // 4. Hợp nhất dữ liệu y tế chính thức từ Expert Registry (`expertPets`) & xây dựng DTO chuẩn
  const ownerById = new Map(input.expertOwners.map((o) => [o.id, o]));

  return candidates.map((cand) => {
    const cleanName = normalizeNameKey(cand.name);
    const matchedExpertPets = input.expertPets.filter((ep) => {
      if (cand.altIds.has(ep.id) || ep.id === cand.id) return true;
      if (normalizeNameKey(ep.name) !== cleanName) return false;
      const epOwner = ownerById.get(ep.ownerId);
      const epPhone = normalizeVietnamPhone(epOwner?.phone || "");
      if (cand.ownerPhone && epPhone) {
        return cand.ownerPhone === epPhone;
      }
      if (epOwner && normalizeNameKey(epOwner.fullName) === normalizeNameKey(cand.ownerName)) {
        return true;
      }
      return false;
    });

    const targetIds = new Set<string>([cand.id, ...cand.altIds]);
    for (const ep of matchedExpertPets) {
      targetIds.add(ep.id);
    }

    // Hợp nhất 4 trường y tế khóa BS + customerNotes + medicalUpdateLogs
    let medicalLocked = cand.medicalLocked;
    let medicalLockedBy = cand.medicalLockedBy;
    let vetLockedWeightKg: number | null = null;
    let allergies = cand.allergies;
    let behaviorNotes = cand.behaviorNotes;
    let neutered = cand.neutered;

    const medicalAuditMap = new Map<string, PetMedicalAuditLogEntry>();
    for (const ep of matchedExpertPets) {
      if (ep.medicalLocked) {
        medicalLocked = true;
        if (ep.weightKg > 0 && vetLockedWeightKg === null) {
          vetLockedWeightKg = Number(ep.weightKg.toFixed(2));
        }
        if (ep.allergies) allergies = ep.allergies;
        if (ep.behaviors) behaviorNotes = ep.behaviors;
        if (typeof ep.isNeutered === "boolean") neutered = ep.isNeutered;
      }
      for (const n of ep.customerNotes ?? []) {
        cand.customerNotes.set(n.id, {
          ...n,
          content: n.content,
          text: n.content,
        });
      }
      for (const log of ep.medicalUpdateLogs ?? []) {
        medicalAuditMap.set(log.id, log);
        if (!medicalLockedBy && log.updatedByExpertName) {
          medicalLockedBy = log.updatedByExpertName;
        }
      }
    }

    const medicalAuditLogs = Array.from(medicalAuditMap.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    if (!medicalLockedBy && medicalAuditLogs[0]?.updatedByExpertName) {
      medicalLockedBy = medicalAuditLogs[0].updatedByExpertName;
    }

    // Bệnh án SOAP thật từ các Bác sĩ
    const matchedMedicalRaw = input.medicalRecords
      .filter((m) => targetIds.has(m.petId))
      .sort((a, b) => b.date.localeCompare(a.date));

    if (vetLockedWeightKg === null && matchedMedicalRaw[0]?.weightKg) {
      vetLockedWeightKg = Number(matchedMedicalRaw[0].weightKg.toFixed(2));
      medicalLocked = true;
      if (!medicalLockedBy) {
        medicalLockedBy =
          SEED_EXPERTS[matchedMedicalRaw[0].expertId]?.fullName || "Bác sĩ thú y";
      }
    }

    // Lịch hẹn sống của riêng bé (Tab 4 & cân thực tế quầy LT)
    const matchedBookingsRaw = input.bookings
      .filter((b) => {
        const ext = b as Booking & { petId?: string };
        if (ext.petId && targetIds.has(ext.petId)) return true;
        const bPetName = normalizeNameKey(b.petName);
        const bPetType = normalizeNameKey(b.petType);
        const nameMatch =
          (bPetName && bPetName === cleanName) ||
          (cleanName && bPetType.includes(`(${cleanName})`));
        if (!nameMatch) return false;
        const bPhone = normalizeVietnamPhone(b.phone || "");
        if (cand.ownerPhone && bPhone) {
          return cand.ownerPhone === bPhone;
        }
        return normalizeNameKey(b.fullName) === normalizeNameKey(cand.ownerName);
      })
      .sort((a, b) =>
        `${b.date || ""}T${b.startTime || "00:00"}`.localeCompare(
          `${a.date || ""}T${a.startTime || "00:00"}`
        )
      );

    const bookings: PetBookingHistoryEntry[] = matchedBookingsRaw.map((b) => ({
      id: b.id,
      code: b.code || b.id,
      date: b.date,
      timeSlot: b.timeSlot || b.startTime || "—",
      service: b.service,
      staffName: b.doctorName || "Chưa gán",
      channel: b.bookingChannel === "counter" ? "counter" : "online",
      status: b.status || "Đã xác nhận",
      paymentState: b.paymentState || "unpaid",
      paymentTiming: b.paymentTiming || "postpaid",
      estimatedPrice: b.estimatedPrice ?? 0,
      adjustedPrice: b.adjustedPrice,
      actualWeightKg: b.actualWeightKg,
      note: b.note,
    }));

    const latestCounterWeighedBooking = bookings.find(
      (b) => typeof b.actualWeightKg === "number" && b.actualWeightKg > 0
    );

    // Lịch sử cân nặng (hợp nhất KH + BS + Quầy LT)
    const weightPointMap = new Map<string, PetWeightHistoryPoint>();
    for (const w of input.weightLogs) {
      if (!targetIds.has(w.pet)) continue;
      const key = `${w.date}|${w.kg}`;
      weightPointMap.set(key, {
        id: w.id,
        date: w.date,
        kg: w.kg,
        source: "customer",
      });
    }
    for (const ew of input.expertWeightLogs) {
      if (!targetIds.has(ew.petId)) continue;
      const key = `${ew.date}|${ew.weightKg}`;
      weightPointMap.set(key, {
        id: `vet-w-${ew.petId}-${ew.date}-${ew.weightKg}`,
        date: ew.date,
        kg: ew.weightKg,
        source: "vet",
      });
    }
    for (const b of bookings) {
      if (typeof b.actualWeightKg === "number" && b.actualWeightKg > 0) {
        const key = `${b.date}|${b.actualWeightKg}|counter`;
        weightPointMap.set(key, {
          id: `counter-w-${b.id}`,
          date: b.date,
          kg: b.actualWeightKg,
          source: "counter",
          note: `Cân tại quầy LT (${b.code})`,
        });
      }
    }

    const sortedWeightHistory = Array.from(weightPointMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const displayWeightKg =
      vetLockedWeightKg ??
      sortedWeightHistory[0]?.kg ??
      cand.declaredWeightKg ??
      0;

    const weightComparison: PetWeightComparison = {
      declaredWeightKg: cand.declaredWeightKg,
      vetLockedWeightKg,
      counterActualWeightKg: latestCounterWeighedBooking?.actualWeightKg ?? null,
      counterBookingCode: latestCounterWeighedBooking?.code,
      counterWeighedAt: latestCounterWeighedBooking?.date,
      displayWeightKg,
      history: sortedWeightHistory.slice(0, 6),
    };

    // Tiêm phòng, Tẩy giun & Lịch nhắc tính trạng thái ĐỘNG bằng evaluateCareRecordDue()
    const rawCareList: CareRecord[] = [];
    const seenCareKeys = new Set<string>();
    for (const c of input.careRecords) {
      if (!targetIds.has(c.pet)) continue;
      const key = `${c.type}|${normalizeNameKey(c.name)}|${c.date}`;
      if (seenCareKeys.has(key)) continue;
      seenCareKeys.add(key);
      rawCareList.push(c);
    }
    for (const he of input.healthEntries) {
      if (!targetIds.has(he.petId)) continue;
      const mappedType: CareRecord["type"] =
        he.kind === "vaccine"
          ? "vaccine"
          : he.kind === "deworm"
          ? "deworm"
          : he.kind === "illness"
          ? "checkup"
          : "spa";
      const key = `${mappedType}|${normalizeNameKey(he.title)}|${he.date}`;
      if (seenCareKeys.has(key)) continue;
      seenCareKeys.add(key);
      rawCareList.push({
        id: `he-${he.id}`,
        pet: cand.id,
        type: mappedType,
        name: he.title,
        date: he.date,
        nextDueDate: he.nextDueDate,
        notes: he.detail,
        status: he.nextDueDate ? "upcoming" : "done",
      });
    }

    const evaluatedCare: PetCareItemRecord[] = rawCareList
      .map((c) => {
        const evalRes = evaluateCareRecordDue(c, now);
        const matchingHe = input.healthEntries.find(
          (he) => `he-${he.id}` === c.id
        );
        return {
          id: c.id,
          name: c.name,
          type: c.type,
          date: c.date,
          nextDueDate: c.nextDueDate,
          doctor:
            matchingHe?.authorName ||
            (c.type === "spa" ? "NV Chăm sóc Animora" : "Phòng khám Animora"),
          notes: c.notes,
          computedStatus: evalRes.status,
          daysDiff: evalRes.daysDiff,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const vaccines = evaluatedCare.filter((c) => c.type === "vaccine");
    const deworms = evaluatedCare.filter((c) => c.type === "deworm");
    const upcomingReminders = evaluatedCare
      .filter(
        (c) =>
          c.computedStatus === "overdue" ||
          (c.computedStatus === "upcoming" && (c.daysDiff ?? 99) <= 60)
      )
      .sort((a, b) => (a.daysDiff ?? 999) - (b.daysDiff ?? 999));

    const overdueCareCount = evaluatedCare.filter(
      (c) => c.computedStatus === "overdue"
    ).length;
    const dueSoonCareCount = evaluatedCare.filter(
      (c) => c.computedStatus === "upcoming" && (c.daysDiff ?? 99) <= 30
    ).length;

    // Bệnh án SOAP & Đơn thuốc điện tử chi tiết
    const bookingCodeById = new Map(bookings.map((b) => [b.id, b.code]));
    const medicalHistory: PetMedicalExamEntry[] = matchedMedicalRaw.map((m) => ({
      id: m.id,
      date: m.date,
      doctorName: SEED_EXPERTS[m.expertId]?.fullName || "Bác sĩ thú y",
      appointmentCode: m.appointmentId
        ? bookingCodeById.get(m.appointmentId) || m.appointmentId
        : undefined,
      symptoms: m.symptoms,
      diagnosis: m.diagnosis,
      severity: m.severity,
      weightKg: m.weightKg,
      temperatureC: m.temperatureC,
      note: m.note,
      revisitDate: m.revisitDate,
      prescriptionId: m.prescriptionId,
    }));

    const matchedPrescriptionsRaw = input.prescriptions
      .filter((pr) => targetIds.has(pr.petId))
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

    const prescriptions: PetPrescriptionEntry[] = matchedPrescriptionsRaw.map(
      (pr) => ({
        id: pr.id,
        code: pr.code,
        issuedAt: pr.issuedAt,
        doctorName: SEED_EXPERTS[pr.expertId]?.fullName || "Bác sĩ thú y",
        diagnosis: pr.diagnosis,
        severity: pr.severity,
        refillsAllowed: pr.refillsAllowed,
        refillsUsed: pr.refillsUsed,
        note: pr.note,
        lines: pr.lines.map((line) => ({
          medicineId: line.medicineId,
          medicineName: resolveMedicineName(line.medicineId),
          dosage: line.dosage,
          days: line.days,
          instruction: line.instruction,
        })),
      })
    );

    const customerNotes = Array.from(cand.customerNotes.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const unconfirmedCustomerNotesCount = customerNotes.filter(
      (n) => !n.confirmedByExpert
    ).length;

    const allVisitDates = [
      ...evaluatedCare.map((c) => c.date),
      ...medicalHistory.map((m) => m.date),
      ...bookings.map((b) => b.date),
    ]
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a));

    const lastVisit = allVisitDates[0] || cand.birthDate || getTodayLocalIso(now);

    const pdfProfile: PetProfileEntity = cand.rawProfile
      ? {
          ...cand.rawProfile,
          species: cand.species,
          weight: `${displayWeightKg} kg`,
          allergies,
          specialBehavior: behaviorNotes,
          neutered,
          medicalLocked,
        }
      : {
          id: cand.id,
          name: cand.name,
          species: cand.species,
          breed: cand.breed,
          gender: cand.gender,
          birthDate: cand.birthDate || lastVisit,
          age: cand.age,
          weight: `${displayWeightKg} kg`,
          coatColor: "—",
          coatColorEn: "—",
          allergies,
          allergiesEn: allergies,
          specialBehavior: behaviorNotes,
          neutered,
          photo: cand.photo,
          nextCheckupDate: upcomingReminders[0]?.nextDueDate || "",
          owner: cand.ownerName,
          ownerPhone: cand.ownerPhone,
          medicalLocked,
        };

    const pdfWeights: WeightLog[] = sortedWeightHistory.map((w) => ({
      id: w.id,
      pet: cand.id,
      date: w.date,
      kg: w.kg,
    }));

    return {
      id: cand.id,
      name: cand.name,
      photo: cand.photo,
      species: cand.species,
      breed: cand.breed,
      age: cand.age,
      birthDate: cand.birthDate,
      gender: cand.gender,
      neutered,
      ownerName: cand.ownerName,
      ownerPhone: cand.ownerPhone,
      ownerEmail: cand.ownerEmail,
      sourceChannel: cand.sourceChannel,
      allergies,
      behaviorNotes,
      medicalLocked,
      medicalLockedBy,
      isHidden: cand.isHidden,
      hiddenAt: cand.hiddenAt,
      hiddenReason: cand.hiddenReason,
      restoredAt: cand.restoredAt,
      restoredBy: cand.restoredBy,
      restoredReason: cand.restoredReason,
      customerNotes,
      unconfirmedCustomerNotesCount,
      weight: displayWeightKg,
      weightComparison,
      vaccines,
      deworms,
      upcomingReminders,
      overdueCareCount,
      dueSoonCareCount,
      medicalHistory,
      prescriptions,
      bookings,
      medicalAuditLogs,
      lastVisit,
      pdfPayload: {
        profile: pdfProfile,
        weightLogs: pdfWeights,
        careRecords: rawCareList,
        medicalRecords: matchedMedicalRaw,
        prescriptions: matchedPrescriptionsRaw,
      },
    };
  });
}

/**
 * BR-PET-05:
 * Hợp nhất 4 nhóm Audit Log Hồ sơ & Y tế bất biến (BS cập nhật/khóa 4 trường,
 * BS xác nhận ghi chú KH, QL khôi phục thú cưng ẩn, LT tạo thú cưng vãng lai).
 */
export function buildUnifiedPetAuditLogs(params: {
  pets: UnifiedPetRecord[];
  customerAuditLogs: CustomerAuditLogEntry[];
  receptionistAuditLogs: ReceptionistAuditLogEntry[];
}): PetDirectoryAuditEntry[] {
  const entries: PetDirectoryAuditEntry[] = [];
  const seenIds = new Set<string>();

  // 1 & 2. BS cập nhật 4 trường y tế & BS xác nhận customerNotes
  for (const pet of params.pets) {
    for (const log of pet.medicalAuditLogs) {
      if (seenIds.has(log.id)) continue;
      seenIds.add(log.id);
      const isNoteConfirm = log.source === "customer_note_confirm";
      const sourceLabel =
        log.source === "clinical_exam"
          ? "Phiếu khám SOAP"
          : log.source === "customer_note_confirm"
          ? "Xác nhận ghi chú KH"
          : "Cập nhật hồ sơ y tế";

      const beforeState = log.changes
        .map((ch) => `${ch.label}: ${ch.oldValue}`)
        .join(" · ");
      const afterState = log.changes
        .map((ch) => `${ch.label}: ${ch.newValue}`)
        .join(" · ");

      entries.push({
        id: log.id,
        category: isNoteConfirm ? "customer_note_confirm" : "medical_update",
        actionLabel: isNoteConfirm
          ? "BS xác nhận & hợp nhất ghi chú khách hàng"
          : "BS cập nhật & khóa dữ liệu y tế",
        actorName: log.updatedByExpertName,
        actorRole: "vet",
        petId: pet.id,
        petName: pet.name,
        ownerName: pet.ownerName,
        ownerPhone: pet.ownerPhone,
        sourceLabel,
        beforeState,
        afterState,
        createdAt: log.updatedAt,
      });
    }
  }

  // 3. QL khôi phục thú cưng đã ẩn
  for (const log of params.customerAuditLogs) {
    if (log.category !== "pet_restore") continue;
    if (seenIds.has(log.id)) continue;
    seenIds.add(log.id);

    const matchedPet = params.pets.find(
      (p) =>
        (log.targetRef && p.id === log.targetRef) ||
        (log.customerPhone &&
          p.ownerPhone === normalizeVietnamPhone(log.customerPhone) &&
          log.beforeState.toLowerCase().includes(p.name.toLowerCase()))
    );

    entries.push({
      id: log.id,
      category: "pet_restore",
      actionLabel: log.actionLabel,
      actorName: log.actorName,
      actorRole: "manager",
      petId: matchedPet?.id || log.targetRef,
      petName: matchedPet?.name || log.targetRef || "Thú cưng",
      ownerName: log.customerName,
      ownerPhone: log.customerPhone,
      sourceLabel: "Quản lý phòng khám",
      beforeState: log.beforeState,
      afterState: log.afterState,
      reason: log.reason,
      createdAt: log.createdAt,
    });
  }

  // 4. LT tạo thú cưng vãng lai tại quầy
  for (const log of params.receptionistAuditLogs) {
    if (log.action !== "pet_create") continue;
    if (seenIds.has(log.id)) continue;
    seenIds.add(log.id);

    const matchedPet = params.pets.find(
      (p) => log.targetCode && p.id === log.targetCode
    );

    entries.push({
      id: log.id,
      category: "walkin_pet_create",
      actionLabel: log.actionLabel,
      actorName: log.actorName,
      actorRole: "receptionist",
      petId: matchedPet?.id || log.targetCode,
      petName: matchedPet?.name || log.afterState,
      ownerName: log.customerName,
      ownerPhone: log.customerPhone,
      sourceLabel: "Quầy Lễ tân (Khách vãng lai)",
      beforeState: log.beforeState,
      afterState: log.afterState,
      reason: log.reason,
      createdAt: log.createdAt,
    });
  }

  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function computePetDirectoryKpiStats(
  pets: UnifiedPetRecord[]
): PetDirectoryKpiStats {
  let activePets = 0;
  let hiddenPets = 0;
  let vetLockedPets = 0;
  let customerDeclaredPets = 0;
  let walkInPets = 0;
  let overdueCarePets = 0;
  let dueSoonCarePets = 0;
  let careAttentionPets = 0;
  let petsWithUnconfirmedNotes = 0;
  let totalUnconfirmedNotes = 0;

  for (const p of pets) {
    if (p.isHidden) hiddenPets += 1;
    else activePets += 1;

    if (p.medicalLocked) vetLockedPets += 1;
    else customerDeclaredPets += 1;

    if (p.sourceChannel === "walk_in") walkInPets += 1;

    if (p.overdueCareCount > 0) overdueCarePets += 1;
    if (p.dueSoonCareCount > 0) dueSoonCarePets += 1;
    if (p.overdueCareCount > 0 || p.dueSoonCareCount > 0) careAttentionPets += 1;

    if (p.unconfirmedCustomerNotesCount > 0) {
      petsWithUnconfirmedNotes += 1;
      totalUnconfirmedNotes += p.unconfirmedCustomerNotesCount;
    }
  }

  return {
    totalPets: pets.length,
    activePets,
    hiddenPets,
    vetLockedPets,
    customerDeclaredPets,
    walkInPets,
    overdueCarePets,
    dueSoonCarePets,
    careAttentionPets,
    petsWithUnconfirmedNotes,
    totalUnconfirmedNotes,
    operationalAttentionCount: hiddenPets + petsWithUnconfirmedNotes,
  };
}

export function filterUnifiedPets(
  pets: UnifiedPetRecord[],
  filter: PetDirectoryFilterState
): UnifiedPetRecord[] {
  const rawQ = filter.searchQuery.trim().toLowerCase();
  const normQPhone = normalizeVietnamPhone(filter.searchQuery);

  return pets.filter((p) => {
    if (filter.species !== "all" && p.species !== filter.species) return false;

    if (filter.medicalSource === "vet_locked" && !p.medicalLocked) return false;
    if (filter.medicalSource === "customer_declared" && p.medicalLocked) {
      return false;
    }
    if (filter.medicalSource === "walk_in" && p.sourceChannel !== "walk_in") {
      return false;
    }

    if (filter.statusAlert === "active" && p.isHidden) return false;
    if (filter.statusAlert === "hidden" && !p.isHidden) return false;
    if (filter.statusAlert === "overdue_care" && p.overdueCareCount === 0) {
      return false;
    }
    if (
      filter.statusAlert === "due_soon_care" &&
      p.overdueCareCount === 0 &&
      p.dueSoonCareCount === 0
    ) {
      return false;
    }
    if (
      filter.statusAlert === "pending_notes" &&
      p.unconfirmedCustomerNotesCount === 0
    ) {
      return false;
    }

    if (rawQ) {
      const hay = [
        p.id,
        p.name,
        p.breed,
        p.species,
        p.ownerName,
        p.ownerPhone,
        p.ownerEmail,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const phoneMatch =
        normQPhone.length >= 4 &&
        p.ownerPhone &&
        p.ownerPhone.includes(normQPhone);

      if (!hay.includes(rawQ) && !phoneMatch) return false;
    }

    return true;
  });
}
