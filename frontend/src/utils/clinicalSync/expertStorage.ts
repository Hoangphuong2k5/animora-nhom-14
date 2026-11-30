import {
  SEED_EXPERTS,
  SEED_OWNERS,
  SEED_PETS,
  SEED_SHIFTS,
  getInitialExpertStore,
} from "@/data/expertPortalData";
import { isSundayDateIso } from "@/utils/expertPolicy";
import type {
  ExpertPet,
  ExpertPetOwner,
  ExpertStoreState,
} from "@/types/expert.type";

export const VET_EXPERT_IDS = ["exp-vet-01", "exp-vet-02", "exp-vet-03"] as const;
export const EXPERT_IDS = [
  "exp-vet-01",
  "exp-vet-02",
  "exp-vet-03",
  "exp-spa-01",
  "exp-spa-02",
] as const;
export type KnownExpertId = (typeof EXPERT_IDS)[number];

export const VET_STORE_STORAGE_KEY = "animora_expert_store_v2_exp-vet-01";
export const EXPERT_PETS_STORAGE_KEY = "animora_expert_pets_v2";
export const EXPERT_OWNERS_STORAGE_KEY = "animora_expert_owners_v2";
export const ADMIN_BOOKINGS_STORAGE_KEY = "animora_bookings_v2";
export const ADMIN_BOOKINGS_SYNC_EVENT = "animora_bookings_sync";
export const EXPERT_SYNC_EVENT = "animora_expert_sync";
export const PET_SYNC_EVENT = "animora_pet_sync";

export function createSyncEntityId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export function getExpertStorageKey(expertId: string): string {
  return `animora_expert_store_v2_${expertId}`;
}

