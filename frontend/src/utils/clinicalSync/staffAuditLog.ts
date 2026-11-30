import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { buildDefaultBookings } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import {
  STAFF_PROFILES,
  type ManagerCustomShift,
} from "@/components/admin/schedule/scheduleData";
import {
  ADMIN_BOOKINGS_STORAGE_KEY,
  createSyncEntityId,
} from "./expertStorage";

export type StaffAuditCategory =
  | "leave_regular"
  | "leave_emergency"
  | "salary"
  | "schedule_sync";

export interface StaffAuditLogEntry {
  id: string;
  category: StaffAuditCategory;
  actionLabel: string;
  actorId: string;
  actorName: string;
  targetStaffId: string;
  targetStaffName: string;
  targetRef?: string;
  beforeState: string;
  afterState: string;
  reason?: string;
  createdAt: string;
}

export interface StaffSalaryRecord {
  userId: string;
  fullName: string;
  role: "vet" | "care" | "receptionist";
  roleLabel: string;
  baseSalary: number;
  updatedAt: string;
  updatedBy: string;
}

export interface SalaryAuditLogEntry {
  id: string;
  targetUserId: string;
  targetName: string;
  oldSalary: number;
  newSalary: number;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export const STAFF_AUDIT_LOG_STORAGE_KEY = "animora_staff_audit_log_v1";
export const STAFF_AUDIT_SYNC_EVENT = "animora_staff_audit_sync";
export const SALARY_STORAGE_KEY = "animora_staff_salaries_v1";
export const SALARY_LOG_STORAGE_KEY = "animora_staff_salary_logs_v1";
export const SALARY_SYNC_EVENT = "animora_staff_salary_sync";
export const CUSTOM_SHIFTS_STORAGE_KEY = "animora_schedule_shifts_v3";

export const CANONICAL_STAFF_NAME_BY_ID: Record<string, string> = {
  "exp-vet-01": "BS. Lê Huy Hoàng",
  "exp-vet-02": "BS. Ngô Phước Toàn",
  "exp-vet-03": "BS. Nguyễn Thúc Hoàng Phương",
  "exp-spa-01": "Phan Thị Đình Thùy",
  "exp-spa-02": "Nguyễn Văn Tuấn Anh",
  "rec-01": "LT. Trần Ngọc Bảo Trâm",
};

export function normalizeCanonicalStaffName(
  staffId: string,
  rawName: string
): string {
  if (CANONICAL_STAFF_NAME_BY_ID[staffId]) {
    return CANONICAL_STAFF_NAME_BY_ID[staffId];
  }
  return rawName
    .replace(/BS\.\s*Phan Thị Đình Thùy/g, "BS. Lê Huy Hoàng")
    .replace(/BS\.\s*Lê Minh Khoa/g, "BS. Lê Huy Hoàng")
    .replace(/Trần Thảo Vy/g, "Phan Thị Đình Thùy")
    .replace(/Lê Minh Châu/g, "LT. Trần Ngọc Bảo Trâm");
}

export const SEED_SALARIES: StaffSalaryRecord[] = [
  {
    userId: "exp-vet-01",
    fullName: "BS. Lê Huy Hoàng",
    role: "vet",
    roleLabel: "Bác sĩ thú y",
    baseSalary: 18500000,
    updatedAt: "2026-11-01T08:00:00.000Z",
    updatedBy: "Animora Manager",
  },
  {
    userId: "exp-vet-02",
    fullName: "BS. Ngô Phước Toàn",
    role: "vet",
    roleLabel: "Bác sĩ thú y",
    baseSalary: 17000000,
    updatedAt: "2026-11-01T08:00:00.000Z",
    updatedBy: "Animora Manager",
  },
  {
    userId: "exp-vet-03",
    fullName: "BS. Nguyễn Thúc Hoàng Phương",
    role: "vet",
    roleLabel: "Bác sĩ thú y",
    baseSalary: 17500000,
    updatedAt: "2026-11-01T08:00:00.000Z",
    updatedBy: "Animora Manager",
  },
  {
    userId: "exp-spa-01",
    fullName: "Phan Thị Đình Thùy",
    role: "care",
    roleLabel: "NV Chăm sóc",
    baseSalary: 10500000,
    updatedAt: "2026-11-01T08:00:00.000Z",
    updatedBy: "Animora Manager",
  },
  {
    userId: "exp-spa-02",
    fullName: "Nguyễn Văn Tuấn Anh",
    role: "care",
    roleLabel: "NV Chăm sóc",
    baseSalary: 10000000,
    updatedAt: "2026-11-01T08:00:00.000Z",
    updatedBy: "Animora Manager",
  },
  {
    userId: "rec-01",
    fullName: "LT. Trần Ngọc Bảo Trâm",
    role: "receptionist",
    roleLabel: "Lễ tân",
    baseSalary: 9500000,
    updatedAt: "2026-11-01T08:00:00.000Z",
    updatedBy: "Animora Manager",
  },
];

export const SEED_SALARY_LOGS: SalaryAuditLogEntry[] = [
  {
    id: "sal-log-1",
    targetUserId: "exp-vet-01",
    targetName: "BS. Lê Huy Hoàng",
    oldSalary: 17500000,
    newSalary: 18500000,
    reason: "Điều chỉnh bậc lương định kỳ Q4/2026 theo đánh giá chuyên môn",
    changedBy: "Animora Manager",
    changedAt: "2026-11-01T08:00:00.000Z",
  },
];

const SEED_LEAVE_AUDIT_LOGS: StaffAuditLogEntry[] = [
  {
    id: "stf-aud-seed-emg-2",
    category: "leave_emergency",
    actionLabel: "Tạo bản ghi Nghỉ đột xuất (BS/NVCS)",
    actorId: "manager-01",
    actorName: "Animora Manager",
    targetStaffId: "exp-spa-01",
    targetStaffName: "Phan Thị Đình Thùy",
    targetRef: "req-emg-2511",
    beforeState: "Đang trực ngày 25-11-2026 • Quỹ 1/4 ngày",
    afterState:
      "Đã khóa slot đột xuất • Tự chuyển 0 ca · Cần điều phối 1 ca (DL-2026-1002 đích danh +10%)",
    reason: "NV gọi báo nhà có việc đột xuất, đã xác minh video call",
    createdAt: "2026-11-24T09:15:00.000Z",
  },
  {
    id: "stf-aud-seed-sch-1",
    category: "schedule_sync",
    actionLabel: "Tự động vô hiệu Ca bổ sung do nghỉ phép (EC-02)",
    actorId: "system",
    actorName: "Animora Manager",
    targetStaffId: "exp-spa-02",
    targetStaffName: "Nguyễn Văn Tuấn Anh",
    targetRef: "cshift-seed-1",
    beforeState: "Ca bổ sung 13:00–15:00 ngày 25-11-2026",
    afterState: "Hủy do nghỉ phép (Nghỉ đột xuất)",
    reason: "Tăng cường ca chiều cao điểm Spa giữa tuần — tự vô hiệu theo EC-02",
    createdAt: "2026-11-24T08:40:00.000Z",
  },
  {
    id: "stf-aud-seed-emg-1",
    category: "leave_emergency",
    actionLabel: "Tạo bản ghi Nghỉ đột xuất (BS/NVCS)",
    actorId: "manager-01",
    actorName: "Animora Manager",
    targetStaffId: "exp-spa-02",
    targetStaffName: "Nguyễn Văn Tuấn Anh",
    targetRef: "req-emg-2411",
    beforeState: "Đang trực ngày 24-11-2026 • Quỹ 2/4 ngày",
    afterState:
      "Đã khóa slot đột xuất • Tự chuyển 1 ca tự gán (DL-2026-1009 → Phan Thị Đình Thùy)",
    reason: "NV gọi video báo sốt cao đang nhập viện",
    createdAt: "2026-11-24T00:35:00.000Z",
  },
  {
    id: "stf-aud-seed-leave-3",
    category: "leave_regular",
    actionLabel: "Chuyên viên tự hủy đơn nghỉ đang chờ duyệt",
    actorId: "exp-vet-02",
    actorName: "BS. Ngô Phước Toàn",
    targetStaffId: "exp-vet-02",
    targetStaffName: "BS. Ngô Phước Toàn",
    targetRef: "req-cancel-2811",
    beforeState: "Chờ duyệt nghỉ ngày 28-11-2026 (đang hold slot)",
    afterState: "Đã hủy đơn — nhả trạng thái hold slot & hoàn 1 ngày quỹ tháng",
    reason: "Đã sắp xếp xong việc cá nhân, đi trực bình thường",
    createdAt: "2026-11-23T14:20:00.000Z",
  },
  {
    id: "stf-aud-seed-leave-2",
    category: "leave_regular",
    actionLabel: "Duyệt đơn nghỉ phép Lễ tân",
    actorId: "manager-01",
    actorName: "Animora Manager",
    targetStaffId: "rec-01",
    targetStaffName: "LT. Trần Ngọc Bảo Trâm",
    targetRef: "rec-leave-2111",
    beforeState: "Chờ duyệt nghỉ ngày 21-11-2026",
    afterState:
      "Đã duyệt (Không khóa slot khách • Trực quầy thay: Quản lý phòng khám)",
    reason: "Nghỉ luân phiên định kỳ, đã bố trí Quản lý trực quầy hỗ trợ",
    createdAt: "2026-11-19T10:05:00.000Z",
  },
  {
    id: "stf-aud-seed-leave-1",
    category: "leave_regular",
    actionLabel: "Duyệt đơn nghỉ phép thường (BS/NVCS)",
    actorId: "manager-01",
    actorName: "Animora Manager",
    targetStaffId: "exp-vet-01",
    targetStaffName: "BS. Lê Huy Hoàng",
    targetRef: "req-vet-2211",
    beforeState: "Chờ duyệt nghỉ ngày 22-11-2026",
    afterState:
      "Đã duyệt & khóa slot • Tự chuyển 1 ca tự gán (DL-2026-0994 → BS. Ngô Phước Toàn)",
    reason: "Khám sức khỏe định kỳ cá nhân (tính vào quỹ 4 ngày/tháng)",
    createdAt: "2026-11-19T08:30:00.000Z",
  },
];

const SEED_STAFF_AUDIT_LOGS: StaffAuditLogEntry[] = [
  ...SEED_LEAVE_AUDIT_LOGS,
  {
    id: "stf-aud-seed-1",
    category: "salary",
    actionLabel: "Điều chỉnh mức lương cơ bản",
    actorId: "manager-01",
    actorName: "Animora Manager",
    targetStaffId: "exp-vet-01",
    targetStaffName: "BS. Lê Huy Hoàng",
    targetRef: "sal-log-1",
    beforeState: "17.500.000₫ / tháng",
    afterState: "18.500.000₫ / tháng (+1.000.000₫)",
    reason: "Điều chỉnh bậc lương định kỳ Q4/2026 theo đánh giá chuyên môn",
    createdAt: "2026-11-01T08:00:00.000Z",
  },
];

/**
 * Guard bảo mật bắt buộc theo v1.5 Phần IV.1 (BR-STF-07 / EC-STF-08):
 * - Chặn cứng Quản lý tự sửa mức lương của chính mình (targetUserId !== currentUserId).
 * - Chặn sửa mức lương của vai trò Quản lý / Admin (quản lý ngoài hệ thống).
 * - Admin chỉ được xem, không được thao tác sửa lương.
 */
export function canManagerEditSalary(params: {
  currentUserId?: string | number | null;
  currentUserRole?: string | null;
  targetUserId: string;
  targetRole: string;
  readOnly?: boolean;
}): { allowed: boolean; reason?: string } {
  if (params.readOnly || params.currentUserRole === "admin") {
    return {
      allowed: false,
      reason: "Tài khoản Admin ở chế độ chỉ xem, không chỉnh sửa mức lương.",
    };
  }
  if (
    params.currentUserId !== undefined &&
    params.currentUserId !== null &&
    String(params.currentUserId) === String(params.targetUserId)
  ) {
    return {
      allowed: false,
      reason:
        "Chặn bảo mật: Quản lý tuyệt đối không được tự sửa mức lương của chính mình.",
    };
  }
  if (params.targetRole === "manager" || params.targetRole === "admin") {
    return {
      allowed: false,
      reason:
        "Lương Quản lý / Admin do kế toán quản lý ngoài hệ thống — chỉ sửa được lương cấp dưới (BS, NVCS, LT).",
    };
  }
  return { allowed: true };
}

export function readStaffSalaries(): StaffSalaryRecord[] {
  const saved = safeGetStorage<StaffSalaryRecord[]>(SALARY_STORAGE_KEY, []);
  if (!Array.isArray(saved) || saved.length === 0) {
    return SEED_SALARIES;
  }
  // Auto-migration tên nhân sự chuẩn v1.5 & bổ sung nếu thiếu nhân sự
  let mutated = false;
  const byId = new Map<string, StaffSalaryRecord>();
  for (const rec of saved) {
    const fixedName = normalizeCanonicalStaffName(rec.userId, rec.fullName);
    if (fixedName !== rec.fullName) mutated = true;
    byId.set(rec.userId, { ...rec, fullName: fixedName });
  }
  for (const seed of SEED_SALARIES) {
    if (!byId.has(seed.userId)) {
      byId.set(seed.userId, seed);
      mutated = true;
    }
  }
  const normalized = SEED_SALARIES.map((s) => byId.get(s.userId) ?? s);
  for (const rec of byId.values()) {
    if (!normalized.some((n) => n.userId === rec.userId)) {
      normalized.push(rec);
    }
  }
  if (mutated && typeof window !== "undefined") {
    safeSetStorage(SALARY_STORAGE_KEY, normalized);
  }
  return normalized;
}

export function readSalaryAuditLogs(): SalaryAuditLogEntry[] {
  const saved = safeGetStorage<SalaryAuditLogEntry[]>(
    SALARY_LOG_STORAGE_KEY,
    []
  );
  if (!Array.isArray(saved) || saved.length === 0) {
    return SEED_SALARY_LOGS;
  }
  return saved.map((entry) => ({
    ...entry,
    targetName: normalizeCanonicalStaffName(
      entry.targetUserId,
      entry.targetName
    ),
  }));
}

export function readStaffAuditLogs(): StaffAuditLogEntry[] {
  const saved = safeGetStorage<StaffAuditLogEntry[]>(
    STAFF_AUDIT_LOG_STORAGE_KEY,
    []
  );
  if (!Array.isArray(saved) || saved.length === 0) {
    return SEED_STAFF_AUDIT_LOGS;
  }
  const normalized = saved.map((entry) => ({
    ...entry,
    targetStaffName: normalizeCanonicalStaffName(
      entry.targetStaffId,
      entry.targetStaffName
    ),
  }));
  // Tự động bổ sung log mẫu nghỉ phép & đồng bộ lịch nếu trình duyệt chỉ mới lưu log lương từ trước
  const hasLeaveLogs = normalized.some((e) => e.category !== "salary");
  if (!hasLeaveLogs) {
    const merged = [...normalized, ...SEED_LEAVE_AUDIT_LOGS].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    if (typeof window !== "undefined") {
      safeSetStorage(STAFF_AUDIT_LOG_STORAGE_KEY, merged);
    }
    return merged;
  }
  return normalized;
}

export function appendStaffAuditLog(
  input: Omit<StaffAuditLogEntry, "id" | "createdAt"> & { createdAt?: string }
): StaffAuditLogEntry {
  const entry: StaffAuditLogEntry = {
    id: createSyncEntityId("stf-aud"),
    category: input.category,
    actionLabel: input.actionLabel,
    actorId: input.actorId,
    actorName: input.actorName,
    targetStaffId: input.targetStaffId,
    targetStaffName: normalizeCanonicalStaffName(
      input.targetStaffId,
      input.targetStaffName
    ),
    targetRef: input.targetRef,
    beforeState: input.beforeState,
    afterState: input.afterState,
    reason: input.reason?.trim() || undefined,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    const current = readStaffAuditLogs();
    const next = [entry, ...current];
    safeSetStorage(STAFF_AUDIT_LOG_STORAGE_KEY, next);
    window.dispatchEvent(new Event(STAFF_AUDIT_SYNC_EVENT));
  }
  return entry;
}

export function updateStaffSalaryWithAudit(params: {
  currentUserId?: string | number | null;
  currentUserRole?: string | null;
  actorName: string;
  targetUserId: string;
  newSalary: number;
  reason: string;
  readOnly?: boolean;
}): {
  ok: boolean;
  error?: string;
  salaries?: StaffSalaryRecord[];
  salaryLogs?: SalaryAuditLogEntry[];
} {
  const currentSalaries = readStaffSalaries();
  const target = currentSalaries.find((s) => s.userId === params.targetUserId);
  if (!target) {
    return { ok: false, error: "Không tìm thấy hồ sơ lương nhân sự." };
  }

  const guard = canManagerEditSalary({
    currentUserId: params.currentUserId,
    currentUserRole: params.currentUserRole,
    targetUserId: target.userId,
    targetRole: target.role,
    readOnly: params.readOnly,
  });
  if (!guard.allowed) {
    return { ok: false, error: guard.reason };
  }

  if (params.newSalary < 1_000_000) {
    return { ok: false, error: "Mức lương phải từ 1.000.000₫ trở lên." };
  }
  if (params.newSalary === target.baseSalary) {
    return { ok: false, error: "Mức lương mới phải khác mức lương hiện tại." };
  }
  if (!params.reason.trim()) {
    return {
      ok: false,
      error: "Bắt buộc nhập lý do điều chỉnh lương để lưu Audit Log.",
    };
  }

  const nowIso = new Date().toISOString();
  const nextSalaries = currentSalaries.map((s) =>
    s.userId === target.userId
      ? {
          ...s,
          baseSalary: params.newSalary,
          updatedAt: nowIso,
          updatedBy: params.actorName,
        }
      : s
  );

  const salLog: SalaryAuditLogEntry = {
    id: createSyncEntityId("sal-log"),
    targetUserId: target.userId,
    targetName: target.fullName,
    oldSalary: target.baseSalary,
    newSalary: params.newSalary,
    reason: params.reason.trim(),
    changedBy: params.actorName,
    changedAt: nowIso,
  };
  const nextSalaryLogs = [salLog, ...readSalaryAuditLogs()];

  if (typeof window !== "undefined") {
    safeSetStorage(SALARY_STORAGE_KEY, nextSalaries);
    safeSetStorage(SALARY_LOG_STORAGE_KEY, nextSalaryLogs);
    window.dispatchEvent(new Event(SALARY_SYNC_EVENT));
  }

  const diff = params.newSalary - target.baseSalary;
  const diffStr = `${diff >= 0 ? "+" : ""}${diff.toLocaleString("vi-VN")}₫`;

  appendStaffAuditLog({
    category: "salary",
    actionLabel: "Điều chỉnh mức lương cấp dưới",
    actorId:
      params.currentUserId !== undefined && params.currentUserId !== null
        ? String(params.currentUserId)
        : "manager-01",
    actorName: params.actorName,
    targetStaffId: target.userId,
    targetStaffName: target.fullName,
    targetRef: salLog.id,
    beforeState: `${target.baseSalary.toLocaleString("vi-VN")}₫ / tháng`,
    afterState: `${params.newSalary.toLocaleString("vi-VN")}₫ / tháng (${diffStr})`,
    reason: params.reason.trim(),
    createdAt: nowIso,
  });

  return { ok: true, salaries: nextSalaries, salaryLogs: nextSalaryLogs };
}

/**
 * Đọc danh sách lịch hẹn hiện hành (fallback sang default seed nếu chưa mở màn hình Lịch hẹn).
 */
export function readLiveBookingsSnapshot(): Array<Record<string, unknown>> {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ADMIN_BOOKINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Array<Record<string, unknown>>;
      }
    }
  } catch {
    // fallback
  }
  return buildDefaultBookings() as unknown as Array<Record<string, unknown>>;
}

