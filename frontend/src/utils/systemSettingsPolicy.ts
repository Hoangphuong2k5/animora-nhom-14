import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import { CONTACT_INFO } from "@/constants/contact.constant";
import type { Booking } from "@/types";

export const SYSTEM_SETTINGS_STORAGE_KEY = "animora_system_settings_v1";
export const SYSTEM_SETTINGS_AUDIT_KEY = "animora_system_settings_audit_v1";
export const SYSTEM_SETTINGS_SYNC_EVENT = "animora_system_settings_sync";

export type SystemSettingsPortalRole =
  | "admin"
  | "manager"
  | "receptionist"
  | "vet"
  | "care_staff"
  | "user"
  | "supplier";

export type PolicyGroupId = "clinic" | "booking" | "violation" | "leave";

export type SettingsAuditGroup =
  | "service_price"
  | "operational_policy"
  | "payment_payos"
  | "clinic_contact";

/**
 * 19 tham số nghiệp vụ chuẩn ánh xạ 1:1 bảng `dbo.system_settings` (Animora Backend/DB).
 */
export interface SystemPolicySettings {
  // 1. Giờ làm việc & Nghỉ trưa (4 keys — Chủ Nhật khóa nghỉ cố định)
  clinicWorkStartTime: string; // clinic.work_start_time (08:00)
  clinicWorkEndTime: string; // clinic.work_end_time (17:00)
  clinicLunchStartTime: string; // clinic.lunch_start_time (12:00)
  clinicLunchEndTime: string; // clinic.lunch_end_time (13:00)

  // 2. Đặt lịch, Hủy & Ân hạn (8 keys)
  onlineMinLeadHours: number; // booking.online_min_lead_hours (3)
  prepaidHoldMinutes: number; // booking.prepaid_hold_minutes (10)
  preferredStaffSurchargePct: number; // booking.preferred_staff_surcharge_pct (10)
  lateCancelThresholdHours: number; // booking.late_cancel_threshold_hours (3)
  lateCancelFeePct: number; // booking.late_cancel_fee_pct (30)
  checkinGraceMinutes: number; // booking.checkin_grace_minutes (15)
  counterDelayMinutes: number; // booking.counter_delay_minutes (30)
  counterDelayMaxCount: number; // booking.counter_delay_max_count (1)

  // 3. Vi phạm & Khóa quyền Trả sau (3 keys)
  violationLockThresholdCount: number; // violation.lock_threshold_count (2)
  violationWindowDays: number; // violation.window_days (90)
  violationUnlockPrepaidCount: number; // violation.unlock_prepaid_completed_count (2)

  // 4. Nghỉ phép & Bồi thường Nghỉ đột xuất (4 keys)
  leaveMonthlyQuotaDays: number; // leave.monthly_quota_days (4)
  leavePlannedMinLeadDays: number; // leave.planned_min_lead_days (2)
  leaveEmergencyCompensationPct: number; // leave.emergency_compensation_pct (15)
  leaveEmergencyCustomerTimeoutHours: number; // leave.emergency_customer_timeout_hours (24)
}

export interface ClinicContactSettings {
  clinicName: string;
  contactPersonName: string;
  hotline: string;
  supportEmail: string;
  clinicAddress: string;
}

export interface PaymentGatewaySettings {
  payosQrEnabled: boolean;
  bankTransferEnabled: boolean;
  counterCashCodEnabled: boolean;
  /** Khóa cứng theo quy tắc nghiệp vụ: không bao giờ cho phép "tiền mặt nộp trước Online". */
  allowOnlineCashPrepay: false;
  bankName: string;
  bankCode: string;
  accountNumber: string;
  accountHolder: string;
  transferSyntax: string;
  payosEnvironment: "sandbox" | "live";
  /** Chỉ hiển thị dạng đã che mask, tuyệt đối không lưu API Key / Checksum plaintext ở trình duyệt. */
  payosClientIdMasked: string;
  payosWebhookUrl: string;
  payosConnectionStatus: "connected" | "degraded" | "unchecked";
  payosLastCheckedAt: string;
  payosLastLatencyMs: number;
}

export interface SystemSettingsSnapshot {
  version: number;
  policies: SystemPolicySettings;
  clinic: ClinicContactSettings;
  payment: PaymentGatewaySettings;
  updatedAt: string;
  updatedBy: string;
}

export interface SystemSettingsAuditEntry {
  id: string;
  group: SettingsAuditGroup;
  actionLabel: string;
  actorName: string;
  targetKey: string;
  beforeState: string;
  afterState: string;
  reason: string;
  createdAt: string;
}

export interface PolicyParameterSpec {
  field: keyof SystemPolicySettings;
  sqlKey: string;
  group: PolicyGroupId;
  label: string;
  unit: string;
  inputType: "time" | "number";
  min?: number;
  max?: number;
  step?: number;
  defaultValue: string | number;
  description: string;
}