export function resolveExpertStoreKey(
  doctorId?: string,
  doctorName?: string
): {
  expertId: string;
  storageKey: string;
} {
  // SSOT theo STAFF_PROFILES (scheduleData.ts) & leaveAndStaffSync.ts:
  // st-1 = exp-vet-01 (BS. Lê Huy Hoàng), st-4 = exp-vet-02 (BS. Ngô Phước Toàn),
  // st-5 = exp-vet-03 (BS. Nguyễn Thúc Hoàng Phương), st-2 = exp-spa-01, st-3 = exp-spa-02
  if (doctorId === "exp-vet-01" || doctorId === "st-1") {
    return { expertId: "exp-vet-01", storageKey: getExpertStorageKey("exp-vet-01") };
  }
  if (doctorId === "exp-vet-02" || doctorId === "st-4") {
    return { expertId: "exp-vet-02", storageKey: getExpertStorageKey("exp-vet-02") };
  }
  if (doctorId === "exp-vet-03" || doctorId === "st-5") {
    return { expertId: "exp-vet-03", storageKey: getExpertStorageKey("exp-vet-03") };
  }
  if (doctorId === "exp-spa-01" || doctorId === "st-2") {
    return { expertId: "exp-spa-01", storageKey: getExpertStorageKey("exp-spa-01") };
  }
  if (doctorId === "exp-spa-02" || doctorId === "st-3") {
    return { expertId: "exp-spa-02", storageKey: getExpertStorageKey("exp-spa-02") };
  }
  if (
    doctorId &&
    ((EXPERT_IDS as readonly string[]).includes(doctorId) ||
      doctorId.startsWith("exp-vet-") ||
      doctorId.startsWith("exp-spa-"))
  ) {
    return { expertId: doctorId, storageKey: getExpertStorageKey(doctorId) };
  }
  if (doctorName) {
    const norm = doctorName.trim().toLowerCase().replace(/\s+/g, " ");
    for (const expId of EXPERT_IDS) {
      const seedName = (SEED_EXPERTS[expId]?.fullName || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      if (seedName && (seedName === norm || norm.includes(seedName) || seedName.includes(norm))) {
        return { expertId: expId, storageKey: getExpertStorageKey(expId) };
      }
    }
  }
  return { expertId: "exp-vet-01", storageKey: VET_STORE_STORAGE_KEY };
}

function normalizeLegacyText(text: string): string {
  return text
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3-$2-$1")
    .replace(/Quản lý nghiệp vụ chính/g, "Manager")
    .replace(/BS\.\s*Phan Thị Đình Thùy/g, "BS. Lê Huy Hoàng");
}

/**
 * Chuẩn hóa dữ liệu store chuyên viên đọc từ localStorage:
 * - Lọc bỏ ca Chủ Nhật tồn dư từ bản cũ.
 * - Bổ sung đủ lịch cố định T2–T7 cho tuần hiện tại nếu thiếu.
 * - Chuẩn hóa văn bản ngày tháng cũ trong thông báo & ghi chú quản lý.
 */
export function normalizeExpertStore(
  parsed: ExpertStoreState,
  expertId: string
): ExpertStoreState {
  const existingShifts = Array.isArray(parsed.shifts) ? parsed.shifts : [];
  const cleanedShifts = existingShifts.filter((s) => !isSundayDateIso(s.date));
  const hasCurrentWeek = cleanedShifts.some((s) => s.id.startsWith("sh-wk-0-"));
  const existingShiftKeys = new Set(cleanedShifts.map((s) => `${s.date}|${s.shift}`));
  const missingSeedShifts = hasCurrentWeek
    ? []
    : SEED_SHIFTS.filter(
        (s) => s.expertId === expertId && !existingShiftKeys.has(`${s.date}|${s.shift}`)
      );
  const shifts = [...cleanedShifts, ...missingSeedShifts];

  const notifications = Array.isArray(parsed.notifications)
    ? parsed.notifications.map((n) => ({
        ...n,
        title: {
          vi: normalizeLegacyText(n.title?.vi ?? ""),
          en: normalizeLegacyText(n.title?.en ?? ""),
        },
        body: {
          vi: normalizeLegacyText(n.body?.vi ?? ""),
          en: normalizeLegacyText(n.body?.en ?? ""),
        },
      }))
    : parsed.notifications;

  const shiftRequests = Array.isArray(parsed.shiftRequests)
    ? parsed.shiftRequests.map((r) =>
        r.adminNote ? { ...r, adminNote: normalizeLegacyText(r.adminNote) } : r
      )
    : parsed.shiftRequests;

  const rawProfile =
    parsed.profile?.id !== expertId && SEED_EXPERTS[expertId]
      ? SEED_EXPERTS[expertId]
      : parsed.profile;
  const renamedProfile =
    rawProfile && expertId === "exp-vet-01" && rawProfile.fullName !== "BS. Lê Huy Hoàng"
      ? { ...rawProfile, fullName: "BS. Lê Huy Hoàng" }
      : rawProfile;
  // v1.5 Mục 1.1: Bỏ gửi/duyệt bằng cấp trên hệ thống (chỉ giữ hồ sơ văn bằng chỉ đọc đã xác minh thủ công khi cấp tài khoản)
  const profile = renamedProfile
    ? {
        ...renamedProfile,
        certificates: (
          (renamedProfile.certificates || []) as Array<
            ExpertStoreState["profile"]["certificates"][number] & {
              status?: string;
              rejectReason?: string;
            }
          >
        )
          .filter((c) => c.status !== "rejected")
          .map((c) => ({
            id: c.id,
            name: c.name,
            issuer: c.issuer,
            year: c.year,
            ...(c.scanUrl ? { scanUrl: c.scanUrl } : {}),
          })),
      }
    : renamedProfile;

  const seedInitial = getInitialExpertStore(expertId);
  const parsedAppointments = Array.isArray(parsed.appointments)
    ? parsed.appointments.filter((a) => a.expertId === expertId)
    : [];
  const parsedMedicalRecords = Array.isArray(parsed.medicalRecords)
    ? parsed.medicalRecords.filter((m) => m.expertId === expertId)
    : [];
  const parsedPrescriptions = Array.isArray(parsed.prescriptions)
    ? parsed.prescriptions.filter((p) => p.expertId === expertId)
    : [];

  // Tương thích cache cũ: nếu BS 2/BS 3 từng được lưu rỗng trước khi tách seed riêng, tự nạp seed mới nhưng giữ profile/shifts hiện có
  const isStaleEmptySeedCache =
    Boolean(SEED_EXPERTS[expertId]) &&
    parsedAppointments.length === 0 &&
    parsedMedicalRecords.length === 0 &&
    parsedPrescriptions.length === 0 &&
    (seedInitial.appointments.length > 0 ||
      seedInitial.medicalRecords.length > 0 ||
      seedInitial.prescriptions.length > 0);

  const appointments = isStaleEmptySeedCache
    ? seedInitial.appointments
    : parsedAppointments;
  const medicalRecords = isStaleEmptySeedCache
    ? seedInitial.medicalRecords
    : parsedMedicalRecords;
  const prescriptions = isStaleEmptySeedCache
    ? seedInitial.prescriptions
    : parsedPrescriptions;
  const reviews =
    isStaleEmptySeedCache && (!Array.isArray(parsed.reviews) || parsed.reviews.length === 0)
      ? seedInitial.reviews
      : Array.isArray(parsed.reviews)
      ? parsed.reviews.filter((r) => r.expertId === expertId)
      : seedInitial.reviews;
  const finalNotifications =
    isStaleEmptySeedCache && (!Array.isArray(notifications) || notifications.length === 0)
      ? seedInitial.notifications
      : Array.isArray(notifications)
      ? notifications.filter((n) => n.expertId === expertId)
      : seedInitial.notifications;
  const finalShiftRequests =
    isStaleEmptySeedCache && (!Array.isArray(shiftRequests) || shiftRequests.length === 0)
      ? seedInitial.shiftRequests
      : Array.isArray(shiftRequests)
      ? shiftRequests.filter((r) => r.expertId === expertId)
      : seedInitial.shiftRequests;

  // Chặn rò rỉ sổ sức khỏe & cân nặng của BS khác từ cache cũ
  const scopedPetIdSet = new Set<string>([
    ...appointments.map((a) => a.petId),
    ...medicalRecords.map((m) => m.petId),
    ...prescriptions.map((p) => p.petId),
  ]);
  const rawHealthEntries = isStaleEmptySeedCache
    ? seedInitial.healthEntries
    : Array.isArray(parsed.healthEntries)
    ? parsed.healthEntries
    : seedInitial.healthEntries;
  const healthEntries = rawHealthEntries.filter(
    (entry) =>
      scopedPetIdSet.has(entry.petId) ||
      entry.authorId === expertId ||
      (profile?.fullName && entry.authorName === profile.fullName)
  );
  const rawWeightLogs = isStaleEmptySeedCache
    ? seedInitial.weightLogs
    : Array.isArray(parsed.weightLogs)
    ? parsed.weightLogs
    : seedInitial.weightLogs;
  const weightLogs = rawWeightLogs.filter((w) => scopedPetIdSet.has(w.petId));

  return {
    ...parsed,
    profile,
    shifts,
    appointments,
    medicalRecords,
    prescriptions,
    reviews,
    healthEntries,
    weightLogs,
    notifications: finalNotifications,
    shiftRequests: finalShiftRequests,
  };
}

export function readExpertPetsRegistry(): ExpertPet[] {
  if (typeof window === "undefined") return SEED_PETS;
  try {
    const raw = window.localStorage.getItem(EXPERT_PETS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged = [...(parsed as ExpertPet[])];
        const seenIds = new Set(merged.map((p) => p.id));
        for (const seed of SEED_PETS) {
          if (!seenIds.has(seed.id)) {
            merged.push(seed);
          }
        }
        return merged;
      }
    }
  } catch {
    // ignore storage errors
  }
  return SEED_PETS;
}

