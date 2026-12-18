import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  MAX_MONTHLY_LEAVE_DAYS,
  getCurrentWeekMondayIso,
  isDateInPastWeek,
  isSundayDateIso,
  type MonthlyLeaveQuotaSummary,
  type StaffMonthlyAbsenceDetail,
} from "@/policies/expertPolicy";
import type {
  ReceptionistLeaveRequest,
  ReceptionistLeaveType,
} from "./types";

/**
 * Số ngày báo trước tối thiểu đối với đơn xin nghỉ phép của Lễ tân:
 * chỉ nhận ngày trong tương lai (từ ngày mai trở đi, tức ≥ hôm nay + 1 ngày).
 * Nếu cần nghỉ gấp ngay trong hôm nay, Quản lý tạo hộ "Nghỉ gấp" kèm người trực quầy thay thế.
 */
export const MIN_RECEPTIONIST_LEAVE_ADVANCE_DAYS = 1;

export const RECEPTIONIST_SELF_LEAVE_TYPE_LABELS: Record<
  Exclude<ReceptionistLeaveType, "emergency">,
  string
> = {
  rotational: "Nghỉ luân phiên (Trừ quỹ 4 ngày/tháng)",
  sick: "Nghỉ ốm (Không trừ quỹ tháng)",
  unpaid: "Nghỉ không lương (Không trừ quỹ tháng)",
};

export const RECEPTIONIST_LEAVE_TYPE_LABELS: Record<
  ReceptionistLeaveType,
  string
> = {
  ...RECEPTIONIST_SELF_LEAVE_TYPE_LABELS,
  emergency: "Nghỉ gấp / Đột xuất (QL tạo hộ)",
};

export const DEFAULT_RECEPTIONIST_PROFILE = {
  id: "rec-01",
  fullName: "LT. Phan Thị Đình Thùy",
  email: "receptionist@animora.vn",
} as const;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function resolveTodayIso(referenceDateIso?: string): string {
  return referenceDateIso && ISO_DATE_PATTERN.test(referenceDateIso)
    ? referenceDateIso
    : getTodayLocalIso();
}

function addDaysLocalIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return getTodayLocalIso(dt);
}

/**
 * Tính ngày trong tương lai gần nhất cho đơn xin nghỉ phép của Lễ tân:
 * từ ngày mai trở đi (≥ hôm nay + 1 ngày theo giờ địa phương UTC+7), tự nhảy sang Thứ Hai nếu rơi vào Chủ Nhật.
 */
export function getMinReceptionistLeaveDateIso(
  referenceDateIso?: string
): string {
  const todayIso = resolveTodayIso(referenceDateIso);
  let candidate = addDaysLocalIso(
    todayIso,
    MIN_RECEPTIONIST_LEAVE_ADVANCE_DAYS
  );
  if (isSundayDateIso(candidate)) {
    candidate = addDaysLocalIso(candidate, 1);
  }
  return candidate;
}

/**
 * Kiểm tra tập trung 1 nơi cho ngày xin nghỉ phép của Lễ tân (chỉ nhận ngày trong tương lai T2–T7).
 */
export function validateReceptionistRegularLeaveDate(
  dateIso: string,
  referenceDateIso?: string
): { valid: boolean; error?: string; minDateIso: string } {
  const todayIso = resolveTodayIso(referenceDateIso);
  const minDateIso = getMinReceptionistLeaveDateIso(todayIso);
  const rawAdvanceCutoffIso = addDaysLocalIso(
    todayIso,
    MIN_RECEPTIONIST_LEAVE_ADVANCE_DAYS
  );

  if (!dateIso || !ISO_DATE_PATTERN.test(dateIso)) {
    return {
      valid: false,
      error: "Vui lòng chọn ngày xin nghỉ phép hợp lệ.",
      minDateIso,
    };
  }
  if (isDateInPastWeek(dateIso, todayIso)) {
    const monday = getCurrentWeekMondayIso(todayIso);
    return {
      valid: false,
      error: `Không thể xin nghỉ phép cho tuần đã qua (chỉ nhận ngày trong tương lai từ ${formatDateDdMmYyyy(minDateIso)} trở đi; tuần hiện tại bắt đầu từ ${formatDateDdMmYyyy(monday)}).`,
      minDateIso,
    };
  }
  if (dateIso < todayIso) {
    return {
      valid: false,
      error: `Không thể xin nghỉ phép cho ngày đã qua (chỉ nhận ngày trong tương lai từ ${formatDateDdMmYyyy(minDateIso)} trở đi).`,
      minDateIso,
    };
  }
  if (isSundayDateIso(dateIso)) {
    return {
      valid: false,
      error:
        "Chủ Nhật là ngày nghỉ cố định của phòng khám (chỉ làm Thứ 2 – Thứ 7), không cần gửi đơn xin nghỉ.",
      minDateIso,
    };
  }
  if (dateIso < rawAdvanceCutoffIso) {
    return {
      valid: false,
      error: `Đơn xin nghỉ phép chỉ nhận ngày trong tương lai (từ ${formatDateDdMmYyyy(minDateIso)} trở đi). Nếu cần nghỉ gấp ngay hôm nay, vui lòng báo Quản lý tạo hộ Nghỉ gấp.`,
      minDateIso,
    };
  }

  return { valid: true, minDateIso };
}

