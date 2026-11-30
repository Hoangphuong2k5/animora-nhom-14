import { SEED_EXPERTS } from "@/data/expertPortalData";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  evaluateMonthlyLeaveQuota,
  isSundayDateIso,
} from "@/utils/expertPolicy";
import type {
  ExpertAppointment,
  ExpertNotification,
  ExpertProfile,
  ExpertShift,
  ExpertStoreState,
  ShiftAssignmentType,
  ShiftCode,
  ShiftRequest,
} from "@/types/expert.type";
import {
  ADMIN_BOOKINGS_STORAGE_KEY,
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_IDS,
  VET_EXPERT_IDS,
  createSyncEntityId,
  readExpertStore,
  writeExpertStore,
} from "./expertStorage";
import {
  removeBookingFromExpertStore,
  syncCustomerBookingToExpertStore,
  syncExpertAppointmentToAdminBookings,
} from "./bookingSync";
import {
  CUSTOM_SHIFTS_STORAGE_KEY,
  appendStaffAuditLog,
  readLiveBookingsSnapshot,
  recordInvalidatedSupplementalShiftsOnLeave,
} from "./staffAuditLog";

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

export interface EmergencyLeaveImpactPreview {
  expertId: string;
  staffName: string;
  date: string;
  usedDaysBefore: number;
  maxDays: number;
  willExceedQuota: boolean;
  hasPendingSameDate: boolean;
  plannedAutoReassign: PlannedBookingReassignment[];
  plannedNeedsCoordination: PlannedBookingReassignment[];
  willLeaveZeroVets: boolean;
  invalidatedSupplementalCount: number;
}

export interface EmergencyLeaveResult {
  ok: boolean;
  error?: string;
  request?: ShiftRequest;
  impactedAppointments: ExpertAppointment[];
  autoReassigned: PlannedBookingReassignment[];
  needsCoordination: PlannedBookingReassignment[];
  exceedsMonthlyLeaveLimit?: boolean;
  mergedPendingLeave?: boolean;
  invalidatedSupplementalCount?: number;
}

