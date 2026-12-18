import { api } from './apiClient';
import { resolvePetSpeciesFallback } from '@/utils/mediaFallbacks';
import type { CustomerPetNote, Gender, Pet, PetSpecies } from '@/types';
import type {
  CareRecord,
  ComputedCareStatus,
  PetProfileEntity,
  WeightLog,
} from '@/data/petProfilesData';
import type { MedicalRecord, Prescription } from '@/types/expert.type';

export interface BackendPetSpeciesDTO {
  species_id: number;
  species_code: 'DOG' | 'CAT' | 'RODENT' | 'RABBIT' | string;
  species_name: string;
  breeds?: Array<{
    breed_id: number;
    species_id: number;
    breed_name: string;
  }>;
}

export interface BackendPetNoteDTO {
  note_id: number;
  content: string;
  created_at: string;
  is_confirmed_by_doctor?: boolean;
  merged_target_field?: string | null;
  confirmed_by_doctor_id?: number | null;
  confirmed_by_doctor_name?: string | null;
  confirmed_at?: string | null;
}

export interface BackendPetWeightLogDTO {
  weight_log_id: number;
  appointment_id?: number | null;
  weight_kg: number;
  measurement_source?: string;
  recorded_by_role?: string;
  note?: string | null;
  recorded_at: string;
}

export interface BackendPetHealthScheduleDTO {
  health_schedule_id: number;
  medical_record_id?: number | null;
  schedule_type: string;
  title: string;
  performed_date?: string | null;
  next_due_date?: string | null;
  reminder_status?: string;
  notes?: string | null;
  created_by_user_id?: number | null;
  created_by_name?: string | null;
  created_at?: string | null;
}

export interface BackendPetMedicalRecordDTO {
  medical_record_id: number;
  record_code: string;
  pet_id: number;
  appointment_id?: number | null;
  appointment_code?: string | null;
  doctor_user_id: number;
  doctor_name?: string | null;
  visit_date: string;
  subjective_symptoms?: string | null;
  objective_findings?: string | null;
  actual_weight_kg?: number | null;
  temperature_c?: number | null;
  assessment_diagnosis: string;
  severity_level: 'MILD' | 'SEVERE' | string;
  plan_treatment?: string | null;
  doctor_advice?: string | null;
  care_notes_for_staff?: string | null;
  follow_up_date?: string | null;
  created_at?: string | null;
}

export interface BackendPetPrescriptionItemDTO {
  prescription_item_id: number;
  product_id: number;
  product_code?: string | null;
  product_name: string;
  unit?: string | null;
  stock_quantity?: number | null;
  quantity: number;
  dosage: string;
  duration_days?: number | null;
  unit_price_snapshot: number;
  instructions?: string | null;
  line_total?: number;
}

export interface BackendPetPrescriptionDTO {
  prescription_id: number;
  prescription_code: string;
  medical_record_id?: number | null;
  appointment_id?: number | null;
  appointment_code?: string | null;
  pet_id: number;
  customer_id?: number | null;
  doctor_user_id: number;
  doctor_name?: string | null;
  prescribed_date: string;
  diagnosis?: string | null;
  severity_level: 'MILD' | 'SEVERE' | string;
  max_refills: number;
  used_refills: number;
  prescription_status?: string;
  notes?: string | null;
  counter_payment_status?: string | null;
  counter_paid_at?: string | null;
  total_amount?: number;
  created_at?: string | null;
  items?: BackendPetPrescriptionItemDTO[];
}

export interface BackendPetDTO {
  id: number;
  pet_id: number;
  pet_code?: string | null;
  customer_id?: number | null;
  owner_user_id?: number | null;
  name: string;
  pet_name?: string;
  species_id: number;
  species_code?: string | null;
  species?: string | null;
  species_name?: string | null;
  breed_id?: number | null;
  breed?: string | null;
  breed_name?: string | null;
  custom_breed_name?: string | null;
  gender?: string;
  birth_date?: string | null;
  estimated_age_months?: number | null;
  color?: string | null;
  coat_color?: string | null;
  avatar?: string | null;
  avatar_url?: string | null;
  weight_kg?: number | null;
  weight?: number | null;
  weight_source?: string;
  allergies?: string | null;
  special_behaviors?: string | null;
  neutered_status?: string;
  is_neutered?: boolean;
  medical_locked?: boolean;
  medical_locked_by_name?: string | null;
  medical_locked_at?: string | null;
  is_hidden?: boolean;
  hidden_reason?: string | null;
  created_at?: string | null;
  customer_notes?: BackendPetNoteDTO[];
  weight_logs?: BackendPetWeightLogDTO[];
  health_schedules?: BackendPetHealthScheduleDTO[];
  medical_records?: BackendPetMedicalRecordDTO[];
  prescriptions?: BackendPetPrescriptionDTO[];
}

