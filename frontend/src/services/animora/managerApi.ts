import { api } from './apiClient';

export interface SubordinateStaffRow {
  staff_id: number;
  user_id: number;
  staff_code: string;
  staff_role: 'BS' | 'NVCS' | 'LT';
  employment_type: string;
  specialization?: string | null;
  license_number?: string | null;
  license_verified?: boolean | number;
  current_salary: number | null;
  is_active: boolean | number;
  full_name: string;
  email: string;
  phone_number?: string | null;
  avatar_url?: string | null;
  current_month_completed_shifts?: number;
  created_at?: string;
}

export interface SalaryAuditLogRow {
  salary_log_id: number;
  target_user_id: number;
  old_salary: number | null;
  new_salary: number;
  reason: string;
  changed_by_user_id: number;
  target_name?: string;
  target_role?: string;
  changed_by_name?: string;
  created_at: string;
}

export interface ManagerAuditLogRow {
  audit_log_id: number;
  actor_user_id: number;
  actor_role: string;
  audit_group: string;
  action_type: string;
  entity_name: string;
  entity_id: string;
  old_values?: string | null;
  new_values?: string | null;
  reason?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  created_at: string;
}

export interface ManagerCustomerNoteRow {
  note_id: number;
  customer_id: string;
  note: string;
  created_at: string;
  actor_user_id?: number;
  actor_name?: string | null;
  actor_role?: string;
}

export interface ManagerEmergencyReassignmentRow {
  reassignment_id: number;
  leave_request_id: number;
  appointment_id: number;
  appointment_item_id: number;
  original_staff_user_id: number;
  is_preferred_staff: boolean | number;
  resolution_option: string;
  replacement_staff_id?: number | null;
  compensation_voucher_id?: number | null;
  waived_surcharge_amount?: number;
  extra_discount_amount?: number;
  customer_deadline_at?: string | null;
  handled_by_user_id?: number | null;
  handled_at?: string | null;
  notes?: string | null;
  created_at: string;
  appointment_code?: string;
  scheduled_date?: string;
  start_time?: string;
  appointment_status?: string;
  original_staff_name?: string;
  replacement_staff_name?: string | null;
  compensation_voucher_code?: string | null;
}

