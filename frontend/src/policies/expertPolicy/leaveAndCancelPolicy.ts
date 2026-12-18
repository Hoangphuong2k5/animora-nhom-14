import { getTodayLocalIso } from "@/utils/dateFormat";
import { readLiveSystemSettings } from "@/policies/systemSettingsPolicy";
import type {
  EmploymentType,
  ExpertAppointment,
  ExpertShift,
  ExpertType,
  LeaveReasonType,
  ShiftCode,
  ShiftRequest,
  ShiftRequestKind,
} from "@/types/expert.type";

export const LEAVE_TYPE_LABELS: Record<LeaveReasonType, string> = {
  sick: "Nghỉ ốm",
  unpaid: "Nghỉ không lương",
  rotational: "Nghỉ luân phiên",
  emergency: "Nghỉ đột xuất",
};

export function mapBackendReasonGroupToLeaveType(
  leaveCategory?: string | null,
  leaveReasonGroup?: string | null
): LeaveReasonType {
  if (String(leaveCategory || "").toUpperCase() === "EMERGENCY") {
    return "emergency";
  }
  const group = String(leaveReasonGroup || "").trim().toUpperCase();
  if (group === "SICK") return "sick";
  if (group === "UNPAID" || group === "SICK_UNPAID") return "unpaid";
  if (group === "EMERGENCY") return "emergency";
  return "rotational";
}

export function isQuotaLimitedLeaveType(leaveType?: LeaveReasonType): boolean {
  return !leaveType || leaveType === "rotational" || leaveType === "emergency";
}

export function getLeaveTypeLabel(leaveType?: LeaveReasonType): string {
  if (!leaveType) return "Nghỉ phép thường";
  return LEAVE_TYPE_LABELS[leaveType] ?? "Nghỉ phép thường";
}

export function getLeaveRequestTitle(leaveType?: LeaveReasonType): string {
  if (leaveType === "emergency") return "Nghỉ đột xuất (QL tạo)";
  if (leaveType === "sick") return "Đơn xin nghỉ ốm";
  if (leaveType === "unpaid") return "Đơn xin nghỉ không lương";
  if (leaveType === "rotational") return "Đơn nghỉ luân phiên";
  return "Đơn xin nghỉ phép thường";
}

/**
 * Quy tắc hủy lịch theo Animora v1.4 (Mục 5):
 * - Đơn trả trước (prepaid) hủy trong vòng dưới 3 giờ: giữ 30% giá trị đơn.
 * - Đơn trả trước hủy trước 3 giờ: hoàn 100% (phí 0%).
 * - Đơn trả sau (postpaid): không thu phí hủy (0đ), hủy dưới 3 giờ ghi nhận 1 violation.
 */
export function computeCancellationFee(
  appt: ExpertAppointment,
  servicePrice: number,
  cancelledAtIso?: string
): {
  feePercentage: number;
  feeVnd: number;
  isUnder3Hours: boolean;
  hoursBefore: number;
} {
  const livePolicies = readLiveSystemSettings().policies;
  const startMs = new Date(appt.startAt).getTime();
  const cancelMs = cancelledAtIso
    ? new Date(cancelledAtIso).getTime()
    : Date.now();
  const diffHours = (startMs - cancelMs) / (1000 * 60 * 60);
  const isUnder3Hours = diffHours < livePolicies.lateCancelThresholdHours;

  const isPrepaidPenalty = appt.paymentTiming === "prepaid" && isUnder3Hours;
  const feePercentage = isPrepaidPenalty ? livePolicies.lateCancelFeePct : 0;
  const feeVnd = isPrepaidPenalty
    ? Math.round((servicePrice * livePolicies.lateCancelFeePct) / 100)
    : 0;

  return {
    feePercentage,
    feeVnd,
    isUnder3Hours,
    hoursBefore: Math.max(0, Math.round(diffHours * 10) / 10),
  };
}

/**
 * Nghiệp vụ Animora v1.4:
 * Toàn bộ Bác sĩ (BS) và Nhân viên chăm sóc (NVCS) đều làm việc Full-time (Thứ 2 – Thứ 7, 08:00–17:00, nghỉ trưa 12:00–13:00).
 * Bỏ hoàn toàn nhân sự Part-time, đổi ca (shift_swap), ca làm thêm (extra_shift) và tăng ca (overtime).
 * Chỉ áp dụng hình thức xin nghỉ phép thường cả ngày (kind === "leave").
 */
