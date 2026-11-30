import type {
  ExpertAppointment,
  ExpertPet,
  ExpertPetOwner,
  ExpertProfile,
  ExpertStoreState,
  ExpertType,
  MedicalRecord,
  Prescription,
} from "@/types/expert.type";
import {
  SEED_EXPERTS,
  SEED_OWNERS,
  SEED_PETS,
  SEED_SERVICES,
} from "./expertSeeds/staffAndServices";
import {
  SEED_APPOINTMENTS,
  SEED_SHIFTS,
  SEED_SHIFT_REQUESTS,
} from "./expertSeeds/appointmentsAndShifts";
import {
  SEED_HEALTH_ENTRIES,
  SEED_MEDICAL_RECORDS,
  SEED_NOTIFICATIONS,
  SEED_PRESCRIPTIONS,
  SEED_REVIEWS,
  SEED_WEIGHT_LOGS,
} from "./expertSeeds/clinicalAndFeedback";

export {
  SEED_EXPERTS,
  SEED_OWNERS,
  SEED_PETS,
  SEED_SERVICES,
  SEED_APPOINTMENTS,
  SEED_SHIFTS,
  SEED_SHIFT_REQUESTS,
  SEED_HEALTH_ENTRIES,
  SEED_WEIGHT_LOGS,
  SEED_MEDICAL_RECORDS,
  SEED_PRESCRIPTIONS,
  SEED_REVIEWS,
  SEED_NOTIFICATIONS,
};

export { computeCancellationFee } from "@/utils/expertPolicy";

// ==========================================
// 1. FORMAT TÊN CHUYÊN VIÊN & BÁC SĨ
// ==========================================
export function stripExpertPrefix(rawName: string): string {
  if (!rawName) return "";
  return rawName
    .trim()
    .replace(/^(BS\.\s*CKI|BS\s*CKI|BS\.|BS|Dr\.|Chuyên viên|CV\.|HLV|Specialist|Trainer)\s+/i, "")
    .trim();
}

export function getExpertHonorificPrefix(
  expertType: ExpertType,
  lang: "vi" | "en" = "vi"
): string {
  if (expertType === "vet") return lang === "en" ? "Dr." : "BS.";
  if (expertType === "trainer") return lang === "en" ? "Trainer" : "HLV";
  return lang === "en" ? "Specialist" : "Chuyên viên";
}

export function formatExpertDisplayName(
  rawName: string,
  expertType: ExpertType,
  lang: "vi" | "en" = "vi"
): string {
  const pure = stripExpertPrefix(rawName);
  const prefix = getExpertHonorificPrefix(expertType, lang);
  if (!pure) return prefix;
  return `${prefix} ${pure}`;
}

// ==========================================
// 2. SCOPED SELECTORS & STORE KHỞI TẠO
// ==========================================

/**
 * Lọc danh sách thú cưng: Chỉ hiển thị các thú cưng đã có ít nhất 1 lịch hẹn,
 * bệnh án hoặc đơn thuốc với đúng chuyên viên/bác sĩ đó.
 */
export function getScopedPets(
  expertId: string,
  appointments: ExpertAppointment[],
  allPets: ExpertPet[] = SEED_PETS,
  medicalRecords: MedicalRecord[] = [],
  prescriptions: Prescription[] = []
): ExpertPet[] {
  const myPetIds = new Set<string>([
    ...appointments.filter((a) => a.expertId === expertId).map((a) => a.petId),
    ...medicalRecords.filter((m) => m.expertId === expertId).map((m) => m.petId),
    ...prescriptions.filter((p) => p.expertId === expertId).map((p) => p.petId),
  ]);
  return allPets.filter((p) => myPetIds.has(p.id));
}

/**
 * Lọc danh sách chủ nuôi: Bảo đảm luôn đi kèm đầy đủ mọi chủ nuôi của các thú cưng
 * đã đặt lịch hoặc thuộc danh sách `scopedPets` của đúng chuyên viên/bác sĩ đó.
 */
export function getScopedOwners(
  expertId: string,
  appointments: ExpertAppointment[],
  allOwners: ExpertPetOwner[] = SEED_OWNERS,
  scopedPets: ExpertPet[] = []
): ExpertPetOwner[] {
  const myOwnerIds = new Set<string>([
    ...appointments.filter((a) => a.expertId === expertId).map((a) => a.ownerId),
    ...scopedPets.map((p) => p.ownerId),
  ]);
  return allOwners.filter((o) => myOwnerIds.has(o.id));
}

function buildDynamicFallbackProfile(expertId: string): ExpertProfile {
  const isCare = expertId.startsWith("exp-spa-");
  return {
    id: expertId,
    fullName: isCare ? "Nhân viên chăm sóc Animora" : "BS. Thú y Animora",
    email: isCare ? "care@animora.vn" : "vet@animora.vn",
    phone: "",
    avatar: isCare
      ? SEED_EXPERTS["exp-spa-01"].avatar
      : SEED_EXPERTS["exp-vet-01"].avatar,
    expertType: isCare ? "groomer" : "vet",
    employmentType: "full_time",
    specialties: isCare
      ? ["Tắm & Spa thảo mộc", "Cắt tỉa lông & vệ sinh cơ bản"]
      : ["Khám lâm sàng nội khoa", "Chăm sóc thú nhỏ"],
    certificates: [],
    yearsOfExperience: 1,
    bio: isCare
      ? "Nhân viên chăm sóc thú cưng tại phòng khám Animora."
      : "Bác sĩ thú y tại phòng khám Animora.",
    joinedAt: new Date().toISOString().slice(0, 10),
  };
}

/**
 * Tạo dữ liệu store ban đầu tách biệt hoàn toàn cho từng chuyên viên / bác sĩ.
 */
export function getInitialExpertStore(expertId: string): ExpertStoreState {
  const profile = SEED_EXPERTS[expertId] ?? buildDynamicFallbackProfile(expertId);
  const appointments = SEED_APPOINTMENTS.filter((a) => a.expertId === expertId);
  const medicalRecords = SEED_MEDICAL_RECORDS.filter((m) => m.expertId === expertId);
  const prescriptions = SEED_PRESCRIPTIONS.filter((p) => p.expertId === expertId);
  const myPetIds = new Set<string>([
    ...appointments.map((a) => a.petId),
    ...medicalRecords.map((m) => m.petId),
    ...prescriptions.map((p) => p.petId),
  ]);

  return {
    version: 1,
    appointments,
    shifts: SEED_SHIFTS.filter((s) => s.expertId === expertId),
    shiftRequests: SEED_SHIFT_REQUESTS.filter((r) => r.expertId === expertId),
    healthEntries: SEED_HEALTH_ENTRIES.filter((h) => myPetIds.has(h.petId)),
    weightLogs: SEED_WEIGHT_LOGS.filter((w) => myPetIds.has(w.petId)),
    medicalRecords,
    prescriptions,
    reviews: SEED_REVIEWS.filter((r) => r.expertId === expertId),
    notifications: SEED_NOTIFICATIONS.filter((n) => n.expertId === expertId),
    profile,
  };
}
