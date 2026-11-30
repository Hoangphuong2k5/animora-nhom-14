import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { revertVoucherUsageInStorage } from "@/utils/voucherSync";
import { readAllExpertShiftRequests } from "@/utils/clinicalSync";
import { readLiveSystemSettings } from "@/utils/systemSettingsPolicy";
import {
  getDayIndexFromIso,
  hasTimeOverlap,
  LUNCH_END_MIN,
  LUNCH_START_MIN,
  type ManagerCustomShift,
  parseTimeToMinutes,
  formatMinutesToTime,
  STAFF_PROFILES,
  WORK_END_MIN,
  WORK_START_MIN,
} from "@/components/admin/schedule/scheduleData";
import {
  appendReceptionistAuditLog,
  createAuditLogEntry,
  dispatchReceptionistSync,
} from "@/data/receptionistOpsData";
import type {
  Booking,
  BookingServiceLineItem,
  BookingWeightRangeId,
} from "@/types";

export const MIN_ONLINE_ADVANCE_HOURS = 3;
export const ONLINE_HOLD_MINUTES = 10;
export const CHECKIN_GRACE_MINUTES = 15;
export const COUNTER_DELAY_MINUTES = 30;
export const MAX_COUNTER_DELAY_COUNT = 1;
export const LATE_CANCEL_FEE_RATE = 0.3;
export const PREFERRED_STAFF_SURCHARGE_RATE = 0.1;
export const EMERGENCY_COMPENSATION_DISCOUNT_RATE = 0.15;
export const EMERGENCY_RESPONSE_DEADLINE_HOURS = 24;

export const CUSTOMER_NOTIFICATIONS_KEY = "animora_customer_notifications_v1";
export const CUSTOMER_NOTIFICATIONS_EVENT = "animora_customer_notifications_sync";
const CUSTOM_SHIFTS_STORAGE_KEY = "animora_schedule_shifts_v3";

export interface CustomerPortalNotification {
  id: string;
  phone?: string;
  bookingCode?: string;
  title: string;
  body: string;
  kind: "emergency_update" | "booking_update" | "voucher_issued";
  unread: boolean;
  createdAt: string;
}

export interface SharedCancellationPolicyResult {
  hoursBefore: number;
  isUnder3h: boolean;
  feePercent: number;
  feeAmount: number;
  refundAmount: number;
  nextPaymentState: "paid" | "unpaid" | "partial_fee" | "refunded";
  addsViolation: boolean;
  label: string;
}

/**
 * Bộ Policy Hủy lịch dùng chung 3 cổng (KH ↔ LT ↔ QL) chuẩn v1.5 Module 3.2:
 * - Hủy ≥ 3 giờ: Trả trước hoàn 100% (`refunded`), Trả sau 0đ / 0 violation.
 * - Hủy < 3 giờ: Trả trước giữ 30%, hoàn 70% (`partial_fee`); Trả sau 0đ + 1 violation.
 * - Miễn phạt (`cancelWithoutPenalty`: nghỉ đột xuất / từ chối giá cân mới): hoàn 100%, 0 violation.
 */
