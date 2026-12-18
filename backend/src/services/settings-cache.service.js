import { AppDataSource } from '../config/data-source.js';

export const DEFAULT_SYSTEM_SETTINGS = Object.freeze({
  'clinic.work_start_time': '08:00',
  'clinic.work_end_time': '17:00',
  'clinic.lunch_start_time': '12:00',
  'clinic.lunch_end_time': '13:00',
  'booking.online_min_lead_hours': '3',
  'booking.prepaid_hold_minutes': '10',
  'booking.preferred_staff_surcharge_pct': '10',
  'booking.late_cancel_threshold_hours': '3',
  'booking.late_cancel_fee_pct': '30',
  'booking.checkin_grace_minutes': '15',
  'booking.counter_delay_minutes': '30',
  'booking.counter_delay_max_count': '1',
  'violation.lock_threshold_count': '2',
  'violation.window_days': '90',
  'violation.unlock_prepaid_completed_count': '2',
  'leave.monthly_quota_days': '4',
  'leave.planned_min_lead_days': '2',
  'leave.emergency_compensation_pct': '15',
  'leave.emergency_customer_timeout_hours': '24',
  'inventory.reorder_default_period_days': '14',
  'inventory.reorder_default_reserve_days': '7',
  'inventory.default_min_stock_rx': '5',
  'inventory.default_min_stock_retail': '3',
});

const CACHE_TTL_MS = 30 * 1000;
let cachedRawMap = null;
let cachedParsed = null;
let cacheExpiresAt = 0;

export function parseTimeToMinutes(hhmm, fallbackMin) {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return fallbackMin;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMin;
  }
  return h * 60 + m;
}

export function getVnTodayDateString(now = new Date()) {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = vnTime.getUTCFullYear();
  const m = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vnTime.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getVnDayDiffFromToday(targetDateStr, now = new Date()) {
  const todayStr = getVnTodayDateString(now);
  const cleanTarget = String(targetDateStr || '').trim().slice(0, 10);
  const todayUtc = Date.parse(`${todayStr}T00:00:00Z`);
  const targetUtc = Date.parse(`${cleanTarget}T00:00:00Z`);
  if (!Number.isFinite(todayUtc) || !Number.isFinite(targetUtc)) return NaN;
  return Math.round((targetUtc - todayUtc) / (24 * 60 * 60 * 1000));
}

const toNumber = (raw, fallback, min = 0) => {
  const n = Number(raw);
  return Number.isFinite(n) && n >= min ? n : fallback;
};

const toPositiveInt = (raw, fallback) => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : fallback;
};