export interface CreatePetPayload {
  name: string;
  species?: string;
  species_code?: 'DOG' | 'CAT' | 'RODENT' | 'RABBIT';
  species_id?: number;
  breed?: string | null;
  breed_id?: number | null;
  gender?: 'MALE' | 'FEMALE' | 'UNKNOWN';
  birth_date?: string | null;
  estimated_age_months?: number | null;
  coat_color?: string | null;
  avatar_url?: string | null;
  weight_kg?: number | null;
  allergies?: string | null;
  special_behaviors?: string | null;
  neutered_status?: 'NEUTERED' | 'INTACT' | 'UNKNOWN';
  notes?: string | null;
}

export interface UpdatePetPayload {
  name?: string;
  species_code?: 'DOG' | 'CAT' | 'RODENT' | 'RABBIT';
  breed?: string | null;
  gender?: 'MALE' | 'FEMALE' | 'UNKNOWN';
  birth_date?: string | null;
  estimated_age_months?: number | null;
  coat_color?: string | null;
  avatar_url?: string | null;
  weight_kg?: number | null;
  allergies?: string | null;
  special_behaviors?: string | null;
  neutered_status?: 'NEUTERED' | 'INTACT' | 'UNKNOWN';
}

export interface UploadedPetAvatarDTO {
  url: string;
  avatar_url: string;
  avatarUrl: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

function resolveSpeciesVi(code?: string | null, name?: string | null): PetSpecies {
  const upper = String(code || '').toUpperCase();
  if (upper === 'CAT') return 'Mèo';
  if (upper === 'RODENT') return 'Chuột';
  if (upper === 'RABBIT') return 'Thỏ';
  if (upper === 'DOG') return 'Chó';
  const lower = String(name || '').toLowerCase();
  if (lower.includes('mèo') || lower.includes('cat')) return 'Mèo';
  if (lower.includes('thỏ') || lower.includes('rabbit')) return 'Thỏ';
  if (lower.includes('chuột') || lower.includes('hamster') || lower.includes('rodent')) {
    return 'Chuột';
  }
  return 'Chó';
}

export function mapSpeciesViToCode(species: string): 'DOG' | 'CAT' | 'RODENT' | 'RABBIT' {
  const lower = String(species || '').trim().toLowerCase();
  if (lower.includes('mèo') || lower.includes('meo') || lower === 'cat') return 'CAT';
  if (lower.includes('thỏ') || lower.includes('tho') || lower === 'rabbit') return 'RABBIT';
  if (
    lower.includes('chuột') ||
    lower.includes('chuot') ||
    lower.includes('hamster') ||
    lower.includes('bọ') ||
    lower.includes('gặm nhấm') ||
    lower === 'rodent'
  ) {
    return 'RODENT';
  }
  return 'DOG';
}

function formatAgeVi(birthDate?: string | null, ageMonths?: number | null): string {
  if (birthDate) {
    const dt = new Date(birthDate);
    if (!Number.isNaN(dt.getTime())) {
      const months = Math.max(
        1,
        (new Date().getFullYear() - dt.getFullYear()) * 12 +
          (new Date().getMonth() - dt.getMonth())
      );
      if (months < 12) return `${months} tháng`;
      const years = Math.floor(months / 12);
      const rem = months % 12;
      return rem > 0 ? `${years} tuổi ${rem} tháng` : `${years} tuổi`;
    }
  }
  if (typeof ageMonths === 'number' && ageMonths > 0) {
    if (ageMonths < 12) return `${ageMonths} tháng`;
    return `${Math.floor(ageMonths / 12)} tuổi`;
  }
  return 'Chưa rõ tuổi';
}

function formatAgeEn(birthDate?: string | null, ageMonths?: number | null): string {
  if (birthDate) {
    const dt = new Date(birthDate);
    if (!Number.isNaN(dt.getTime())) {
      const months = Math.max(
        1,
        (new Date().getFullYear() - dt.getFullYear()) * 12 +
          (new Date().getMonth() - dt.getMonth())
      );
      if (months < 12) return `${months} mos`;
      const years = Math.floor(months / 12);
      return `${years} ${years === 1 ? 'yr' : 'yrs'}`;
    }
  }
  if (typeof ageMonths === 'number' && ageMonths > 0) {
    return ageMonths < 12 ? `${ageMonths} mos` : `${Math.floor(ageMonths / 12)} yrs`;
  }
  return 'Unknown';
}

function computeDefaultCheckupDate(schedules?: BackendPetHealthScheduleDTO[]): string {
  const nextDue = (schedules || [])
    .map((s) => s.next_due_date)
    .filter((d): d is string => Boolean(d))
    .sort()[0];
  if (nextDue) return String(nextDue).slice(0, 10);
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
}

export function mapBackendPetToPet(dto: BackendPetDTO, ownerName = 'Khách hàng Animora'): Pet {
  const idStr = String(dto.pet_id ?? dto.id);
  const speciesVi = resolveSpeciesVi(dto.species_code, dto.species_name || dto.species);
  const weightNum = dto.weight_kg ?? dto.weight;
  const weightStr =
    typeof weightNum === 'number' && Number.isFinite(weightNum)
      ? `${weightNum} kg`
      : 'Chưa cân';
  const genderRaw = String(dto.gender || 'MALE').toUpperCase();
  const genderVi: Gender = genderRaw === 'FEMALE' ? 'Cái' : 'Đực';
  const avatar =
    dto.avatar_url ||
    dto.avatar ||
    resolvePetSpeciesFallback(dto.species_code || speciesVi, idStr);

  const customerNotes: CustomerPetNote[] = Array.isArray(dto.customer_notes)
    ? dto.customer_notes.map((n) => ({
        id: String(n.note_id),
        content: n.content,
        text: n.content,
        createdAt: n.created_at,
        confirmedByExpert: Boolean(n.is_confirmed_by_doctor),
      }))
    : [];

  return {
    id: idStr,
    name: dto.pet_name || dto.name,
    species: speciesVi,
    breed: dto.breed || dto.breed_name || dto.custom_breed_name || 'Chưa rõ',
    age: formatAgeVi(dto.birth_date, dto.estimated_age_months),
    weight: weightStr,
    gender: genderVi,
    photo: avatar,
    nextCheckupDate: computeDefaultCheckupDate(dto.health_schedules),
    owner: ownerName,
    note: undefined,
    allergies: dto.allergies || undefined,
    specialBehavior: dto.special_behaviors || undefined,
    neutered: dto.neutered_status === 'NEUTERED' || Boolean(dto.is_neutered),
    medicalLocked: Boolean(dto.medical_locked),
    medicalLockedAt: dto.medical_locked_at || undefined,
    customerNotes,
    isHidden: Boolean(dto.is_hidden),
    hiddenReason: dto.hidden_reason || undefined,
  };
}

export function mapBackendPetToProfileEntity(
  dto: BackendPetDTO,
  ownerName = 'Khách hàng Animora'
): {
  profile: PetProfileEntity;
  weightLogs: WeightLog[];
  careRecords: CareRecord[];
} {
  const basePet = mapBackendPetToPet(dto, ownerName);
  const todayIso = new Date().toISOString().slice(0, 10);

  const weightLogs: WeightLog[] = Array.isArray(dto.weight_logs)
    ? dto.weight_logs.map((w) => ({
        id: String(w.weight_log_id),
        pet: basePet.id,
        date: w.recorded_at ? String(w.recorded_at).slice(0, 10) : todayIso,
        kg: Number(w.weight_kg),
      }))
    : [];

  const careRecords: CareRecord[] = Array.isArray(dto.health_schedules)
    ? dto.health_schedules.map((s) => {
        const sType = String(s.schedule_type || '').toUpperCase();
        const type: CareRecord['type'] =
          sType.includes('VACCIN')
            ? 'vaccine'
            : sType.includes('DEWORM')
              ? 'deworm'
              : sType.includes('GROOM') || sType.includes('SPA')
                ? 'spa'
                : 'checkup';
        const dueDate = s.next_due_date ? String(s.next_due_date).slice(0, 10) : undefined;
        const status: ComputedCareStatus = s.performed_date
          ? 'done'
          : dueDate && dueDate < todayIso
            ? 'overdue'
            : 'upcoming';
        return {
          id: `sch-${s.health_schedule_id}`,
          pet: basePet.id,
          type,
          name: s.title,
          nameEn: s.title,
          date: String(s.performed_date || s.next_due_date || s.created_at || todayIso).slice(
            0,
            10
          ),
          nextDueDate: dueDate,
          notes: s.notes || undefined,
          status,
        };
      })
    : [];

  const profile: PetProfileEntity = {
    ...basePet,
    breedEn: basePet.breed,
    ageEn: formatAgeEn(dto.birth_date, dto.estimated_age_months),
    birthDate: dto.birth_date ? String(dto.birth_date).slice(0, 10) : '',
    coatColor: dto.coat_color || dto.color || '',
    coatColorEn: dto.coat_color || dto.color || '',
    allergies: dto.allergies || 'Không có',
    allergiesEn: dto.allergies || 'None',
    neutered: dto.neutered_status === 'NEUTERED' || Boolean(dto.is_neutered),
    vaccinated: careRecords.some((r) => r.type === 'vaccine'),
    specialBehavior: dto.special_behaviors || undefined,
    medicalLocked: Boolean(dto.medical_locked),
    isHidden: Boolean(dto.is_hidden),
    hiddenReason: dto.hidden_reason || undefined,
  };

  return { profile, weightLogs, careRecords };
}

export function mapBackendPetClinicalData(dto: BackendPetDTO): {
  medicalRecords: MedicalRecord[];
  prescriptions: Prescription[];
} {
  const petIdStr = String(dto.pet_id ?? dto.id);
  const todayIso = new Date().toISOString().slice(0, 10);

  const medicalRecords: MedicalRecord[] = Array.isArray(dto.medical_records)
    ? dto.medical_records.map((m) => ({
        id: String(m.medical_record_id),
        recordCode: m.record_code || undefined,
        petId: petIdStr,
        appointmentId: m.appointment_id ? String(m.appointment_id) : undefined,
        appointmentCode: m.appointment_code || undefined,
        expertId: String(m.doctor_user_id),
        doctorName: m.doctor_name || undefined,
        date: String(m.visit_date || m.created_at || todayIso).slice(0, 10),
        symptoms: m.subjective_symptoms || '',
        diagnosis: m.assessment_diagnosis || '',
        severity: String(m.severity_level || '').toUpperCase() === 'SEVERE' ? 'severe' : 'mild',
        weightKg: Number(m.actual_weight_kg ?? dto.weight_kg ?? 0),
        temperatureC: Number(m.temperature_c ?? 38.5),
        note: m.doctor_advice || m.plan_treatment || m.care_notes_for_staff || undefined,
        planTreatment: m.plan_treatment || undefined,
        doctorAdvice: m.doctor_advice || undefined,
        revisitDate: m.follow_up_date ? String(m.follow_up_date).slice(0, 10) : undefined,
      }))
    : [];

  const prescriptions: Prescription[] = Array.isArray(dto.prescriptions)
    ? dto.prescriptions.map((rx) => {
        const mappedLines = Array.isArray(rx.items)
          ? rx.items.map((it) => {
              const qty = Math.max(1, Number(it.quantity ?? 1));
              const unitPrice = Number(it.unit_price_snapshot ?? 0);
              return {
                prescriptionItemId: String(it.prescription_item_id),
                medicineId: String(it.product_id),
                medicineName: it.product_name,
                unit: it.unit || undefined,
                unitPrice,
                lineTotal: Number(it.line_total ?? unitPrice * qty),
                stockQuantity:
                  it.stock_quantity !== null && it.stock_quantity !== undefined
                    ? Number(it.stock_quantity)
                    : undefined,
                quantity: qty,
                dosage: it.dosage || 'Theo chỉ định',
                days: Number(it.duration_days ?? 5) || 5,
                instruction: it.instructions || 'Theo hướng dẫn của bác sĩ',
              };
            })
          : [];
        const totalAmount = Number(
          rx.total_amount ?? mappedLines.reduce((sum, line) => sum + Number(line.lineTotal ?? 0), 0)
        );
        return {
          id: String(rx.prescription_id),
          code: rx.prescription_code || `RX-${rx.prescription_id}`,
          expertId: String(rx.doctor_user_id),
          doctorName: rx.doctor_name || undefined,
          petId: petIdStr,
          ownerId: rx.customer_id ? String(rx.customer_id) : '',
          appointmentId: rx.appointment_id ? String(rx.appointment_id) : undefined,
          appointmentCode: rx.appointment_code || undefined,
          medicalRecordId: rx.medical_record_id ? String(rx.medical_record_id) : undefined,
          issuedAt: String(rx.prescribed_date || rx.created_at || todayIso).slice(0, 10),
          diagnosis: rx.diagnosis || rx.notes || 'Đơn thuốc chỉ định điều trị',
          severity: String(rx.severity_level || '').toUpperCase() === 'SEVERE' ? 'severe' : 'mild',
          lines: mappedLines,
          refillsAllowed: Number(rx.max_refills ?? 0),
          refillsUsed: Number(rx.used_refills ?? 0),
          refillLog: [],
          counterPaymentStatus: rx.counter_payment_status || 'NONE',
          counterPaidAt: rx.counter_paid_at || null,
          prescriptionStatus: rx.prescription_status || 'ISSUED',
          totalAmount,
          note: rx.notes || undefined,
        };
      })
    : [];

  return { medicalRecords, prescriptions };
}

export async function fetchPetSpecies(): Promise<BackendPetSpeciesDTO[]> {
  const data = await api<BackendPetSpeciesDTO[]>('/pets/species');
  return Array.isArray(data) ? data : [];
}

export async function fetchMyPetsRaw(includeHidden = false): Promise<BackendPetDTO[]> {
  const qs = new URLSearchParams({ page: '1', limit: '100' });
  if (includeHidden) qs.set('include_hidden', 'true');
  const data = await api<BackendPetDTO[]>(`/pets?${qs.toString()}`);
  return Array.isArray(data) ? data : [];
}

export async function fetchPets(includeHidden = false): Promise<Pet[]> {
  const rows = await fetchMyPetsRaw(includeHidden);
  return rows.map((row) => mapBackendPetToPet(row));
}

export async function fetchPetDetailApi(petId: number | string): Promise<BackendPetDTO> {
  return await api<BackendPetDTO>(`/pets/${encodeURIComponent(String(petId))}`);
}

export async function uploadPetAvatarApi(file: File | Blob): Promise<UploadedPetAvatarDTO> {
  const mimeType =
    file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';
  return await api<UploadedPetAvatarDTO>('/pets/upload-avatar', {
    method: 'POST',
    headers: {
      'Content-Type': mimeType,
    },
    body: file,
  });
}

export async function createPetApi(payload: CreatePetPayload): Promise<BackendPetDTO> {
  return await api<BackendPetDTO>('/pets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updatePetApi(
  petId: number | string,
  payload: UpdatePetPayload
): Promise<BackendPetDTO> {
  return await api<BackendPetDTO>(`/pets/${encodeURIComponent(String(petId))}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function addPetNoteApi(
  petId: number | string,
  content: string
): Promise<BackendPetNoteDTO> {
  return await api<BackendPetNoteDTO>(`/pets/${encodeURIComponent(String(petId))}/notes`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

export async function hidePetApi(
  petId: number | string,
  reason: string
): Promise<{ pet?: BackendPetDTO; hidden?: boolean }> {
  return await api<{ pet?: BackendPetDTO; hidden?: boolean }>(
    `/pets/${encodeURIComponent(String(petId))}/hide`,
    {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }
  );
}

export async function deletePetApi(petId: number | string): Promise<{ deleted: boolean }> {
  return await api<{ deleted: boolean }>(`/pets/${encodeURIComponent(String(petId))}`, {
    method: 'DELETE',
  });
}
