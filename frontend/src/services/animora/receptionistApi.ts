import { api, apiRaw } from './apiClient';

export interface CounterPrescriptionItemRow {
  prescription_item_id: number;
  prescription_id: number;
  product_id: number;
  product_code?: string | null;
  sku?: string | null;
  product_name: string;
  unit?: string | null;
  stock_quantity?: number | null;
  selling_price?: number;
  quantity: number;
  dosage: string;
  duration_days?: number | null;
  unit_price_snapshot: number;
  instructions?: string | null;
  line_total?: number;
}

export interface CounterPrescriptionRow {
  prescription_id: number;
  prescription_code: string;
  medical_record_id?: number | null;
  appointment_id: number;
  pet_id: number;
  doctor_user_id: number;
  doctor_name?: string | null;
  prescribed_date?: string | null;
  diagnosis?: string | null;
  severity_level: 'MILD' | 'SEVERE' | string;
  max_refills?: number;
  used_refills?: number;
  prescription_status: string;
  counter_payment_status: 'NONE' | 'PAID_AT_COUNTER' | string;
  counter_paid_at?: string | null;
  notes?: string | null;
  created_at?: string;
  items: CounterPrescriptionItemRow[];
  total_amount: number;
  has_stock_shortage?: boolean;
  stock_shortages?: Array<{
    product_id: number;
    product_name: string;
    required_qty: number;
    available_qty: number;
  }>;
}

export interface CounterAppointmentItemRow {
  appointment_item_id: number;
  appointment_id: number;
  sequence_order: number;
  service_id: number;
  service_code?: string | null;
  service_name: string;
  service_kind?: string | null;
  is_weight_based?: boolean | number;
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
}

export interface CounterAppointmentRow {
  appointment_id: number;
  appointment_code: string;
  customer_id: number;
  pet_id: number;
  booking_channel: 'ONLINE' | 'COUNTER';
  counter_mode: 'NONE' | 'WALK_IN_NOW' | 'SCHEDULED';
  scheduled_date: string;
  start_time: string;
  end_time: string;
  total_duration_minutes: number;
  appointment_status: string;
  payment_timing: 'PREPAID' | 'POSTPAID';
  payment_status: string;
  checked_in_at?: string | null;
  delayed_30m_count?: number;
  booked_weight_kg?: number | null;
  counter_actual_weight_kg?: number | null;
  subtotal_amount: number;
  preferred_surcharge_total?: number;
  weight_adjustment_delta?: number;
  final_total_amount: number;
  paid_amount?: number;
  refunded_amount?: number;
  customer_note?: string | null;
  internal_note?: string | null;
  created_at?: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  is_walk_in?: boolean | number;
  is_postpaid_locked?: boolean | number;
  pet_name: string;
  pet_weight_kg?: number | null;
  medical_locked?: boolean | number;
  species_code?: string;
  species_name?: string;
  primary_service_name?: string | null;
  service_names?: string | null;
  primary_staff_name?: string | null;
  primary_staff_user_id?: number | null;
  is_preferred_staff?: boolean | number;
  items?: CounterAppointmentItemRow[];
  prescriptions?: CounterPrescriptionRow[];
  unpaid_prescription?: CounterPrescriptionRow | null;
  unpaid_prescription_total?: number;
  paid_prescription_total?: number;
  service_balance_due?: number;
  service_refund_due?: number;
  requires_additional_payment?: boolean;
  total_due_now?: number;
  has_unpaid_prescription?: boolean;
  invoice?: {
    invoice_id: number;
    invoice_code: string;
    service_total: number;
    prescription_total: number;
    discount_total: number;
    grand_total: number;
    issued_at?: string | null;
    notes?: string | null;
  } | null;
}

export interface CounterCustomerPetRow {
  pet_id: number;
  pet_code: string;
  customer_id: number;
  pet_name: string;
  species_id: number;
  species_code: string;
  species_name: string;
  breed_id?: number | null;
  breed_name?: string | null;
  custom_breed_name?: string | null;
  gender: string;
  weight_kg: number;
  allergies?: string | null;
  special_behaviors?: string | null;
  medical_locked?: boolean | number;
  created_at?: string;
}

