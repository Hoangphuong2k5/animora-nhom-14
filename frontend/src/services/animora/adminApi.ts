import { api } from './apiClient';

export interface AdminUserRow {
  user_id: number;
  user_code: string;
  role_id: number;
  role_code: 'KH' | 'BS' | 'NVCS' | 'LT' | 'QL' | 'AD' | 'SUP';
  role_name: string;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  account_status: 'ACTIVE' | 'LOCKED' | 'WALK_IN' | 'INACTIVE';
  is_email_verified?: boolean | number;
  last_login_at?: string | null;
  created_at: string;
  updated_at?: string;
  staff_id?: number | null;
  staff_code?: string | null;
  staff_role?: string | null;
  specialization?: string | null;
  license_number?: string | null;
  license_verified?: boolean | number;
  current_salary?: number | null;
  customer_id?: number | null;
  is_walk_in?: boolean | number;
  is_postpaid_locked?: boolean | number;
  supplier_id?: number | null;
  supplier_code?: string | null;
  supplier_name?: string | null;
}

export interface ScheduleConflictRow {
  appointmentId: number;
  bookingCode: string;
  date: string;
  timeSlot: string;
  customerName: string;
  petName: string;
  conflictReason: string;
}

export interface AdminAuditLogRow {
  audit_log_id: number;
  actor_user_id: number | null;
  actor_name?: string | null;
  actor_email?: string | null;
  actor_role: string;
  audit_group: 'PROFILE' | 'BOOKING_POS' | 'CLINICAL_CARE' | 'WAREHOUSE_SHOP_PO' | 'HR_ADMIN';
  action_type: string;
  entity_name: string;
  entity_id: string;
  old_values?: string | null;
  new_values?: string | null;
  reason?: string | null;
  ip_address?: string | null;
  created_at: string;
}

export interface AdminSettingRow {
  setting_id: number;
  setting_key: string;
  setting_value: string;
  description?: string | null;
  updated_by_user_id?: number | null;
  updated_by_name?: string | null;
  updated_at?: string | null;
}

export async function fetchAdminUsersApi(params?: {
  roleId?: number;
  roleCode?: 'KH' | 'BS' | 'NVCS' | 'LT' | 'QL' | 'AD' | 'SUP';
  accountStatus?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ total: number; users: AdminUserRow[]; limit: number; offset: number }> {
  const qs = new URLSearchParams();
  if (params?.roleId) qs.set('roleId', String(params.roleId));
  if (params?.roleCode) qs.set('roleCode', params.roleCode);
  if (params?.accountStatus) qs.set('accountStatus', params.accountStatus);
  if (params?.search) qs.set('search', params.search);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.offset) qs.set('offset', String(params.offset));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return api<{ total: number; users: AdminUserRow[]; limit: number; offset: number }>(
    `/admin/users${suffix}`,
    { method: 'GET' }
  );
}

export async function fetchAdminUserByIdApi(userId: number | string): Promise<AdminUserRow> {
  return api<AdminUserRow>(`/admin/users/${userId}`, { method: 'GET' });
}

export async function createAdminUserApi(payload: {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  roleCode: 'KH' | 'BS' | 'NVCS' | 'LT' | 'QL' | 'AD' | 'SUP';
  specialization?: string | null;
  licenseNumber?: string | null;
  licenseVerifiedExternally?: boolean;
  currentSalary?: number | null;
  supplierName?: string | null;
  supplierCode?: string | null;
}): Promise<AdminUserRow> {
  return api<AdminUserRow>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminUserApi(
  userId: number | string,
  payload: {
    fullName?: string;
    email?: string;
    phoneNumber?: string;
    roleCode?: 'KH' | 'BS' | 'NVCS' | 'LT' | 'QL' | 'AD' | 'SUP';
    licenseNumber?: string | null;
    licenseVerifiedExternally?: boolean;
    reason?: string;
  }
): Promise<AdminUserRow> {
  return api<AdminUserRow>(`/admin/users/${userId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminUserStatusApi(
  userId: number | string,
  payload: {
    accountStatus: 'ACTIVE' | 'LOCKED';
    reason: string;
  }
): Promise<AdminUserRow> {
  return api<AdminUserRow>(`/admin/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function resetAdminUserPasswordApi(
  userId: number | string,
  payload: {
    newPassword: string;
    reason: string;
  }
): Promise<{
  user_id: number;
  email: string | null;
  full_name: string;
  password_reset: boolean;
  sessions_revoked: boolean;
}> {
  return api(`/admin/users/${userId}/reset-password`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminAuditLogsApi(params?: {
  auditGroup?: 'PROFILE' | 'BOOKING_POS' | 'CLINICAL_CARE' | 'WAREHOUSE_SHOP_PO' | 'HR_ADMIN';
  actorUserId?: number;
  entityName?: string;
  entityId?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}): Promise<{ total: number; logs: AdminAuditLogRow[]; limit: number; offset: number }> {
  const qs = new URLSearchParams();
  if (params?.auditGroup) qs.set('auditGroup', params.auditGroup);
  if (params?.actorUserId) qs.set('actorUserId', String(params.actorUserId));
  if (params?.entityName) qs.set('entityName', params.entityName);
  if (params?.entityId) qs.set('entityId', params.entityId);
  if (params?.startDate) qs.set('startDate', params.startDate);
  if (params?.endDate) qs.set('endDate', params.endDate);
  if (params?.limit) qs.set('limit', String(Math.min(100, Math.max(1, params.limit))));
  if (params?.offset) qs.set('offset', String(params.offset));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return api<{ total: number; logs: AdminAuditLogRow[]; limit: number; offset: number }>(
    `/admin/audit-logs${suffix}`,
    { method: 'GET' }
  );
}

export async function fetchAdminSettingsApi(): Promise<AdminSettingRow[]> {
  const data = await api<AdminSettingRow[]>('/admin/settings', { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function updateAdminSettingApi(
  settingKey: string,
  payload: { settingValue: string; description?: string | null; reason?: string | null }
): Promise<AdminSettingRow> {
  return api<AdminSettingRow>(`/admin/settings/${encodeURIComponent(settingKey)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function batchUpdateAdminSettingsApi(payload: {
  items: Array<{ settingKey: string; settingValue: string; description?: string | null }>;
  reason: string;
}): Promise<{ updatedCount: number; items: AdminSettingRow[] }> {
  return api<{ updatedCount: number; items: AdminSettingRow[] }>('/admin/settings/batch', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchScheduleConflictsApi(params: {
  workStart: string;
  workEnd: string;
  lunchStart: string;
  lunchEnd: string;
}): Promise<ScheduleConflictRow[]> {
  const qs = new URLSearchParams(params);
  const data = await api<ScheduleConflictRow[]>(
    `/admin/settings/schedule-conflicts?${qs.toString()}`,
    { method: 'GET' }
  );
  return Array.isArray(data) ? data : [];
}

export interface PayosHealthCheckResult {
  ok: boolean;
  status: 'connected' | 'degraded' | 'error';
  database: 'connected' | 'disconnected';
  apiAuthOk: boolean;
  checksumOk: boolean;
  payosCode: string;
  latencyMs: number;
  checkedAt: string;
  message: string;
}

export async function testAdminPayosHealthApi(): Promise<PayosHealthCheckResult> {
  return api<PayosHealthCheckResult>('/admin/settings/payos-health', {
    method: 'POST',
  });
}