export const DEFAULT_POLICY_SETTINGS: SystemPolicySettings = {
  clinicWorkStartTime: "08:00",
  clinicWorkEndTime: "17:00",
  clinicLunchStartTime: "12:00",
  clinicLunchEndTime: "13:00",
  onlineMinLeadHours: 3,
  prepaidHoldMinutes: 10,
  preferredStaffSurchargePct: 10,
  lateCancelThresholdHours: 3,
  lateCancelFeePct: 30,
  checkinGraceMinutes: 15,
  counterDelayMinutes: 30,
  counterDelayMaxCount: 1,
  violationLockThresholdCount: 2,
  violationWindowDays: 90,
  violationUnlockPrepaidCount: 2,
  leaveMonthlyQuotaDays: 4,
  leavePlannedMinLeadDays: 2,
  leaveEmergencyCompensationPct: 15,
  leaveEmergencyCustomerTimeoutHours: 24,
};

export const DEFAULT_CLINIC_CONTACT_SETTINGS: ClinicContactSettings = {
  clinicName: "Trung tâm Thú y & Spa Đa loài Animora",
  contactPersonName: CONTACT_INFO.personName,
  hotline: CONTACT_INFO.phoneDisplay,
  supportEmail: CONTACT_INFO.email,
  clinicAddress: "128 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh",
};