const buildParsedSettings = (rawMap) => {
  const getStr = (k) => String(rawMap.get(k) ?? DEFAULT_SYSTEM_SETTINGS[k] ?? '').trim();

  const clinicWorkStartTime = getStr('clinic.work_start_time') || '08:00';
  const clinicWorkEndTime = getStr('clinic.work_end_time') || '17:00';
  const clinicLunchStartTime = getStr('clinic.lunch_start_time') || '12:00';
  const clinicLunchEndTime = getStr('clinic.lunch_end_time') || '13:00';

  return {
    clinicWorkStartTime,
    clinicWorkEndTime,
    clinicLunchStartTime,
    clinicLunchEndTime,
    clinicWorkStartMin: parseTimeToMinutes(clinicWorkStartTime, 8 * 60),
    clinicWorkEndMin: parseTimeToMinutes(clinicWorkEndTime, 17 * 60),
    clinicLunchStartMin: parseTimeToMinutes(clinicLunchStartTime, 12 * 60),
    clinicLunchEndMin: parseTimeToMinutes(clinicLunchEndTime, 13 * 60),

    onlineMinLeadHours: toNumber(getStr('booking.online_min_lead_hours'), 3, 0),
    prepaidHoldMinutes: toPositiveInt(getStr('booking.prepaid_hold_minutes'), 10),
    preferredStaffSurchargePct: toNumber(getStr('booking.preferred_staff_surcharge_pct'), 10, 0),
    lateCancelThresholdHours: toNumber(getStr('booking.late_cancel_threshold_hours'), 3, 0),
    lateCancelFeePct: toNumber(getStr('booking.late_cancel_fee_pct'), 30, 0),
    checkinGraceMinutes: toPositiveInt(getStr('booking.checkin_grace_minutes'), 15),
    counterDelayMinutes: toPositiveInt(getStr('booking.counter_delay_minutes'), 30),
    counterDelayMaxCount: toPositiveInt(getStr('booking.counter_delay_max_count'), 1),

    violationLockThresholdCount: toPositiveInt(getStr('violation.lock_threshold_count'), 2),
    violationWindowDays: toPositiveInt(getStr('violation.window_days'), 90),
    violationUnlockPrepaidCompletedCount: toPositiveInt(
      getStr('violation.unlock_prepaid_completed_count'),
      2
    ),

    leaveMonthlyQuotaDays: toPositiveInt(getStr('leave.monthly_quota_days'), 4),
    leavePlannedMinLeadDays: toPositiveInt(getStr('leave.planned_min_lead_days'), 2),
    leaveEmergencyCompensationPct: toNumber(getStr('leave.emergency_compensation_pct'), 15, 0),
    leaveEmergencyCustomerTimeoutHours: toPositiveInt(
      getStr('leave.emergency_customer_timeout_hours'),
      24
    ),

    reorderDefaultPeriodDays: toPositiveInt(getStr('inventory.reorder_default_period_days'), 14),
    reorderDefaultReserveDays: toPositiveInt(getStr('inventory.reorder_default_reserve_days'), 7),
    defaultMinStockRx: toPositiveInt(getStr('inventory.default_min_stock_rx'), 5),
    defaultMinStockRetail: toPositiveInt(getStr('inventory.default_min_stock_retail'), 3),

    raw: Object.fromEntries(rawMap.entries()),
  };
};

class SettingsCacheService {
  invalidateSettingsCache() {
    cachedRawMap = null;
    cachedParsed = null;
    cacheExpiresAt = 0;
  }

  async getSystemSettings({ forceRefresh = false, manager = null } = {}) {
    const now = Date.now();
    if (!forceRefresh && !manager && cachedParsed && now < cacheExpiresAt) {
      return cachedParsed;
    }

    const rawMap = new Map(Object.entries(DEFAULT_SYSTEM_SETTINGS));
    const runner = manager || (AppDataSource?.isInitialized ? AppDataSource : null);

    if (runner) {
      try {
        const rows = await runner.query(
          `SELECT setting_key, setting_value FROM dbo.system_settings`
        );
        for (const row of rows || []) {
          if (row?.setting_key != null && row?.setting_value != null) {
            rawMap.set(String(row.setting_key).trim(), String(row.setting_value).trim());
          }
        }
      } catch {
        // Fallback an toàn về DEFAULT_SYSTEM_SETTINGS khi DB tạm gián đoạn hoặc mock unit test
      }
    }

    const parsed = buildParsedSettings(rawMap);
    if (!manager) {
      cachedRawMap = rawMap;
      cachedParsed = parsed;
      cacheExpiresAt = now + CACHE_TTL_MS;
    }
    return parsed;
  }

  async getSettingString(key, fallback = '', options = {}) {
    const settings = await this.getSystemSettings(options);
    const val = settings.raw[key];
    return val !== undefined && val !== '' ? String(val) : fallback;
  }

  async getSettingNumber(key, fallback = 0, options = {}) {
    const settings = await this.getSystemSettings(options);
    const n = Number(settings.raw[key]);
    return Number.isFinite(n) ? n : fallback;
  }
}

const settingsCacheService = new SettingsCacheService();

export const invalidateSettingsCache = () => settingsCacheService.invalidateSettingsCache();
export const getSystemSettings = (opts) => settingsCacheService.getSystemSettings(opts);
export default settingsCacheService;

