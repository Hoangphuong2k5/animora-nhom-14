import { api } from './apiClient';

export interface ExpertBookingItemRow {
  appointment_item_id: number;
  appointment_id: number;
  sequence_order: number;
  service_id: number;
  service_code?: string | null;
  service_name: string;
  service_kind?: string | null;
  assigned_staff_user_id?: number | null;
  staff_name?: string | null;
  staff_role?: string | null;
  is_preferred_staff?: boolean | number;
  preferred_staff_surcharge?: number | null;
  base_price_snapshot?: number | null;
  adjusted_base_price?: number | null;
  effective_base_price?: number | null;
  line_final_amount?: number | null;
  item_start_time?: string | null;
  item_end_time?: string | null;
  duration_minutes?: number | null;
  item_status?: string | null;
  care_step_stage?: number | null;
}

export interface DoctorAppointmentRow {
  appointment_id: number;
  appointment_code: string;
  scheduled_date: string;
  scheduled_start_time: string;
  scheduled_end_time: string;
  appointment_status: string;
  payment_status?: string;
  payment_timing?: string;
  subtotal_amount?: number;
  preferred_surcharge_total?: number;
  voucher_discount_amount?: number;
  emergency_discount_amount?: number;
  weight_adjustment_delta?: number;
  final_total_amount?: number;
  paid_amount?: number;
  booked_weight_kg?: number | null;
  counter_actual_weight_kg?: number | null;
  customer_note?: string | null;
  is_preferred_staff?: boolean | number;
  booking_channel?: string;
  checked_in_at?: string | null;
  created_at?: string | null;
  cancelled_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  pet_id: number;
  pet_name: string;
  species_id?: number;
  species_code?: string | null;
  breed_name?: string | null;
  custom_breed_name?: string | null;
  pet_gender?: string | null;
  pet_birth_date?: string | null;
  pet_avatar_url?: string | null;
  pet_neutered_status?: string | null;
  pet_medical_locked?: boolean | number;
  pet_registered_weight?: number | null;
  pet_allergies?: string | null;
  special_behaviors?: string | null;
  customer_id: number;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  appointment_item_id: number;
  service_id: number;
  duration_minutes?: number;
  service_name: string;
  service_kind: string;
  item_status: string;
  base_price_snapshot?: number;
  adjusted_base_price?: number | null;
  effective_base_price?: number | null;
  preferred_staff_surcharge?: number;
  line_final_amount?: number;
  booking_items?: ExpertBookingItemRow[];
  booking_service_names?: string | null;
}

