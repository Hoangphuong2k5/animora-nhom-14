import type { CustomerPetNote, PetSpecies } from "@/types/animora.type";
import { resolvePetSpeciesFallback } from "@/utils/mediaFallbacks";
import type {
  DiseaseSeverity,
  MedicalRecord,
  PetMedicalAuditLogEntry,
  Prescription,
} from "@/types/expert.type";
import type {
  CareRecord,
  ComputedCareStatus,
  PetProfileEntity,
  WeightLog,
} from "@/data/petProfilesData";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";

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
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  lineTotal?: number;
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
  counterPaymentStatus?: string;
  totalAmount?: number;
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

export function getFallbackPetPhotoV15(
  species: PetSpecies,
  seedKey?: string | number
): string {
  return resolvePetSpeciesFallback(species, seedKey);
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