export function assessBookingCancellationPolicy(params: {
  startDateTime: Date | null;
  paymentTiming?: "prepaid" | "postpaid";
  isPaid?: boolean;
  price: number;
  cancelWithoutPenalty?: boolean;
  now?: Date;
}): SharedCancellationPolicyResult {
  const now = params.now ?? new Date();
  const safePrice = Math.max(0, Math.round(params.price || 0));
  const isPrepaidPaid = params.paymentTiming === "prepaid" && Boolean(params.isPaid);

  const hoursBefore = params.startDateTime
    ? (params.startDateTime.getTime() - now.getTime()) / 3_600_000
    : Infinity;

  if (params.cancelWithoutPenalty) {
    return {
      hoursBefore,
      isUnder3h: false,
      feePercent: 0,
      feeAmount: 0,
      refundAmount: isPrepaidPaid ? safePrice : 0,
      nextPaymentState: isPrepaidPaid ? "refunded" : "unpaid",
      addsViolation: false,
      label: "Miễn phạt (0đ, 0 violation) — Hoàn 100% nếu đã trả trước",
    };
  }

  const livePolicies = readLiveSystemSettings().policies;
  const thresholdHours = livePolicies.lateCancelThresholdHours;
  const lateFeePct = livePolicies.lateCancelFeePct;
  const isUnder3h = hoursBefore < thresholdHours;

  if (!isUnder3h) {
    return {
      hoursBefore,
      isUnder3h: false,
      feePercent: 0,
      feeAmount: 0,
      refundAmount: isPrepaidPaid ? safePrice : 0,
      nextPaymentState: isPrepaidPaid ? "refunded" : "unpaid",
      addsViolation: false,
      label: isPrepaidPaid
        ? `Hủy trước ≥ ${thresholdHours} giờ — Hoàn 100% tiền đã trả`
        : `Hủy trước ≥ ${thresholdHours} giờ — Miễn phí (0đ, 0 violation)`,
    };
  }

  if (isPrepaidPaid) {
    const feeAmount = Math.round((safePrice * lateFeePct) / 100);
    const refundAmount = Math.max(0, safePrice - feeAmount);
    const refundPct = Math.max(0, 100 - lateFeePct);
    return {
      hoursBefore,
      isUnder3h: true,
      feePercent: lateFeePct,
      feeAmount,
      refundAmount,
      nextPaymentState: lateFeePct > 0 ? "partial_fee" : "refunded",
      addsViolation: false,
      label: `Hủy < ${thresholdHours} giờ (Trả trước) — Giữ ${lateFeePct}% (${feeAmount.toLocaleString("vi-VN")}₫), hoàn ${refundPct}% (${refundAmount.toLocaleString("vi-VN")}₫)`,
    };
  }

  return {
    hoursBefore,
    isUnder3h: true,
    feePercent: 0,
    feeAmount: 0,
    refundAmount: 0,
    nextPaymentState: "unpaid",
    addsViolation: true,
    label: `Hủy < ${thresholdHours} giờ (Trả sau) — 0đ, ghi nhận +1 Violation`,
  };
}

/** Đánh giá đồng hồ đếm ngược 10 phút cho đơn `Giữ chỗ` Online trả trước (BR-BKG-08). */
export function evaluateOnlineHoldCountdown(
  booking: Booking,
  now: Date = new Date()
): {
  isHold: boolean;
  remainingSeconds: number;
  formattedMmSs: string;
  isExpired: boolean;
} {
  if (booking.status !== "Giữ chỗ") {
    return {
      isHold: false,
      remainingSeconds: 0,
      formattedMmSs: "00:00",
      isExpired: false,
    };
  }
  const liveHoldMinutes = readLiveSystemSettings().policies.prepaidHoldMinutes;
  const expiresMs = booking.holdExpiresAt
    ? new Date(booking.holdExpiresAt).getTime()
    : new Date(booking.createdAt).getTime() + liveHoldMinutes * 60_000;
  const diffSec = Math.floor((expiresMs - now.getTime()) / 1000);
  if (Number.isNaN(diffSec) || diffSec <= 0) {
    return {
      isHold: true,
      remainingSeconds: 0,
      formattedMmSs: "00:00",
      isExpired: true,
    };
  }
  const mm = String(Math.floor(diffSec / 60)).padStart(2, "0");
  const ss = String(diffSec % 60).padStart(2, "0");
  return {
    isHold: true,
    remainingSeconds: diffSec,
    formattedMmSs: `${mm}:${ss}`,
    isExpired: false,
  };
}

/**
 * Đánh giá trạng thái Ân hạn 15 phút & Quá 15 phút chưa Check-in (BR-BKG-08, EC-BKG-12).
 * Không áp dụng cho đơn "Làm ngay tại quầy" (`walk_in_now`).
 */
export function evaluateCheckinGraceState(
  booking: Booking,
  now: Date = new Date()
): {
  state: "none" | "grace" | "overdue_15m";
  minutesLate: number;
  graceRemainingMinutes: number;
} {
  if (booking.bookingMode === "walk_in_now") {
    return { state: "none", minutesLate: 0, graceRemainingMinutes: 0 };
  }
  if (booking.status !== "Đã xác nhận" && booking.status !== "Mới") {
    return { state: "none", minutesLate: 0, graceRemainingMinutes: 0 };
  }
  const startRaw = (booking.startTime || booking.timeSlot || "09:00")
    .split(" - ")[0]
    .trim();
  const apptDt = new Date(`${booking.date}T${startRaw}:00`);
  if (Number.isNaN(apptDt.getTime())) {
    return { state: "none", minutesLate: 0, graceRemainingMinutes: 0 };
  }
  const minutesLate = Math.floor((now.getTime() - apptDt.getTime()) / 60_000);
  if (minutesLate < 0) {
    return { state: "none", minutesLate: 0, graceRemainingMinutes: 0 };
  }
  const graceMinutes = readLiveSystemSettings().policies.checkinGraceMinutes;
  if (minutesLate <= graceMinutes) {
    return {
      state: "grace",
      minutesLate,
      graceRemainingMinutes: Math.max(0, graceMinutes - minutesLate),
    };
  }
  return {
    state: "overdue_15m",
    minutesLate,
    graceRemainingMinutes: 0,
  };
}

