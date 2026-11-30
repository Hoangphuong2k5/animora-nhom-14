import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  MAX_MONTHLY_LEAVE_DAYS,
  getCurrentWeekMondayIso,
  isDateInPastWeek,
  isSundayDateIso,
  type MonthlyLeaveQuotaSummary,
  type StaffMonthlyAbsenceDetail,
} from "@/utils/expertPolicy";
import { appendStaffAuditLog } from "@/utils/clinicalSync/staffAuditLog";
import { appendReceptionistAuditLog, dispatchReceptionistSync } from "./storage";
import {
  createAuditLogEntry,
  RECEPTIONIST_STORAGE_KEYS,
  type ReceptionistAuditActionType,
  type ReceptionistLeaveRequest,
  type ReceptionistLeaveType,
  type ReceptionistNotification,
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
  rotational: "Nghỉ luân phiên (Quỹ 4 ngày/tháng)",
  sick: "Nghỉ ốm (Quỹ 4 ngày/tháng)",
  unpaid: "Nghỉ không lương (Quỹ 4 ngày/tháng)",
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
  fullName: "LT. Trần Ngọc Bảo Trâm",
  email: "receptionist@animora.vn",
} as const;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const QUOTA_WARNING_MARKER = "Vượt hạn mức";
let idSequence = 0;