export interface DoctorMedicalRecordRow {
  medical_record_id: number;
  record_code: string;
  pet_id: number;
  appointment_id: number;
  appointment_code?: string | null;
  doctor_user_id: number;
  doctor_name?: string;
  visit_date: string;
  subjective_symptoms?: string | null;
  objective_findings?: string | null;
  actual_weight_kg?: number | null;
  temperature_c?: number | null;
  assessment_diagnosis: string;
  severity_level: 'MILD' | 'SEVERE';
  plan_treatment?: string | null;
  doctor_advice?: string | null;
  care_notes_for_staff?: string | null;
  follow_up_date?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DoctorPrescriptionRow {
  prescription_id: number;
  prescription_code: string;
  medical_record_id: number;
  appointment_id: number;
  appointment_code?: string | null;
  pet_id: number;
  pet_name?: string;
  customer_id: number;
  customer_name?: string;
  doctor_user_id: number;
  doctor_name?: string;
  prescribed_date: string;
  diagnosis?: string | null;
  severity_level: 'MILD' | 'SEVERE';
  max_refills: number;
  used_refills: number;
  prescription_status: string;
  notes?: string | null;
  counter_payment_status?: string;
  counter_paid_at?: string | null;
  total_amount?: number;
  created_at?: string;
  items?: Array<{
    prescription_item_id: number;
    product_id: number;
    product_code?: string;
    product_name: string;
    unit?: string;
    stock_quantity?: number | null;
    quantity: number;
    dosage: string;
    duration_days?: number | null;
    unit_price_snapshot: number;
    instructions?: string | null;
    line_total?: number;
  }>;
}

export interface DoctorHealthScheduleRow {
  health_schedule_id: number;
  pet_id: number;
  medical_record_id?: number | null;
  schedule_type: 'VACCINATION' | 'DEWORMING' | 'FOLLOW_UP';
  performed_date?: string | null;
  next_due_date?: string | null;
  scheduled_date: string;
  title: string;
  notes?: string | null;
  reminder_status: string;
  created_by_user_id: number;
  created_by_name?: string;
  created_at?: string;
}

export interface DoctorPetAuditLogRow {
  audit_log_id: number;
  actor_user_id?: number | null;
  actor_name?: string | null;
  actor_role?: string | null;
  audit_group?: string | null;
  action: string;
  entity_name: string;
  entity_id: string;
  old_values?: string | null;
  new_values?: string | null;
  reason?: string | null;
  created_at: string;
}

export interface WarehouseProposalRow {
  proposal_id: number;
  proposal_code: string;
  proposal_type: 'RESTOCK' | 'NEW_DRUG' | 'DISCONTINUE';
  product_id?: number | null;
  product_name?: string | null;
  unit_name?: string | null;
  proposed_product_name?: string | null;
  suggested_supplier_id?: number | null;
  supplier_name?: string | null;
  proposed_quantity?: number | null;
  reason: string;
  proposal_status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewed_by_ql_id?: number | null;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  linked_po_id?: number | null;
  linked_po_code?: string | null;
  created_at: string;
}

export interface DoctorWarehouseMedicineRow {
  product_id: number;
  sku?: string | null;
  product_code: string;
  product_name: string;
  brand?: string | null;
  unit_name?: string | null;
  product_type: string;
  description?: string | null;
  unit_price: number;
  stock_quantity: number;
  min_stock_threshold?: number | null;
  requires_prescription?: boolean | number;
  target_species_codes?: string | null;
  is_hidden?: boolean | number;
  used_by_doctor_count: number;
  total_used_count?: number;
}

export interface DoctorWarehouseUsageLogRow {
  movement_id: number;
  product_id: number;
  product_name: string;
  unit_name?: string | null;
  movement_type: string;
  quantity_delta: number;
  stock_before: number;
  stock_after: number;
  reference_type?: string | null;
  reference_id?: number | null;
  doctor_user_id?: number | null;
  appointment_id?: number | null;
  appointment_code?: string | null;
  reason?: string | null;
  actor_name?: string | null;
  created_at: string;
}

export interface StaffLeaveRow {
  leave_request_id: number;
  staff_user_id: number;
  staff_role: string;
  leave_date: string;
  leave_category: 'PLANNED' | 'EMERGENCY';
  leave_reason_group?: string;
  reason_detail?: string;
  reason?: string;
  leave_status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  is_over_quota_unpaid?: boolean | number;
  review_note?: string | null;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface CareStaffTaskRow {
  appointment_item_id: number;
  appointment_id: number;
  sequence_order: number;
  assigned_staff_user_id: number;
  item_start_time: string;
  item_end_time: string;
  duration_minutes: number;
  item_status: string;
  care_step_stage?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
  staff_notes?: string | null;
  completion_idempotency_key?: string | null;
  is_preferred_staff?: boolean | number;
  base_price_snapshot?: number;
  adjusted_base_price?: number | null;
  effective_base_price?: number | null;
  preferred_staff_surcharge?: number;
  line_final_amount?: number;
  service_id: number;
  service_name: string;
  service_kind: string;
  booking_items?: ExpertBookingItemRow[];
  booking_service_names?: string | null;
  appointment_code: string;
  scheduled_date: string;
  appointment_status: string;
  payment_status?: string;
  payment_timing?: string;
  subtotal_amount?: number;
  preferred_surcharge_total?: number;
  voucher_discount_amount?: number;
  emergency_discount_amount?: number;
  weight_adjustment_delta?: number;
  final_total_amount?: number;
  paid_amount?: number;
  booked_weight_kg?: number | null;
  counter_actual_weight_kg?: number | null;
  customer_note?: string | null;
  booking_channel?: string;
  checked_in_at?: string | null;
  created_at?: string | null;
  cancelled_at?: string | null;
  pet_id: number;
  pet_name: string;
  species_id?: number;
  species_code?: string | null;
  breed_name?: string | null;
  custom_breed_name?: string | null;
  pet_gender?: string;
  pet_birth_date?: string | null;
  pet_avatar_url?: string | null;
  pet_neutered_status?: string | null;
  pet_medical_locked?: boolean | number;
  pet_weight_kg?: number | null;
  pet_allergies?: string | null;
  pet_special_behaviors?: string | null;
  customer_id?: number;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
}

export interface CareTaskDetailResponse {
  task: CareStaffTaskRow;
  stepLogs: Array<{
    care_step_log_id: number;
    appointment_item_id: number;
    step_stage: number;
    step_label: string;
    pet_condition_note?: string | null;
    recorded_by_user_id: number;
    recorded_by_name?: string;
    recorded_at: string;
  }>;
  doctorCareNotes: Array<{
    medical_record_id: number;
    record_code: string;
    appointment_id: number;
    doctor_user_id: number;
    doctor_name: string;
    diagnosis: string;
    care_notes_for_staff: string;
    created_at: string;
    scheduled_date?: string;
  }>;
}

// ==========================================
// DOCTOR APIs (/api/v1/doctor/*)
// ==========================================

export async function fetchDoctorAppointmentsApi(params?: {
  date?: string;
  status?: string;
  isPreferredStaff?: boolean;
}): Promise<DoctorAppointmentRow[]> {
  const qs = new URLSearchParams();
  if (params?.date) qs.set('date', params.date);
  if (params?.status) qs.set('status', params.status);
  if (params?.isPreferredStaff !== undefined) {
    qs.set('isPreferredStaff', String(params.isPreferredStaff));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<DoctorAppointmentRow[]>(`/doctor/appointments${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function startDoctorAppointmentApi(appointmentId: number | string) {
  return api(`/doctor/appointments/${appointmentId}/start`, { method: 'POST' });
}

export async function completeDoctorAppointmentApi(
  appointmentId: number | string,
  payload?: {
    appointmentItemId?: number;
    appointmentItemIds?: number[];
    supplies?: Array<{ productId: number; quantity: number; note?: string }>;
  }
) {
  return api(`/doctor/appointments/${appointmentId}/complete`, {
    method: 'POST',
    body: JSON.stringify({
      ...(payload?.appointmentItemId ? { appointmentItemId: payload.appointmentItemId } : {}),
      ...(payload?.appointmentItemIds?.length ? { appointmentItemIds: payload.appointmentItemIds } : {}),
      supplies: payload?.supplies ?? [],
    }),
  });
}

export async function fetchDoctorPrescriptionsApi(
  petId?: number | string
): Promise<DoctorPrescriptionRow[]> {
  const qs = petId !== undefined && petId !== null && petId !== ''
    ? `?petId=${encodeURIComponent(String(petId))}`
    : '';
  const data = await api<DoctorPrescriptionRow[]>(`/doctor/prescriptions${qs}`, {
    method: 'GET',
  });
  return Array.isArray(data) ? data : [];
}

export async function addDoctorPetWeightLogApi(
  petId: number | string,
  payload: { weightKg: number; appointmentId?: number | null; note?: string }
) {
  return api(`/doctor/pets/${encodeURIComponent(String(petId))}/weight-logs`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmDoctorPetNoteApi(
  noteId: number | string,
  targetField: 'ALLERGY' | 'BEHAVIOR'
) {
  return api(`/doctor/pet-notes/${encodeURIComponent(String(noteId))}/confirm`, {
    method: 'PATCH',
    body: JSON.stringify({ targetField }),
  });
}

export async function updateDoctorPetMedicalApi(
  petId: number | string,
  payload: {
    weightKg?: number;
    allergies?: string | null;
    specialBehaviors?: string | null;
    neuteredStatus?: 'NEUTERED' | 'INTACT' | 'UNKNOWN';
    isNeutered?: boolean;
  }
) {
  return api(`/doctor/pets/${encodeURIComponent(String(petId))}/medical`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchPetMedicalRecordsApi(petId: number | string): Promise<DoctorMedicalRecordRow[]> {
  const data = await api<DoctorMedicalRecordRow[]>(`/doctor/medical-records/pet/${petId}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function createDoctorMedicalRecordApi(payload: {
  appointmentId: number;
  subjectiveSymptoms?: string;
  objectiveFindings?: string;
  actualWeightKg: number;
  temperatureC: number;
  assessmentDiagnosis: string;
  severityLevel: 'MILD' | 'SEVERE';
  planTreatment?: string;
  doctorAdvice?: string;
  careNotesForStaff?: string;
  followUpDate?: string | null;
  nextVaccineDate?: string | null;
  nextDewormDate?: string | null;
  vaccineTitle?: string | null;
  dewormTitle?: string | null;
}): Promise<DoctorMedicalRecordRow> {
  return api<DoctorMedicalRecordRow>('/doctor/medical-records', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateDoctorMedicalRecordApi(
  medicalRecordId: number | string,
  payload: {
    subjectiveSymptoms?: string;
    objectiveFindings?: string;
    actualWeightKg?: number;
    temperatureC?: number;
    assessmentDiagnosis?: string;
    severityLevel?: 'MILD' | 'SEVERE';
    planTreatment?: string;
    doctorAdvice?: string;
    careNotesForStaff?: string;
    followUpDate?: string | null;
    nextVaccineDate?: string | null;
    nextDewormDate?: string | null;
    vaccineTitle?: string | null;
    dewormTitle?: string | null;
  }
): Promise<DoctorMedicalRecordRow> {
  return api<DoctorMedicalRecordRow>(
    `/doctor/medical-records/${encodeURIComponent(String(medicalRecordId))}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export async function createDoctorPrescriptionApi(payload: {
  medicalRecordId: number;
  maxRefills?: number;
  notes?: string;
  items: Array<{
    productId: number;
    quantity: number;
    dosage: string;
    durationDays?: number;
    instructions?: string;
  }>;
}): Promise<DoctorPrescriptionRow> {
  return api<DoctorPrescriptionRow>('/doctor/prescriptions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function consumeClinicalSuppliesApi(
  appointmentId: number | string,
  supplies: Array<{ productId: number; quantity: number; note?: string }>
) {
  return api(`/doctor/appointments/${appointmentId}/consume-supplies`, {
    method: 'POST',
    body: JSON.stringify({ supplies }),
  });
}

export async function createPetHealthScheduleApi(payload: {
  petId: number;
  medicalRecordId?: number | null;
  scheduleType: 'VACCINATION' | 'DEWORMING' | 'FOLLOW_UP';
  scheduledDate?: string | null;
  nextDueDate?: string | null;
  performedDate?: string | null;
  reminderStatus?: 'PENDING' | 'COMPLETED';
  title: string;
  notes?: string;
}): Promise<DoctorHealthScheduleRow> {
  return api<DoctorHealthScheduleRow>('/doctor/health-schedules', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchPetHealthSchedulesApi(petId: number | string): Promise<DoctorHealthScheduleRow[]> {
  const data = await api<DoctorHealthScheduleRow[]>(`/doctor/health-schedules/pet/${petId}`, {
    method: 'GET',
  });
  return Array.isArray(data) ? data : [];
}

export async function fetchDoctorPetAuditLogsApi(petId: number | string): Promise<DoctorPetAuditLogRow[]> {
  const data = await api<DoctorPetAuditLogRow[]>(`/doctor/pets/${encodeURIComponent(String(petId))}/audit-logs`, {
    method: 'GET',
  });
  return Array.isArray(data) ? data : [];
}

export async function fetchDoctorProposalsApi(): Promise<WarehouseProposalRow[]> {
  const data = await api<WarehouseProposalRow[]>('/doctor/proposals', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchDoctorWarehouseMedicinesApi(): Promise<DoctorWarehouseMedicineRow[]> {
  const data = await api<DoctorWarehouseMedicineRow[]>('/doctor/warehouse/medicines', {
    method: 'GET',
  });
  return Array.isArray(data) ? data : [];
}

export async function fetchDoctorWarehouseUsageLogsApi(
  limit = 60
): Promise<DoctorWarehouseUsageLogRow[]> {
  const data = await api<DoctorWarehouseUsageLogRow[]>(
    `/doctor/warehouse/usage-logs?limit=${encodeURIComponent(String(limit))}`,
    { method: 'GET' }
  );
  return Array.isArray(data) ? data : [];
}

export async function createDoctorProposalApi(payload: {
  proposalType: 'RESTOCK' | 'NEW_DRUG' | 'DISCONTINUE';
  productId?: number | null;
  proposedProductName?: string | null;
  suggestedSupplierId?: number | null;
  proposedQuantity?: number | null;
  reason: string;
}): Promise<WarehouseProposalRow> {
  return api<WarehouseProposalRow>('/doctor/proposals', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function cancelDoctorProposalApi(proposalId: number | string) {
  return api<{ proposalId: number; cancelled: boolean }>(
    `/doctor/proposals/${proposalId}`,
    { method: 'DELETE' }
  );
}

export async function fetchDoctorLeavesApi(): Promise<StaffLeaveRow[]> {
  const data = await api<StaffLeaveRow[]>('/doctor/leaves', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function createDoctorLeaveApi(payload: {
  leaveDate: string;
  reason: string;
  leaveType?: 'rotational' | 'sick' | 'unpaid';
  leaveReasonGroup?: string;
}): Promise<StaffLeaveRow> {
  return api<StaffLeaveRow>('/doctor/leaves', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ==========================================
// CARE STAFF APIs (/api/v1/care-staff/*)
// ==========================================

export async function fetchCareStaffTasksApi(params?: {
  date?: string;
  status?: string;
  stage?: number;
}): Promise<CareStaffTaskRow[]> {
  const qs = new URLSearchParams();
  if (params?.date) qs.set('date', params.date);
  if (params?.status) qs.set('status', params.status);
  if (params?.stage !== undefined) qs.set('stage', String(params.stage));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<CareStaffTaskRow[]>(`/care-staff/tasks${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchCareTaskDetailApi(appointmentItemId: number | string): Promise<CareTaskDetailResponse> {
  return api<CareTaskDetailResponse>(`/care-staff/tasks/${appointmentItemId}`, { method: 'GET' });
}

export async function updateCareStepApi(
  appointmentItemId: number | string,
  payload: {
    stepStage: 1 | 2 | 3 | 4;
    stepLabel: string;
    petConditionNote?: string;
    idempotencyKey?: string;
  }
) {
  return api(`/care-staff/tasks/${appointmentItemId}/step`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function completeCareTaskApi(
  appointmentItemId: number | string,
  payload?: {
    appointmentItemIds?: number[];
    petConditionNote?: string;
    idempotencyKey?: string;
  }
) {
  return api(`/care-staff/tasks/${appointmentItemId}/complete`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function updateCareStaffNotesApi(appointmentItemId: number | string, staffNotes: string) {
  return api(`/care-staff/tasks/${appointmentItemId}/notes`, {
    method: 'PUT',
    body: JSON.stringify({ staffNotes }),
  });
}

export async function fetchCareStaffLeavesApi(): Promise<StaffLeaveRow[]> {
  const data = await api<StaffLeaveRow[]>('/care-staff/leaves', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function createCareStaffLeaveApi(payload: {
  leaveDate: string;
  reason: string;
  leaveType?: 'rotational' | 'sick' | 'unpaid';
  leaveReasonGroup?: string;
}) {
  return api('/care-staff/leaves', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ==========================================
// SHARED STAFF APIs (/api/v1/staff/*)
// ==========================================

export interface StaffWeekScheduleResponse {
  from: string;
  to: string;
  workDays: number[];
  workPeriods: Array<[string, string]>;
  appointments: Array<{
    date: string;
    start_time: string;
    end_time: string;
    appointment_item_id: number;
    appointment_code: string;
    item_status: string;
  }>;
  shifts: Array<{
    extra_shift_id: number;
    date: string;
    start_time: string;
    end_time: string;
    reason?: string | null;
  }>;
  leave: Array<{
    leave_request_id: number;
    date: string;
    leave_status: string;
    leave_category: string;
    blocks_booking_slots?: boolean | number;
  }>;
  conflicts: Array<{ appointmentItemId: number; code: string }>;
}

export interface StaffReviewRow {
  review_id: number;
  appointment_id: number;
  appointment_code?: string | null;
  customer_id: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  staff_user_id: number;
  service_id?: number | null;
  service_name?: string | null;
  rating: number;
  comment?: string | null;
  review_status: string;
  is_reported?: boolean | number;
  reported_by_user_id?: number | null;
  report_reason?: string | null;
  moderated_by_user_id?: number | null;
  moderated_at?: string | null;
  created_at: string;
}

export async function fetchStaffWeekScheduleApi(
  fromIso: string
): Promise<StaffWeekScheduleResponse> {
  return api<StaffWeekScheduleResponse>(
    `/staff/schedule?from=${encodeURIComponent(fromIso)}`,
    { method: 'GET' }
  );
}

export async function cancelStaffLeaveApi(leaveId: number | string) {
  return api<{ leaveRequestId: number; status: string }>(
    `/staff/leaves/${encodeURIComponent(String(leaveId))}`,
    { method: 'DELETE' }
  );
}

export async function fetchStaffReviewsApi(): Promise<StaffReviewRow[]> {
  const data = await api<StaffReviewRow[]>('/staff/reviews', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function reportStaffReviewApi(
  reviewId: number | string,
  reason: string
) {
  return api<{ review_id: number; is_reported: boolean; report_reason: string }>(
    `/staff/reviews/${encodeURIComponent(String(reviewId))}/report`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }
  );
}