/**
 * Tự động chuyển trạng thái theo mốc thời gian chuẩn v1.5:
 * 1) Đơn `Giữ chỗ` quá 10 phút -> `Hết hạn giữ chỗ` (nhả slot, 0 violation).
 * 2) Đơn `Đã xác nhận` / `Mới` (trừ `walk_in_now`) quá > 15 phút chưa Check-in & chưa Dời -> tự chuyển `Không đến`:
 *    - Trả trước đã `paid`: `paymentState = partial_fee`, giữ 100% tiền đã trả (`cancellationFee = price`, `refundAmount = 0`).
 *    - Trả sau: `0đ` (tự động tính +1 violation qua `evaluateCustomerViolationStatus`).
 */
export function autoExpireAndMarkNoShowBookings<
  T extends Booking & {
    price?: number;
    paymentStatus?: "paid" | "unpaid" | "partial_fee" | "refunded";
  }
>(
  bookings: T[],
  now: Date = new Date()
): {
  changed: boolean;
  updatedBookings: T[];
  expiredHolds: T[];
  autoNoShows: T[];
} {
  let changed = false;
  const expiredHolds: T[] = [];
  const autoNoShows: T[] = [];
  const nowIso = now.toISOString();

  const updatedBookings = bookings.map((b) => {
    if (b.status === "Giữ chỗ") {
      const hold = evaluateOnlineHoldCountdown(b, now);
      if (hold.isExpired) {
        changed = true;
        if (b.voucherCode) {
          revertVoucherUsageInStorage(
            b.code || b.id,
            "Hết hạn giữ chỗ thanh toán Online sau 10 phút",
            "Hệ thống tự động",
            now
          );
        }
        const next: T = {
          ...b,
          status: "Hết hạn giữ chỗ",
          internalNote: "Tự động hết hạn giữ chỗ sau 10 phút — đã nhả slot.",
        };
        expiredHolds.push(next);
        return next;
      }
      return b;
    }

    const grace = evaluateCheckinGraceState(b, now);
    if (grace.state === "overdue_15m") {
      changed = true;
      const isPrepaidPaid =
        (b.paymentTiming === "prepaid" || b.paymentMethod === "online") &&
        (b.paymentState === "paid" || b.paymentStatus === "paid");
      const price = Math.max(0, Math.round(b.price || b.estimatedPrice || 0));

      const next: T = {
        ...b,
        status: "Không đến",
        noShowMarkedAt: nowIso,
        cancellationFee: isPrepaidPaid ? price : 0,
        refundAmount: 0,
        ...(isPrepaidPaid
          ? {
              paymentState: "partial_fee" as const,
              paymentStatus: "partial_fee" as const,
            }
          : {}),
        cancelReason: isPrepaidPaid
          ? `Tự động chuyển Không đến (quá 15 phút ân hạn chưa Check-in) — Giữ 100% tiền trả trước (${price.toLocaleString("vi-VN")}₫)`
          : "Tự động chuyển Không đến (quá 15 phút ân hạn chưa Check-in) — 0đ, +1 Violation",
        internalNote: `Hệ thống tự động chuyển Không đến lúc ${now.toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
        })} do quá 15 phút ân hạn chưa Check-in.`,
      };
      autoNoShows.push(next);
      return next;
    }

    return b;
  });

  return { changed, updatedBookings, expiredHolds, autoNoShows };
}

/** Đánh giá hạn phản hồi 24 giờ cho ca Nghỉ đột xuất (Module 5.2). */
export function evaluateEmergencyDeadline24h(
  booking: Booking,
  now: Date = new Date()
): {
  hasDeadline: boolean;
  isOverdue: boolean;
  remainingHours: number;
  label: string;
} {
  const isEmergencyPending =
    booking.status === "Cần điều phối" ||
    Boolean((booking as Booking & { needsEmergencyReassign?: boolean }).needsEmergencyReassign);
  if (!isEmergencyPending) {
    return { hasDeadline: false, isOverdue: false, remainingHours: 0, label: "" };
  }
  const deadlineMs = booking.emergencyDeadlineAt
    ? new Date(booking.emergencyDeadlineAt).getTime()
    : new Date(booking.createdAt).getTime() + EMERGENCY_RESPONSE_DEADLINE_HOURS * 3_600_000;
  const diffHours = (deadlineMs - now.getTime()) / 3_600_000;
  if (diffHours <= 0) {
    return {
      hasDeadline: true,
      isOverdue: true,
      remainingHours: 0,
      label: "Đã quá 24h phản hồi — Có thể áp phương án mặc định",
    };
  }
  const wholeHours = Math.floor(diffHours);
  const mins = Math.floor((diffHours - wholeHours) * 60);
  return {
    hasDeadline: true,
    isOverdue: false,
    remainingHours: diffHours,
    label: `Còn ${wholeHours}g ${mins}p trước mốc mặc định 24h`,
  };
}