export interface CounterCustomerRow {
  customer_id: number;
  user_id: number;
  user_code: string;
  full_name: string;
  phone_number: string | null;
  email?: string | null;
  account_status: string;
  is_walk_in: boolean | number;
  is_postpaid_locked: boolean | number;
  postpaid_lock_reason?: string | null;
  default_address?: string | null;
  gender?: string | null;
  active_pet_count?: number;
  total_appointments?: number;
  active_violations?: number;
  role_code?: string;
  pets?: CounterCustomerPetRow[];
  created_at?: string;
}

export interface CounterInvoiceRow {
  invoice_id: number;
  invoice_code: string;
  appointment_id: number;
  appointment_code: string;
  booking_channel?: 'ONLINE' | 'COUNTER' | string;
  payment_timing?: 'PREPAID' | 'POSTPAID' | string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  pet_name?: string | null;
  species_name?: string | null;
  service_name?: string | null;
  payment_method?: string | null;
  service_total: number;
  prescription_total: number;
  discount_total: number;
  grand_total: number;
  issued_by_name?: string;
  issued_at: string;
  notes?: string | null;
}

export interface CounterManualLedgerRow {
  payment_id: number;
  payment_code: string;
  appointment_id: number;
  appointment_code?: string;
  customer_name?: string;
  customer_phone?: string;
  transaction_direction: 'WEIGHT_TOPUP' | 'REFUND' | string;
  payment_method: 'CASH' | 'BANK_TRANSFER' | 'VNPAY' | 'PAYOS' | string;
  amount: number;
  payment_tx_status: string;
  reason?: string | null;
  operator_name?: string | null;
  paid_at?: string | null;
  created_at: string;
}

export interface CounterAuditLogRow {
  audit_log_id: number;
  actor_user_id?: number | null;
  actor_name?: string | null;
  actor_role: string;
  audit_group: string;
  action_type: string;
  entity_name: string;
  entity_id: string;
  old_values?: string | null;
  new_values?: string | null;
  reason?: string | null;
  created_at: string;
}

export interface ReceptionistLeaveRow {
  leave_request_id: number;
  staff_user_id: number;
  staff_role: string;
  leave_date: string;
  leave_category: string;
  leave_reason_group: string;
  reason_detail: string;
  leave_status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  review_note?: string | null;
  created_at: string;
}

export interface CustomerLookupResult {
  found: boolean;
  message?: string;
  data: {
    customerId: number;
    userId: number;
    userCode: string;
    fullName: string;
    phoneNumber: string;
    email?: string | null;
    isWalkIn: boolean;
    isPostpaidLocked: boolean;
    noShowCount: number;
    totalAppointments: number;
    pets: Array<{
      petId: number;
      petCode: string;
      petName: string;
      speciesId: number;
      speciesCode: string;
      speciesName: string;
      breedName?: string | null;
      customBreedName?: string | null;
      gender: string;
      weightKg: number;
      medicalLocked: boolean;
    }>;
  } | null;
}