export function validateShiftRequestKindForEmployment(
  kind: ShiftRequestKind | string,
  _employmentType?: EmploymentType | string,
  expertType?: ExpertType
): { allowed: boolean; reason?: string } {
  void _employmentType;
  if (kind === "overtime" || kind === "shift") {
    return {
      allowed: false,
      reason: "Nghiệp vụ tăng ca đã được loại bỏ khỏi hệ thống.",
    };
  }

  if (kind !== "leave") {
    return {
      allowed: false,
      reason:
        expertType === "vet"
          ? "Bác sĩ chỉ áp dụng hình thức xin nghỉ phép (nghỉ cả ngày), không áp dụng đổi ca hay làm thêm."
          : "Nhân viên chăm sóc (Full-time) chỉ áp dụng hình thức xin nghỉ phép thường (nghỉ cả ngày), không có đổi ca hay ca làm thêm.",
    };
  }

  return { allowed: true };
}

export function isSundayDateIso(dateIso: string): boolean {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}/.test(dateIso)) return false;
  const d = new Date(`${dateIso.slice(0, 10)}T00:00:00`);
  return !Number.isNaN(d.getTime()) && d.getDay() === 0;
}

/**
 * Lấy chuỗi ngày ISO (YYYY-MM-DD) của ngày Thứ Hai trong tuần chứa referenceDate.
 */
export function getCurrentWeekMondayIso(referenceDate?: Date | string): string {
  const d = referenceDate
    ? typeof referenceDate === "string"
      ? new Date(`${referenceDate.slice(0, 10)}T00:00:00`)
      : new Date(referenceDate)
    : new Date();
  const dow = d.getDay(); // 0 = Chủ Nhật
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(d);
  monday.setDate(d.getDate() + mondayOffset);
  return getTodayLocalIso(monday);
}

/**
 * Kiểm tra xem một ngày có thuộc các tuần đã qua trong tháng (hoặc các tuần trước) hay không.
 * Ngày thuộc tuần đã qua nếu ngày đó đứng trước Thứ Hai của tuần hiện tại.
 */
export function isDateInPastWeek(
  dateIso: string,
  referenceDate?: Date | string
): boolean {
  if (!dateIso) return false;
  const currentWeekMonday = getCurrentWeekMondayIso(referenceDate);
  return dateIso < currentWeekMonday;
}

export const MIN_REGULAR_LEAVE_ADVANCE_DAYS = 2;

/**
 * Tính số ngày lịch chênh lệch giữa targetDateIso và referenceDate theo ngày địa phương (UTC+7).
 */
export function getCalendarDaysDiffIso(
  targetDateIso: string,
  referenceDate?: Date | string
): number {
  if (!targetDateIso || !/^\d{4}-\d{2}-\d{2}/.test(targetDateIso)) return -999;
  const refIso = referenceDate
    ? typeof referenceDate === "string"
      ? referenceDate.slice(0, 10)
      : getTodayLocalIso(referenceDate)
    : getTodayLocalIso();
  const [ty, tm, td] = targetDateIso.slice(0, 10).split("-").map(Number);
  const [ry, rm, rd] = refIso.split("-").map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const rUtc = Date.UTC(ry, rm - 1, rd);
  return Math.round((tUtc - rUtc) / (1000 * 60 * 60 * 24));
}

/**
 * Trả về ngày sớm nhất hợp lệ để BS/NVCS gửi đơn nghỉ phép thường (hôm nay + 2 ngày, giờ địa phương).
 */
export function getMinRegularLeaveDateIso(
  referenceDate?: Date | string
): string {
  const leadDays = readLiveSystemSettings().policies.leavePlannedMinLeadDays;
  const refIso = referenceDate
    ? typeof referenceDate === "string"
      ? referenceDate.slice(0, 10)
      : getTodayLocalIso(referenceDate)
    : getTodayLocalIso();
  const [y, m, d] = refIso.split("-").map(Number);
  const minDate = new Date(y, m - 1, d + leadDays);
  return getTodayLocalIso(minDate);
}