/**
 * Đếm số ca của nhân sự trong tháng YYYY-MM trực tiếp từ animora_bookings_v2.
 * Dùng cho cột "Số ca BS (Tham khảo)" ở Tab Lương & "Số ca tháng này" ở Tab Đội ngũ.
 */
export function countStaffMonthlyBookings(
  staffId: string,
  monthYm?: string,
  opts?: { completedOnly?: boolean }
): number {
  const ym = monthYm || getTodayLocalIso().slice(0, 7);
  const bookings = readLiveBookingsSnapshot();
  return bookings.filter((b) => {
    const date = String(b.date || "");
    if (!date.startsWith(ym)) return false;
    if (String(b.doctorId || "") !== staffId) return false;
    const status = String(b.status || "");
    if (opts?.completedOnly) {
      return status === "Hoàn thành";
    }
    return (
      status !== "Đã hủy" &&
      status !== "Không đến" &&
      status !== "Hết hạn giữ chỗ"
    );
  }).length;
}

/**
 * EC-STF-05 / EC-02 (Module 5.3):
 * Khi nhân sự được duyệt nghỉ phép hoặc tạo nghỉ đột xuất ngày `dateIso`,
 * kiểm tra các "Ca bổ sung cao điểm" (supplemental) trên `/manager/schedule` cùng ngày
 * để ghi nhận vô hiệu hóa vào Audit Log. (Hiển thị trên `/manager/schedule` tự động gạch ngang "Hủy do nghỉ phép".)
 */