export async function fetchCounterAppointmentsApi(params?: {
  date?: string;
  status?: string;
  search?: string;
}): Promise<CounterAppointmentRow[]> {
  const qs = new URLSearchParams();
  if (params?.date) qs.set('date', params.date);
  if (params?.status) qs.set('status', params.status);
  if (params?.search) qs.set('search', params.search);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<CounterAppointmentRow[]>(`/receptionist/appointments${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchCounterCustomersApi(search?: string): Promise<CounterCustomerRow[]> {
  const suffix = search ? `?search=${encodeURIComponent(search)}` : '';
  const data = await api<CounterCustomerRow[]>(`/receptionist/customers${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function lookupCustomerByPhoneApi(phone: string): Promise<CustomerLookupResult> {
  const env = await apiRaw<CustomerLookupResult['data']>(
    `/receptionist/customers/lookup?phone=${encodeURIComponent(phone)}`,
    { method: 'GET' }
  );
  const raw = env as unknown as CustomerLookupResult;
  return {
    found: Boolean(raw.found ?? Boolean(env.data)),
    message: raw.message,
    data: env.data ?? null,
  };
}

export async function createWalkInCustomerApi(payload: {
  fullName: string;
  phoneNumber: string;
  gender?: string;
  address?: string;
}) {
  return api<{
    customer_id: number;
    user_id: number;
    user_code: string;
    full_name: string;
    phone_number: string;
    is_walk_in: boolean;
  }>('/receptionist/customers/walk-in', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function quickCreatePetApi(payload: {
  customerId: number;
  petName: string;
  speciesCode: 'DOG' | 'CAT' | 'RODENT' | 'RABBIT';
  customBreedName?: string;
  gender?: string;
  weightKg: number;
  allergies?: string;
  specialBehaviors?: string;
}) {
  return api<{
    pet_id: number;
    pet_code: string;
    customer_id: number;
    pet_name: string;
    weight_kg: number;
  }>('/receptionist/pets/quick-create', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createCounterBookingApi(payload: {
  customerId: number;
  petId: number;
  counterMode: 'WALK_IN_NOW' | 'SCHEDULED';
  paymentTiming?: 'PREPAID' | 'POSTPAID';
  paymentMethod?: 'CASH' | 'BANK_TRANSFER' | 'PAYOS';
  scheduledDate?: string;
  startTime?: string;
  services: Array<{
    serviceId: number;
    isPreferredStaff?: boolean;
    preferredStaffUserId?: number | null;
  }>;
  customerNote?: string;
  internalNote?: string;
  voucherCode?: string | null;
}) {
  return api('/receptionist/bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function checkInBookingApi(appointmentId: number | string) {
  return api(`/receptionist/appointments/${appointmentId}/check-in`, { method: 'POST' });
}

export async function delayBooking30mApi(appointmentId: number | string, reason?: string) {
  return api(`/receptionist/appointments/${appointmentId}/delay-30m`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function markBookingNoShowApi(appointmentId: number | string, reason?: string) {
  return api(`/receptionist/appointments/${appointmentId}/no-show`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function revertBookingNoShowApi(appointmentId: number | string, reason: string) {
  return api(`/receptionist/appointments/${appointmentId}/revert-no-show`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export interface AdjustWeightResult {
  success?: boolean;
  customerAccepted?: boolean;
  oldWeight?: number;
  newWeight?: number;
  oldTotal?: number;
  newTotal?: number;
  alreadyPaid?: number;
  balanceDue?: number;
  overpaidRefundDue?: number;
  requiresAdditionalPayment?: boolean;
  delta?: number;
  actionRequired?: 'COLLECT_DELTA' | 'REFUND_DELTA' | 'NONE';
  message?: string;
}

export async function adjustCounterWeightApi(
  appointmentId: number | string,
  payload: {
    counterActualWeightKg: number;
    customerAccepted: boolean;
    rejectedServiceIds?: number[];
    reason?: string;
  }
) {
  return api<AdjustWeightResult>(`/receptionist/appointments/${appointmentId}/adjust-weight`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface CounterCashCollectionResult {
  success?: boolean;
  message?: string;
  invoice_id?: number;
  invoice_code?: string;
  payment_code?: string;
  service_collected?: number;
  prescription_collected?: number;
  collected_now?: number;
  already_paid_service?: number;
  alreadyPaidService?: number;
  grand_total?: number;
  payment_method?: string;
  serviceTotal?: number;
  prescriptionTotal?: number;
  collectedNow?: number;
}

export async function collectCashPaymentApi(
  appointmentId: number | string,
  payload: {
    paymentMethod?: 'CASH' | 'POS' | 'BANK_TRANSFER';
    includePrescription?: boolean;
    collectMode?: 'ALL' | 'SERVICE_ONLY' | 'PRESCRIPTION_ONLY';
    prescriptionId?: number | null;
    notes?: string;
  }
): Promise<CounterCashCollectionResult> {
  return api<CounterCashCollectionResult>(`/receptionist/appointments/${appointmentId}/cash-collection`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createCounterPayosQrApi(
  appointmentId: number | string,
  payload?: {
    includePrescription?: boolean;
    collectMode?: 'ALL' | 'SERVICE_ONLY' | 'PRESCRIPTION_ONLY';
    prescriptionId?: number | null;
  }
) {
  return api<{
    orderCode: number;
    collectMode?: string;
    alreadyPaidService?: number;
    serviceTotal?: number;
    prescriptionTotal?: number;
    grandTotal: number;
    checkoutUrl: string;
    qrCode?: string;
  }>(`/receptionist/appointments/${appointmentId}/payos-qr`, {
    method: 'POST',
    body: JSON.stringify(payload ?? { includePrescription: true }),
  });
}

export async function upgradeWalkInToWebApi(
  customerId: number | string,
  payload: { email: string; password: string }
) {
  return api(`/receptionist/customers/${customerId}/upgrade-to-web`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchReceptionistLeavesApi(): Promise<ReceptionistLeaveRow[]> {
  const data = await api<ReceptionistLeaveRow[]>('/receptionist/leaves', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function createReceptionistLeaveApi(payload: {
  leaveDate: string;
  leaveReasonGroup?: string;
  reasonDetail?: string;
}) {
  return api('/receptionist/leave', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function cancelReceptionistLeaveApi(leaveId: number | string) {
  return api(`/receptionist/leave/${leaveId}`, { method: 'DELETE' });
}

export async function fetchCounterInvoicesApi(): Promise<CounterInvoiceRow[]> {
  const data = await api<CounterInvoiceRow[]>('/receptionist/invoices', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchCounterManualLedgersApi(limit = 200): Promise<CounterManualLedgerRow[]> {
  const data = await api<CounterManualLedgerRow[]>(
    `/receptionist/manual-ledgers?limit=${Math.min(500, Math.max(1, Number(limit) || 200))}`,
    { method: 'GET' }
  );
  return Array.isArray(data) ? data : [];
}

export async function createCounterManualLedgerApi(payload: {
  appointmentId: number | string;
  direction: 'SURCHARGE' | 'WEIGHT_TOPUP' | 'REFUND';
  amount: number;
  paymentMethod?: 'CASH' | 'BANK_TRANSFER' | 'POS' | 'PAYOS';
  transactionRef?: string;
  reason: string;
}): Promise<CounterManualLedgerRow> {
  return api<CounterManualLedgerRow>('/receptionist/manual-ledgers', {
    method: 'POST',
    body: JSON.stringify({
      appointmentId: Number(payload.appointmentId),
      direction: payload.direction,
      amount: Number(payload.amount),
      paymentMethod: payload.paymentMethod || 'CASH',
      ...(payload.transactionRef?.trim() ? { transactionRef: payload.transactionRef.trim() } : {}),
      reason: payload.reason.trim(),
    }),
  });
}

export interface EmergencyRefundRow {
  payment_id: number;
  appointment_id: number;
  appointment_code: string;
  payment_method: string;
  amount: number;
  reason?: string | null;
}

export async function fetchEmergencyRefundsApi(): Promise<EmergencyRefundRow[]> {
  const data = await api<EmergencyRefundRow[]>('/staff/emergency-refunds', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function completeEmergencyRefundApi(
  paymentId: number | string,
  payload: { reason: string; transactionRef?: string }
) {
  return api<{ paymentId: number; status: string }>(
    `/staff/emergency-refunds/${encodeURIComponent(String(paymentId))}/complete`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        reason: payload.reason.trim(),
        ...(payload.transactionRef?.trim()
          ? { transactionRef: payload.transactionRef.trim() }
          : {}),
      }),
    }
  );
}

export async function fetchCounterAuditLogsApi(): Promise<CounterAuditLogRow[]> {
  const data = await api<CounterAuditLogRow[]>('/receptionist/audit-logs', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}