export function getReceptionistMonthlyAbsenceDetails(
  requests: ReceptionistLeaveRequest[],
  staffId: string,
  targetMonthIso: string
): StaffMonthlyAbsenceDetail[] {
  const month = targetMonthIso.slice(0, 7);
  return requests
    .filter(
      (r) =>
        r.staffId === staffId &&
        r.status !== "rejected" &&
        r.date.startsWith(month)
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({
      id: r.id,
      date: r.date,
      leaveType: r.leaveType,
      status: r.status === "approved" ? "approved" : "pending",
      reason: r.coverStaffName
        ? `${r.reason} (Trực quầy thay: ${r.coverStaffName})`
        : r.reason,
      exceedsMonthlyLeaveLimit: r.exceedsMonthlyLeaveLimit,
      adminNote: r.managerNote,
    }));
}

/**
 * Đánh giá quỹ nghỉ phép tháng của Lễ tân (tối đa 4 ngày/tháng, reset ngày 01).
 * Khớp 100% 4 nhóm: rotational + (sick + unpaid) + emergency === usedDays === approvedDays + pendingDays.
 */
export function evaluateReceptionistMonthlyLeaveQuota(
  requests: ReceptionistLeaveRequest[],
  staffId: string,
  targetDateIso: string
): MonthlyLeaveQuotaSummary {
  const month = targetDateIso.slice(0, 7);
  const active = requests.filter(
    (r) =>
      r.staffId === staffId &&
      r.status !== "rejected" &&
      r.date.startsWith(month)
  );

  let rotationalDays = 0;
  let sickDays = 0;
  let unpaidDays = 0;
  let emergencyDays = 0;
  let approvedDays = 0;
  let pendingDays = 0;

  for (const r of active) {
    if (r.leaveType === "rotational") rotationalDays += 1;
    else if (r.leaveType === "sick") sickDays += 1;
    else if (r.leaveType === "emergency") emergencyDays += 1;
    else unpaidDays += 1;

    if (r.status === "approved") approvedDays += 1;
    else pendingDays += 1;
  }

  const usedDays = active.length;
  const quotaUsedDays = rotationalDays + emergencyDays;
  const uncappedDays = sickDays + unpaidDays;
  const remainingDays = Math.max(0, MAX_MONTHLY_LEAVE_DAYS - quotaUsedDays);
  const isAtOrOverLimit = quotaUsedDays >= MAX_MONTHLY_LEAVE_DAYS;
  const exceedsOnNewRequest = quotaUsedDays + 1 > MAX_MONTHLY_LEAVE_DAYS;

  const warningMessage = exceedsOnNewRequest
    ? `Đã dùng hết quỹ ${MAX_MONTHLY_LEAVE_DAYS} ngày nghỉ luân phiên/tháng (${quotaUsedDays}/${MAX_MONTHLY_LEAVE_DAYS} ngày). Nếu cần nghỉ thêm, có thể chọn Nghỉ ốm hoặc Nghỉ không lương.`
    : null;

  return {
    month,
    maxDays: MAX_MONTHLY_LEAVE_DAYS,
    usedDays,
    quotaUsedDays,
    uncappedDays,
    approvedDays,
    pendingDays,
    remainingDays,
    absenceCount: usedDays,
    rotationalDays,
    sickDays,
    unpaidDays,
    emergencyDays,
    isAtOrOverLimit,
    exceedsOnNewRequest,
    warningMessage,
  };
}