export function writeExpertPetsRegistry(pets: ExpertPet[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(EXPERT_PETS_STORAGE_KEY, JSON.stringify(pets));
    window.dispatchEvent(new Event(EXPERT_SYNC_EVENT));
    window.dispatchEvent(new Event(PET_SYNC_EVENT));
  } catch {
    // ignore storage errors
  }
}

function normalizeOwnerPhoneDigits(phone?: string): string {
  return (phone || "").replace(/\D/g, "");
}

export function readExpertOwnersRegistry(): ExpertPetOwner[] {
  if (typeof window === "undefined") return SEED_OWNERS;
  try {
    const raw = window.localStorage.getItem(EXPERT_OWNERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const merged = [...(parsed as ExpertPetOwner[])];
        const seenIds = new Set(merged.map((o) => o.id));
        const seenPhones = new Set(
          merged.map((o) => normalizeOwnerPhoneDigits(o.phone)).filter(Boolean)
        );
        for (const seed of SEED_OWNERS) {
          const digits = normalizeOwnerPhoneDigits(seed.phone);
          if (!seenIds.has(seed.id) && (!digits || !seenPhones.has(digits))) {
            merged.push(seed);
          }
        }
        return merged;
      }
    }
  } catch {
    // ignore storage errors
  }
  return SEED_OWNERS;
}