export interface StaffAllocationCandidate {
  expertId: string;
  staffProfileId: string;
  name: string;
  role: "vet" | "care";
  dailyCount: number;
}

/**
 * Bộ phân bổ nhân sự dùng chung 3 cổng (BR-BKG-04):
 * - Chặn Chủ Nhật, ngoài 08:00–17:00, tràn nghỉ trưa 12:00–13:00.
 * - Đọc đồng bộ:
 *   1. Nghỉ phép đã duyệt / Nghỉ đột xuất & Hold đơn nghỉ thường `Chờ duyệt` (`clinicalSync`)
 *   2. `Khóa slot tạm` (`animora_schedule_shifts_v3`, kind === "blocked")
 *   3. `allBookings` (trạng thái hiệu lực, loại Đã hủy / Không đến / Hết hạn giữ chỗ)
 * - Xếp hạng ưu tiên: Ít ca nhất trong ngày -> Mã nhân viên tăng dần.
 */
export function assignAvailableStaff(params: {
  category: "vet" | "spa";
  dateIso: string;
  startTime: string;
  endTime: string;
  allBookings: Booking[];
  ignoreBookingId?: string;
  preferredStaffId?: string;
  excludeStaffIds?: string[];
}): {
  ok: boolean;
  assignedStaff?: StaffAllocationCandidate;
  availablePool: StaffAllocationCandidate[];
  reason?: string;
} {
  const {
    category,
    dateIso,
    startTime,
    endTime,
    allBookings,
    ignoreBookingId,
    preferredStaffId,
    excludeStaffIds = [],
  } = params;

  if (!dateIso || getDayIndexFromIso(dateIso) === 6) {
    return {
      ok: false,
      availablePool: [],
      reason: "Chủ Nhật là ngày nghỉ cố định toàn trung tâm (chỉ làm việc T2–T7).",
    };
  }

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (
    startMin < WORK_START_MIN ||
    endMin > WORK_END_MIN ||
    endMin <= startMin
  ) {
    return {
      ok: false,
      availablePool: [],
      reason: "Khung giờ phải nằm trong 08:00–17:00.",
    };
  }
  if (hasTimeOverlap(startMin, endMin, LUNCH_START_MIN, LUNCH_END_MIN)) {
    return {
      ok: false,
      availablePool: [],
      reason: "Khung giờ bị tràn vào giờ Nghỉ trưa cố định (12:00–13:00).",
    };
  }

  const targetRole = category === "vet" ? "vet" : "care";
  const excludedSet = new Set(excludeStaffIds);

  // 1. Nhân sự đang nghỉ (approved) hoặc đang bị HOLD vì đơn nghỉ thường `pending` (Module 5.1)
  const leaveBlockedExperts = new Set<string>();
  if (typeof window !== "undefined") {
    try {
      const reqs = readAllExpertShiftRequests();
      for (const entry of reqs) {
        if (
          entry.request.kind === "leave" &&
          entry.request.date === dateIso &&
          (entry.request.status === "approved" ||
            entry.request.status === "pending")
        ) {
          leaveBlockedExperts.add(entry.expertId);
        }
      }
    } catch {
      // ignore in node test if storage absent
    }
  }

  // 2. Khóa slot tạm (blocked) trên /manager/schedule
  const blockedCustomShifts: ManagerCustomShift[] =
    typeof window !== "undefined"
      ? safeGetStorage<ManagerCustomShift[]>(CUSTOM_SHIFTS_STORAGE_KEY, []).filter(
          (c) => c.date === dateIso && c.kind === "blocked"
        )
      : [];

  // 3. Các booking đang hiệu lực trong cùng ngày
  const sameDayActiveBookings = allBookings.filter(
    (b) =>
      b.id !== ignoreBookingId &&
      b.date === dateIso &&
      b.status !== "Đã hủy" &&
      b.status !== "Không đến" &&
      b.status !== "Hết hạn giữ chỗ"
  );

  const roleProfiles = STAFF_PROFILES.filter(
    (p) => p.role === targetRole && Boolean(p.linkedExpertId)
  );

  const candidates: StaffAllocationCandidate[] = [];

  for (const profile of roleProfiles) {
    const expId = profile.linkedExpertId!;
    if (excludedSet.has(expId) || excludedSet.has(profile.id)) continue;
    if (leaveBlockedExperts.has(expId)) continue;

    // Kiểm tra Khóa slot tạm trùng khoảng [startMin, endMin)
    const hasBlockedOverlap = blockedCustomShifts.some((cs) => {
      if (cs.staffId !== profile.id) return false;
      return hasTimeOverlap(
        startMin,
        endMin,
        parseTimeToMinutes(cs.startTime),
        parseTimeToMinutes(cs.endTime)
      );
    });
    if (hasBlockedOverlap) continue;

    // Kiểm tra Booking hiệu lực trùng khoảng [startMin, endMin)
    let dailyCount = 0;
    let hasBookingOverlap = false;
    for (const b of sameDayActiveBookings) {
      if (Array.isArray(b.items) && b.items.length > 0) {
        for (const line of b.items) {
          if (line.status === "cancelled") continue;
          if (line.doctorId === expId) {
            dailyCount += 1;
            const lStart = parseTimeToMinutes(line.startTime);
            const lEnd = parseTimeToMinutes(line.endTime);
            if (hasTimeOverlap(startMin, endMin, lStart, lEnd)) {
              hasBookingOverlap = true;
            }
          }
        }
      } else {
        const matched =
          b.doctorId === expId ||
          (b.doctorName || "").toLowerCase() === profile.name.toLowerCase();
        if (matched) {
          dailyCount += 1;
          const bStartRaw = (b.startTime || b.timeSlot || "09:00")
            .split(" - ")[0]
            .trim();
          const bStart = parseTimeToMinutes(bStartRaw);
          const bEnd = b.endTime
            ? parseTimeToMinutes(b.endTime)
            : bStart + (b.durationMinutes || 60);
          if (hasTimeOverlap(startMin, endMin, bStart, bEnd)) {
            hasBookingOverlap = true;
          }
        }
      }
    }
    if (hasBookingOverlap) continue;

    candidates.push({
      expertId: expId,
      staffProfileId: profile.id,
      name: profile.name,
      role: targetRole,
      dailyCount,
    });
  }

  candidates.sort((a, b) =>
    a.dailyCount !== b.dailyCount
      ? a.dailyCount - b.dailyCount
      : a.expertId.localeCompare(b.expertId)
  );

  if (preferredStaffId) {
    const preferred = candidates.find(
      (c) => c.expertId === preferredStaffId || c.staffProfileId === preferredStaffId
    );
    if (!preferred) {
      return {
        ok: false,
        availablePool: candidates,
        reason:
          "Nhân sự chọn đích danh đang bận, nghỉ phép hoặc bị khóa slot trong khung giờ này.",
      };
    }
    return { ok: true, assignedStaff: preferred, availablePool: candidates };
  }

  if (candidates.length === 0) {
    return {
      ok: false,
      availablePool: [],
      reason: "Không còn nhân sự cùng chuyên môn rảnh trong khung giờ này.",
    };
  }

  return {
    ok: true,
    assignedStaff: candidates[0],
    availablePool: candidates,
  };
}