function createUniqueId(prefix: string): string {
  idSequence += 1;
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${Date.now()}-${idSequence.toString(36)}-${rand}`;
}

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
 * Dùng chung cho cả UI (`/receptionist/leave`) và nghiệp vụ (`submitReceptionistLeaveRequest`).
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

/**
 * Tự động đối soát lại cờ vượt quỹ 4 ngày/tháng (`exceedsMonthlyLeaveLimit` & `policyWarnings`)
 * cho toàn bộ đơn trong cùng tháng của một Lễ tân sau mọi biến động (gửi / hủy / duyệt / từ chối / gộp nghỉ gấp).
 * - 4 đơn hiệu lực đầu tiên theo ngày nghỉ → `exceedsMonthlyLeaveLimit = false`.
 * - Từ đơn hiệu lực thứ 5 trở đi → `exceedsMonthlyLeaveLimit = true`.
 * - Đơn đã bị từ chối (`rejected`) → luôn gỡ cờ vượt quỹ.
 */
function reconcileMonthlyLeaveLimitFlags(
  requests: ReceptionistLeaveRequest[],
  staffId: string,
  monthPrefix: string
): ReceptionistLeaveRequest[] {
  const activeInMonth = requests
    .filter(
      (r) =>
        r.staffId === staffId &&
        r.status !== "rejected" &&
        r.date.startsWith(monthPrefix)
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id)
    );

  const rankById = new Map<string, number>();
  activeInMonth.forEach((req, idx) => {
    rankById.set(req.id, idx + 1);
  });

  return requests.map((req) => {
    if (req.staffId !== staffId || !req.date.startsWith(monthPrefix)) {
      return req;
    }

    const baseWarnings = (req.policyWarnings ?? []).filter(
      (w) => !w.includes(QUOTA_WARNING_MARKER)
    );

    if (req.status === "rejected") {
      return {
        ...req,
        exceedsMonthlyLeaveLimit: false,
        policyWarnings: baseWarnings,
      };
    }

    const rank = rankById.get(req.id) ?? 0;
    const exceeds = rank > MAX_MONTHLY_LEAVE_DAYS;
    const nextWarnings = exceeds
      ? [
          ...baseWarnings,
          `Vượt hạn mức ${MAX_MONTHLY_LEAVE_DAYS} ngày/tháng (${rank}/${MAX_MONTHLY_LEAVE_DAYS} ngày — Nghỉ không lương) để kế toán đối chiếu cuối tháng.`,
        ]
      : baseWarnings;

    return {
      ...req,
      exceedsMonthlyLeaveLimit: exceeds,
      policyWarnings: nextWarnings,
    };
  });
}

function recordDualLeaveAudit(params: {
  receptionistAction: ReceptionistAuditActionType;
  receptionistActionLabel: string;
  staffCategory: "leave_regular" | "leave_emergency";
  staffActionLabel: string;
  actorId: string;
  actorName: string;
  targetStaffId: string;
  targetStaffName: string;
  targetRef: string;
  receptionistBeforeState: string;
  receptionistAfterState: string;
  staffBeforeState?: string;
  staffAfterState?: string;
  reason?: string;
  createdAt?: string;
}): void {
  const nowDate = params.createdAt ? new Date(params.createdAt) : new Date();
  appendReceptionistAuditLog(
    createAuditLogEntry({
      action: params.receptionistAction,
      actionLabel: params.receptionistActionLabel,
      actorId: params.actorId,
      actorName: params.actorName,
      targetCode: params.targetRef,
      beforeState: params.receptionistBeforeState,
      afterState: params.receptionistAfterState,
      reason: params.reason,
      now: nowDate,
    })
  );

  appendStaffAuditLog({
    category: params.staffCategory,
    actionLabel: params.staffActionLabel,
    actorId: params.actorId,
    actorName: params.actorName,
    targetStaffId: params.targetStaffId,
    targetStaffName: params.targetStaffName,
    targetRef: params.targetRef,
    beforeState: params.staffBeforeState ?? params.receptionistBeforeState,
    afterState: params.staffAfterState ?? params.receptionistAfterState,
    reason: params.reason,
    createdAt: params.createdAt ?? nowDate.toISOString(),
  });
}

export function readReceptionistLeaveRequests(): ReceptionistLeaveRequest[] {
  return safeGetStorage<ReceptionistLeaveRequest[]>(
    RECEPTIONIST_STORAGE_KEYS.leaveRequests,
    []
  );
}

export function writeReceptionistLeaveRequests(
  requests: ReceptionistLeaveRequest[]
): void {
  safeSetStorage(RECEPTIONIST_STORAGE_KEYS.leaveRequests, requests);
  dispatchReceptionistSync();
}

export function readReceptionistNotifications(
  staffId?: string
): ReceptionistNotification[] {
  const all = safeGetStorage<ReceptionistNotification[]>(
    RECEPTIONIST_STORAGE_KEYS.notifications,
    []
  );
  if (!staffId) return all;
  return all.filter((n) => n.staffId === staffId);
}

export function pushReceptionistNotification(
  input: Omit<ReceptionistNotification, "id" | "createdAt" | "unread">
): ReceptionistNotification {
  const notif: ReceptionistNotification = {
    ...input,
    id: createUniqueId("rec-notif"),
    createdAt: new Date().toISOString(),
    unread: true,
  };
  const current = readReceptionistNotifications();
  safeSetStorage(RECEPTIONIST_STORAGE_KEYS.notifications, [
    notif,
    ...current.slice(0, 49),
  ]);
  dispatchReceptionistSync();
  return notif;
}

export function markAllReceptionistNotificationsRead(staffId: string): void {
  const all = readReceptionistNotifications();
  let changed = false;
  const next = all.map((n) => {
    if (n.staffId === staffId && n.unread) {
      changed = true;
      return { ...n, unread: false };
    }
    return n;
  });
  if (changed) {
    safeSetStorage(RECEPTIONIST_STORAGE_KEYS.notifications, next);
    dispatchReceptionistSync();
  }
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
  const remainingDays = Math.max(0, MAX_MONTHLY_LEAVE_DAYS - usedDays);
  const isAtOrOverLimit = usedDays >= MAX_MONTHLY_LEAVE_DAYS;
  const exceedsOnNewRequest = usedDays + 1 > MAX_MONTHLY_LEAVE_DAYS;

  const warningMessage = exceedsOnNewRequest
    ? `Vượt hạn mức ${MAX_MONTHLY_LEAVE_DAYS} ngày nghỉ/tháng (${usedDays}/${MAX_MONTHLY_LEAVE_DAYS} ngày đã dùng) — đơn sẽ được gắn cờ "Vượt hạn mức (Nghỉ không lương)" gửi Quản lý duyệt.`
    : null;

  return {
    month,
    maxDays: MAX_MONTHLY_LEAVE_DAYS,
    usedDays,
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

/**
 * Lễ tân gửi đơn xin nghỉ phép (Animora v1.5):
 * - Chỉ nhận ngày trong tương lai (từ ngày mai trở đi, T2–T7), chặn quá khứ, hôm nay, Chủ Nhật & trùng ngày.
 * - Lý do nghỉ do Lễ tân tự viết hoàn toàn (`leaveType` là tùy chọn, mặc định `"rotational"` để tương thích bảng Quỹ Quản lý).
 * - KHÔNG chặn theo lịch hẹn khách hàng và KHÔNG khóa slot đặt lịch khách.
 * - Tự động đối soát lại cờ vượt quỹ 4 ngày/tháng cho toàn bộ đơn trong tháng.
 */
export function submitReceptionistLeaveRequest(input: {
  staffId: string;
  staffName: string;
  staffEmail: string;
  date: string;
  leaveType?: Exclude<ReceptionistLeaveType, "emergency">;
  reason: string;
  referenceDateIso?: string;
}): { ok: boolean; error?: string; request?: ReceptionistLeaveRequest } {
  const dateCheck = validateReceptionistRegularLeaveDate(
    input.date,
    input.referenceDateIso
  );
  if (!dateCheck.valid) {
    return { ok: false, error: dateCheck.error };
  }

  const trimmedReason = input.reason.trim();
  if (trimmedReason.length < 4) {
    return {
      ok: false,
      error: "Vui lòng tự viết lý do xin nghỉ (tối thiểu 4 ký tự).",
    };
  }

  const resolvedLeaveType: Exclude<ReceptionistLeaveType, "emergency"> =
    input.leaveType ?? "rotational";

  const current = readReceptionistLeaveRequests();
  const duplicated = current.some(
    (r) =>
      r.staffId === input.staffId &&
      r.date === input.date &&
      r.status !== "rejected"
  );
  if (duplicated) {
    return {
      ok: false,
      error: `Bạn đã có đơn xin nghỉ phép cho ngày ${formatDateDdMmYyyy(input.date)}.`,
    };
  }

  const quotaBefore = evaluateReceptionistMonthlyLeaveQuota(
    current,
    input.staffId,
    input.date
  );
  const nowIso = new Date().toISOString();
  const draftReq: ReceptionistLeaveRequest = {
    id: createUniqueId("rec-leave"),
    staffId: input.staffId,
    staffName: input.staffName,
    staffEmail: input.staffEmail,
    date: input.date,
    leaveType: resolvedLeaveType,
    reason: trimmedReason,
    status: "pending",
    createdAt: nowIso,
    exceedsMonthlyLeaveLimit: false,
    policyWarnings: [
      "Cảnh báo trống quầy — cần Quản lý bố trí người trực thay (không khóa slot đặt lịch khách hàng).",
    ],
  };

  const monthPrefix = input.date.slice(0, 7);
  const reconciled = reconcileMonthlyLeaveLimitFlags(
    [draftReq, ...current],
    input.staffId,
    monthPrefix
  );
  const savedReq = reconciled.find((r) => r.id === draftReq.id) ?? draftReq;

  writeReceptionistLeaveRequests(reconciled);
  recordDualLeaveAudit({
    receptionistAction: "leave_request_submit",
    receptionistActionLabel: "Gửi đơn xin nghỉ phép (Lễ tân)",
    staffCategory: "leave_regular",
    staffActionLabel: "Lễ tân gửi đơn xin nghỉ phép",
    actorId: input.staffId,
    actorName: input.staffName,
    targetStaffId: input.staffId,
    targetStaffName: input.staffName,
    targetRef: savedReq.id,
    receptionistBeforeState: `Quỹ tháng ${quotaBefore.month}: ${quotaBefore.usedDays}/${quotaBefore.maxDays} ngày`,
    receptionistAfterState: `Chờ duyệt nghỉ ngày ${formatDateDdMmYyyy(input.date)}`,
    staffAfterState: `Chờ duyệt nghỉ ngày ${formatDateDdMmYyyy(input.date)} (Không khóa slot khách${savedReq.exceedsMonthlyLeaveLimit ? " • Vượt quỹ" : ""})`,
    reason: trimmedReason,
    createdAt: nowIso,
  });

  return { ok: true, request: savedReq };
}

/**
 * Lễ tân tự hủy đơn xin nghỉ của chính mình khi đơn đang ở trạng thái `pending`,
 * đồng thời tự động đối soát lại cờ vượt quỹ cho các đơn còn lại trong tháng.
 */
export function cancelReceptionistLeaveRequest(
  requestId: string,
  actor: { id: string; name: string }
): { ok: boolean; error?: string } {
  const current = readReceptionistLeaveRequests();
  const target = current.find((r) => r.id === requestId);
  if (!target) {
    return { ok: false, error: "Không tìm thấy đơn xin nghỉ phép." };
  }
  if (target.staffId !== actor.id) {
    return {
      ok: false,
      error: "Bạn chỉ có thể hủy đơn xin nghỉ phép của chính mình.",
    };
  }
  if (target.status !== "pending") {
    return {
      ok: false,
      error: "Chỉ có thể hủy đơn đang ở trạng thái Chờ duyệt.",
    };
  }

  const remaining = current.filter((r) => r.id !== requestId);
  const reconciled = reconcileMonthlyLeaveLimitFlags(
    remaining,
    target.staffId,
    target.date.slice(0, 7)
  );
  writeReceptionistLeaveRequests(reconciled);

  recordDualLeaveAudit({
    receptionistAction: "leave_request_cancel",
    receptionistActionLabel: "Hủy đơn xin nghỉ phép (Chờ duyệt)",
    staffCategory: "leave_regular",
    staffActionLabel: "Lễ tân hủy đơn nghỉ chờ duyệt",
    actorId: actor.id,
    actorName: actor.name,
    targetStaffId: target.staffId,
    targetStaffName: target.staffName,
    targetRef: target.id,
    receptionistBeforeState: `Chờ duyệt nghỉ ngày ${formatDateDdMmYyyy(target.date)}`,
    receptionistAfterState: "Đã hủy đơn bởi Lễ tân",
    staffAfterState: "Đã tự hủy đơn — hoàn lại 1 ngày vào quỹ tháng",
  });

  return { ok: true };
}

/**
 * Quản lý phê duyệt hoặc từ chối đơn xin nghỉ phép của Lễ tân (BR-STF-03).
 * - Chỉ xử lý đơn đang `pending` (chống ghi đè trạng thái đã chốt).
 * - Tự động đối soát lại cờ vượt quỹ tháng khi từ chối.
 * - KHÔNG khóa slot đặt lịch khách hàng; đồng bộ thông báo 2 chiều sang cổng Lễ tân.
 */
export function reviewReceptionistLeaveRequest(
  requestId: string,
  decision: "approved" | "rejected",
  reviewerName: string,
  managerNote?: string,
  coverStaffName?: string
): ReceptionistLeaveRequest | null {
  const current = readReceptionistLeaveRequests();
  const idx = current.findIndex((r) => r.id === requestId);
  if (idx < 0) return null;

  const existing = current[idx];
  if (existing.status !== "pending") {
    return null;
  }

  const nowIso = new Date().toISOString();
  const cleanCover = coverStaffName?.trim() || undefined;
  const noteParts = [
    managerNote?.trim() || "",
    decision === "approved" && cleanCover
      ? `Người trực quầy thay thế: ${cleanCover}`
      : "",
  ].filter(Boolean);
  const finalNote = noteParts.join(" • ") || undefined;

  const updatedDraft: ReceptionistLeaveRequest = {
    ...existing,
    status: decision,
    reviewedBy: reviewerName,
    reviewedAt: nowIso,
    managerNote: finalNote,
    coverStaffName: decision === "approved" ? cleanCover : undefined,
  };

  const next = [...current];
  next[idx] = updatedDraft;
  const reconciled = reconcileMonthlyLeaveLimitFlags(
    next,
    existing.staffId,
    existing.date.slice(0, 7)
  );
  const updated = reconciled.find((r) => r.id === requestId) ?? updatedDraft;

  writeReceptionistLeaveRequests(reconciled);

  pushReceptionistNotification({
    staffId: updated.staffId,
    type: decision === "approved" ? "leave_approved" : "leave_rejected",
    title:
      decision === "approved"
        ? `Quản lý đã duyệt đơn nghỉ ngày ${formatDateDdMmYyyy(updated.date)}`
        : `Quản lý từ chối đơn nghỉ ngày ${formatDateDdMmYyyy(updated.date)}`,
    body:
      decision === "approved"
        ? cleanCover
          ? `Đã bố trí ${cleanCover} trực quầy thay thế. ${managerNote?.trim() || ""}`.trim()
          : managerNote?.trim() ||
            "Đơn đã được phê duyệt (không khóa slot đặt lịch khách)."
        : managerNote?.trim() || "Quầy lễ tân cần đảm bảo nhân sự trực ca.",
    dateIso: updated.date,
  });

  recordDualLeaveAudit({
    receptionistAction: "leave_request_review",
    receptionistActionLabel:
      decision === "approved"
        ? "Quản lý duyệt đơn nghỉ phép Lễ tân"
        : "Quản lý từ chối đơn nghỉ phép Lễ tân",
    staffCategory: "leave_regular",
    staffActionLabel:
      decision === "approved"
        ? "Duyệt đơn nghỉ phép Lễ tân"
        : "Từ chối đơn nghỉ phép Lễ tân",
    actorId: "manager-01",
    actorName: reviewerName,
    targetStaffId: updated.staffId,
    targetStaffName: updated.staffName,
    targetRef: updated.id,
    receptionistBeforeState: `Chờ duyệt nghỉ ngày ${formatDateDdMmYyyy(updated.date)} (${updated.staffName})`,
    receptionistAfterState:
      decision === "approved"
        ? `Đã duyệt nghỉ ngày ${formatDateDdMmYyyy(updated.date)} (Không khóa slot khách${cleanCover ? ` • Trực thay: ${cleanCover}` : ""})`
        : `Từ chối nghỉ ngày ${formatDateDdMmYyyy(updated.date)}`,
    staffBeforeState: `Chờ duyệt nghỉ ngày ${formatDateDdMmYyyy(updated.date)}`,
    staffAfterState:
      decision === "approved"
        ? `Đã duyệt (Không khóa slot khách${cleanCover ? ` • Trực quầy thay: ${cleanCover}` : " • Cần bố trí người trực thay"})`
        : "Đã từ chối đơn — hoàn lại 1 ngày vào quỹ tháng",
    reason: finalNote,
    createdAt: nowIso,
  });

  return updated;
}

/**
 * Quản lý tạo hộ Nghỉ gấp cho Lễ tân (không khóa slot đặt lịch khách hàng):
 * - Chặn Chủ Nhật, chặn ngày quá khứ, bắt buộc nhập Người trực quầy thay thế.
 * - Tự gộp nếu trùng đơn `pending` cùng ngày (chống trừ đúp 2 ngày).
 * - Vẫn cho tạo khi hết quỹ 4 ngày/tháng và tự đối soát lại cờ "Vượt hạn mức (Nghỉ không lương)".
 */
export function createUrgentReceptionistLeaveByManager(input: {
  staffId?: string;
  staffName?: string;
  staffEmail?: string;
  date: string;
  reason: string;
  coverStaffName: string;
  managerName?: string;
}): {
  ok: boolean;
  error?: string;
  request?: ReceptionistLeaveRequest;
  exceedsMonthlyLeaveLimit?: boolean;
  mergedPendingLeave?: boolean;
} {
  const staffId = input.staffId || DEFAULT_RECEPTIONIST_PROFILE.id;
  const staffName = input.staffName || DEFAULT_RECEPTIONIST_PROFILE.fullName;
  const staffEmail = input.staffEmail || DEFAULT_RECEPTIONIST_PROFILE.email;
  const managerName = input.managerName?.trim() || "Quản lý phòng khám";
  const cleanReason = input.reason.trim();
  const cleanCover = input.coverStaffName.trim();

  if (!input.date || !ISO_DATE_PATTERN.test(input.date)) {
    return { ok: false, error: "Vui lòng chọn ngày nghỉ gấp." };
  }
  const todayIso = getTodayLocalIso();
  if (input.date < todayIso) {
    return {
      ok: false,
      error: `Không thể tạo nghỉ gấp cho ngày đã qua (tối thiểu từ hôm nay ${formatDateDdMmYyyy(todayIso)}).`,
    };
  }
  if (isSundayDateIso(input.date)) {
    return {
      ok: false,
      error: "Chủ Nhật là ngày nghỉ cố định (T2–T7), không cần tạo nghỉ gấp.",
    };
  }
  if (!cleanCover) {
    return {
      ok: false,
      error:
        "Vui lòng nhập tên Người trực quầy thay thế để đảm bảo không trống quầy Lễ tân.",
    };
  }
  if (cleanReason.length < 4) {
    return {
      ok: false,
      error: "Vui lòng nhập lý do xác minh nghỉ gấp (tối thiểu 4 ký tự).",
    };
  }

  const current = readReceptionistLeaveRequests();
  const existingApproved = current.find(
    (r) =>
      r.staffId === staffId &&
      r.date === input.date &&
      r.status === "approved"
  );
  if (existingApproved) {
    return {
      ok: false,
      error: `${staffName} đã có bản ghi nghỉ phép được duyệt ngày ${formatDateDdMmYyyy(input.date)}.`,
    };
  }

  const pendingOnSameDate = current.find(
    (r) =>
      r.staffId === staffId &&
      r.date === input.date &&
      r.status === "pending"
  );
  const mergedPendingLeave = Boolean(pendingOnSameDate);
  const remainingWithoutPending = pendingOnSameDate
    ? current.filter((r) => r.id !== pendingOnSameDate.id)
    : current;

  const quotaBefore = evaluateReceptionistMonthlyLeaveQuota(
    remainingWithoutPending,
    staffId,
    input.date
  );
  const nowIso = new Date().toISOString();

  const urgentDraft: ReceptionistLeaveRequest = {
    id: createUniqueId("rec-emg"),
    staffId,
    staffName,
    staffEmail,
    date: input.date,
    leaveType: "emergency",
    reason: cleanReason,
    status: "approved",
    createdAt: nowIso,
    reviewedBy: managerName,
    reviewedAt: nowIso,
    coverStaffName: cleanCover,
    createdByManager: true,
    managerNote: `${managerName} tạo hộ nghỉ gấp • Người trực quầy thay: ${cleanCover}${mergedPendingLeave ? " (đã gộp đơn chờ duyệt cùng ngày)" : ""}`,
    exceedsMonthlyLeaveLimit: false,
    policyWarnings: [
      `Trống quầy Lễ tân — đã bố trí người trực thay: ${cleanCover} (không khóa slot đặt lịch khách).`,
    ],
  };

  const reconciled = reconcileMonthlyLeaveLimitFlags(
    [urgentDraft, ...remainingWithoutPending],
    staffId,
    input.date.slice(0, 7)
  );
  const urgentReq =
    reconciled.find((r) => r.id === urgentDraft.id) ?? urgentDraft;
  const exceedsMonthlyLeaveLimit = Boolean(
    urgentReq.exceedsMonthlyLeaveLimit || quotaBefore.exceedsOnNewRequest
  );

  writeReceptionistLeaveRequests(reconciled);

  pushReceptionistNotification({
    staffId,
    type: "leave_urgent_created",
    title: `Quản lý đã tạo bản ghi nghỉ gấp ngày ${formatDateDdMmYyyy(input.date)}`,
    body: `Lý do: ${cleanReason}. Người trực quầy thay thế: ${cleanCover}.${exceedsMonthlyLeaveLimit ? " (Gắn cờ Vượt hạn mức — Nghỉ không lương)" : ""}`,
    dateIso: input.date,
  });

  recordDualLeaveAudit({
    receptionistAction: "leave_request_review",
    receptionistActionLabel: "Quản lý tạo hộ Nghỉ gấp Lễ tân",
    staffCategory: "leave_emergency",
    staffActionLabel: "Tạo hộ Nghỉ gấp cho Lễ tân (không khóa slot)",
    actorId: "manager-01",
    actorName: managerName,
    targetStaffId: staffId,
    targetStaffName: staffName,
    targetRef: urgentReq.id,
    receptionistBeforeState: `Quỹ tháng ${quotaBefore.month}: ${quotaBefore.usedDays}/${quotaBefore.maxDays} ngày`,
    receptionistAfterState: `Đã duyệt nghỉ gấp ngày ${formatDateDdMmYyyy(input.date)} • Trực quầy thay: ${cleanCover}${exceedsMonthlyLeaveLimit ? " • Vượt quỹ (Không lương)" : ""}`,
    staffBeforeState: mergedPendingLeave
      ? `Đơn chờ duyệt ngày ${formatDateDdMmYyyy(input.date)} • Quỹ ${quotaBefore.usedDays}/${quotaBefore.maxDays}`
      : `Chưa có đơn nghỉ ngày ${formatDateDdMmYyyy(input.date)} • Quỹ ${quotaBefore.usedDays}/${quotaBefore.maxDays}`,
    staffAfterState: `Đã ghi nhận nghỉ gấp • Trực quầy thay: ${cleanCover}${exceedsMonthlyLeaveLimit ? " • Vượt hạn mức (Nghỉ không lương)" : ""}`,
    reason: cleanReason,
    createdAt: nowIso,
  });

  return {
    ok: true,
    request: urgentReq,
    exceedsMonthlyLeaveLimit,
    mergedPendingLeave,
  };
}
