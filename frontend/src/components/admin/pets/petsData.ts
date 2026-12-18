import type {
  PetCareItemRecord,
  PetMedicalExamEntry,
  UnifiedPetRecord,
} from "@/policies/petDirectoryPolicy";

export type AdminPetItem = UnifiedPetRecord;
export type VaccineRecord = PetCareItemRecord;
export type DewormRecord = PetCareItemRecord;
export type MedicalHistoryRecord = PetMedicalExamEntry;
export type ReminderItem = PetCareItemRecord;
