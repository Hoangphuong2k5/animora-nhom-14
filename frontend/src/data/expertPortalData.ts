import type {
  ExpertAppointment,
  ExpertPet,
  ExpertPetOwner,
  ExpertType,
} from "@/types/expert.type";

export { computeCancellationFee } from "@/policies/expertPolicy";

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
// 2. SCOPED SELECTORS
// ==========================================

/**
 * Lọc danh sách thú cưng: Chỉ hiển thị các thú cưng đã có ít nhất 1 booking với chuyên viên đó.
 */
export function getScopedPets(
  expertId: string,
  appointments: ExpertAppointment[],
  allPets: ExpertPet[] = []
): ExpertPet[] {
  const myPetIds = new Set(
    appointments.filter((a) => a.expertId === expertId).map((a) => a.petId)
  );
  return allPets.filter((p) => myPetIds.has(p.id));
}

/**
 * Lọc danh sách chủ nuôi: Chỉ hiển thị chủ nuôi có thú cưng đã book chuyên viên đó.
 */
export function getScopedOwners(
  expertId: string,
  appointments: ExpertAppointment[],
  allOwners: ExpertPetOwner[] = []
): ExpertPetOwner[] {
  const myOwnerIds = new Set(
    appointments.filter((a) => a.expertId === expertId).map((a) => a.ownerId)
  );
  return allOwners.filter((o) => myOwnerIds.has(o.id));
}