function parseHhMmToMin(raw: string): number {
  const match = String(raw || "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return 9 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatMinToHhMm(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

function estimateBookingRange(booking: Record<string, unknown>): {
  startMin: number;
  endMin: number;
  startTime: string;
  endTime: string;
} {
  const startTime = String(booking.startTime || booking.timeSlot || "09:00").slice(0, 5);
  const startMin = parseHhMmToMin(startTime);
  const rawEnd = booking.endTime ? String(booking.endTime).slice(0, 5) : "";
  if (rawEnd && /^\d{2}:\d{2}$/.test(rawEnd)) {
    const endMin = parseHhMmToMin(rawEnd);
    if (endMin > startMin) {
      return { startMin, endMin, startTime, endTime: rawEnd };
    }
  }
  const durationNum = Number(booking.durationMin || booking.totalDurationMin || 0);
  const serviceLower = String(booking.service || booking.serviceName || "").toLowerCase();
  const fallbackDur =
    durationNum > 0
      ? durationNum
      : serviceLower.includes("spa") ||
        serviceLower.includes("tắm") ||
        serviceLower.includes("cắt tỉa")
      ? 90
      : 60;
  const endMin = Math.min(17 * 60, startMin + fallbackDur);
  return {
    startMin,
    endMin,
    startTime,
    endTime: formatMinToHhMm(endMin),
  };
}

function rangesOverlap(s1: number, e1: number, s2: number, e2: number): boolean {
  return s1 < e2 && s2 < e1;
}

function isBookingActiveForReassign(b: Record<string, unknown>): boolean {
  const status = String(b.status || "");
  return (
    status !== "Hoàn thành" &&
    status !== "Đã hủy" &&
    status !== "Không đến" &&
    status !== "Hết hạn giữ chỗ"
  );
}

function countSupplementalCustomShiftsOnDate(
  expertId: string,
  dateIso: string
): number {
  if (typeof window === "undefined") return 0;
  const expertToScheduleId: Record<string, string> = {
    "exp-vet-01": "st-1",
    "exp-spa-01": "st-2",
    "exp-spa-02": "st-3",
    "exp-vet-02": "st-4",
    "exp-vet-03": "st-5",
    "rec-01": "st-6",
  };
  const scheduleStaffId = expertToScheduleId[expertId] || expertId;
  try {
    const raw = window.localStorage.getItem(CUSTOM_SHIFTS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Array<{
      date: string;
      staffId: string;
      kind: string;
    }>;
    if (!Array.isArray(parsed)) return 0;
    return parsed.filter(
      (c) =>
        c.date === dateIso &&
        c.staffId === scheduleStaffId &&
        c.kind === "supplemental"
    ).length;
  } catch {
    return 0;
  }
}

function checkWillLeaveZeroVets(leavingExpertId: string, dateIso: string): boolean {
  if (!leavingExpertId.startsWith("exp-vet-")) return false;
  const remainingActiveVets = VET_EXPERT_IDS.filter((vid) => {
    if (vid === leavingExpertId) return false;
    const pStore = readExpertStore(vid);
    const isOff = pStore.shiftRequests.some(
      (r) => r.kind === "leave" && r.date === dateIso && r.status === "approved"
    );
    return !isOff;
  });
  return remainingActiveVets.length === 0;
}

function simulateReassignmentsForDate(params: {
  expertId: string;
  staffName: string;
  dateIso: string;
  bookings: Array<Record<string, unknown>>;
}): {
  preferredConflicts: PlannedBookingReassignment[];
  plannedReassignments: PlannedBookingReassignment[];
  unassignableBookings: PlannedBookingReassignment[];
} {
  const { expertId, staffName, dateIso, bookings } = params;
  const isVet = expertId.startsWith("exp-vet-");

  // Đồng nghiệp cùng vai trò không có đơn nghỉ đã duyệt hoặc đang chờ duyệt ngày dateIso (v1.5 hold rule)
  const peerIds = EXPERT_IDS.filter(
    (id) =>
      id !== expertId &&
      (isVet ? id.startsWith("exp-vet-") : id.startsWith("exp-spa-"))
  ).filter((peerId) => {
    const pStore = readExpertStore(peerId);
    const hasLeaveOrHold = pStore.shiftRequests.some(
      (r) =>
        r.kind === "leave" &&
        r.date === dateIso &&
        (r.status === "approved" || r.status === "pending")
    );
    return !hasLeaveOrHold;
  });

  // Lưu lịch bận hiện tại + lịch dự kiến vừa gán trong cùng batch để chống đè giờ
  const peerRanges = new Map<string, Array<{ startMin: number; endMin: number }>>();
  const peerDailyCount = new Map<string, number>();

  for (const pid of peerIds) {
    const peerBookings = bookings.filter(
      (b) =>
        String(b.date || "") === dateIso &&
        String(b.doctorId || "") === pid &&
        isBookingActiveForReassign(b)
    );
    peerRanges.set(
      pid,
      peerBookings.map((b) => {
        const r = estimateBookingRange(b);
        return { startMin: r.startMin, endMin: r.endMin };
      })
    );
    peerDailyCount.set(pid, peerBookings.length);
  }

  const targetBookings = bookings
    .filter(
      (b) =>
        String(b.date || "") === dateIso &&
        String(b.doctorId || "") === expertId &&
        isBookingActiveForReassign(b)
    )
    .sort((a, b) =>
      String(a.startTime || a.timeSlot || "09:00").localeCompare(
        String(b.startTime || b.timeSlot || "09:00")
      )
    );

  const preferredConflicts: PlannedBookingReassignment[] = [];
  const plannedReassignments: PlannedBookingReassignment[] = [];
  const unassignableBookings: PlannedBookingReassignment[] = [];

  for (const b of targetBookings) {
    const range = estimateBookingRange(b);
    const baseItem: PlannedBookingReassignment = {
      bookingId: String(b.id || ""),
      bookingCode: String(b.code || b.id || ""),
      startTime: range.startTime,
      endTime: range.endTime,
      serviceName: String(b.service || b.serviceName || "Dịch vụ"),
      petName: String(b.petName || "Thú cưng"),
      customerName: String(b.customerName || "Khách hàng"),
      isPreferredStaff: Boolean(b.isPreferredStaff),
      fromStaffId: expertId,
      fromStaffName: staffName,
    };

    if (baseItem.isPreferredStaff) {
      preferredConflicts.push(baseItem);
      continue;
    }

    const eligible = peerIds
      .filter((pid) => {
        const busy = peerRanges.get(pid) || [];
        return !busy.some((r) =>
          rangesOverlap(range.startMin, range.endMin, r.startMin, r.endMin)
        );
      })
      .map((pid) => ({ pid, count: peerDailyCount.get(pid) ?? 0 }))
      .sort((x, y) =>
        x.count !== y.count ? x.count - y.count : x.pid.localeCompare(y.pid)
      );

    if (eligible.length > 0) {
      const chosenId = eligible[0].pid;
      const chosenStore = readExpertStore(chosenId);
      const chosenName =
        chosenStore.profile?.fullName || SEED_EXPERTS[chosenId]?.fullName || chosenId;
      plannedReassignments.push({
        ...baseItem,
        toStaffId: chosenId,
        toStaffName: chosenName,
      });
      peerRanges.set(chosenId, [
        ...(peerRanges.get(chosenId) || []),
        { startMin: range.startMin, endMin: range.endMin },
      ]);
      peerDailyCount.set(chosenId, (peerDailyCount.get(chosenId) ?? 0) + 1);
    } else {
      unassignableBookings.push(baseItem);
    }
  }

  return { preferredConflicts, plannedReassignments, unassignableBookings };
}

export function readAllExpertProfiles(): ExpertProfile[] {
  return EXPERT_IDS.map((id) => {
    const store = readExpertStore(id);
    return store.profile || SEED_EXPERTS[id];
  });
}

export function readAllExpertShiftRequests(): AggregatedShiftRequest[] {
  const items: AggregatedShiftRequest[] = [];
  for (const expertId of EXPERT_IDS) {
    const store = readExpertStore(expertId);
    const profile = store.profile || SEED_EXPERTS[expertId];
    for (const request of store.shiftRequests) {
      items.push({ expertId, profile, request });
    }
  }
  return items.sort((a, b) =>
    b.request.createdAt.localeCompare(a.request.createdAt)
  );
}

/**
 * BR-STF-02 / Câu 1 Option C:
 * Dry-run xem trước tác động khi Quản lý bấm Duyệt đơn nghỉ phép thường (BS & NVCS).
 * - Chặn duyệt nếu phát sinh lịch chọn đích danh (`isPreferredStaff = true`).
 * - Chặn duyệt nếu có lịch tự gán nhưng hết đồng nghiệp cùng vai trò rảnh thay thế.
 * - Liệt kê chi tiết từng mã `DL-...` sẽ tự chuyển `NV cũ → NV mới` + cảnh báo 0 BS trực / vô hiệu Ca bổ sung.
 */
export function previewRegularLeaveApproval(
  expertId: string,
  reqId: string
): RegularLeaveApprovalPreview | null {
  const store = readExpertStore(expertId);
  const targetReq = store.shiftRequests.find((r) => r.id === reqId);
  if (!targetReq) return null;

  const staffName =
    store.profile?.fullName || SEED_EXPERTS[expertId]?.fullName || expertId;
  const role: "vet" | "care" = expertId.startsWith("exp-vet-") ? "vet" : "care";
  const bookings = readLiveBookingsSnapshot();

  const { preferredConflicts, plannedReassignments, unassignableBookings } =
    simulateReassignmentsForDate({
      expertId,
      staffName,
      dateIso: targetReq.date,
      bookings,
    });

  let canApprove = true;
  let blockReason: string | undefined;

  if (preferredConflicts.length > 0) {
    canApprove = false;
    const codes = preferredConflicts.map((c) => c.bookingCode).join(", ");
    blockReason = `Không thể duyệt nghỉ phép thường: ngày ${formatDateDdMmYyyy(targetReq.date)} có ${preferredConflicts.length} lịch hẹn khách chọn đích danh (+10%: ${codes}). Vui lòng từ chối đơn hoặc xử lý theo quy trình Nghỉ đột xuất.`;
  } else if (unassignableBookings.length > 0) {
    canApprove = false;
    const codes = unassignableBookings.map((c) => c.bookingCode).join(", ");
    blockReason = `Không thể duyệt nghỉ phép thường: hết đồng nghiệp cùng chuyên môn rảnh để nhận thay ${unassignableBookings.length} lịch tự gán (${codes}).`;
  }

  return {
    expertId,
    staffName,
    role,
    reqId,
    date: targetReq.date,
    canApprove,
    blockReason,
    preferredConflicts,
    plannedReassignments,
    unassignableBookings,
    willLeaveZeroVets: checkWillLeaveZeroVets(expertId, targetReq.date),
    invalidatedSupplementalCount: countSupplementalCustomShiftsOnDate(
      expertId,
      targetReq.date
    ),
  };
}

/**
 * Preview tác động trước khi Quản lý bấm tạo Nghỉ đột xuất (BS & NVCS).
 */
export function previewEmergencyLeaveImpact(
  expertId: string,
  dateIso: string
): EmergencyLeaveImpactPreview {
  const store = readExpertStore(expertId);
  const staffName =
    store.profile?.fullName || SEED_EXPERTS[expertId]?.fullName || expertId;
  const hasPendingSameDate = store.shiftRequests.some(
    (r) => r.kind === "leave" && r.date === dateIso && r.status === "pending"
  );
  const requestsWithoutSameDayPending = hasPendingSameDate
    ? store.shiftRequests.filter(
        (r) => !(r.kind === "leave" && r.date === dateIso && r.status === "pending")
      )
    : store.shiftRequests;
  const quotaBefore = evaluateMonthlyLeaveQuota(
    requestsWithoutSameDayPending,
    store.shifts,
    expertId,
    dateIso
  );

  const bookings = readLiveBookingsSnapshot();
  const { preferredConflicts, plannedReassignments, unassignableBookings } =
    simulateReassignmentsForDate({
      expertId,
      staffName,
      dateIso,
      bookings,
    });

  return {
    expertId,
    staffName,
    date: dateIso,
    usedDaysBefore: quotaBefore.usedDays,
    maxDays: quotaBefore.maxDays,
    willExceedQuota: quotaBefore.exceedsOnNewRequest,
    hasPendingSameDate,
    plannedAutoReassign: plannedReassignments,
    plannedNeedsCoordination: [...preferredConflicts, ...unassignableBookings],
    willLeaveZeroVets: checkWillLeaveZeroVets(expertId, dateIso),
    invalidatedSupplementalCount: countSupplementalCustomShiftsOnDate(
      expertId,
      dateIso
    ),
  };
}

/**
 * BR-STF-02: Duyệt / Từ chối đơn nghỉ phép thường của BS & NVCS trong 1 transaction.
 */
export function approveOrRejectExpertLeaveWithResult(
  expertId: string,
  reqId: string,
  decision: "approved" | "rejected",
  adminNote?: string,
  managerName = "Quản lý phòng khám"
): {
  ok: boolean;
  error?: string;
  store?: ExpertStoreState;
  reassignedCount: number;
  invalidatedSupplementalCount: number;
} {
  const store = readExpertStore(expertId);
  const targetReq = store.shiftRequests.find((r) => r.id === reqId);
  if (!targetReq) {
    return {
      ok: false,
      error: "Không tìm thấy đơn đăng ký hoặc đơn đã bị hủy.",
      reassignedCount: 0,
      invalidatedSupplementalCount: 0,
    };
  }

  const staffName =
    store.profile?.fullName || SEED_EXPERTS[expertId]?.fullName || expertId;
  let reassignedCount = 0;
  let invalidatedSupplementalCount = 0;
  let reassignSummary = "";

  if (decision === "approved" && targetReq.kind === "leave") {
    const preview = previewRegularLeaveApproval(expertId, reqId);
    if (preview && !preview.canApprove) {
      return {
        ok: false,
        error:
          preview.blockReason ||
          "Không thể duyệt đơn nghỉ phép do có xung đột lịch hẹn hoặc hết nhân sự thay thế.",
        reassignedCount: 0,
        invalidatedSupplementalCount: 0,
      };
    }

    if (preview && preview.plannedReassignments.length > 0 && typeof window !== "undefined") {
      const bookings = readLiveBookingsSnapshot();
      const planById = new Map(
        preview.plannedReassignments.map((p) => [p.bookingId, p])
      );

      const nextBookings = bookings.map((b) => {
        const plan = planById.get(String(b.id || ""));
        if (!plan || !plan.toStaffId || !plan.toStaffName) return b;
        const reassigned = {
          ...b,
          doctorId: plan.toStaffId,
          doctorName: plan.toStaffName,
          staffName: plan.toStaffName,
          internalNote: `Tự động chuyển ca từ ${staffName} sang ${plan.toStaffName} khi duyệt nghỉ phép thường ngày ${formatDateDdMmYyyy(targetReq.date)}.`,
        };
        removeBookingFromExpertStore(
          expertId,
          plan.bookingCode,
          `Hệ thống tự chuyển ca sang ${plan.toStaffName} khi duyệt đơn nghỉ phép.`
        );
        syncCustomerBookingToExpertStore(
          reassigned as never,
          `Hệ thống (Tự chuyển khi duyệt nghỉ của ${staffName})`
        );
        return reassigned;
      });

      window.localStorage.setItem(
        ADMIN_BOOKINGS_STORAGE_KEY,
        JSON.stringify(nextBookings)
      );
      window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
      reassignedCount = preview.plannedReassignments.length;
      reassignSummary = preview.plannedReassignments
        .map((p) => `${p.bookingCode} → ${p.toStaffName}`)
        .join("; ");
    }
  }

  // Đọc lại store sau khi đã gỡ các booking tự chuyển để không ghi đè
  const freshStore = readExpertStore(expertId);
  const finalNote =
    adminNote?.trim() ||
    (decision === "approved"
      ? reassignedCount > 0
        ? `${managerName} đã duyệt & tự chuyển ${reassignedCount} lịch tự gán (${reassignSummary}).`
        : `${managerName} đã phê duyệt.`
      : `${managerName} từ chối yêu cầu.`);

  const updatedRequests = freshStore.shiftRequests.map((r) =>
    r.id === reqId ? { ...r, status: decision, adminNote: finalNote } : r
  );

  let updatedShifts: ExpertShift[] = [...freshStore.shifts];
  if (decision === "approved" && targetReq.kind === "leave") {
    updatedShifts = updatedShifts.filter(
      (s) =>
        !(
          s.date === targetReq.date &&
          (!targetReq.shift || s.shift === targetReq.shift)
        )
    );
    if (targetReq.leaveType === "rotational") {
      updatedShifts.push({
        id: createSyncEntityId("sh-rot"),
        expertId,
        date: targetReq.date,
        shift: targetReq.shift || "morning",
        shiftType: "rotational_off",
      });
    }
  }

  const notif: ExpertNotification = {
    id: createSyncEntityId("notif-sh"),
    expertId,
    type: "shift_result",
    title: {
      vi:
        decision === "approved"
          ? "Đã duyệt đơn xin nghỉ phép"
          : "Từ chối đơn xin nghỉ phép",
      en:
        decision === "approved"
          ? "Shift request approved"
          : "Shift request rejected",
    },
    body: {
      vi: `Ngày ${formatDateDdMmYyyy(targetReq.date)}: ${finalNote}`,
      en: `Date ${formatDateDdMmYyyy(targetReq.date)}: ${finalNote}`,
    },
    at: "Vừa xong",
    unread: true,
    href: "/expert/schedule",
  };

  const nextStore: ExpertStoreState = {
    ...freshStore,
    shiftRequests: updatedRequests,
    shifts: updatedShifts,
    notifications: [notif, ...freshStore.notifications],
  };
  writeExpertStore(expertId, nextStore);

  if (decision === "approved") {
    invalidatedSupplementalCount = recordInvalidatedSupplementalShiftsOnLeave({
      expertId,
      staffName,
      dateIso: targetReq.date,
      leaveLabel: "Nghỉ phép thường đã duyệt",
      actorName: managerName,
    });
  }

  appendStaffAuditLog({
    category: "leave_regular",
    actionLabel:
      decision === "approved"
        ? "Duyệt đơn nghỉ phép thường (BS/NVCS)"
        : "Từ chối đơn nghỉ phép thường (BS/NVCS)",
    actorId: "manager-01",
    actorName: managerName,
    targetStaffId: expertId,
    targetStaffName: staffName,
    targetRef: reqId,
    beforeState: `Chờ duyệt nghỉ ngày ${formatDateDdMmYyyy(targetReq.date)}`,
    afterState:
      decision === "approved"
        ? `Đã duyệt & khóa slot${reassignedCount > 0 ? ` • Tự chuyển ${reassignedCount} ca (${reassignSummary})` : ""}`
        : "Đã từ chối — nhả trạng thái hold slot",
    reason: finalNote,
  });

  return {
    ok: true,
    store: nextStore,
    reassignedCount,
    invalidatedSupplementalCount,
  };
}

/**
 * Legacy wrapper giữ tương thích với `useAdminSchedule.ts`.
 */
export function updateExpertShiftRequestDecision(
  expertId: string,
  reqId: string,
  decision: "approved" | "rejected",
  adminNote?: string,
  managerName?: string
): ExpertStoreState | null {
  const res = approveOrRejectExpertLeaveWithResult(
    expertId,
    reqId,
    decision,
    adminNote,
    managerName
  );
  return res.ok ? res.store ?? null : null;
}

/**
 * Quy trình Nghỉ đột xuất (Animora v1.5 - Mục 5.2, BR-STF-04, EC-STF-03/04/05):
 * - Chặn Chủ Nhật & ngày quá khứ.
 * - Tự gộp đơn `pending` cùng ngày để tránh trừ đúp quỹ.
 * - Hết 4 ngày/tháng vẫn cho QL tạo và tự gắn cờ "Vượt hạn mức (Nghỉ không lương)".
 * - Khóa slot ngay, vô hiệu Ca bổ sung cùng ngày, tự chuyển lịch tự gán có người thay,
 *   và đẩy lịch đích danh / hết người thay sang `Cần điều phối` (hạn 24h).
 */
export function createEmergencyLeaveByManager(
  expertId: string,
  dateIso: string,
  reason: string,
  managerName = "Quản lý phòng khám"
): EmergencyLeaveResult {
  if (!dateIso) {
    return {
      ok: false,
      error: "Vui lòng chọn ngày nghỉ đột xuất.",
      impactedAppointments: [],
      autoReassigned: [],
      needsCoordination: [],
    };
  }
  const todayIso = getTodayLocalIso();
  if (dateIso < todayIso) {
    return {
      ok: false,
      error: `Không thể tạo nghỉ đột xuất cho ngày đã qua (tối thiểu từ hôm nay ${formatDateDdMmYyyy(todayIso)}).`,
      impactedAppointments: [],
      autoReassigned: [],
      needsCoordination: [],
    };
  }
  if (isSundayDateIso(dateIso)) {
    return {
      ok: false,
      error:
        "Chủ Nhật là ngày nghỉ cố định (T2–T7), không cần tạo nghỉ đột xuất.",
      impactedAppointments: [],
      autoReassigned: [],
      needsCoordination: [],
    };
  }

  const store = readExpertStore(expertId);
  const staffName =
    store.profile?.fullName || SEED_EXPERTS[expertId]?.fullName || expertId;
  const existingApproved = store.shiftRequests.find(
    (r) => r.kind === "leave" && r.date === dateIso && r.status === "approved"
  );
  if (existingApproved) {
    return {
      ok: false,
      error: `${staffName} đã có bản ghi nghỉ phép được duyệt ngày ${formatDateDdMmYyyy(dateIso)}.`,
      impactedAppointments: [],
      autoReassigned: [],
      needsCoordination: [],
    };
  }

  // EC-STF-03: Nếu đã có đơn `pending` cùng ngày -> gộp/thay thế để không trừ đúp quỹ
  const pendingSameDate = store.shiftRequests.find(
    (r) => r.kind === "leave" && r.date === dateIso && r.status === "pending"
  );
  const mergedPendingLeave = Boolean(pendingSameDate);
  const remainingReqs = pendingSameDate
    ? store.shiftRequests.filter((r) => r.id !== pendingSameDate.id)
    : store.shiftRequests;

  // EC-STF-04: Kiểm tra quỹ trước khi tạo; hết 4 ngày vẫn cho tạo và tự gắn cờ Vượt hạn mức (Nghỉ không lương)
  const quotaBefore = evaluateMonthlyLeaveQuota(
    remainingReqs,
    store.shifts,
    expertId,
    dateIso
  );
  const exceedsMonthlyLeaveLimit = quotaBefore.exceedsOnNewRequest;

  // Mô phỏng & xử lý tất cả lịch trên animora_bookings_v2
  const liveBookings = readLiveBookingsSnapshot();
  const { preferredConflicts, plannedReassignments, unassignableBookings } =
    simulateReassignmentsForDate({
      expertId,
      staffName,
      dateIso,
      bookings: liveBookings,
    });
  const needsCoordination = [...preferredConflicts, ...unassignableBookings];
  const autoReassigned = plannedReassignments;

  const nowIso = new Date().toISOString();
  const cleanReason =
    reason.trim() || "Nghỉ đột xuất (đã gọi video call báo Quản lý)";
  const policyWarnings: string[] = [];
  if (exceedsMonthlyLeaveLimit) {
    policyWarnings.push(
      `Vượt hạn mức 4 ngày/tháng (${quotaBefore.usedDays + 1}/4 ngày — Nghỉ không lương) để kế toán đối chiếu cuối tháng.`
    );
  }
  if (mergedPendingLeave) {
    policyWarnings.push(
      "Đã tự động gộp từ đơn nghỉ phép chờ duyệt cùng ngày để tránh trừ đúp quỹ."
    );
  }

  const emergencyReq: ShiftRequest = {
    id: createSyncEntityId("req-emg"),
    expertId,
    kind: "leave",
    leaveType: "emergency",
    date: dateIso,
    shift: undefined,
    reason: cleanReason,
    status: "approved",
    createdAt: nowIso,
    exceedsMonthlyLeaveLimit,
    policyWarnings: policyWarnings.length > 0 ? policyWarnings : undefined,
    adminNote: `${managerName} tạo nghỉ đột xuất — Tự chuyển ${autoReassigned.length} ca · Cần điều phối ${needsCoordination.length} ca.${exceedsMonthlyLeaveLimit ? " [Vượt hạn mức — Nghỉ không lương]" : ""}`,
  };

  // Cập nhật animora_bookings_v2 & cổng chuyên viên thay thế
  if (
    typeof window !== "undefined" &&
    (autoReassigned.length > 0 || needsCoordination.length > 0)
  ) {
    const autoById = new Map(autoReassigned.map((a) => [a.bookingId, a]));
    const coordById = new Map(needsCoordination.map((c) => [c.bookingId, c]));
    const deadlineIso = new Date(Date.now() + 24 * 3_600_000).toISOString();

    const nextBookings = liveBookings.map((b) => {
      const id = String(b.id || "");
      const autoPlan = autoById.get(id);
      if (autoPlan && autoPlan.toStaffId && autoPlan.toStaffName) {
        const reassigned = {
          ...b,
          doctorId: autoPlan.toStaffId,
          doctorName: autoPlan.toStaffName,
          staffName: autoPlan.toStaffName,
          needsEmergencyReassign: false,
          internalNote: `Tự động chuyển ca tự gán sang ${autoPlan.toStaffName} do ${staffName} nghỉ đột xuất (${cleanReason}).`,
        };
        removeBookingFromExpertStore(
          expertId,
          autoPlan.bookingCode,
          `Hệ thống tự chuyển ca sang ${autoPlan.toStaffName} do nghỉ đột xuất.`
        );
        syncCustomerBookingToExpertStore(
          reassigned as never,
          "Hệ thống (Tự chuyển nghỉ đột xuất)"
        );
        return reassigned;
      }

      const coordPlan = coordById.get(id);
      if (coordPlan) {
        return {
          ...b,
          status: "Cần điều phối",
          needsEmergencyReassign: true,
          emergencyDeadlineAt: deadlineIso,
          emergencyNote: coordPlan.isPreferredStaff
            ? `${staffName} nghỉ đột xuất (${cleanReason}) — Đơn chọn đích danh (+10%), vui lòng gọi khách chọn PA1/PA2 trong 24h.`
            : `${staffName} nghỉ đột xuất (${cleanReason}) — Hết đồng nghiệp rảnh thay thế, cần liên hệ khách dời lịch (+Voucher 15%) hoặc hủy miễn phí.`,
        };
      }
      return b;
    });

    window.localStorage.setItem(
      ADMIN_BOOKINGS_STORAGE_KEY,
      JSON.stringify(nextBookings)
    );
    window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
  }

  // Đọc lại store sau khi đã remove các booking tự chuyển
  const freshStore = readExpertStore(expertId);
  const freshRemainingReqs = pendingSameDate
    ? freshStore.shiftRequests.filter((r) => r.id !== pendingSameDate.id)
    : freshStore.shiftRequests;

  const impactedAppointments = freshStore.appointments.filter(
    (a) =>
      a.expertId === expertId &&
      a.status !== "cancelled" &&
      a.status !== "completed" &&
      a.startAt.startsWith(dateIso)
  );

  const updatedShifts = freshStore.shifts.filter((s) => s.date !== dateIso);
  const updatedAppointments = freshStore.appointments.map((a) => {
    if (!impactedAppointments.some((imp) => imp.id === a.id)) return a;
    return {
      ...a,
      cancelRequest: {
        reason: `Nhân sự nghỉ đột xuất ngày ${formatDateDdMmYyyy(dateIso)}: ${cleanReason}`,
        requestedAt: nowIso,
        status: "pending_admin" as const,
      },
      history: [
        ...a.history,
        {
          at: nowIso.slice(0, 16).replace("T", " "),
          status: "cancel_requested" as const,
          note: {
            vi: "Quản lý ghi nhận nghỉ đột xuất — Cần đổi nhân sự thay thế hoặc liên hệ khách dời lịch",
            en: "Manager recorded emergency leave — Needs reassignment",
          },
        },
      ],
    };
  });

  const notif: ExpertNotification = {
    id: createSyncEntityId("notif-emg"),
    expertId,
    type: "shift_result",
    title: {
      vi: "Đã ghi nhận nghỉ đột xuất",
      en: "Emergency leave recorded",
    },
    body: {
      vi: `Ngày ${formatDateDdMmYyyy(dateIso)}: ${cleanReason}. Slot đã khóa và trừ vào quỹ 4 ngày/tháng.${exceedsMonthlyLeaveLimit ? " (Vượt hạn mức — Nghỉ không lương)" : ""}`,
      en: `Date ${formatDateDdMmYyyy(dateIso)}: ${cleanReason}.`,
    },
    at: "Vừa xong",
    unread: true,
    href: "/expert/schedule",
  };

  writeExpertStore(expertId, {
    ...freshStore,
    shiftRequests: [emergencyReq, ...freshRemainingReqs],
    shifts: updatedShifts,
    appointments: updatedAppointments,
    notifications: [notif, ...freshStore.notifications],
  });

  for (const appt of updatedAppointments) {
    if (impactedAppointments.some((imp) => imp.id === appt.id)) {
      syncExpertAppointmentToAdminBookings(appt);
    }
  }

  const invalidatedSupplementalCount =
    recordInvalidatedSupplementalShiftsOnLeave({
      expertId,
      staffName,
      dateIso,
      leaveLabel: "Nghỉ đột xuất",
      actorName: managerName,
    });

  appendStaffAuditLog({
    category: "leave_emergency",
    actionLabel: "Tạo bản ghi Nghỉ đột xuất (BS/NVCS)",
    actorId: "manager-01",
    actorName: managerName,
    targetStaffId: expertId,
    targetStaffName: staffName,
    targetRef: emergencyReq.id,
    beforeState: mergedPendingLeave
      ? `Đơn chờ duyệt ngày ${formatDateDdMmYyyy(dateIso)} • Quỹ ${quotaBefore.usedDays}/4 ngày`
      : `Đang trực ngày ${formatDateDdMmYyyy(dateIso)} • Quỹ ${quotaBefore.usedDays}/4 ngày`,
    afterState: `Đã khóa slot đột xuất • Tự chuyển ${autoReassigned.length} ca · Cần điều phối ${needsCoordination.length} ca${exceedsMonthlyLeaveLimit ? " • Vượt hạn mức (Nghỉ không lương)" : ""}`,
    reason: cleanReason,
    createdAt: nowIso,
  });

  return {
    ok: true,
    request: emergencyReq,
    impactedAppointments,
    autoReassigned,
    needsCoordination,
    exceedsMonthlyLeaveLimit,
    mergedPendingLeave,
    invalidatedSupplementalCount,
  };
}

export function assignManagerShiftToExpert(
  expertId: string,
  dateIso: string,
  shift: ShiftCode,
  shiftType: ShiftAssignmentType,
  customShiftId?: string
): void {
  const store = readExpertStore(expertId);
  const shiftId = customShiftId
    ? `sh-mgr-${customShiftId}`
    : createSyncEntityId("sh-mgr");
  const filtered = store.shifts.filter((s) => s.id !== shiftId);
  const nextShifts: ExpertShift[] = [
    ...filtered,
    {
      id: shiftId,
      expertId,
      date: dateIso,
      shift,
      shiftType,
    },
  ];
  writeExpertStore(expertId, { ...store, shifts: nextShifts });
}

export function removeManagerShiftFromExpert(
  expertId: string,
  customShiftId: string
): void {
  const store = readExpertStore(expertId);
  const shiftId = `sh-mgr-${customShiftId}`;
  const nextShifts = store.shifts.filter((s) => s.id !== shiftId);
  if (nextShifts.length !== store.shifts.length) {
    writeExpertStore(expertId, { ...store, shifts: nextShifts });
  }
}
