import type { ExpertProfile, ShiftRequest } from "@/types/expert.type";

/** Event names dùng để kích hoạt reload dữ liệu live giữa các component cùng tab */
export const ADMIN_BOOKINGS_SYNC_EVENT = "animora_bookings_sync";
export const EXPERT_SYNC_EVENT = "animora_expert_sync";
export const PET_SYNC_EVENT = "animora_pet_sync";
export const STAFF_AUDIT_SYNC_EVENT = "animora_staff_audit_sync";
export const SALARY_SYNC_EVENT = "animora_staff_salary_sync";

export interface AggregatedShiftRequest {
  expertId: string;
  profile: ExpertProfile;
  request: ShiftRequest;
}

export interface PlannedBookingReassignment {
  bookingId: string;
  bookingCode: string;
  startTime: string;
  endTime: string;
  serviceName: string;
  petName: string;
  customerName: string;
  isPreferredStaff: boolean;
  fromStaffId: string;
  fromStaffName: string;
  toStaffId?: string;
  toStaffName?: string;
}

export interface RegularLeaveApprovalPreview {
  expertId: string;
  staffName: string;
  role: "vet" | "care";
  reqId: string;
  date: string;
  canApprove: boolean;
  blockReason?: string;
  preferredConflicts: PlannedBookingReassignment[];
  plannedReassignments: PlannedBookingReassignment[];
  unassignableBookings: PlannedBookingReassignment[];
  willLeaveZeroVets: boolean;
  invalidatedSupplementalCount: number;
}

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
