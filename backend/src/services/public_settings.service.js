import { env } from '../config/environment.js';
import publicSettingsRepository from '../repositories/public_settings.repository.js';

const SECRET_KEY_PATTERN =
  /secret|api_key|apikey|checksum|password|token|private_key|payos_(client_id|api_key|checksum_key)/i;

const isSecretKey = (key) => SECRET_KEY_PATTERN.test(String(key || ''));

const toNum = (val, fallback) => {
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toBool = (val, fallback) => {
  if (val === undefined || val === null || val === '') return fallback;
  const s = String(val).trim().toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return fallback;
};

const maskClientId = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return 'NOT-CONFIGURED';
  if (s.length <= 8) return `PAYOS-••••-${s.slice(-2).toUpperCase()}`;
  return `${s.slice(0, 4).toUpperCase()}-••••-${s.slice(-4).toUpperCase()}`;
};

export const getPublicSettings = async () => {
  const rawRows = await publicSettingsRepository.findAllPublicSettings();

  const items = [];
  const map = {};

  for (const row of rawRows) {
    const key = String(row.setting_key || '').trim();
    if (!key || isSecretKey(key)) {
      continue;
    }
    const value = row.setting_value !== undefined && row.setting_value !== null ? String(row.setting_value) : '';
    map[key] = value;
    items.push({
      setting_id: Number(row.setting_id),
      setting_key: key,
      setting_value: value,
      description: row.description || null,
      updated_at: row.updated_at || null,
    });
  }

  const policies = {
    workStartTime: map['clinic.work_start_time'] || '08:00',
    workEndTime: map['clinic.work_end_time'] || '17:00',
    lunchStartTime: map['clinic.lunch_start_time'] || '12:00',
    lunchEndTime: map['clinic.lunch_end_time'] || '13:00',
    onlineMinLeadHours: toNum(map['booking.online_min_lead_hours'], 3),
    prepaidHoldMinutes: toNum(map['booking.prepaid_hold_minutes'], 10),
    preferredStaffSurchargePct: toNum(map['booking.preferred_staff_surcharge_pct'], 10),
    lateCancelThresholdHours: toNum(map['booking.late_cancel_threshold_hours'], 3),
    lateCancelFeePct: toNum(map['booking.late_cancel_fee_pct'], 30),
    checkinGraceMinutes: toNum(map['booking.checkin_grace_minutes'], 15),
    counterDelayMinutes: toNum(map['booking.counter_delay_minutes'], 30),
    counterDelayMaxCount: toNum(map['booking.counter_delay_max_count'], 1),
    violationLockThreshold: toNum(map['violation.lock_threshold_count'], 2),
    violationWindowDays: toNum(map['violation.window_days'], 90),
    violationUnlockPrepaidCount: toNum(map['violation.unlock_prepaid_completed_count'], 2),
    leaveMonthlyQuotaDays: toNum(map['leave.monthly_quota_days'], 4),
    leavePlannedMinLeadDays: toNum(map['leave.planned_min_lead_days'], 2),
    leaveEmergencyCompensationPct: toNum(map['leave.emergency_compensation_pct'], 15),
    leaveEmergencyCustomerTimeoutHours: toNum(map['leave.emergency_customer_timeout_hours'], 24),
    inventoryReorderDefaultPeriodDays: toNum(map['inventory.reorder_default_period_days'], 14),
    inventoryReorderDefaultReserveDays: toNum(map['inventory.reorder_default_reserve_days'], 7),
    inventoryDefaultMinStockRx: toNum(map['inventory.default_min_stock_rx'], 5),
    inventoryDefaultMinStockRetail: toNum(map['inventory.default_min_stock_retail'], 3),
  };

  const clinicEmail = map['clinic.support_email'] || map['clinic.email'] || null;
  const clinic = {
    name: map['clinic.name'] || 'Trung tâm Thú y & Spa Đa loài Animora',
    clinicName: map['clinic.name'] || 'Trung tâm Thú y & Spa Đa loài Animora',
    contactPersonName: map['clinic.contact_person'] || null,
    hotline: map['clinic.hotline'] || null,
    email: clinicEmail,
    supportEmail: clinicEmail,
    address: map['clinic.address'] || null,
    clinicAddress: map['clinic.address'] || null,
    workStartTime: policies.workStartTime,
    workEndTime: policies.workEndTime,
    lunchStartTime: policies.lunchStartTime,
    lunchEndTime: policies.lunchEndTime,
  };

  const payosConfigured = Boolean(env.PAYOS_CLIENT_ID && env.PAYOS_API_KEY && env.PAYOS_CHECKSUM_KEY);
  const payosQrEnabled = toBool(map['payment.payos_qr_enabled'], true);
  const bankTransferEnabled = toBool(map['payment.bank_transfer_enabled'], true);
  const counterCashCodEnabled = toBool(map['payment.counter_cash_cod_enabled'], true);

  const payment = {
    payosConfigured,
    payosQrEnabled: payosQrEnabled || !bankTransferEnabled,
    bankTransferEnabled,
    counterCashEnabled: counterCashCodEnabled,
    counterCashCodEnabled,
    allowOnlineCashPrepay: false,
    bankCode: map['payment.bank_code'] || 'MB',
    bankName: map['payment.bank_name'] || 'MB Bank (Ngân hàng Quân đội)',
    accountNumber: map['payment.account_number'] || '0337203332',
    accountHolder: map['payment.account_holder'] || 'CONG TY TNHH THU Y ANIMORA',
    transferSyntax: map['payment.transfer_syntax'] || 'ANIMORA {CODE}',
    payosEnvironment: map['payment.payos_environment'] === 'live' ? 'live' : 'sandbox',
    payosClientIdMasked: maskClientId(env.PAYOS_CLIENT_ID),
    payosWebhookUrl: '/api/v1/payments/payos/webhook',
    payosConnectionStatus: payosConfigured ? 'connected' : 'unchecked',
  };

  return {
    settings: map,
    map,
    policies,
    clinic,
    payment,
    items,
  };
};

export const getPublicHolidays = async (query = {}) => {
  const rows = await publicSettingsRepository.findActiveHolidays({
    from: query.from || null,
    to: query.to || null,
  });

  return rows.map((row) => ({
    holiday_id: Number(row.holiday_id),
    holiday_date: row.holiday_date,
    holiday_name: row.holiday_name,
    note: row.note || null,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  }));
};

export default {
  getPublicSettings,
  getPublicHolidays,
};