export interface ManagerLeaveRow {
  leave_request_id: number;
  staff_user_id: number;
  staff_role: 'BS' | 'NVCS' | 'LT';
  leave_date: string;
  leave_category: 'PLANNED' | 'EMERGENCY';
  leave_reason_group: string;
  reason_detail: string;
  is_over_quota_unpaid: boolean | number;
  blocks_booking_slots: boolean | number;
  leave_status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  affected_appointments_count: number;
  review_note?: string | null;
  replacement_staff_note?: string | null;
  staff_name: string;
  staff_email?: string;
  created_by_name?: string;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface ExtraShiftRow {
  extra_shift_id: number;
  staff_user_id: number;
  work_date: string;
  start_time: string;
  end_time: string;
  shift_kind?: 'EXTRA_SHIFT' | 'TEMP_LOCK';
  reason: string;
  staff_name?: string;
  staff_code?: string;
  staff_role?: string;
  created_at?: string;
}

export interface StaffServiceReviewRow {
  review_id: number;
  appointment_id: number;
  appointment_code?: string | null;
  customer_id: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  staff_user_id: number | null;
  staff_name?: string | null;
  staff_role?: string | null;
  service_id?: number | null;
  service_name?: string | null;
  rating: number;
  comment?: string | null;
  review_status: 'PUBLISHED' | 'HIDDEN' | string;
  is_reported: boolean | number;
  reported_by_user_id?: number | null;
  report_reason?: string | null;
  moderated_by_user_id?: number | null;
  moderated_at?: string | null;
  created_at: string;
}

export interface ManagerBookingRow {
  appointment_id: number;
  appointment_code: string;
  customer_id: number;
  pet_id: number;
  booking_channel: 'ONLINE' | 'COUNTER';
  counter_mode: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  total_duration_minutes: number;
  appointment_status: string;
  payment_timing: string;
  payment_status: string;
  hold_expires_at?: string | null;
  checked_in_at?: string | null;
  delayed_30m_count?: number;
  delayed_30m_at?: string | null;
  reschedule_count?: number;
  no_show_marked_at?: string | null;
  no_show_reverted_at?: string | null;
  no_show_revert_reason?: string | null;
  counter_weighed_at?: string | null;
  weight_adjustment_delta?: number;
  subtotal_amount: number;
  preferred_surcharge_total?: number;
  voucher_discount_amount?: number;
  emergency_discount_amount?: number;
  booked_weight_kg?: number | null;
  counter_actual_weight_kg?: number | null;
  final_total_amount: number;
  paid_amount?: number;
  cancellation_fee?: number;
  refunded_amount?: number;
  cancelled_at?: string | null;
  cancel_source?: string | null;
  cancel_reason?: string | null;
  customer_note?: string | null;
  internal_note?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  care_step_stage?: number | null;
  updated_at?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  pet_name: string;
  pet_weight_kg?: number | null;
  medical_weight_kg?: number | null;
  species_code?: string;
  species_name?: string;
  service_name?: string | null;
  staff_name?: string | null;
  staff_user_id?: number | null;
  staff_role?: string | null;
  is_preferred_staff?: boolean | number;
  pending_reassignment_id?: number | null;
  customer_deadline_at?: string | null;
  emergency_resolution_option?: string | null;
  compensation_voucher_code?: string | null;
  created_at?: string;
}

export interface ManagerPetRow {
  pet_id: number;
  pet_code: string;
  customer_id: number;
  pet_name: string;
  species_id: number;
  species_code: 'DOG' | 'CAT' | 'RODENT' | 'RABBIT';
  species_name: string;
  breed_name?: string | null;
  custom_breed_name?: string | null;
  gender: string;
  birth_date?: string | null;
  estimated_age_months?: number | null;
  weight_kg?: number | null;
  weight_source: string;
  allergies?: string | null;
  special_behaviors?: string | null;
  neutered_status?: string;
  medical_locked: boolean | number;
  is_hidden: boolean | number;
  hidden_reason?: string | null;
  hidden_at?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  is_walk_in?: boolean | number;
  created_at?: string;
}

export interface ManagerPurchaseOrderItemRow {
  po_item_id: number;
  po_id: number;
  product_id: number;
  product_name: string;
  product_code?: string;
  sku?: string;
  unit_name?: string;
  ordered_quantity: number;
  supplier_confirmed_quantity?: number | null;
  received_good_quantity: number;
  received_defective_quantity: number;
  unit_cost: number;
  line_total?: number;
  item_note?: string | null;
}

export interface ManagerPurchaseOrderHistoryRow {
  history_id?: number;
  po_id: number;
  old_status?: string | null;
  new_status: string;
  changed_by_user_id?: number | null;
  changed_by_name?: string | null;
  changed_by_role?: string | null;
  change_note?: string | null;
  changed_at: string;
}

export interface ManagerPurchaseOrderRow {
  po_id: number;
  po_code: string;
  supplier_id: number;
  supplier_name: string;
  supplier_code?: string;
  created_by_name?: string;
  po_status: string;
  expected_delivery_date?: string | null;
  total_amount: number;
  supplier_has_adjustment?: boolean | number;
  supplier_note?: string | null;
  ql_accepted_adjustment_by?: number | null;
  ql_accepted_adjustment_at?: string | null;
  short_delivery_resolution?: string | null;
  notes?: string | null;
  item_count?: number;
  sent_at?: string | null;
  shipped_at?: string | null;
  received_at?: string | null;
  stocked_at?: string | null;
  created_at: string;
  items?: ManagerPurchaseOrderItemRow[];
  history?: ManagerPurchaseOrderHistoryRow[];
}

export interface ManagerStockMovementRow {
  movement_id: number;
  product_id: number;
  product_name: string;
  sku: string;
  movement_type: 'IMPORT' | 'SALE' | 'USAGE' | 'SALE_RETURN' | 'DEFECTIVE_RETURN' | 'ADJUSTMENT';
  quantity_delta: number;
  defective_quantity_delta: number;
  stock_before: number;
  stock_after: number;
  reference_type: string;
  reference_id?: number | null;
  reason?: string | null;
  created_by_name?: string | null;
  created_at: string;
}

export interface ManagerSupplierRow {
  supplier_id: number;
  supplier_code: string;
  supplier_name: string;
  contact_person?: string | null;
  phone_number?: string | null;
  email?: string | null;
  address?: string | null;
  tax_code?: string | null;
  is_default_pharma?: boolean | number;
  is_active?: boolean | number;
  total_pos?: number;
  product_count?: number;
  avg_lead_time_days?: number;
}

export interface ManagerVoucherRow {
  id: number;
  voucher_id?: number;
  code: string;
  name?: string;
  scope?: string;
  voucher_scope?: string;
  discountType: 'Percentage' | 'FixedAmount';
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  startAt: string;
  endAt: string;
  usageLimit?: number | null;
  usedCount: number;
  isActive: boolean;
  is_emergency_comp?: boolean;
  isEmergencyComp?: boolean;
  target_customer_phone?: string | null;
  targetCustomerPhone?: string | null;
  source_booking_code?: string | null;
  sourceBookingCode?: string | null;
  effectiveStatus?: string;
}

export interface ManagerVoucherUsageRow {
  id: string;
  voucher_id: number;
  voucher_code: string;
  scope: 'shop' | 'service';
  reference_code: string;
  customer_name: string;
  customer_phone: string;
  order_amount: number;
  discount_amount: number;
  status: 'applied' | 'reverted';
  used_at: string;
  reverted_at?: string | null;
  note?: string | null;
}

export interface CreateEmergencyLeaveResult {
  leaveRequestId: number;
  staffUserId: number;
  leaveDate: string;
  isOverQuotaUnpaid: boolean;
  mergedPendingLeave?: boolean;
  invalidatedExtraShifts?: number;
  affectedCount: number;
  autoReassigned?: Array<{
    reassignmentId: number;
    bookingId: string;
    bookingCode: string;
    customerName: string;
    customerPhone: string;
    petName: string;
    serviceName: string;
    timeSlot: string;
    newStaffName?: string | null;
  }>;
  needsCoordination?: Array<{
    reassignmentId: number;
    bookingId: string;
    bookingCode: string;
    customerName: string;
    customerPhone: string;
    petName: string;
    serviceName: string;
    timeSlot: string;
    reason: string;
  }>;
}

export async function fetchManagerStaffApi(): Promise<SubordinateStaffRow[]> {
  const data = await api<SubordinateStaffRow[]>('/manager/staff', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function updateManagerStaffSalaryApi(
  userId: number | string,
  payload: { newSalary: number; reason: string }
) {
  return api(`/manager/staff/${userId}/salary`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerSalaryHistoryApi(userId: number | string): Promise<SalaryAuditLogRow[]> {
  const data = await api<SalaryAuditLogRow[]>(`/manager/staff/${userId}/salary-history`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerAllSalaryHistoryApi(): Promise<SalaryAuditLogRow[]> {
  const data = await api<SalaryAuditLogRow[]>('/manager/staff/salary-history', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerExtraShiftsApi(params?: {
  staffUserId?: number;
  fromDate?: string;
  toDate?: string;
}): Promise<ExtraShiftRow[]> {
  const qs = new URLSearchParams();
  if (params?.staffUserId) qs.set('staffUserId', String(params.staffUserId));
  if (params?.fromDate) qs.set('fromDate', params.fromDate);
  if (params?.toDate) qs.set('toDate', params.toDate);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<ExtraShiftRow[]>(`/manager/schedules/extra-shifts${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function createManagerExtraShiftApi(payload: {
  staffUserId: number;
  workDate: string;
  startTime: string;
  endTime: string;
  shiftKind?: 'EXTRA_SHIFT' | 'TEMP_LOCK';
  reason: string;
}) {
  return api('/manager/schedules/extra-shifts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteManagerExtraShiftApi(extraShiftId: number | string) {
  return api(`/manager/schedules/extra-shifts/${extraShiftId}`, { method: 'DELETE' });
}

export async function fetchManagerLeavesApi(params?: {
  category?: string;
  status?: string;
}): Promise<ManagerLeaveRow[]> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.status) qs.set('status', params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<ManagerLeaveRow[]>(`/manager/leaves${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function reviewManagerLeaveApi(
  leaveId: number | string,
  payload: { leaveStatus: 'APPROVED' | 'REJECTED'; reviewNote?: string }
) {
  return api(`/manager/leaves/${leaveId}/review`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function createManagerEmergencyLeaveApi(payload: {
  staffUserId: number;
  leaveDate: string;
  leaveReasonGroup?: 'EMERGENCY' | 'SICK_UNPAID';
  reasonDetail: string;
  replacementStaffNote?: string | null;
}): Promise<CreateEmergencyLeaveResult> {
  return api<CreateEmergencyLeaveResult>('/manager/leaves/emergency', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchStaffReviewsApi(userId?: number): Promise<StaffServiceReviewRow[]> {
  const suffix = userId ? `?userId=${encodeURIComponent(String(userId))}` : '';
  const data = await api<StaffServiceReviewRow[]>(`/staff/reviews${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function moderateManagerReviewApi(
  reviewId: number | string,
  payload: {
    reviewStatus: 'PUBLISHED' | 'HIDDEN';
    reviewType?: 'service' | 'product';
    reason?: string;
  }
) {
  return api(`/manager/reviews/${reviewId}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerEmergencyReassignmentsApi(params?: {
  status?: string;
  limit?: number;
}): Promise<ManagerEmergencyReassignmentRow[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<ManagerEmergencyReassignmentRow[]>(
    `/manager/leaves/reassignments${suffix}`,
    { method: 'GET' }
  );
  return Array.isArray(data) ? data : [];
}

export async function resolveManagerEmergencyReassignmentApi(
  reassignmentId: number | string,
  payload: {
    resolutionOption:
      | 'PA1_REPLACE_STAFF'
      | 'PA2_RESCHEDULE_VOUCHER'
      | 'CANCELLED_FULL_REFUND';
    replacementStaffId?: number | null;
    rescheduleDate?: string | null;
    rescheduleStartTime?: string | null;
    notes?: string | null;
  }
) {
  return api(`/manager/leaves/reassignments/${reassignmentId}/resolve`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerBookingsApi(params?: {
  status?: string;
  fromDate?: string;
  toDate?: string;
}): Promise<ManagerBookingRow[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.fromDate) qs.set('fromDate', params.fromDate);
  if (params?.toDate) qs.set('toDate', params.toDate);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<ManagerBookingRow[]>(`/manager/bookings${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerPetsApi(): Promise<ManagerPetRow[]> {
  const data = await api<ManagerPetRow[]>('/manager/pets', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerHiddenPetsApi(): Promise<ManagerPetRow[]> {
  const data = await api<ManagerPetRow[]>('/manager/pets/hidden', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function restoreManagerPetApi(petId: number | string, reason?: string) {
  return api(`/manager/pets/${petId}/restore`, {
    method: 'POST',
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

export async function fetchManagerCustomerNotesApi(
  customerId: number | string
): Promise<ManagerCustomerNoteRow[]> {
  const data = await api<ManagerCustomerNoteRow[]>(`/manager/customers/${customerId}/notes`, {
    method: 'GET',
  });
  return Array.isArray(data) ? data : [];
}

export async function addManagerCustomerNoteApi(
  customerId: number | string,
  note: string
): Promise<ManagerCustomerNoteRow> {
  return api<ManagerCustomerNoteRow>(`/manager/customers/${customerId}/notes`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

export async function fetchManagerAuditLogsApi(params?: {
  auditGroup?: string;
  entityName?: string;
  limit?: number;
}): Promise<ManagerAuditLogRow[]> {
  const qs = new URLSearchParams();
  if (params?.auditGroup) qs.set('auditGroup', params.auditGroup);
  if (params?.entityName) qs.set('entityName', params.entityName);
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<ManagerAuditLogRow[]>(`/manager/audit-logs${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerCustomersApi(params?: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return api<{ items?: unknown[]; customers?: unknown[]; total?: number }>(`/manager/customers${suffix}`, {
    method: 'GET',
  });
}

export async function fetchManagerSuppliersApi(): Promise<ManagerSupplierRow[]> {
  const data = await api<ManagerSupplierRow[]>('/manager/suppliers', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerPurchaseOrdersApi(status?: string): Promise<ManagerPurchaseOrderRow[]> {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
  const data = await api<ManagerPurchaseOrderRow[]>(`/manager/purchase-orders${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export type ManagerPurchaseOrderDetailRow = ManagerPurchaseOrderRow;

export async function fetchManagerPurchaseOrderDetailApi(
  poId: number | string
): Promise<ManagerPurchaseOrderDetailRow> {
  return api<ManagerPurchaseOrderDetailRow>(`/manager/purchase-orders/${poId}`, {
    method: 'GET',
  });
}

export interface ManagerInvoiceRow {
  invoice_id: number;
  invoice_code: string;
  appointment_id: number;
  appointment_code?: string;
  booking_channel?: 'ONLINE' | 'COUNTER' | string;
  payment_timing?: 'PREPAID' | 'POSTPAID' | string;
  customer_id: number;
  customer_name?: string;
  customer_phone?: string;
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

export interface ManagerManualLedgerRow {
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

export interface WarehouseUsageByDoctorRow {
  product_id: number;
  sku?: string;
  product_name: string;
  common_stock_quantity: number;
  doctor_user_id: number;
  doctor_code?: string;
  doctor_name: string;
  usage_transactions: number;
  total_quantity_used: number;
  last_used_at?: string | null;
}

export async function fetchManagerInvoicesApi(): Promise<ManagerInvoiceRow[]> {
  const data = await api<ManagerInvoiceRow[]>('/manager/invoices', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerManualLedgersApi(limit = 200): Promise<ManagerManualLedgerRow[]> {
  const data = await api<ManagerManualLedgerRow[]>(
    `/manager/manual-ledgers?limit=${Math.min(500, Math.max(1, Number(limit) || 200))}`,
    { method: 'GET' }
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchManagerWarehouseUsageByDoctorApi(
  limit = 100
): Promise<WarehouseUsageByDoctorRow[]> {
  const data = await api<WarehouseUsageByDoctorRow[]>(
    `/manager/warehouse/usage-by-doctor?limit=${Math.min(100, Math.max(1, Number(limit) || 100))}`,
    { method: 'GET' }
  );
  return Array.isArray(data) ? data : [];
}

export async function createManagerPurchaseOrderApi(payload: {
  supplierId: number;
  expectedDeliveryDate?: string | null;
  items: Array<{ productId: number; orderedQuantity: number; unitCost: number; itemNote?: string }>;
  note?: string;
  submitMode?: 'DRAFT' | 'SENT';
}) {
  return api('/manager/purchase-orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendManagerPurchaseOrderApi(poId: number | string) {
  return api(`/manager/purchase-orders/${poId}/send`, { method: 'POST' });
}

export async function deleteManagerDraftPoApi(poId: number | string) {
  return api(`/manager/purchase-orders/${poId}`, { method: 'DELETE' });
}

export async function cancelManagerPoApi(poId: number | string, reason: string) {
  return api(`/manager/purchase-orders/${poId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function acceptManagerPoAdjustmentApi(poId: number | string) {
  return api(`/manager/purchase-orders/${poId}/accept-adjustment`, {
    method: 'POST',
  });
}

export async function receiveManagerPurchaseOrderApi(poId: number | string) {
  return api(`/manager/purchase-orders/${poId}/receive`, { method: 'POST' });
}

export async function stockManagerPurchaseOrderApi(
  poId: number | string,
  payload: {
    items: Array<{
      productId: number;
      receivedGoodQuantity: number;
      receivedDefectiveQuantity?: number;
      itemNote?: string;
    }>;
    shortDeliveryResolution?: 'WAIT_REMAINING' | 'CLOSED_SHORT';
  }
) {
  return api(`/manager/purchase-orders/${poId}/stock`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerStockMovementsApi(params?: {
  productId?: number;
  movementType?: string;
}): Promise<ManagerStockMovementRow[]> {
  const qs = new URLSearchParams();
  if (params?.productId) qs.set('productId', String(params.productId));
  if (params?.movementType) qs.set('movementType', params.movementType);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<ManagerStockMovementRow[]>(`/manager/warehouse/movements${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function adjustManagerStockApi(payload: {
  productId: number;
  changeQty: number;
  reason: string;
}) {
  return api('/manager/warehouse/adjustments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerProposalsApi(status?: string) {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
  const data = await api<unknown[]>(`/manager/proposals${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function reviewManagerProposalApi(
  proposalId: number | string,
  payload: { proposalStatus: 'APPROVED' | 'REJECTED'; reviewNote?: string; createPoImmediately?: boolean }
) {
  return api(`/manager/proposals/${proposalId}/review`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerOrdersApi() {
  const data = await api<{ items?: unknown[] } | unknown[]>('/manager/orders', { method: 'GET' });
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.items) ? data.items : [];
}

export async function packManagerOrderApi(orderId: number | string) {
  return api(`/manager/orders/${orderId}/pack`, { method: 'POST' });
}

export async function updateManagerOrderStatusApi(
  orderId: number | string,
  payload: {
    orderStatus?: string;
    status?: string;
    reason?: string;
    externalCarrierName?: string;
    trackingCode?: string;
  }
) {
  const resolvedStatus = payload.orderStatus ?? payload.status ?? '';
  return api(`/manager/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({
      orderStatus: resolvedStatus,
      ...(payload.reason ? { reason: payload.reason } : {}),
      ...(payload.externalCarrierName
        ? { externalCarrierName: payload.externalCarrierName }
        : {}),
      ...(payload.trackingCode ? { trackingCode: payload.trackingCode } : {}),
    }),
  });
}

export async function fetchManagerReturnsApi() {
  const data = await api<{ items?: unknown[] } | unknown[]>('/manager/returns', { method: 'GET' });
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.items) ? data.items : [];
}

export async function reviewManagerReturnApi(
  returnId: number | string,
  payload: {
    returnStatus?: 'APPROVED' | 'REJECTED';
    decision?: 'APPROVED' | 'REJECTED';
    stockDisposition?: 'restock_sellable' | 'defective_writeoff' | 'defective_no_restock';
    reviewNote?: string;
    exceptionReason?: string;
  }
) {
  const resolvedDecision = payload.returnStatus ?? payload.decision;
  return api(`/manager/returns/${returnId}/review`, {
    method: 'PUT',
    body: JSON.stringify({
      returnStatus: resolvedDecision,
      ...(payload.stockDisposition ? { stockDisposition: payload.stockDisposition } : {}),
      ...(payload.reviewNote ? { reviewNote: payload.reviewNote } : {}),
      ...(payload.exceptionReason ? { exceptionReason: payload.exceptionReason } : {}),
    }),
  });
}

export interface ManagerProductRow {
  product_id: number;
  sku: string;
  product_code: string;
  product_category_id: number;
  category_name: string;
  product_name: string;
  brand?: string | null;
  unit_name: string;
  product_type: 'RETAIL' | 'MEDICINE' | 'VACCINE' | string;
  description?: string | null;
  thumbnail_url?: string | null;
  unit_price: number;
  original_price?: number | null;
  cost_price?: number | null;
  requires_prescription: boolean | number;
  target_species_codes?: string | null;
  stock_quantity: number;
  defective_quantity: number;
  default_supplier_id?: number | null;
  supplier_name?: string | null;
  supplier_is_active?: boolean | number;
  lead_time_days: number;
  safety_stock_days: number;
  min_stock_threshold: number;
  supplier_available_stock: number;
  supplier_unit_cost: number;
  supply_status: 'AVAILABLE' | 'LOW_STOCK' | 'DISCONTINUED' | string;
  supplier_note?: string | null;
  is_hidden: boolean | number;
  created_at?: string;
  updated_at?: string;
}

export interface ManagerReorderDraftPoRef {
  po_id: number;
  po_code: string;
  supplier_id: number;
  ordered_quantity: number;
}

export interface ManagerReorderProposalRef {
  proposal_id: number;
  proposal_code: string;
  doctor_name: string;
  proposed_quantity: number;
  reason?: string;
}

export type ReorderPriorityStatus =
  | 'CRITICAL'
  | 'REORDER'
  | 'IN_TRANSIT'
  | 'SUFFICIENT'
  | 'HIDDEN';

export interface ManagerReorderItemRow {
  product_id: number;
  sku: string;
  product_code: string;
  product_name: string;
  category_name: string;
  product_type: string;
  unit_name: string;
  unit_price: number;
  cost_price: number;
  requires_prescription: boolean;
  is_hidden: boolean;
  stock_quantity: number;
  defective_quantity: number;
  min_stock_threshold: number;
  lead_time_days: number;
  safety_stock_days: number;
  period_days: number;
  in_stock_days: number;
  out_of_stock_days: number;
  sold_qty: number;
  used_qty: number;
  total_consumed_qty: number;
  daily_velocity: number;
  velocity_target_stock: number;
  target_stock: number;
  in_transit_qty: number;
  formula_suggested_qty: number;
  approved_proposal_qty: number;
  approved_proposals: ManagerReorderProposalRef[];
  suggested_reorder_qty: number;
  suggested_reorder_quantity?: number;
  reorder_status: ReorderPriorityStatus;
  needs_reorder: boolean;
  is_below_min_floor: boolean;
  default_supplier_id: number | null;
  supplier_name: string;
  supplier_is_active: boolean;
  supplier_available_stock: number;
  supplier_unit_cost: number;
  supply_status: 'AVAILABLE' | 'LOW_STOCK' | 'DISCONTINUED' | 'UNASSIGNED' | string;
  supplier_can_fulfill: boolean;
  max_orderable_qty: number;
  supplier_shortfall: boolean;
  estimated_order_cost: number;
  open_draft_pos: ManagerReorderDraftPoRef[];
}

export interface ManagerReorderSummary {
  total_active_products: number;
  critical_count: number;
  reorder_count: number;
  total_needs_reorder_count: number;
  in_transit_count: number;
  sufficient_count: number;
  low_stock_count: number;
  approved_proposal_sku_count: number;
  supplier_blocked_count: number;
  effective_period_days: number;
  effective_reserve_days: number;
  defaults: {
    defaultPeriodDays: number;
    defaultReserveDays: number;
    defaultMinStockRx: number;
    defaultMinStockRetail: number;
  };
}

export interface ManagerReorderResponse {
  items: ManagerReorderItemRow[];
  summary: ManagerReorderSummary;
}

export async function fetchManagerProductsApi(): Promise<ManagerProductRow[]> {
  const data = await api<ManagerProductRow[]>('/manager/products', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function updateManagerProductApi(
  productId: number | string,
  payload: {
    productName?: string;
    unitPrice?: number;
    originalPrice?: number | null;
    costPrice?: number;
    unitName?: string;
    defaultSupplierId?: number | null;
    leadTimeDays?: number;
    safetyStockDays?: number;
    minStockThreshold?: number;
    requiresPrescription?: boolean;
    targetSpeciesCodes?: string | null;
    isHidden?: boolean;
    reason?: string;
  }
): Promise<ManagerProductRow> {
  return api<ManagerProductRow>(`/manager/products/${productId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export interface ManagerSupplierOfferingRow {
  product_id: number;
  sku: string;
  product_code: string;
  product_category_id: number;
  category_name: string;
  product_name: string;
  brand?: string | null;
  unit_name: string;
  product_type: string;
  description?: string | null;
  thumbnail_url?: string | null;
  unit_price: number;
  original_price?: number | null;
  cost_price?: number | null;
  requires_prescription: boolean | number;
  target_species_codes?: string | null;
  stock_quantity: number;
  min_stock_threshold?: number;
  safety_stock_days?: number;
  default_supplier_id: number;
  supplier_name: string;
  supplier_code?: string;
  supplier_is_active?: boolean | number;
  supplier_available_stock: number;
  supplier_unit_cost: number;
  lead_time_days: number;
  supply_status: 'AVAILABLE' | 'LOW_STOCK' | 'DISCONTINUED' | string;
  supplier_note?: string | null;
  created_at?: string;
}

export interface AdoptSupplierProductPayload {
  productId: number;
  unitPrice: number;
  originalPrice?: number | null;
  unitName?: string;
  safetyStockDays?: number;
  minStockThreshold?: number;
  requiresPrescription?: boolean;
  targetSpeciesCodes?: string | null;
  isHidden?: boolean;
  reason?: string;
}

export async function fetchManagerSupplierOfferingsApi(
  supplierId?: number
): Promise<ManagerSupplierOfferingRow[]> {
  const qs = supplierId ? `?supplierId=${encodeURIComponent(String(supplierId))}` : '';
  const data = await api<ManagerSupplierOfferingRow[]>(
    `/manager/supplier-offerings${qs}`,
    { method: 'GET' }
  );
  return Array.isArray(data) ? data : [];
}

export async function adoptSupplierProductApi(
  payload: AdoptSupplierProductPayload
): Promise<ManagerProductRow> {
  return api<ManagerProductRow>('/manager/products/adopt', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerInventoryReorderApi(params?: {
  periodDays?: 7 | 14 | 30;
  reserveDays?: number;
  includeHidden?: boolean;
}): Promise<ManagerReorderResponse> {
  const qs = new URLSearchParams();
  if (params?.periodDays) qs.set('periodDays', String(params.periodDays));
  if (params?.reserveDays) qs.set('reserveDays', String(params.reserveDays));
  if (params?.includeHidden) qs.set('includeHidden', 'true');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<ManagerReorderResponse | ManagerReorderItemRow[]>(
    `/manager/dashboards/inventory-reorder${suffix}`,
    { method: 'GET' }
  );
  if (Array.isArray(data)) {
    return {
      items: data,
      summary: {
        total_active_products: data.length,
        critical_count: data.filter((i) => i.reorder_status === 'CRITICAL').length,
        reorder_count: data.filter((i) => i.reorder_status === 'REORDER').length,
        total_needs_reorder_count: data.filter((i) => i.needs_reorder).length,
        in_transit_count: data.filter((i) => i.reorder_status === 'IN_TRANSIT').length,
        sufficient_count: data.filter((i) => i.reorder_status === 'SUFFICIENT').length,
        low_stock_count: data.filter((i) => i.is_below_min_floor).length,
        approved_proposal_sku_count: data.filter((i) => (i.approved_proposal_qty || 0) > 0).length,
        supplier_blocked_count: data.filter((i) => i.needs_reorder && (!i.supplier_can_fulfill || i.supplier_shortfall)).length,
        effective_period_days: params?.periodDays ?? 14,
        effective_reserve_days: params?.reserveDays ?? 7,
        defaults: {
          defaultPeriodDays: 14,
          defaultReserveDays: 7,
          defaultMinStockRx: 5,
          defaultMinStockRetail: 3,
        },
      },
    };
  }
  return data;
}

export interface BatchPurchaseOrderResultRow {
  poId: number;
  po_id: number;
  poCode: string;
  po_code: string;
  supplierId: number;
  supplierName: string;
  action: 'CREATED' | 'MERGED_DRAFT';
  status: 'DRAFT' | 'SENT';
  itemCount: number;
  linkedProposalsCount: number;
}

export async function createBatchPurchaseOrdersApi(payload: {
  submitMode: 'DRAFT' | 'SENT';
  draftConflictMode?: 'MERGE_EXISTING_DRAFT' | 'CREATE_NEW';
  note?: string;
  batches: Array<{
    supplierId: number;
    expectedDeliveryDate?: string | null;
    note?: string;
    items: Array<{
      productId: number;
      orderedQuantity: number;
      unitCost?: number;
      itemNote?: string;
    }>;
  }>;
}): Promise<BatchPurchaseOrderResultRow[]> {
  return api<BatchPurchaseOrderResultRow[]>('/manager/purchase-orders/batch-from-suggestions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchManagerDashboardsApi(params?: {
  startDate?: string;
  endDate?: string;
  month?: number;
  year?: number;
}) {
  const revQs = new URLSearchParams();
  if (params?.startDate) revQs.set('startDate', params.startDate);
  if (params?.endDate) revQs.set('endDate', params.endDate);
  const docQs = new URLSearchParams();
  if (params?.month) docQs.set('month', String(params.month));
  if (params?.year) docQs.set('year', String(params.year));

  const [serviceRevenue, doctorPerformance, inventoryReorder] = await Promise.all([
    api<{ onlineRevenue: number; counterRevenue: number; totalRevenue: number; details: unknown[] }>(
      `/manager/dashboards/service-revenue${revQs.toString() ? `?${revQs.toString()}` : ''}`,
      { method: 'GET' }
    ),
    api<unknown[]>(
      `/manager/dashboards/doctor-performance${docQs.toString() ? `?${docQs.toString()}` : ''}`,
      { method: 'GET' }
    ),
    api<unknown[]>('/manager/dashboards/inventory-reorder', { method: 'GET' }),
  ]);

  return { serviceRevenue, doctorPerformance, inventoryReorder };
}

export async function fetchVouchersApi(params?: { search?: string; status?: string; limit?: number }) {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  qs.set('limit', String(params?.limit ?? 100));
  const data = await api<{ items: ManagerVoucherRow[]; totalItems?: number }>(`/vouchers?${qs.toString()}`, {
    method: 'GET',
  });
  return Array.isArray(data?.items) ? data.items : [];
}

export async function createVoucherApi(payload: {
  code: string;
  name: string;
  discountType: 'Percentage' | 'FixedAmount';
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue?: number;
  startAt: string;
  endAt: string;
  usageLimit?: number | null;
  isActive?: boolean;
  applicableScope?: 'shop' | 'service' | 'all';
}) {
  return api<ManagerVoucherRow>('/vouchers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateVoucherApi(
  voucherId: number | string,
  payload: {
    code?: string;
    name?: string;
    discountType?: 'Percentage' | 'FixedAmount';
    discountValue?: number;
    maxDiscount?: number | null;
    minOrderValue?: number;
    startAt?: string;
    endAt?: string;
    usageLimit?: number | null;
    isActive?: boolean;
    applicableScope?: 'shop' | 'service' | 'all';
    reason?: string;
  }
) {
  return api<ManagerVoucherRow>(`/vouchers/${voucherId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchVoucherUsageHistoryApi(): Promise<ManagerVoucherUsageRow[]> {
  const data = await api<ManagerVoucherUsageRow[]>('/vouchers/usage-history', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchVoucherAuditLogsApi(): Promise<ManagerAuditLogRow[]> {
  const data = await api<ManagerAuditLogRow[]>('/vouchers/audit-logs', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function toggleVoucherStatusApi(voucherId: number | string, isActive: boolean, reason?: string) {
  return api<ManagerVoucherRow>(`/vouchers/${voucherId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive, reason }),
  });
}

export async function deleteVoucherApi(voucherId: number | string) {
  return api(`/vouchers/${voucherId}`, { method: 'DELETE' });
}
