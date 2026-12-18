import { api } from './apiClient';
import {
  DEFAULT_CLINIC_CONTACT_SETTINGS,
  DEFAULT_PAYMENT_GATEWAY_SETTINGS,
  DEFAULT_POLICY_SETTINGS,
  POLICY_PARAMETER_SPECS,
  setLiveSystemSettingsCache,
  type ClinicContactSettings,
  type PaymentGatewaySettings,
  type SystemPolicySettings,
  type SystemSettingsSnapshot,
} from '@/policies/systemSettingsPolicy';

export interface ClinicHolidayItem {
  holiday_id: number;
  holiday_date: string;
  holiday_name: string;
  note?: string | null;
}

interface RawPublicSettingsPayload {
  settings?: Record<string, string | number | boolean>;
  map?: Record<string, string | number | boolean>;
  policies?: Partial<SystemPolicySettings>;
  clinic?: Partial<ClinicContactSettings>;
  payment?: {
    payosConfigured?: boolean;
    counterCashEnabled?: boolean;
    payosQrEnabled?: boolean;
    bankTransferEnabled?: boolean;
    counterCashCodEnabled?: boolean;
    bankName?: string;
    bankCode?: string;
    accountNumber?: string;
    accountHolder?: string;
    transferSyntax?: string;
    payosEnvironment?: 'sandbox' | 'live';
    payosClientIdMasked?: string;
    payosWebhookUrl?: string;
    payosConnectionStatus?: 'connected' | 'degraded' | 'unchecked';
  };
  items?: Array<{
    setting_key?: string;
    setting_value?: string;
    updated_at?: string;
  }>;
  updatedAt?: string;
  updatedBy?: string;
}

function buildKeyMapFromPayload(
  raw: RawPublicSettingsPayload
): Record<string, string> {
  const keyMap: Record<string, string> = {};

  if (Array.isArray(raw.items)) {
    for (const item of raw.items) {
      if (item.setting_key && item.setting_value !== undefined) {
        keyMap[item.setting_key] = String(item.setting_value);
      }
    }
  }

  for (const source of [raw.settings, raw.map]) {
    if (source && typeof source === 'object') {
      for (const [k, v] of Object.entries(source)) {
        if (v !== undefined && v !== null) {
          keyMap[k] = String(v);
        }
      }
    }
  }

  return keyMap;
}

export function mapPublicSettingsPayloadToSnapshot(
  raw: RawPublicSettingsPayload
): SystemSettingsSnapshot {
  const keyMap = buildKeyMapFromPayload(raw);

  const policies: SystemPolicySettings = {
    ...DEFAULT_POLICY_SETTINGS,
    ...(raw.policies ?? {}),
  };

  // Map đủ 23 SQL policy keys from dbo.system_settings when present
  for (const spec of POLICY_PARAMETER_SPECS) {
    const sqlVal = keyMap[spec.sqlKey];
    if (sqlVal === undefined) continue;
    if (spec.inputType === 'time') {
      (policies as unknown as Record<string, string | number>)[spec.field] =
        sqlVal.trim();
    } else {
      const num = Number(sqlVal);
      if (Number.isFinite(num)) {
        (policies as unknown as Record<string, string | number>)[spec.field] =
          num;
      }
    }
  }

  const rawClinic = raw.clinic as
    | (Partial<ClinicContactSettings> & { name?: string; email?: string; address?: string })
    | undefined;
  const clinic: ClinicContactSettings = {
    clinicName:
      keyMap['clinic.name'] ||
      rawClinic?.clinicName ||
      rawClinic?.name ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.clinicName,
    contactPersonName:
      keyMap['clinic.contact_person'] ||
      rawClinic?.contactPersonName ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.contactPersonName,
    hotline:
      keyMap['clinic.hotline'] ||
      rawClinic?.hotline ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.hotline,
    supportEmail:
      keyMap['clinic.support_email'] ||
      keyMap['clinic.email'] ||
      rawClinic?.supportEmail ||
      rawClinic?.email ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.supportEmail,
    clinicAddress:
      keyMap['clinic.address'] ||
      rawClinic?.clinicAddress ||
      rawClinic?.address ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.clinicAddress,
  };

  const pay = raw.payment;
  const parseBool = (rawStr: string | undefined, fallback: boolean): boolean => {
    if (rawStr === undefined) return fallback;
    const s = rawStr.trim().toLowerCase();
    if (s === 'true' || s === '1') return true;
    if (s === 'false' || s === '0') return false;
    return fallback;
  };
  const payosConfigured = Boolean(
    pay?.payosConfigured ?? pay?.payosQrEnabled ?? true
  );
  const payosQrEnabled = parseBool(
    keyMap['payment.payos_qr_enabled'],
    pay?.payosQrEnabled ?? payosConfigured
  );
  const bankTransferEnabled = parseBool(
    keyMap['payment.bank_transfer_enabled'],
    pay?.bankTransferEnabled ?? DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankTransferEnabled
  );
  const counterCashCodEnabled = parseBool(
    keyMap['payment.counter_cash_cod_enabled'],
    pay?.counterCashCodEnabled ??
      pay?.counterCashEnabled ??
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.counterCashCodEnabled
  );
  const payosEnvRaw = keyMap['payment.payos_environment'] || pay?.payosEnvironment;
  const payment: PaymentGatewaySettings = {
    ...DEFAULT_PAYMENT_GATEWAY_SETTINGS,
    payosQrEnabled: payosQrEnabled || !bankTransferEnabled,
    bankTransferEnabled,
    counterCashCodEnabled,
    allowOnlineCashPrepay: false,
    bankName:
      keyMap['payment.bank_name'] ||
      pay?.bankName ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankName,
    bankCode:
      keyMap['payment.bank_code'] ||
      pay?.bankCode ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankCode,
    accountNumber:
      keyMap['payment.account_number'] ||
      pay?.accountNumber ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.accountNumber,
    accountHolder:
      keyMap['payment.account_holder'] ||
      pay?.accountHolder ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.accountHolder,
    transferSyntax:
      keyMap['payment.transfer_syntax'] ||
      pay?.transferSyntax ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.transferSyntax,
    payosEnvironment: payosEnvRaw === 'live' ? 'live' : 'sandbox',
    payosClientIdMasked:
      pay?.payosClientIdMasked ||
      (payosConfigured ? 'PAYOS-CONFIGURED' : 'NOT-CONFIGURED'),
    payosWebhookUrl:
      pay?.payosWebhookUrl || DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosWebhookUrl,
    payosConnectionStatus: payosConfigured ? 'connected' : 'unchecked',
  };

  const latestItemUpdated = Array.isArray(raw.items)
    ? raw.items
        .map((i) => i.updated_at)
        .filter((d): d is string => Boolean(d))
        .sort()
        .pop()
    : undefined;

  return {
    version: 1,
    policies,
    clinic,
    payment,
    updatedAt:
      raw.updatedAt || latestItemUpdated || new Date().toISOString(),
    updatedBy: raw.updatedBy || 'Animora System',
  };
}

export async function fetchPublicSettings(): Promise<SystemSettingsSnapshot> {
  const payload = await api<RawPublicSettingsPayload>('/settings/public', {
    method: 'GET',
  });
  const snapshot = mapPublicSettingsPayloadToSnapshot(payload ?? {});
  setLiveSystemSettingsCache(snapshot);
  return snapshot;
}

export async function fetchPublicHolidays(): Promise<ClinicHolidayItem[]> {
  const rows = await api<ClinicHolidayItem[]>('/holidays', {
    method: 'GET',
  });
  return Array.isArray(rows) ? rows : [];
}