export function upsertExpertOwnerRegistry(input: {
  id?: string;
  fullName: string;
  phone: string;
  email?: string;
}): ExpertPetOwner {
  const cleanName = input.fullName.trim() || "Khách vãng lai";
  const cleanPhone = input.phone.trim();
  const cleanEmail = (input.email || "").trim();
  const digits = normalizeOwnerPhoneDigits(cleanPhone);

  const current = readExpertOwnersRegistry();
  const existing = current.find(
    (o) =>
      (input.id && o.id === input.id) ||
      (digits && normalizeOwnerPhoneDigits(o.phone) === digits)
  );

  const resolved: ExpertPetOwner = existing
    ? {
        ...existing,
        fullName: cleanName || existing.fullName,
        phone: cleanPhone || existing.phone,
        email: cleanEmail || existing.email,
      }
    : {
        id: input.id || createSyncEntityId("own-sync"),
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
      };

  if (typeof window !== "undefined") {
    try {
      const next = existing
        ? current.map((o) => (o.id === existing.id ? resolved : o))
        : [resolved, ...current];
      window.localStorage.setItem(
        EXPERT_OWNERS_STORAGE_KEY,
        JSON.stringify(next)
      );
      window.dispatchEvent(new Event(EXPERT_SYNC_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  return resolved;
}

export function readExpertStoreByKey(
  expertId: string,
  storageKey: string
): ExpertStoreState {
  if (typeof window === "undefined") {
    return getInitialExpertStore(expertId);
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as ExpertStoreState;
      return normalizeExpertStore(parsed, expertId);
    }
  } catch {
    // ignore storage errors
  }
  return getInitialExpertStore(expertId);
}

export function writeExpertStoreByKey(
  storageKey: string,
  nextStore: ExpertStoreState
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(nextStore));
    window.dispatchEvent(new Event(EXPERT_SYNC_EVENT));
    window.dispatchEvent(new Event(PET_SYNC_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function readExpertStore(expertId: string): ExpertStoreState {
  return readExpertStoreByKey(expertId, getExpertStorageKey(expertId));
}

export function writeExpertStore(
  expertId: string,
  nextStore: ExpertStoreState
): void {
  writeExpertStoreByKey(getExpertStorageKey(expertId), nextStore);
}

export function readVetStoreSnapshot(): ExpertStoreState {
  return readExpertStore("exp-vet-01");
}

export function writeVetStoreSnapshot(nextStore: ExpertStoreState): void {
  writeExpertStore("exp-vet-01", nextStore);
}

export function readAllVetStores(): Array<{
  expertId: string;
  store: ExpertStoreState;
}> {
  return VET_EXPERT_IDS.map((expertId) => ({
    expertId,
    store: readExpertStore(expertId),
  }));
}