export const DEFAULT_PAYMENT_GATEWAY_SETTINGS: PaymentGatewaySettings = {
  payosQrEnabled: true,
  bankTransferEnabled: true,
  counterCashCodEnabled: true,
  allowOnlineCashPrepay: false,
  bankName: "MB Bank (Ngân hàng Quân đội)",
  bankCode: "MB",
  accountNumber: "0337203332",
  accountHolder: "CONG TY TNHH THU Y ANIMORA",
  transferSyntax: "ANIMORA {CODE}",
  payosEnvironment: "sandbox",
  payosClientIdMasked: "PAYOS-••••-392A",
  payosWebhookUrl: "/api/v1/payments/payos/webhook",
  payosConnectionStatus: "connected",
  payosLastCheckedAt: "2026-11-27T08:00:00+07:00",
  payosLastLatencyMs: 118,
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsSnapshot = {
  version: 1,
  policies: { ...DEFAULT_POLICY_SETTINGS },
  clinic: { ...DEFAULT_CLINIC_CONTACT_SETTINGS },
  payment: { ...DEFAULT_PAYMENT_GATEWAY_SETTINGS },
  updatedAt: "2026-11-27T08:00:00+07:00",
  updatedBy: "Hệ thống",
};

export const POLICY_GROUP_META: ReadonlyArray<{
  id: PolicyGroupId;
  title: string;
  subtitle: string;
}> = [
  {
    id: "clinic",
    title: "Giờ Làm Việc & Nghỉ Trưa",
    subtitle: "Lịch cố định Thứ 2 – Thứ 7 · Chủ Nhật nghỉ cố định · Không tăng ca, không 24/7",
  },
  {
    id: "booking",
    title: "Đặt Lịch, Hủy Lịch & Ân Hạn Quầy",
    subtitle: "Áp dụng chung cho Đặt lịch Online, Hủy/Đổi lịch và Điều phối tại quầy Lễ tân",
  },
  {
    id: "violation",
    title: "Vi Phạm & Khóa Quyền Trả Sau",
    subtitle: "Tự động khóa Trả sau khi đạt ngưỡng vi phạm và tự mở khóa sau đủ ca trả trước paid",
  },
  {
    id: "leave",
    title: "Nghỉ Phép & Bồi Thường Nghỉ Đột Xuất",
    subtitle: "Quỹ nghỉ phép tháng nguyên ngày cho BS · NVCS · LT và chính sách đền bù PA1 / PA2",
  },
];

export const POLICY_PARAMETER_SPECS: readonly PolicyParameterSpec[] = [
  {
    field: "clinicWorkStartTime",
    sqlKey: "clinic.work_start_time",
    group: "clinic",
    label: "Giờ mở cửa (T2–T7)",
    unit: "HH:mm",
    inputType: "time",
    defaultValue: "08:00",
    description: "Mốc bắt đầu nhận lịch khám và chăm sóc mỗi ngày (06:00 – 11:00).",
  },
  {
    field: "clinicWorkEndTime",
    sqlKey: "clinic.work_end_time",
    group: "clinic",
    label: "Giờ đóng cửa (T2–T7)",
    unit: "HH:mm",
    inputType: "time",
    defaultValue: "17:00",
    description: "Mốc kết thúc phục vụ cố định, không vượt quá 21:00 (Chủ Nhật nghỉ cố định).",
  },
  {
    field: "clinicLunchStartTime",
    sqlKey: "clinic.lunch_start_time",
    group: "clinic",
    label: "Bắt đầu nghỉ trưa",
    unit: "HH:mm",
    inputType: "time",
    defaultValue: "12:00",
    description: "Khóa slot cố định, không xếp lịch hẹn hoặc dời trễ tràn vào giờ nghỉ trưa.",
  },
  {
    field: "clinicLunchEndTime",
    sqlKey: "clinic.lunch_end_time",
    group: "clinic",
    label: "Kết thúc nghỉ trưa",
    unit: "HH:mm",
    inputType: "time",
    defaultValue: "13:00",
    description: "Mốc mở lại khung ca buổi chiều, phải lớn hơn giờ bắt đầu nghỉ trưa.",
  },
  {
    field: "onlineMinLeadHours",
    sqlKey: "booking.online_min_lead_hours",
    group: "booking",
    label: "Đặt trước Online tối thiểu",
    unit: "giờ",
    inputType: "number",
    min: 1,
    max: 48,
    step: 1,
    defaultValue: 3,
    description: "Kênh Online yêu cầu đặt trước tối thiểu số giờ này (Quầy Lễ tân không bị giới hạn).",
  },
  {
    field: "prepaidHoldMinutes",
    sqlKey: "booking.prepaid_hold_minutes",
    group: "booking",
    label: "Giữ chỗ thanh toán Online",
    unit: "phút",
    inputType: "number",
    min: 5,
    max: 60,
    step: 1,
    defaultValue: 10,
    description: "Hết thời gian giữ chỗ chưa thanh toán, hệ thống tự nhả slot (0 violation).",
  },
  {
    field: "preferredStaffSurchargePct",
    sqlKey: "booking.preferred_staff_surcharge_pct",
    group: "booking",
    label: "Phụ phí chọn đích danh",
    unit: "%",
    inputType: "number",
    min: 0,
    max: 50,
    step: 1,
    defaultValue: 10,
    description: "Áp dụng trên từng dòng dịch vụ khi khách chọn đích danh BS hoặc NVCS.",
  },
  {
    field: "lateCancelThresholdHours",
    sqlKey: "booking.late_cancel_threshold_hours",
    group: "booking",
    label: "Mốc phạt hủy lịch sát giờ",
    unit: "giờ",
    inputType: "number",
    min: 1,
    max: 48,
    step: 1,
    defaultValue: 3,
    description: "Hủy lịch khi còn ít hơn số giờ này áp dụng phí hủy trả trước hoặc +1 violation trả sau.",
  },
  {
    field: "lateCancelFeePct",
    sqlKey: "booking.late_cancel_fee_pct",
    group: "booking",
    label: "Phí giữ chỗ hủy muộn (Trả trước)",
    unit: "%",
    inputType: "number",
    min: 0,
    max: 100,
    step: 5,
    defaultValue: 30,
    description: "Tỷ lệ giữ lại khi khách hủy đơn đã thanh toán trước dưới mốc giờ; phần còn lại hoàn khách.",
  },
  {
    field: "checkinGraceMinutes",
    sqlKey: "booking.checkin_grace_minutes",
    group: "booking",
    label: "Ân hạn Check-in sau giờ hẹn",
    unit: "phút",
    inputType: "number",
    min: 5,
    max: 60,
    step: 5,
    defaultValue: 15,
    description: "Quá thời gian ân hạn chưa Check-in & chưa Dời trễ, đơn tự chuyển sang Không đến.",
  },
  {
    field: "counterDelayMinutes",
    sqlKey: "booking.counter_delay_minutes",
    group: "booking",
    label: "Thời lượng Dời trễ tại quầy",
    unit: "phút",
    inputType: "number",
    min: 15,
    max: 60,
    step: 5,
    defaultValue: 30,
    description: "Khoảng thời gian Lễ tân được dời cho khách trong thời gian ân hạn (cấm tràn nghỉ trưa/đóng cửa).",
  },
  {
    field: "counterDelayMaxCount",
    sqlKey: "booking.counter_delay_max_count",
    group: "booking",
    label: "Số lần Dời trễ tối đa / đơn",
    unit: "lần",
    inputType: "number",
    min: 1,
    max: 3,
    step: 1,
    defaultValue: 1,
    description: "Giới hạn số lần Lễ tân dời giờ trễ trên cùng một mã lịch hẹn.",
  },
  {
    field: "violationLockThresholdCount",
    sqlKey: "violation.lock_threshold_count",
    group: "violation",
    label: "Ngưỡng vi phạm khóa Trả sau",
    unit: "lần",
    inputType: "number",
    min: 1,
    max: 10,
    step: 1,
    defaultValue: 2,
    description: "Tổng số lần hủy muộn đơn trả sau & Không đến trong cửa sổ đếm sẽ tự khóa quyền Trả sau.",
  },
  {
    field: "violationWindowDays",
    sqlKey: "violation.window_days",
    group: "violation",
    label: "Cửa sổ trượt đếm vi phạm",
    unit: "ngày",
    inputType: "number",
    min: 7,
    max: 365,
    step: 1,
    defaultValue: 90,
    description: "Chỉ tính các vi phạm phát sinh sau MAX(hiện tại − số ngày này, mốc reset gần nhất).",
  },
  {
    field: "violationUnlockPrepaidCount",
    sqlKey: "violation.unlock_prepaid_completed_count",
    group: "violation",
    label: "Số ca Trả trước để mở khóa",
    unit: "ca",
    inputType: "number",
    min: 1,
    max: 10,
    step: 1,
    defaultValue: 2,
    description: "Số ca trả trước thực tế (paid) hoàn thành sau mốc bị khóa để mở khóa & reset đếm về 0.",
  },
  {
    field: "leaveMonthlyQuotaDays",
    sqlKey: "leave.monthly_quota_days",
    group: "leave",
    label: "Quỹ nghỉ phép nguyên ngày / tháng",
    unit: "ngày",
    inputType: "number",
    min: 1,
    max: 12,
    step: 1,
    defaultValue: 4,
    description: "Quỹ tháng dùng chung cho BS, NVCS & LT; vượt hạn mức khi nghỉ đột xuất tự gắn cờ không lương.",
  },
  {
    field: "leavePlannedMinLeadDays",
    sqlKey: "leave.planned_min_lead_days",
    group: "leave",
    label: "Báo trước nghỉ thường tối thiểu",
    unit: "ngày",
    inputType: "number",
    min: 1,
    max: 14,
    step: 1,
    defaultValue: 2,
    description: "Áp dụng cho BS & NVCS khi gửi đơn nghỉ phép thường trên hệ thống.",
  },
  {
    field: "leaveEmergencyCompensationPct",
    sqlKey: "leave.emergency_compensation_pct",
    group: "leave",
    label: "Mức giảm / Voucher bồi thường đột xuất",
    unit: "%",
    inputType: "number",
    min: 0,
    max: 50,
    step: 1,
    defaultValue: 15,
    description: "Áp dụng cho PA1 (giảm trực tiếp + hoàn phụ phí đích danh) và PA2 (Voucher đền bù khóa SĐT).",
  },
  {
    field: "leaveEmergencyCustomerTimeoutHours",
    sqlKey: "leave.emergency_customer_timeout_hours",
    group: "leave",
    label: "Hạn chờ khách phản hồi PA1/PA2",
    unit: "giờ",
    inputType: "number",
    min: 4,
    max: 72,
    step: 1,
    defaultValue: 24,
    description: "Quá thời hạn này không liên hệ được khách, Quản lý áp phương án mặc định an toàn.",
  },
] as const;

export const SEED_SYSTEM_SETTINGS_AUDIT_LOGS: SystemSettingsAuditEntry[] = [
  {
    id: "aud-set-seed-1",
    group: "operational_policy",
    actionLabel: "Khởi tạo 19 tham số chính sách chuẩn phòng khám",
    actorName: "Quản trị viên (Admin)",
    targetKey: "dbo.system_settings",
    beforeState: "Khởi tạo mặc định",
    afterState: "T2–T7 08:00–17:00 · Hủy <3h giữ 30% · Khóa trả sau 2/90N · Quỹ nghỉ 4N",
    reason: "Đồng bộ cấu hình chuẩn phòng khám toàn hệ thống",
    createdAt: "2026-11-22T08:00:00+07:00",
  },
  {
    id: "aud-set-seed-2",
    group: "payment_payos",
    actionLabel: "Kích hoạt cổng PayOS QR & Tài khoản nhận chuyển khoản",
    actorName: "Quản trị viên (Admin)",
    targetKey: "payment.payos_gateway",
    beforeState: "Chưa đồng bộ PayOS",
    afterState: "PayOS QR (Sandbox) · Chuyển khoản MB Bank · Tiền mặt/COD (khóa tiền mặt trả trước Online)",
    reason: "Chuẩn hóa 3 phương thức thanh toán và cấu hình nhận chuyển khoản thống nhất",
    createdAt: "2026-11-24T09:15:00+07:00",
  },
];

export function canManageSystemSettings(role: SystemSettingsPortalRole): {
  allowed: boolean;
  reason?: string;
} {
  if (role === "admin") {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason:
      "Phân quyền hệ thống: Chỉ Quản trị viên (Admin) tại /admin/settings mới có quyền chỉnh sửa cấu hình, bảng giá và chính sách vận hành.",
  };
}

export function parseHhMmToMinutes(timeStr: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(timeStr.trim())) return null;
  const [h, m] = timeStr.trim().split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function formatVietnamHotlineDisplay(raw: string): string {
  const norm = normalizeVietnamPhone(raw);
  if (norm.length === 10) {
    return `${norm.slice(0, 4)} ${norm.slice(4, 7)} ${norm.slice(7)}`;
  }
  return raw.trim();
}

export function buildPhoneTelHref(raw: string): string {
  const norm = normalizeVietnamPhone(raw);
  if (norm.length === 10 && norm.startsWith("0")) {
    return `tel:+84${norm.slice(1)}`;
  }
  const digits = raw.replace(/\D/g, "");
  return digits ? `tel:${digits}` : CONTACT_INFO.phoneHref;
}

export function formatDerivedOpeningHoursVi(policies: SystemPolicySettings): string {
  return `${policies.clinicWorkStartTime} – ${policies.clinicWorkEndTime} (Thứ 2 – Thứ 7 · Nghỉ trưa ${policies.clinicLunchStartTime} – ${policies.clinicLunchEndTime} · Nghỉ Chủ Nhật)`;
}

export function formatDerivedOpeningHoursShortVi(policies: SystemPolicySettings): string {
  return `${policies.clinicWorkStartTime} – ${policies.clinicWorkEndTime} (T2 – T7 · Nghỉ CN)`;
}

export function formatDerivedOpeningHoursEn(policies: SystemPolicySettings): string {
  return `${policies.clinicWorkStartTime} – ${policies.clinicWorkEndTime} (Mon – Sat · Lunch ${policies.clinicLunchStartTime} – ${policies.clinicLunchEndTime} · Sun Closed)`;
}

export function formatDerivedOpeningHoursShortEn(policies: SystemPolicySettings): string {
  return `${policies.clinicWorkStartTime} – ${policies.clinicWorkEndTime} (Mon – Sat · Sun Closed)`;
}

export function formatTransferContentPreview(
  syntax: string,
  sampleCode: string = "DL-2026-0102"
): string {
  const clean = (syntax || "ANIMORA {CODE}").trim() || "ANIMORA {CODE}";
  if (clean.includes("{CODE}")) {
    return clean.replaceAll("{CODE}", sampleCode);
  }
  return `${clean} ${sampleCode}`;
}

export function countCustomizedPolicyKeys(policies: SystemPolicySettings): number {
  let count = 0;
  for (const spec of POLICY_PARAMETER_SPECS) {
    if (policies[spec.field] !== DEFAULT_POLICY_SETTINGS[spec.field]) {
      count += 1;
    }
  }
  return count;
}

function sanitizeLoadedSettings(
  raw: Partial<SystemSettingsSnapshot> | null | undefined
): SystemSettingsSnapshot {
  const policies: SystemPolicySettings = {
    ...DEFAULT_POLICY_SETTINGS,
    ...(raw?.policies || {}),
  };
  const clinic: ClinicContactSettings = {
    ...DEFAULT_CLINIC_CONTACT_SETTINGS,
    ...(raw?.clinic || {}),
  };
  const rawPay = raw?.payment as Partial<PaymentGatewaySettings> | undefined;
  // Đảm bảo khóa cứng allowOnlineCashPrepay = false & không bao giờ chứa API secret key
  const payment: PaymentGatewaySettings = {
    payosQrEnabled: rawPay?.payosQrEnabled ?? DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosQrEnabled,
    bankTransferEnabled:
      rawPay?.bankTransferEnabled ?? DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankTransferEnabled,
    counterCashCodEnabled:
      rawPay?.counterCashCodEnabled ?? DEFAULT_PAYMENT_GATEWAY_SETTINGS.counterCashCodEnabled,
    allowOnlineCashPrepay: false,
    bankName: rawPay?.bankName || DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankName,
    bankCode: rawPay?.bankCode || DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankCode,
    accountNumber: rawPay?.accountNumber || DEFAULT_PAYMENT_GATEWAY_SETTINGS.accountNumber,
    accountHolder: rawPay?.accountHolder || DEFAULT_PAYMENT_GATEWAY_SETTINGS.accountHolder,
    transferSyntax: rawPay?.transferSyntax || DEFAULT_PAYMENT_GATEWAY_SETTINGS.transferSyntax,
    payosEnvironment:
      rawPay?.payosEnvironment === "live" ? "live" : "sandbox",
    payosClientIdMasked:
      rawPay?.payosClientIdMasked || DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosClientIdMasked,
    payosWebhookUrl:
      rawPay?.payosWebhookUrl || DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosWebhookUrl,
    payosConnectionStatus:
      rawPay?.payosConnectionStatus === "degraded" ||
      rawPay?.payosConnectionStatus === "unchecked"
        ? rawPay.payosConnectionStatus
        : "connected",
    payosLastCheckedAt:
      rawPay?.payosLastCheckedAt || DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosLastCheckedAt,
    payosLastLatencyMs:
      typeof rawPay?.payosLastLatencyMs === "number"
        ? rawPay.payosLastLatencyMs
        : DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosLastLatencyMs,
  };

  if (!payment.payosQrEnabled && !payment.bankTransferEnabled) {
    payment.payosQrEnabled = true;
  }

  return {
    version: 1,
    policies,
    clinic,
    payment,
    updatedAt: raw?.updatedAt || DEFAULT_SYSTEM_SETTINGS.updatedAt,
    updatedBy: raw?.updatedBy || DEFAULT_SYSTEM_SETTINGS.updatedBy,
  };
}

export function readLiveSystemSettings(): SystemSettingsSnapshot {
  if (typeof window === "undefined") {
    return sanitizeLoadedSettings(DEFAULT_SYSTEM_SETTINGS);
  }
  const saved = safeGetStorage<Partial<SystemSettingsSnapshot> | null>(
    SYSTEM_SETTINGS_STORAGE_KEY,
    null
  );
  if (!saved) {
    const seeded = sanitizeLoadedSettings(DEFAULT_SYSTEM_SETTINGS);
    safeSetStorage(SYSTEM_SETTINGS_STORAGE_KEY, seeded);
    return seeded;
  }
  return sanitizeLoadedSettings(saved);
}

export function saveLiveSystemSettings(
  next: SystemSettingsSnapshot
): SystemSettingsSnapshot {
  const sanitized = sanitizeLoadedSettings(next);
  if (typeof window !== "undefined") {
    safeSetStorage(SYSTEM_SETTINGS_STORAGE_KEY, sanitized);
    window.dispatchEvent(new Event(SYSTEM_SETTINGS_SYNC_EVENT));
  }
  return sanitized;
}

export function readSystemSettingsAuditLogs(): SystemSettingsAuditEntry[] {
  if (typeof window === "undefined") return [...SEED_SYSTEM_SETTINGS_AUDIT_LOGS];
  const saved = safeGetStorage<SystemSettingsAuditEntry[]>(
    SYSTEM_SETTINGS_AUDIT_KEY,
    []
  );
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  safeSetStorage(SYSTEM_SETTINGS_AUDIT_KEY, SEED_SYSTEM_SETTINGS_AUDIT_LOGS);
  return [...SEED_SYSTEM_SETTINGS_AUDIT_LOGS];
}

export function appendSystemSettingsAuditLog(
  entry: Omit<SystemSettingsAuditEntry, "id" | "createdAt"> & {
    createdAt?: string;
  }
): SystemSettingsAuditEntry {
  const full: SystemSettingsAuditEntry = {
    ...entry,
    id: `aud-set-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    createdAt: entry.createdAt ?? new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    const prev = readSystemSettingsAuditLogs();
    safeSetStorage(SYSTEM_SETTINGS_AUDIT_KEY, [full, ...prev].slice(0, 300));
    window.dispatchEvent(new Event(SYSTEM_SETTINGS_SYNC_EVENT));
  }
  return full;
}

export interface SettingsValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  firstErrorField?: string;
  firstErrorMessage?: string;
}

export function validatePolicySettings(
  policies: SystemPolicySettings
): SettingsValidationResult {
  const errors: Record<string, string> = {};

  const workStart = parseHhMmToMinutes(policies.clinicWorkStartTime);
  const workEnd = parseHhMmToMinutes(policies.clinicWorkEndTime);
  const lunchStart = parseHhMmToMinutes(policies.clinicLunchStartTime);
  const lunchEnd = parseHhMmToMinutes(policies.clinicLunchEndTime);

  if (workStart === null || workStart < 6 * 60 || workStart > 11 * 60) {
    errors.clinicWorkStartTime =
      "Giờ mở cửa hợp lệ từ 06:00 đến 11:00 (phòng khám không hoạt động 24/7).";
  }
  if (workEnd === null || workEnd < 14 * 60 || workEnd > 21 * 60) {
    errors.clinicWorkEndTime =
      "Giờ đóng cửa hợp lệ từ 14:00 đến 21:00 (không mở xuyên đêm 24/7).";
  }
  if (lunchStart === null) {
    errors.clinicLunchStartTime = "Giờ bắt đầu nghỉ trưa phải đúng định dạng HH:mm.";
  }
  if (lunchEnd === null) {
    errors.clinicLunchEndTime = "Giờ kết thúc nghỉ trưa phải đúng định dạng HH:mm.";
  }

  if (
    workStart !== null &&
    workEnd !== null &&
    lunchStart !== null &&
    lunchEnd !== null
  ) {
    if (workStart >= workEnd) {
      errors.clinicWorkEndTime = "Giờ đóng cửa phải lớn hơn giờ mở cửa.";
    }
    if (lunchStart <= workStart || lunchStart >= workEnd) {
      errors.clinicLunchStartTime =
        "Giờ bắt đầu nghỉ trưa phải nằm trong khung giờ mở cửa – đóng cửa.";
    }
    if (lunchEnd <= lunchStart || lunchEnd >= workEnd) {
      errors.clinicLunchEndTime =
        "Giờ kết thúc nghỉ trưa phải sau giờ bắt đầu nghỉ trưa và trước giờ đóng cửa.";
    }
    if (lunchEnd - lunchStart < 30 || lunchEnd - lunchStart > 180) {
      errors.clinicLunchEndTime =
        "Thời lượng nghỉ trưa hợp lệ từ 30 đến 180 phút.";
    }
  }

  for (const spec of POLICY_PARAMETER_SPECS) {
    if (spec.inputType !== "number") continue;
    const rawVal = Number(policies[spec.field]);
    if (!Number.isFinite(rawVal) || !Number.isInteger(rawVal)) {
      errors[spec.field] = `${spec.label} phải là số nguyên hợp lệ.`;
      continue;
    }
    if (typeof spec.min === "number" && rawVal < spec.min) {
      errors[spec.field] = `${spec.label} tối thiểu là ${spec.min} ${spec.unit}.`;
      continue;
    }
    if (typeof spec.max === "number" && rawVal > spec.max) {
      errors[spec.field] = `${spec.label} tối đa là ${spec.max} ${spec.unit}.`;
    }
  }

  const keys = Object.keys(errors);
  return {
    valid: keys.length === 0,
    errors,
    firstErrorField: keys[0],
    firstErrorMessage: keys[0] ? errors[keys[0]] : undefined,
  };
}

export interface ScheduleSettingConflict {
  bookingCode: string;
  date: string;
  timeSlot: string;
  petName: string;
  customerName: string;
  conflictReason: string;
}

/**
 * BR-SET-07 / EC-SET-06:
 * Quét các lịch hẹn tương lai còn hiệu lực (Giữ chỗ / Đã xác nhận / Đã đến / Đang làm)
 * xem có lịch nào rơi ra ngoài khung giờ làm việc mới hoặc trùng khung nghỉ trưa mới không.
 */
export function detectScheduleConflictWithSettings(
  nextPolicies: SystemPolicySettings,
  bookings: Booking[],
  todayIso: string = getTodayLocalIso()
): ScheduleSettingConflict[] {
  const workStart = parseHhMmToMinutes(nextPolicies.clinicWorkStartTime);
  const workEnd = parseHhMmToMinutes(nextPolicies.clinicWorkEndTime);
  const lunchStart = parseHhMmToMinutes(nextPolicies.clinicLunchStartTime);
  const lunchEnd = parseHhMmToMinutes(nextPolicies.clinicLunchEndTime);
  if (
    workStart === null ||
    workEnd === null ||
    lunchStart === null ||
    lunchEnd === null
  ) {
    return [];
  }

  const ACTIVE_STATUSES = new Set([
    "Giữ chỗ",
    "Mới",
    "Đã xác nhận",
    "Đã đến",
    "Đang làm",
    "Cần điều phối",
  ]);

  const conflicts: ScheduleSettingConflict[] = [];
  for (const b of bookings) {
    if (!ACTIVE_STATUSES.has(b.status || "")) continue;
    if (!b.date || b.date < todayIso) continue;

    const rawStart = (b.startTime || b.timeSlot || "").split(" - ")[0]?.trim();
    const startMin = parseHhMmToMinutes(rawStart || "");
    if (startMin === null) continue;

    const durationMin = Math.max(
      30,
      b.items?.reduce((sum, it) => sum + (it.durationMinutes || 45), 0) || 45
    );
    const endMin = startMin + durationMin;

    let conflictReason = "";
    if (startMin < workStart) {
      conflictReason = `Bắt đầu ${rawStart} sớm hơn giờ mở cửa mới (${nextPolicies.clinicWorkStartTime})`;
    } else if (endMin > workEnd) {
      conflictReason = `Kéo dài vượt giờ đóng cửa mới (${nextPolicies.clinicWorkEndTime})`;
    } else if (startMin < lunchEnd && endMin > lunchStart) {
      conflictReason = `Trùng khung nghỉ trưa mới (${nextPolicies.clinicLunchStartTime}–${nextPolicies.clinicLunchEndTime})`;
    }

    if (conflictReason) {
      conflicts.push({
        bookingCode: b.code || b.id,
        date: b.date,
        timeSlot: rawStart,
        petName: b.petName || b.petType || "Thú cưng",
        customerName: b.fullName || "Khách hàng",
        conflictReason,
      });
    }
  }

  return conflicts.sort((a, b) =>
    `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`)
  );
}

export function validateClinicContactSettings(
  clinic: ClinicContactSettings
): SettingsValidationResult {
  const errors: Record<string, string> = {};

  if (!clinic.clinicName.trim() || clinic.clinicName.trim().length < 3) {
    errors.clinicName = "Tên trung tâm / phòng khám tối thiểu 3 ký tự.";
  } else if (/24\s*\/\s*7/i.test(clinic.clinicName)) {
    errors.clinicName =
      "Phòng khám hoạt động theo giờ hành chính T2–T7, không ghi dịch vụ 24/7.";
  }

  if (
    !clinic.contactPersonName.trim() ||
    clinic.contactPersonName.trim().length < 2
  ) {
    errors.contactPersonName = "Vui lòng nhập tên người phụ trách CSKH.";
  }

  const normPhone = normalizeVietnamPhone(clinic.hotline);
  if (!/^0[35789]\d{8}$/.test(normPhone)) {
    errors.hotline =
      "Hotline phải là số điện thoại Việt Nam hợp lệ 10 chữ số (bắt đầu 03/05/07/08/09).";
  }

  if (
    !clinic.supportEmail.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clinic.supportEmail.trim())
  ) {
    errors.supportEmail = "Email hỗ trợ khách hàng không đúng định dạng.";
  }

  if (!clinic.clinicAddress.trim() || clinic.clinicAddress.trim().length < 10) {
    errors.clinicAddress = "Địa chỉ cơ sở phòng khám cần ghi rõ tối thiểu 10 ký tự.";
  }

  const keys = Object.keys(errors);
  return {
    valid: keys.length === 0,
    errors,
    firstErrorField: keys[0],
    firstErrorMessage: keys[0] ? errors[keys[0]] : undefined,
  };
}

export function validatePaymentGatewaySettings(
  payment: PaymentGatewaySettings
): SettingsValidationResult {
  const errors: Record<string, string> = {};

  if (!payment.payosQrEnabled && !payment.bankTransferEnabled) {
    errors.payosQrEnabled =
      "Phải duy trì tối thiểu 1 phương thức thanh toán trả trước Online (PayOS QR hoặc Chuyển khoản) để khách bị khóa Trả sau vẫn đặt được lịch.";
  }

  if (!payment.bankName.trim() || payment.bankName.trim().length < 2) {
    errors.bankName = "Vui lòng nhập tên ngân hàng nhận chuyển khoản.";
  }

  const cleanAcc = payment.accountNumber.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9]{6,20}$/.test(cleanAcc)) {
    errors.accountNumber =
      "Số tài khoản ngân hàng hợp lệ gồm 6–20 ký tự chữ/số (không chứa ký tự đặc biệt).";
  }

  if (!payment.accountHolder.trim() || payment.accountHolder.trim().length < 3) {
    errors.accountHolder = "Vui lòng nhập tên chủ tài khoản nhận tiền.";
  }

  if (!payment.transferSyntax.trim() || payment.transferSyntax.trim().length < 4) {
    errors.transferSyntax = "Vui lòng nhập cú pháp nội dung chuyển khoản (VD: ANIMORA {CODE}).";
  }

  const keys = Object.keys(errors);
  return {
    valid: keys.length === 0,
    errors,
    firstErrorField: keys[0],
    firstErrorMessage: keys[0] ? errors[keys[0]] : undefined,
  };
}

export function simulatePayosHealthCheck(payment: PaymentGatewaySettings): {
  status: "connected" | "degraded";
  latencyMs: number;
  checkedAt: string;
  message: string;
} {
  const checkedAt = new Date().toISOString();
  if (!payment.payosQrEnabled) {
    return {
      status: "degraded",
      latencyMs: 0,
      checkedAt,
      message:
        "Kênh PayOS QR đang tạm tắt — hệ thống tự chuyển sang Chuyển khoản ngân hàng cho đơn Trả trước Online.",
    };
  }
  const latencyMs = payment.payosEnvironment === "live" ? 94 : 118;
  return {
    status: "connected",
    latencyMs,
    checkedAt,
    message:
      payment.payosEnvironment === "live"
        ? `Kết nối PayOS Live (${payment.payosClientIdMasked}) ổn định · Webhook ${payment.payosWebhookUrl} sẵn sàng (${latencyMs}ms).`
        : `Kết nối PayOS Sandbox (${payment.payosClientIdMasked}) ổn định · Test Webhook ${payment.payosWebhookUrl} thành công (${latencyMs}ms).`,
  };
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replaceAll('"', '""');
  return `"${escaped}"`;
}

export function buildSystemSettingsCsv(snapshot: SystemSettingsSnapshot): string {
  const rows: string[][] = [
    ["Nhom", "Ma_Key", "Ten_Tham_So", "Gia_Tri", "Don_Vi_Mo_Ta"],
  ];

  for (const spec of POLICY_PARAMETER_SPECS) {
    rows.push([
      `Chinh sach (${spec.group})`,
      spec.sqlKey,
      spec.label,
      String(snapshot.policies[spec.field]),
      `${spec.unit} — ${spec.description}`,
    ]);
  }

  rows.push(
    [
      "Phong kham & Lien he",
      "clinic.name",
      "Tên phòng khám",
      snapshot.clinic.clinicName,
      "Hiển thị Website & Chứng từ",
    ],
    [
      "Phong kham & Lien he",
      "clinic.contact_person",
      "Người phụ trách CSKH",
      snapshot.clinic.contactPersonName,
      "Hiển thị Footer",
    ],
    [
      "Phong kham & Lien he",
      "clinic.hotline",
      "Hotline CSKH",
      snapshot.clinic.hotline,
      "Chuẩn 10 số VN (Không 24/7)",
    ],
    [
      "Phong kham & Lien he",
      "clinic.support_email",
      "Email hỗ trợ",
      snapshot.clinic.supportEmail,
      "Hiển thị Website",
    ],
    [
      "Phong kham & Lien he",
      "clinic.address",
      "Địa chỉ cơ sở chính",
      snapshot.clinic.clinicAddress,
      "Hiển thị Website & Nhận tại quầy",
    ],
    [
      "Phong kham & Lien he",
      "clinic.opening_hours_derived",
      "Giờ mở cửa (Tự động từ chính sách)",
      formatDerivedOpeningHoursVi(snapshot.policies),
      "T2–T7 · Chủ Nhật nghỉ cố định",
    ],
    [
      "Thanh toan & PayOS",
      "payment.payos_qr_enabled",
      "PayOS QR",
      snapshot.payment.payosQrEnabled ? "Đang bật" : "Đang tắt",
      `Môi trường: ${snapshot.payment.payosEnvironment} · Mã: ${snapshot.payment.payosClientIdMasked}`,
    ],
    [
      "Thanh toan & PayOS",
      "payment.bank_transfer_enabled",
      "Chuyển khoản ngân hàng",
      snapshot.payment.bankTransferEnabled ? "Đang bật" : "Đang tắt",
      `${snapshot.payment.bankName} · STK ${snapshot.payment.accountNumber} · ${snapshot.payment.accountHolder}`,
    ],
    [
      "Thanh toan & PayOS",
      "payment.counter_cash_cod_enabled",
      "Tiền mặt tại quầy / COD",
      snapshot.payment.counterCashCodEnabled ? "Đang bật" : "Đang tắt",
      "Khóa cứng: Không hỗ trợ tiền mặt nộp trước Online",
    ]
  );

  const csvBody = rows
    .map((cols) => cols.map((col) => sanitizeCsvCell(col)).join(","))
    .join("\r\n");
  return `\uFEFF${csvBody}`;
}

export function buildSystemSettingsAuditCsv(
  logs: SystemSettingsAuditEntry[]
): string {
  const header = [
    "Thoi_Gian",
    "Phan_Nhom",
    "Hanh_Dong",
    "Nguoi_Thao_Tac",
    "Ma_Cau_Hinh",
    "Truoc_Thay_Doi",
    "Sau_Thay_Doi",
    "Ly_Do",
  ];
  const groupLabels: Record<SettingsAuditGroup, string> = {
    service_price: "Bảng giá & Dịch vụ",
    operational_policy: "Chính sách Vận hành",
    payment_payos: "Thanh toán & PayOS",
    clinic_contact: "Phòng khám & Liên hệ",
  };
  const lines = [
    header.map(sanitizeCsvCell).join(","),
    ...logs.map((l) =>
      [
        l.createdAt,
        groupLabels[l.group] || l.group,
        l.actionLabel,
        l.actorName,
        l.targetKey,
        l.beforeState,
        l.afterState,
        l.reason,
      ]
        .map(sanitizeCsvCell)
        .join(",")
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}