/**
 * Quy tắc Nghỉ phép thường (Animora v1.5 - Mục 5.1, BR-STF-01):
 * - Lịch làm việc Thứ 2 – Thứ 7 (Chủ Nhật nghỉ cố định, không cần xin nghỉ phép).
 * - Không thể tạo đơn nghỉ phép cho các tuần đã qua.
 * - BS & NVCS bắt buộc gửi đơn trước tối thiểu 2 ngày (>= 2 ngày lịch theo giờ địa phương).
 * - Nếu ngày đó có lịch KHÁCH CHỌN ĐÍCH DANH (`isPreferredStaff === true`) -> chặn nghỉ phép thường (chỉ xử lý qua Nghỉ đột xuất).
 * - Nếu ngày đó chỉ có lịch HỆ THỐNG TỰ GÁN (`!isPreferredStaff`) -> vẫn cho phép gửi đơn nghỉ phép thường và trả về `reassignableAppointments` để Quản lý duyệt tự chuyển ca sang đồng nghiệp rảnh ít ca nhất.
 */
export function canRequestRegularLeaveOnDate(
  dateIso: string,
  appointments: ExpertAppointment[],
  expertId: string,
  referenceDate?: Date | string,
  options?: { skipAdvanceNoticeCheck?: boolean; leaveType?: LeaveReasonType }
): {
  allowed: boolean;
  reason?: string;
  isUnderAdvanceNotice?: boolean;
  leadDays?: number;
  daysDiff?: number;
  conflictingAppointments: ExpertAppointment[];
  reassignableAppointments: ExpertAppointment[];
} {
  if (isDateInPastWeek(dateIso, referenceDate)) {
    return {
      allowed: false,
      reason: "Không thể tạo đơn xin nghỉ phép cho các tuần đã qua trong tháng.",
      conflictingAppointments: [],
      reassignableAppointments: [],
    };
  }

  if (isSundayDateIso(dateIso)) {
    return {
      allowed: false,
      reason:
        "Chủ Nhật là ngày nghỉ cố định của trung tâm (lịch làm việc T2–T7), không cần gửi đơn xin nghỉ phép.",
      conflictingAppointments: [],
      reassignableAppointments: [],
    };
  }

  const sameDayActive = appointments.filter(
    (a) =>
      a.expertId === expertId &&
      a.status !== "cancelled" &&
      a.status !== "completed" &&
      a.startAt.startsWith(dateIso)
  );

  const preferredConflicts = sameDayActive.filter((a) => a.isPreferredStaff === true);
  const autoAssigned = sameDayActive.filter((a) => a.isPreferredStaff !== true);

  const liveLeadDays = readLiveSystemSettings().policies.leavePlannedMinLeadDays;
  const requiredLeadDays = options?.leaveType === "sick" ? 0 : liveLeadDays;
  const diffDays = getCalendarDaysDiffIso(dateIso, referenceDate);
  if (!options?.skipAdvanceNoticeCheck && diffDays < requiredLeadDays) {
    const minIso = getMinRegularLeaveDateIso(referenceDate);
    const [y, m, d] = minIso.split("-");
    return {
      allowed: false,
      isUnderAdvanceNotice: true,
      leadDays: requiredLeadDays,
      daysDiff: diffDays,
      reason:
        options?.leaveType === "sick"
          ? "Không thể gửi đơn xin nghỉ ốm cho ngày trong quá khứ."
          : `Đơn nghỉ luân phiên / không lương bắt buộc gửi trước tối thiểu ${liveLeadDays} ngày (từ ${d}-${m}-${y} trở đi). Nếu cần nghỉ gấp, vui lòng chọn Nghỉ ốm hoặc liên hệ Quản lý tạo Nghỉ đột xuất.`,
      conflictingAppointments: preferredConflicts,
      reassignableAppointments: autoAssigned,
    };
  }

  if (preferredConflicts.length > 0) {
    return {
      allowed: false,
      leadDays: requiredLeadDays,
      daysDiff: diffDays,
      reason: `Ngày này đã có ${preferredConflicts.length} lịch hẹn khách chọn đích danh bạn (+10%). Theo quy định phòng khám, không thể tự gửi đơn — vui lòng liên hệ Quản lý xử lý theo quy trình Nghỉ đột xuất.`,
      conflictingAppointments: preferredConflicts,
      reassignableAppointments: autoAssigned,
    };
  }

  return {
    allowed: true,
    leadDays: requiredLeadDays,
    daysDiff: diffDays,
    conflictingAppointments: [],
    reassignableAppointments: autoAssigned,
  };
}

export const MAX_MONTHLY_LEAVE_DAYS = 4;
export const MAX_NORMAL_DAILY_HOURS = 8;
export const MAX_NORMAL_WEEKLY_HOURS = 48;
export const MAX_DAILY_WORKING_HOURS_ART_107 = 12;