export function recordInvalidatedSupplementalShiftsOnLeave(params: {
  expertId: string;
  staffName: string;
  dateIso: string;
  leaveLabel: string;
  actorId?: string;
  actorName: string;
}): number {
  if (typeof window === "undefined") return 0;
  const expertToScheduleId: Record<string, string> = {
    "exp-vet-01": "st-1",
    "exp-spa-01": "st-2",
    "exp-spa-02": "st-3",
    "exp-vet-02": "st-4",
    "exp-vet-03": "st-5",
    "rec-01": "st-6",
  };
  const scheduleStaffId = expertToScheduleId[params.expertId] || params.expertId;
  try {
    const raw = window.localStorage.getItem(CUSTOM_SHIFTS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Array<{
      id: string;
      date: string;
      startTime: string;
      endTime: string;
      staffId: string;
      kind: "supplemental" | "blocked";
      reason?: string;
    }>;
    if (!Array.isArray(parsed)) return 0;

    const impacted = parsed.filter(
      (c) =>
        c.date === params.dateIso &&
        c.staffId === scheduleStaffId &&
        c.kind === "supplemental"
    );
    if (impacted.length === 0) return 0;

    for (const shift of impacted) {
      appendStaffAuditLog({
        category: "schedule_sync",
        actionLabel: "Tự động vô hiệu Ca bổ sung do nghỉ phép (EC-02)",
        actorId: params.actorId || "system",
        actorName: params.actorName,
        targetStaffId: params.expertId,
        targetStaffName: params.staffName,
        targetRef: shift.id,
        beforeState: `Ca bổ sung ${shift.startTime}–${shift.endTime} ngày ${params.dateIso}`,
        afterState: `Hủy do nghỉ phép (${params.leaveLabel})`,
        reason: shift.reason || "Đồng bộ tự động từ duyệt nghỉ / nghỉ đột xuất",
      });
    }
    return impacted.length;
  } catch {
    return 0;
  }
}

export interface MonthlyAttendanceCsvRow {
  staffId: string;
  fullName: string;
  roleLabel: string;
  month: string;
  rotationalDays: number;
  sickAndUnpaidDays: number;
  emergencyDays: number;
  usedDays: number;
  remainingDays: number;
  overLimitDays: number;
  pendingDays: number;
  datesSummary: string;
}

/**
 * Xuất bảng tổng hợp ngày nghỉ tháng (CSV UTF-8 BOM) gửi kế toán đối chiếu cuối tháng.
 * TUYỆT ĐỐI chỉ xuất dữ liệu chấm công/nghỉ phép & cờ vượt quỹ — KHÔNG tự tính tiền lương (đúng v1.5).
 */
export function downloadMonthlyAttendanceCsv(
  monthYm: string,
  rows: MonthlyAttendanceCsvRow[]
): void {
  if (typeof window === "undefined") return;
  const headers = [
    "Mã NV",
    "Họ và tên",
    "Vai trò",
    "Tháng",
    "Nghỉ luân phiên (ngày)",
    "Nghỉ ốm / Không lương (ngày)",
    "Nghỉ đột xuất (ngày)",
    "Tổng đã dùng (ngày)",
    "Trong đó chờ duyệt (ngày)",
    "Còn lại quỹ 4 ngày",
    "Vượt hạn mức / Nghỉ không lương (ngày)",
    "Chi tiết các ngày nghỉ",
  ];
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? "");
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) =>
      [
        r.staffId,
        r.fullName,
        r.roleLabel,
        r.month,
        r.rotationalDays,
        r.sickAndUnpaidDays,
        r.emergencyDays,
        r.usedDays,
        r.pendingDays,
        r.remainingDays,
        r.overLimitDays,
        r.datesSummary || "Không có ngày nghỉ",
      ]
        .map(escapeCsv)
        .join(",")
    ),
  ];

  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `animora_tong_hop_ngay_nghi_${monthYm}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Hàm SSOT đọc danh sách Ca bổ sung cao điểm & Khóa slot tạm (`animora_schedule_shifts_v3`)
 * được Quản lý thiết lập cho một chuyên viên (BS / NVCS) theo chuẩn v1.5 BR-SCH-08.
 */
export function readManagerCustomShiftsForExpert(
  expertId: string
): ManagerCustomShift[] {
  if (typeof window === "undefined" || !expertId) return [];
  const all = safeGetStorage<ManagerCustomShift[]>(CUSTOM_SHIFTS_STORAGE_KEY, []);
  if (!Array.isArray(all) || all.length === 0) return [];
  const matchedProfileIds = new Set(
    STAFF_PROFILES.filter(
      (p) => p.linkedExpertId === expertId || p.id === expertId
    ).map((p) => p.id)
  );
  return all
    .filter(
      (cs) => cs.staffId === expertId || matchedProfileIds.has(cs.staffId)
    )
    .sort((a, b) =>
      `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)
    );
}