/**
 * Xếp nối tiếp Multi-Service Line Items trong 1 buổi (BR-BKG-03, EC-BKG-01):
 * - Cấm tràn 12:00–13:00 và quá 17:00.
 * - Cộng phụ phí +10% riêng từng dòng nếu `isPreferredStaff = true`.
 * - Tự gán nhân sự từng dòng qua `assignAvailableStaff()`.
 */
export function buildSequentialMultiServiceItems(params: {
  dateIso: string;
  firstStartTime: string;
  services: Array<{
    serviceSlug: string;
    serviceName: string;
    category: "vet" | "spa";
    durationMinutes: number;
    basePrice: number;
    weightBased?: boolean;
    isPreferredStaff?: boolean;
    preferredStaffId?: string;
  }>;
  allBookings: Booking[];
}): {
  ok: boolean;
  items: BookingServiceLineItem[];
  totalBasePrice: number;
  totalPreferredSurcharge: number;
  grandTotal: number;
  error?: string;
} {
  let cursorMin = parseTimeToMinutes(params.firstStartTime);
  if (cursorMin < WORK_START_MIN || cursorMin >= WORK_END_MIN) {
    return {
      ok: false,
      items: [],
      totalBasePrice: 0,
      totalPreferredSurcharge: 0,
      grandTotal: 0,
      error: "Giờ bắt đầu phải nằm trong khung 08:00–17:00.",
    };
  }

  const items: BookingServiceLineItem[] = [];
  let totalBasePrice = 0;
  let totalPreferredSurcharge = 0;

  for (let i = 0; i < params.services.length; i++) {
    const svc = params.services[i];
    const startMin = cursorMin;
    const endMin = startMin + Math.max(15, svc.durationMinutes || 45);

    if (hasTimeOverlap(startMin, endMin, LUNCH_START_MIN, LUNCH_END_MIN)) {
      return {
        ok: false,
        items: [],
        totalBasePrice: 0,
        totalPreferredSurcharge: 0,
        grandTotal: 0,
        error: `Dịch vụ "${svc.serviceName}" (${formatMinutesToTime(startMin)}–${formatMinutesToTime(endMin)}) bị tràn vào giờ Nghỉ trưa cố định (12:00–13:00). Vui lòng chọn giờ sớm hơn hoặc chuyển sang buổi chiều từ 13:00.`,
      };
    }
    if (endMin > WORK_END_MIN) {
      return {
        ok: false,
        items: [],
        totalBasePrice: 0,
        totalPreferredSurcharge: 0,
        grandTotal: 0,
        error: `Dịch vụ "${svc.serviceName}" kết thúc lúc ${formatMinutesToTime(endMin)}, vượt quá giờ đóng cửa 17:00.`,
      };
    }

    const startTime = formatMinutesToTime(startMin);
    const endTime = formatMinutesToTime(endMin);
    const alloc = assignAvailableStaff({
      category: svc.category,
      dateIso: params.dateIso,
      startTime,
      endTime,
      allBookings: params.allBookings,
      preferredStaffId: svc.isPreferredStaff ? svc.preferredStaffId : undefined,
    });
    if (!alloc.ok || !alloc.assignedStaff) {
      return {
        ok: false,
        items: [],
        totalBasePrice: 0,
        totalPreferredSurcharge: 0,
        grandTotal: 0,
        error: alloc.reason || `Không còn nhân sự rảnh cho "${svc.serviceName}".`,
      };
    }

    const liveSurchargeRate =
      readLiveSystemSettings().policies.preferredStaffSurchargePct / 100;
    const surcharge = svc.isPreferredStaff
      ? Math.round(svc.basePrice * liveSurchargeRate)
      : 0;
    const finalPrice = svc.basePrice + surcharge;

    totalBasePrice += svc.basePrice;
    totalPreferredSurcharge += surcharge;

    items.push({
      id: `item-${Date.now()}-${i}`,
      serviceSlug: svc.serviceSlug,
      serviceName: svc.serviceName,
      category: svc.category,
      durationMinutes: svc.durationMinutes,
      startTime,
      endTime,
      doctorId: alloc.assignedStaff.expertId,
      staffName: alloc.assignedStaff.name,
      isPreferredStaff: Boolean(svc.isPreferredStaff),
      basePrice: svc.basePrice,
      preferredStaffSurcharge: surcharge,
      finalPrice,
      status: "pending",
      weightBased: svc.weightBased,
    });

    cursorMin = endMin;
  }

  return {
    ok: true,
    items,
    totalBasePrice,
    totalPreferredSurcharge,
    grandTotal: totalBasePrice + totalPreferredSurcharge,
  };
}