// Chỉ làm việc trong giờ hành chính từ 08:00 đến 17:00 chiều (Ca sáng 4h + Ca chiều 4h = 8h/ngày, nghỉ trưa 12:00-13:00)
export const SHIFT_DURATION_HOURS: Record<ShiftCode, number> = {
  morning: 4,
  afternoon: 4,
};

export function getShiftDurationHours(shift?: ShiftCode): number {
  if (!shift) return 4;
  return SHIFT_DURATION_HOURS[shift] ?? 4;
}

export interface MonthlyLeaveQuotaSummary {
  month: string;
  maxDays: number;
  usedDays: number;
  quotaUsedDays: number;
  uncappedDays: number;
  approvedDays: number;
  pendingDays: number;
  remainingDays: number;
  absenceCount: number;
  rotationalDays: number;
  sickDays: number;
  unpaidDays: number;
  emergencyDays: number;
  isAtOrOverLimit: boolean;
  exceedsOnNewRequest: boolean;
  warningMessage: string | null;
}

export interface StaffMonthlyAbsenceDetail {
  id: string;
  date: string;
  leaveType: LeaveReasonType;
  status: "approved" | "pending";
  reason: string;
  exceedsMonthlyLeaveLimit?: boolean;
  adminNote?: string;
}

/**
 * Lấy chi tiết từng ngày nghỉ (đã duyệt & đang chờ duyệt) trong tháng YYYY-MM
 * khớp 100% với tổng `usedDays` của `evaluateMonthlyLeaveQuota`.
 */