/** Gửi thông báo đa cổng tới Cổng Khách hàng và Nhật ký Quầy Lễ tân khi điều phối Nghỉ đột xuất. */
/** Đẩy thông báo trực tiếp tới Chuông Thông Báo của Khách hàng (dùng chung cho QL & LT). */
export function pushCustomerPortalNotification(params: {
  bookingCode: string;
  customerPhone: string;
  title: string;
  body: string;
  kind?: CustomerPortalNotification["kind"];
}): void {
  if (typeof window === "undefined") return;
  const prev = safeGetStorage<CustomerPortalNotification[]>(
    CUSTOMER_NOTIFICATIONS_KEY,
    []
  );
  const nextNotif: CustomerPortalNotification = {
    id: `cnotif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    phone: params.customerPhone,
    bookingCode: params.bookingCode,
    title: params.title,
    body: params.body,
    kind: params.kind ?? "booking_update",
    unread: true,
    createdAt: new Date().toISOString(),
  };
  safeSetStorage(CUSTOMER_NOTIFICATIONS_KEY, [nextNotif, ...prev].slice(0, 100));
  window.dispatchEvent(new Event(CUSTOMER_NOTIFICATIONS_EVENT));
}

export function pushCrossPortalBookingNotification(params: {
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  title: string;
  body: string;
  kind?: CustomerPortalNotification["kind"];
  actorName?: string;
}): void {
  if (typeof window === "undefined") return;

  // 1. Đẩy sang Cổng Khách hàng
  pushCustomerPortalNotification({
    bookingCode: params.bookingCode,
    customerPhone: params.customerPhone,
    title: params.title,
    body: params.body,
    kind: params.kind ?? "emergency_update",
  });

  // 2. Đồng bộ ghi nhận sang Nhật ký Quầy Lễ tân
  try {
    appendReceptionistAuditLog(
      createAuditLogEntry({
        action: "booking_emergency_sync",
        actionLabel: params.title,
        actorName: params.actorName || "Quản lý phòng khám",
        targetCode: params.bookingCode,
        customerName: params.customerName,
        customerPhone: params.customerPhone,
        beforeState: "Cần điều phối (Nghỉ đột xuất)",
        afterState: params.body,
      })
    );
    dispatchReceptionistSync();
  } catch {
    // ignore receptionist log error
  }
}

export function generateEmergencyVoucherCode(bookingCode?: string): string {
  const suffix = (bookingCode || `${Date.now()}`).replace(/[^A-Z0-9]/gi, "").slice(-4).toUpperCase();
  return `ANIMORA15-${suffix || "CARE"}`;
}

export function computePa1PriceBreakdown(params: {
  totalPrice: number;
  isPreferredStaff?: boolean;
  preferredStaffSurcharge?: number;
}): {
  basePrice: number;
  refundedPreferredSurcharge: number;
  compensationDiscount15: number;
  finalPrice: number;
} {
  const livePolicies = readLiveSystemSettings().policies;
  const compRate = livePolicies.leaveEmergencyCompensationPct / 100;
  const surchargeMultiplier = 1 + livePolicies.preferredStaffSurchargePct / 100;
  const total = Math.max(0, Math.round(params.totalPrice || 0));
  if (params.isPreferredStaff) {
    const inferredSurcharge =
      typeof params.preferredStaffSurcharge === "number" &&
      params.preferredStaffSurcharge > 0
        ? params.preferredStaffSurcharge
        : Math.round(total - total / surchargeMultiplier);
    const basePrice = Math.max(0, total - inferredSurcharge);
    const compensationDiscount15 = Math.round(basePrice * compRate);
    return {
      basePrice,
      refundedPreferredSurcharge: inferredSurcharge,
      compensationDiscount15,
      finalPrice: Math.max(0, basePrice - compensationDiscount15),
    };
  }
  const compensationDiscount15 = Math.round(total * compRate);
  return {
    basePrice: total,
    refundedPreferredSurcharge: 0,
    compensationDiscount15,
    finalPrice: Math.max(0, total - compensationDiscount15),
  };
}

/**
 * Chuẩn hóa / tự sửa các đơn đã áp dụng PA1 (`emergencyResolution === "pa1_reassigned"`)
 * còn lưu trạng thái cũ trong `localStorage` (ví dụ `isPreferredStaff` vẫn `true` hoặc thiếu tách giá PA1):
 * - Gỡ `isPreferredStaff = false` và `preferredStaffSurcharge = 0` trên đơn & `items[]`.
 * - Khôi phục chính xác `pa1OriginalBasePrice`, `pa1OriginalTotalPrice`, `pa1RefundedPreferredSurcharge`, `pa1CompensationDiscount15`.
 * - Nếu là đơn trả trước đã `paid`, tự điền `refundAmount = refundedPreferredSurcharge + compensationDiscount15`.
 */
export function normalizePa1BookingPricing<
  T extends Booking & {
    price?: number;
    paymentStatus?: "paid" | "unpaid" | "partial_fee" | "refunded";
    emergencyResolution?: "pa1_reassigned" | "pa2_rescheduled" | "cancelled_refund";
    serviceChanges?: Array<{ priceDiff?: number; note?: string }>;
  }
>(booking: T): T {
  if (booking.emergencyResolution !== "pa1_reassigned") {
    return booking;
  }

  const finalPrice = Math.max(
    0,
    Math.round(booking.price ?? booking.estimatedPrice ?? 0)
  );
  const itemsBaseSum =
    Array.isArray(booking.items) && booking.items.length > 0
      ? booking.items.reduce(
          (sum, li) => sum + Math.max(0, Math.round(li.basePrice || 0)),
          0
        )
      : 0;

  const basePrice =
    typeof booking.pa1OriginalBasePrice === "number" &&
    booking.pa1OriginalBasePrice > 0
      ? booking.pa1OriginalBasePrice
      : itemsBaseSum > 0
      ? itemsBaseSum
      : Math.round(finalPrice / (1 - EMERGENCY_COMPENSATION_DISCOUNT_RATE));

  const discount15 =
    typeof booking.pa1CompensationDiscount15 === "number" &&
    booking.pa1CompensationDiscount15 > 0
      ? booking.pa1CompensationDiscount15
      : Math.max(0, basePrice - finalPrice);

  const pa1Change = [...(booking.serviceChanges || [])]
    .reverse()
    .find(
      (c) =>
        (c.note || "").toLowerCase().includes("pa1") ||
        typeof c.priceDiff === "number"
    );

  let refundedPreferred =
    typeof booking.pa1RefundedPreferredSurcharge === "number"
      ? booking.pa1RefundedPreferredSurcharge
      : 0;

  if (
    typeof booking.pa1RefundedPreferredSurcharge !== "number" &&
    pa1Change &&
    typeof pa1Change.priceDiff === "number" &&
    pa1Change.priceDiff < 0
  ) {
    refundedPreferred = Math.max(
      0,
      Math.round(Math.abs(pa1Change.priceDiff) - discount15)
    );
  } else if (
    typeof booking.pa1RefundedPreferredSurcharge !== "number" &&
    booking.isPreferredStaff
  ) {
    refundedPreferred = Math.round(basePrice * PREFERRED_STAFF_SURCHARGE_RATE);
  }

  const originalTotal =
    typeof booking.pa1OriginalTotalPrice === "number" &&
    booking.pa1OriginalTotalPrice > 0
      ? booking.pa1OriginalTotalPrice
      : basePrice + refundedPreferred;

  const wasPaid =
    booking.paymentState === "paid" || booking.paymentStatus === "paid";
  const isPrepaid =
    booking.paymentTiming === "prepaid" || booking.paymentMethod === "online";
  const expectedRefund =
    wasPaid && isPrepaid ? refundedPreferred + discount15 : 0;

  const normalizedItems = booking.items?.map((li) => {
    const liBase = Math.max(0, Math.round(li.basePrice || 0));
    const liDiscount =
      typeof li.pa1DiscountAmount === "number" && li.pa1DiscountAmount > 0
        ? li.pa1DiscountAmount
        : Math.max(
            0,
            liBase -
              Math.round(liBase * (1 - EMERGENCY_COMPENSATION_DISCOUNT_RATE))
          );
    const liFinal = Math.max(0, liBase - liDiscount);
    return {
      ...li,
      isPreferredStaff: false,
      preferredStaffSurcharge: 0,
      pa1DiscountAmount: liDiscount,
      finalPrice: liFinal,
    };
  });

  const needsPatch =
    booking.isPreferredStaff !== false ||
    booking.preferredStaffSurcharge !== 0 ||
    booking.pa1OriginalBasePrice !== basePrice ||
    booking.pa1OriginalTotalPrice !== originalTotal ||
    booking.pa1RefundedPreferredSurcharge !== refundedPreferred ||
    booking.pa1CompensationDiscount15 !== discount15 ||
    (expectedRefund > 0 && booking.refundAmount !== expectedRefund) ||
    Boolean(
      booking.items?.some(
        (li) =>
          li.isPreferredStaff !== false ||
          li.preferredStaffSurcharge !== 0 ||
          typeof li.pa1DiscountAmount !== "number"
      )
    );

  if (!needsPatch) {
    return booking;
  }

  return {
    ...booking,
    isPreferredStaff: false,
    preferredStaffSurcharge: 0,
    originalEstimatedPrice: booking.originalEstimatedPrice || originalTotal,
    pa1OriginalBasePrice: basePrice,
    pa1OriginalTotalPrice: originalTotal,
    pa1RefundedPreferredSurcharge: refundedPreferred,
    pa1CompensationDiscount15: discount15,
    ...(expectedRefund > 0 ? { refundAmount: expectedRefund } : {}),
    ...(typeof booking.adjustedPrice === "number"
      ? { adjustedPrice: finalPrice }
      : {}),
    ...(normalizedItems ? { items: normalizedItems } : {}),
  };
}