export function getExpertMonthlyAbsenceDetails(
  requests: ShiftRequest[],
  shifts: ExpertShift[],
  expertId: string,
  targetMonthIso: string
): StaffMonthlyAbsenceDetail[] {
  const month = targetMonthIso.slice(0, 7);
  const items: StaffMonthlyAbsenceDetail[] = [];
  const seenReqDates = new Set<string>();

  const activeReqs = requests
    .filter(
      (r) =>
        r.expertId === expertId &&
        r.kind === "leave" &&
        r.status !== "rejected" &&
        r.date.startsWith(month)
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const r of activeReqs) {
    seenReqDates.add(r.date);
    items.push({
      id: r.id,
      date: r.date,
      leaveType: r.leaveType ?? "unpaid",
      status: r.status === "approved" ? "approved" : "pending",
      reason: r.reason,
      exceedsMonthlyLeaveLimit: r.exceedsMonthlyLeaveLimit,
      adminNote: r.adminNote,
    });
  }

  const rotShifts = shifts.filter(
    (s) =>
      s.expertId === expertId &&
      s.shiftType === "rotational_off" &&
      s.date.startsWith(month)
  );
  const addedRotDates = new Set<string>();
  for (const s of rotShifts) {
    if (seenReqDates.has(s.date) || addedRotDates.has(s.date)) continue;
    addedRotDates.add(s.date);
    items.push({
      id: s.id,
      date: s.date,
      leaveType: "rotational",
      status: "approved",
      reason: "Nghỉ luân phiên định kỳ theo lịch",
    });
  }

  return items.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Tính quỹ ngày nghỉ trong tháng (tối đa 4 ngày/tháng, reset đầu tháng, không cộng dồn).
 * Khớp 100% công thức 4 nhóm v1.5:
 * `rotationalDays + (sickDays + unpaidDays) + emergencyDays === usedDays === approvedDays + pendingDays`.
 */
export function evaluateMonthlyLeaveQuota(
  requests: ShiftRequest[],
  shifts: ExpertShift[],
  expertId: string,
  targetDateIso: string
): MonthlyLeaveQuotaSummary {
  const month = targetDateIso.slice(0, 7);
  const details = getExpertMonthlyAbsenceDetails(
    requests,
    shifts,
    expertId,
    month
  );

  let rotationalDays = 0;
  let sickDays = 0;
  let unpaidDays = 0;
  let emergencyDays = 0;
  let approvedDays = 0;
  let pendingDays = 0;

  for (const item of details) {
    if (item.leaveType === "rotational") rotationalDays += 1;
    else if (item.leaveType === "sick") sickDays += 1;
    else if (item.leaveType === "emergency") emergencyDays += 1;
    else unpaidDays += 1;

    if (item.status === "approved") approvedDays += 1;
    else pendingDays += 1;
  }

  const maxDays = readLiveSystemSettings().policies.leaveMonthlyQuotaDays;
  const usedDays = details.length;
  const quotaUsedDays = rotationalDays + emergencyDays;
  const uncappedDays = sickDays + unpaidDays;
  const remainingDays = Math.max(0, maxDays - quotaUsedDays);
  const absenceCount = usedDays;
  const isAtOrOverLimit = quotaUsedDays >= maxDays;
  const exceedsOnNewRequest = quotaUsedDays + 1 > maxDays;

  const warningMessage = exceedsOnNewRequest
    ? `Đã dùng hết quỹ ${maxDays} ngày nghỉ luân phiên trong tháng (${quotaUsedDays}/${maxDays} ngày). Để nghỉ thêm, bạn có thể chọn Nghỉ ốm hoặc Nghỉ không lương.`
    : null;

  return {
    month,
    maxDays,
    usedDays,
    quotaUsedDays,
    uncappedDays,
    approvedDays,
    pendingDays,
    remainingDays,
    absenceCount,
    rotationalDays,
    sickDays,
    unpaidDays,
    emergencyDays,
    isAtOrOverLimit,
    exceedsOnNewRequest,
    warningMessage,
  };
}

export interface WorkingHoursPolicySummary {
  date: string;
  weekMonday: string;
  dailyHours: number;
  weeklyHours: number;
  exceedsNormalDaily: boolean;
  exceedsNormalWeekly: boolean;
  exceedsArt107DailyCap: boolean;
  warnings: string[];
}

/**
 * Đánh giá quy định giờ làm việc cho nhân viên Full-time và Bác sĩ:
 * - Thời gian làm việc bình thường: không quá 8 giờ/ngày và không quá 48 giờ/tuần.
 * - Giới hạn tối đa theo Điều 107 Bộ luật Lao động: không quá 12 giờ/ngày.
 */
export function evaluateWorkingHoursPolicy(
  shifts: ExpertShift[],
  expertId: string,
  targetDateIso: string
): WorkingHoursPolicySummary {
  const weekMonday = getCurrentWeekMondayIso(targetDateIso);
  const monDate = new Date(`${weekMonday}T00:00:00`);
  const sunDate = new Date(monDate);
  sunDate.setDate(monDate.getDate() + 6);
  const weekSunday = getTodayLocalIso(sunDate);

  const workingShifts = shifts.filter(
    (s) => s.expertId === expertId && s.shiftType !== "rotational_off"
  );

  const dailyHours = workingShifts
    .filter((s) => s.date === targetDateIso)
    .reduce((sum, s) => sum + getShiftDurationHours(s.shift), 0);

  const weeklyHours = workingShifts
    .filter((s) => s.date >= weekMonday && s.date <= weekSunday)
    .reduce((sum, s) => sum + getShiftDurationHours(s.shift), 0);

  const exceedsNormalDaily = dailyHours > MAX_NORMAL_DAILY_HOURS;
  const exceedsNormalWeekly = weeklyHours > MAX_NORMAL_WEEKLY_HOURS;
  const exceedsArt107DailyCap = dailyHours > MAX_DAILY_WORKING_HOURS_ART_107;

  const warnings: string[] = [];
  if (exceedsArt107DailyCap) {
    warnings.push(
      `Tổng giờ làm việc trong ngày (${dailyHours}h) vượt quá trần tối đa ${MAX_DAILY_WORKING_HOURS_ART_107} giờ/ngày theo Điều 107 BLLĐ.`
    );
  } else if (exceedsNormalDaily) {
    warnings.push(
      `Giờ làm việc trong ngày (${dailyHours}h) vượt mức bình thường ${MAX_NORMAL_DAILY_HOURS} giờ/ngày (trần tối đa Điều 107: ${MAX_DAILY_WORKING_HOURS_ART_107} giờ/ngày).`
    );
  }
  if (exceedsNormalWeekly) {
    warnings.push(
      `Tổng giờ làm việc trong tuần (${weeklyHours}h) vượt quá mức bình thường ${MAX_NORMAL_WEEKLY_HOURS} giờ/tuần.`
    );
  }

  return {
    date: targetDateIso,
    weekMonday,
    dailyHours,
    weeklyHours,
    exceedsNormalDaily,
    exceedsNormalWeekly,
    exceedsArt107DailyCap,
    warnings,
  };
}

/**
 * Quy tắc Mục 9: Đơn nghỉ phép đã được duyệt không thể hủy.
 * Chỉ đơn đang chờ duyệt (pending) mới có thể hủy.
 */
export function canCancelShiftRequest(req: ShiftRequest): boolean {
  if (req.kind === "leave" && req.status === "approved") {
    return false;
  }
  return req.status === "pending";
}

