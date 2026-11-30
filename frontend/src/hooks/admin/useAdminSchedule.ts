import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  ADMIN_BOOKINGS_STORAGE_KEY,
  ADMIN_BOOKINGS_SYNC_EVENT,
  AggregatedShiftRequest,
  assignManagerShiftToExpert,
  EXPERT_SYNC_EVENT,
  readAllExpertShiftRequests,
  removeManagerShiftFromExpert,
  updateExpertShiftRequestDecision,
} from "@/utils/clinicalSync";
import {
  readReceptionistLeaveRequests,
  RECEPTIONIST_SYNC_EVENT,
  type ReceptionistLeaveRequest,
} from "@/data/receptionistOpsData";
import {
  buildDefaultBookings,
  type ExtendedBooking,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import {
  buildDefaultCustomShifts,
  type DailyCoverageAlert,
  formatMinutesToTime,
  getDayIndexFromIso,
  getIsoDateLocal,
  isPastDateIso,
  type ManagerCustomShift,
  matchStaffProfile,
  parseTimeToMinutes,
  resolveMatrixBlockForTime,
  type ShiftSlot,
  STAFF_PROFILES,
  type StaffScheduleRole,
  TIME_SLOTS,
  validateCustomShiftRange,
  WORK_END_MIN,
} from "@/components/admin/schedule/scheduleData";

const CUSTOM_SHIFTS_STORAGE_KEY = "animora_schedule_shifts_v3";

function normalizeDateToIso(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const dmy = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return null;
}

function normalizeStartTime(raw?: string): string {
  if (!raw) return "09:00";
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "09:00";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function estimateBookingEndTime(startTime: string, serviceName?: string): string {
  const startMin = parseTimeToMinutes(startTime);
  if (startMin < 0) return "10:00";
  const lower = (serviceName || "").toLowerCase();
  const duration =
    lower.includes("spa") ||
    lower.includes("grooming") ||
    lower.includes("tắm") ||
    lower.includes("cắt tỉa")
      ? 90
      : 60;
  return formatMinutesToTime(Math.min(WORK_END_MIN, startMin + duration));
}

function pickDefaultEditableDate(refDate?: Date): string {
  const base = refDate ?? new Date();
  const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  if (candidate.getDay() === 0) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return getIsoDateLocal(candidate);
}

/**
 * Quản lý Lịch làm việc & Xếp ca chuẩn v1.5:
 * - Gắn ngày thực (YYYY-MM-DD), tổng hợp 3 nguồn: Bookings thật + Nghỉ phép/Đột xuất + Ca bổ sung/Khóa slot.
 * - Cảnh báo độ phủ trực (Trống quầy Lễ tân & Thiếu BS trực khám).
 * - Chặn xung đột 2 chiều theo khoảng [start, end) và đồng bộ ngược sang cổng BS/NVCS.
 */
export function useAdminSchedule() {
  const [customShifts, setCustomShifts] = useState<ManagerCustomShift[]>([]);
  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [staffRequests, setStaffRequests] = useState<AggregatedShiftRequest[]>([]);
  const [receptionistLeaves, setReceptionistLeaves] = useState<ReceptionistLeaveRequest[]>([]);

  const [filterRole, setFilterRole] = useState<"all" | StaffScheduleRole>("all");
  const [filterStaff, setFilterStaff] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"week" | "month">("week");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);

  const [targetDate, setTargetDate] = useState<string>(() => pickDefaultEditableDate());
  const [targetStartTime, setTargetStartTime] = useState<string>("08:00");
  const [targetEndTime, setTargetEndTime] = useState<string>("10:00");
  const [targetStaff, setTargetStaff] = useState<string>(STAFF_PROFILES[0].id);
  const [targetKind, setTargetKind] = useState<"supplemental" | "blocked">("supplemental");
  const [targetReason, setTargetReason] = useState<string>("");
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  const [requestRoleFilter, setRequestRoleFilter] = useState<
    "all" | "care" | "vet" | "pending"
  >("all");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const syncAllStores = useCallback(() => {
    setStaffRequests(readAllExpertShiftRequests());
    setReceptionistLeaves(readReceptionistLeaveRequests());

    const savedBookings = safeGetStorage<ExtendedBooking[]>(
      ADMIN_BOOKINGS_STORAGE_KEY,
      []
    );
    if (Array.isArray(savedBookings) && savedBookings.length > 0) {
      setBookings(savedBookings);
    } else {
      setBookings(buildDefaultBookings());
    }

    const savedCustom = safeGetStorage<ManagerCustomShift[]>(
      CUSTOM_SHIFTS_STORAGE_KEY,
      []
    );
    if (Array.isArray(savedCustom) && savedCustom.length > 0) {
      setCustomShifts(savedCustom);
    } else {
      const seeded = buildDefaultCustomShifts();
      safeSetStorage(CUSTOM_SHIFTS_STORAGE_KEY, seeded);
      setCustomShifts(seeded);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(syncAllStores);
    window.addEventListener(EXPERT_SYNC_EVENT, syncAllStores);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, syncAllStores);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, syncAllStores);
    window.addEventListener("storage", syncAllStores);
    return () => {
      window.removeEventListener(EXPERT_SYNC_EVENT, syncAllStores);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, syncAllStores);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, syncAllStores);
      window.removeEventListener("storage", syncAllStores);
    };
  }, [syncAllStores]);

  // Tổng hợp 3 nguồn thành danh sách ShiftSlot thống nhất theo ngày thực YYYY-MM-DD
  const shifts = useMemo<ShiftSlot[]>(() => {
    const items: ShiftSlot[] = [];

    // Map nhân sự nghỉ theo ngày (date|staffId -> leaveType) để đánh dấu ảnh hưởng
    const leaveLookup = new Map<
      string,
      { isEmergency: boolean; reason: string; leaveType?: ShiftSlot["leaveType"] }
    >();

    // 1. Nguồn Nghỉ phép BS & NVCS đã duyệt / Nghỉ đột xuất (clinicalSync)
    for (const entry of staffRequests) {
      if (entry.request.kind !== "leave" || entry.request.status !== "approved") {
        continue;
      }
      const dateIso = normalizeDateToIso(entry.request.date);
      if (!dateIso) continue;
      const staff = matchStaffProfile({
        doctorId: entry.expertId,
        staffName: entry.profile?.fullName,
      });
      if (!staff) continue;

      const isEmergency = entry.request.leaveType === "emergency";
      leaveLookup.set(`${dateIso}|${staff.id}`, {
        isEmergency,
        reason: entry.request.reason,
        leaveType: entry.request.leaveType,
      });

      items.push({
        id: `leave-${entry.request.id}`,
        date: dateIso,
        dayIndex: getDayIndexFromIso(dateIso),
        timeSlot: TIME_SLOTS[0],
        startTime: "08:00",
        endTime: "17:00",
        staffId: staff.id,
        staffName: staff.name,
        staffRole: staff.role,
        staffColor: staff.color,
        type: isEmergency ? "emergency_leave" : "leave",
        source: "leave",
        leaveType: entry.request.leaveType ?? "rotational",
        reason: entry.request.reason,
        updatedAt: entry.request.createdAt,
      });
    }

    // 2. Nguồn Nghỉ phép Lễ tân đã duyệt (receptionistOpsData)
    for (const recLeave of receptionistLeaves) {
      if (recLeave.status !== "approved") continue;
      const dateIso = normalizeDateToIso(recLeave.date);
      if (!dateIso) continue;
      const staff = matchStaffProfile({
        receptionistStaffId: recLeave.staffId,
        staffName: recLeave.staffName,
      });
      if (!staff) continue;

      leaveLookup.set(`${dateIso}|${staff.id}`, {
        isEmergency: false,
        reason: recLeave.reason,
        leaveType: recLeave.leaveType,
      });

      items.push({
        id: `rec-leave-${recLeave.id}`,
        date: dateIso,
        dayIndex: getDayIndexFromIso(dateIso),
        timeSlot: TIME_SLOTS[0],
        startTime: "08:00",
        endTime: "17:00",
        staffId: staff.id,
        staffName: staff.name,
        staffRole: staff.role,
        staffColor: staff.color,
        type: "leave",
        source: "leave",
        leaveType: recLeave.leaveType,
        reason: recLeave.reason,
        updatedAt: recLeave.createdAt,
      });
    }

    // 3. Nguồn Bookings thật từ animora_bookings_v2 (loại bỏ Đã hủy / Không đến - EC-10)
    const impactedCountByDateStaff = new Map<string, number>();
    for (const b of bookings) {
      if (b.status === "Đã hủy" || b.status === "Không đến") continue;
      const dateIso = normalizeDateToIso(b.date);
      if (!dateIso) continue;
      const staff = matchStaffProfile({
        doctorId: b.doctorId,
        staffName: b.staffName || b.doctorName,
      });
      if (!staff) continue;

      const rawStart = b.startTime || b.timeSlot?.split("-")[0]?.trim();
      const rawEnd = b.endTime || b.timeSlot?.split("-")[1]?.trim();
      const startTime = normalizeStartTime(rawStart);
      const endTime = rawEnd
        ? normalizeStartTime(rawEnd)
        : b.durationMinutes
        ? formatMinutesToTime(
            Math.min(WORK_END_MIN, parseTimeToMinutes(startTime) + b.durationMinutes)
          )
        : estimateBookingEndTime(startTime, b.service);
      const leaveInfo = leaveLookup.get(`${dateIso}|${staff.id}`);
      const isImpacted =
        Boolean(b.needsEmergencyReassign) ||
        (Boolean(leaveInfo) && b.status !== "Hoàn thành");

      if (isImpacted) {
        const key = `${dateIso}|${staff.id}`;
        impactedCountByDateStaff.set(key, (impactedCountByDateStaff.get(key) ?? 0) + 1);
      }

      items.push({
        id: `bk-${b.id}`,
        date: dateIso,
        dayIndex: getDayIndexFromIso(dateIso),
        timeSlot: resolveMatrixBlockForTime(startTime),
        startTime,
        endTime,
        staffId: staff.id,
        staffName: staff.name,
        staffRole: staff.role,
        staffColor: staff.color,
        type: "booked",
        source: "booking",
        bookingId: b.id,
        bookingCode: b.code || b.id,
        bookingStatus: b.status,
        customerName: b.fullName,
        petName: b.petName,
        service: b.service,
        needsEmergencyReassign: isImpacted,
        reason: b.emergencyNote,
      });
    }

    // Cập nhật số booking bị ảnh hưởng ngược lên bản ghi nghỉ phép tương ứng
    for (const item of items) {
      if (item.source === "leave") {
        item.impactedBookingCount =
          impactedCountByDateStaff.get(`${item.date}|${item.staffId}`) ?? 0;
      }
    }

    // 4. Nguồn Ca bổ sung & Khóa slot tạm do QL tạo tay (EC-02: vô hiệu hóa nếu cùng ngày có nghỉ đột xuất/nghỉ phép)
    for (const cs of customShifts) {
      const staff = STAFF_PROFILES.find((s) => s.id === cs.staffId);
      if (!staff) continue;
      const hasLeave = leaveLookup.has(`${cs.date}|${cs.staffId}`);
      items.push({
        id: cs.id,
        date: cs.date,
        dayIndex: getDayIndexFromIso(cs.date),
        timeSlot: resolveMatrixBlockForTime(cs.startTime),
        startTime: cs.startTime,
        endTime: cs.endTime,
        staffId: staff.id,
        staffName: staff.name,
        staffRole: staff.role,
        staffColor: staff.color,
        type: cs.kind === "supplemental" ? "supplemental" : "blocked",
        source: "manager_custom",
        disabledByLeave: hasLeave,
        reason: cs.reason,
        createdBy: cs.createdBy,
        updatedAt: cs.updatedAt,
      });
    }

    return items.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.startTime.localeCompare(b.startTime);
    });
  }, [bookings, customShifts, receptionistLeaves, staffRequests]);

  /** Tính cảnh báo độ phủ cho 1 ngày cụ thể YYYY-MM-DD (BR-SCH-04, BR-SCH-05). */
  const getCoverageAlertForDate = useCallback(
    (dateIso: string): DailyCoverageAlert => {
      const dayIdx = getDayIndexFromIso(dateIso);
      if (dayIdx === 6) {
        return {
          date: dateIso,
          missingVet: false,
          emptyReception: false,
          absentVets: [],
          absentReceptionists: [],
          impactedBookingsCount: 0,
        };
      }

      const dayLeaves = shifts.filter(
        (s) => s.date === dateIso && s.source === "leave"
      );
      const vetProfiles = STAFF_PROFILES.filter((s) => s.role === "vet");
      const recProfiles = STAFF_PROFILES.filter((s) => s.role === "receptionist");

      const absentVets = vetProfiles
        .filter((v) => dayLeaves.some((l) => l.staffId === v.id))
        .map((v) => v.name);
      const absentReceptionists = recProfiles
        .filter((r) => dayLeaves.some((l) => l.staffId === r.id))
        .map((r) => r.name);

      const impactedBookingsCount = shifts.filter(
        (s) =>
          s.date === dateIso &&
          s.type === "booked" &&
          Boolean(s.needsEmergencyReassign)
      ).length;

      return {
        date: dateIso,
        missingVet: vetProfiles.length > 0 && absentVets.length >= vetProfiles.length,
        emptyReception:
          recProfiles.length > 0 && absentReceptionists.length >= recProfiles.length,
        absentVets,
        absentReceptionists,
        impactedBookingsCount,
      };
    },
    [shifts]
  );

  /** Tính 4 chỉ số KPI gọn cho khoảng ngày đang xem (Tuần hoặc Tháng). */
  const getPeriodKpis = useCallback(
    (dateIsos: string[]) => {
      const dateSet = new Set(dateIsos);
      const inRange = shifts.filter((s) => dateSet.has(s.date));
      const totalBookings = inRange.filter((s) => s.type === "booked").length;
      const supplementalCount = inRange.filter(
        (s) => s.type === "supplemental" && !s.disabledByLeave
      ).length;
      const leaveCount = inRange.filter((s) => s.source === "leave").length;

      const alertDates: string[] = [];
      let coverageAlertCount = 0;
      for (const iso of dateIsos) {
        const alert = getCoverageAlertForDate(iso);
        if (
          alert.missingVet ||
          alert.emptyReception ||
          alert.impactedBookingsCount > 0
        ) {
          alertDates.push(iso);
          coverageAlertCount +=
            (alert.missingVet ? 1 : 0) +
            (alert.emptyReception ? 1 : 0) +
            (alert.impactedBookingsCount > 0 ? 1 : 0);
        }
      }

      return {
        totalBookings,
        supplementalCount,
        leaveCount,
        coverageAlertCount,
        alertDates,
      };
    },
    [getCoverageAlertForDate, shifts]
  );

  const openCreateModal = useCallback((presetDateIso?: string) => {
    setEditingShiftId(null);
    setTargetDate(presetDateIso || pickDefaultEditableDate());
    setTargetStartTime("08:00");
    setTargetEndTime("10:00");
    setTargetStaff(STAFF_PROFILES[0].id);
    setTargetKind("supplemental");
    setTargetReason("");
    setConflictWarning(null);
    setIsAddModalOpen(true);
  }, []);

  const openEditModal = useCallback((shift: ShiftSlot) => {
    if (shift.source !== "manager_custom") return;
    if (isPastDateIso(shift.date)) {
      toast.error("Không thể chỉnh sửa ca thuộc ngày đã qua.");
      return;
    }
    setEditingShiftId(shift.id);
    setTargetDate(shift.date);
    setTargetStartTime(shift.startTime);
    setTargetEndTime(shift.endTime);
    setTargetStaff(shift.staffId);
    setTargetKind(shift.type === "blocked" ? "blocked" : "supplemental");
    setTargetReason(shift.reason || "");
    setConflictWarning(null);
    setIsAddModalOpen(true);
  }, []);

  const handleReviewStaffRequest = (
    expertId: string,
    reqId: string,
    staffName: string,
    decision: "approved" | "rejected"
  ) => {
    const note = reviewNotes[reqId];
    updateExpertShiftRequestDecision(expertId, reqId, decision, note);
    setStaffRequests(readAllExpertShiftRequests());
    toast.success(
      decision === "approved"
        ? `Đã duyệt yêu cầu và đồng bộ sang lịch làm việc của ${staffName}!`
        : `Đã từ chối yêu cầu và phản hồi tới ${staffName}.`
    );
  };

  const handleSubmitShift = (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateCustomShiftRange({
      date: targetDate,
      startTime: targetStartTime,
      endTime: targetEndTime,
      staffId: targetStaff,
      kind: targetKind,
      existingItems: shifts,
      ignoreId: editingShiftId ?? undefined,
    });

    if (error) {
      setConflictWarning(error);
      toast.error(error);
      return;
    }

    const staffObj = STAFF_PROFILES.find((s) => s.id === targetStaff)!;
    const nowIso = new Date().toISOString();
    const recordId = editingShiftId ?? `cshift-${Date.now()}`;
    const cleanReason =
      targetReason.trim() ||
      (targetKind === "supplemental"
        ? "Ca bổ sung khi cao điểm"
        : "Khóa slot tạm (họp / bảo trì)");

    const nextRecord: ManagerCustomShift = {
      id: recordId,
      date: targetDate,
      startTime: targetStartTime,
      endTime: targetEndTime,
      staffId: targetStaff,
      kind: targetKind,
      reason: cleanReason,
      createdBy: "Manager",
      updatedAt: nowIso,
    };

    // Nếu sửa đổi nhân sự, gỡ ca cũ khỏi chuyên viên trước đó
    const previousRecord = editingShiftId
      ? customShifts.find((c) => c.id === editingShiftId)
      : undefined;
    if (previousRecord && previousRecord.staffId !== targetStaff) {
      const prevStaff = STAFF_PROFILES.find((s) => s.id === previousRecord.staffId);
      if (prevStaff?.linkedExpertId) {
        removeManagerShiftFromExpert(prevStaff.linkedExpertId, recordId);
      }
    }

    setCustomShifts((prev) => {
      const updated = editingShiftId
        ? prev.map((c) => (c.id === editingShiftId ? nextRecord : c))
        : [...prev, nextRecord];
      safeSetStorage(CUSTOM_SHIFTS_STORAGE_KEY, updated);
      return updated;
    });

    // Đồng bộ đúng ngày YYYY-MM-DD sang cổng Chuyên viên (BS / NVCS)
    if (staffObj.linkedExpertId) {
      const shiftCode =
        parseTimeToMinutes(targetStartTime) < 12 * 60 ? "morning" : "afternoon";
      if (targetKind === "supplemental") {
        assignManagerShiftToExpert(
          staffObj.linkedExpertId,
          targetDate,
          shiftCode,
          "fixed",
          recordId
        );
      } else {
        // Khóa slot tạm không thêm ca nhận khách sang chuyên viên
        removeManagerShiftFromExpert(staffObj.linkedExpertId, recordId);
      }
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(EXPERT_SYNC_EVENT));
    }

    setIsAddModalOpen(false);
    setEditingShiftId(null);
    setConflictWarning(null);
    toast.success(
      editingShiftId
        ? `Đã cập nhật ${targetKind === "supplemental" ? "Ca bổ sung" : "Khóa slot"} cho ${staffObj.name} (${formatDateDdMmYyyy(targetDate)})!`
        : `Đã tạo ${targetKind === "supplemental" ? "Ca bổ sung" : "Khóa slot tạm"} cho ${staffObj.name} ngày ${formatDateDdMmYyyy(targetDate)} (${targetStartTime}–${targetEndTime})!`
    );
  };

  const handleDeleteShift = useCallback(
    (shift: ShiftSlot): boolean => {
      if (shift.source !== "manager_custom") {
        toast.error("Chỉ có thể hủy Ca bổ sung hoặc Khóa slot tạm do Quản lý tạo.");
        return false;
      }
      if (isPastDateIso(shift.date)) {
        toast.error("Không thể hủy ca thuộc ngày đã qua.");
        return false;
      }
      const staffObj = STAFF_PROFILES.find((s) => s.id === shift.staffId);

      setCustomShifts((prev) => {
        const updated = prev.filter((c) => c.id !== shift.id);
        safeSetStorage(CUSTOM_SHIFTS_STORAGE_KEY, updated);
        return updated;
      });

      if (staffObj?.linkedExpertId) {
        removeManagerShiftFromExpert(staffObj.linkedExpertId, shift.id);
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(EXPERT_SYNC_EVENT));
      }

      toast.success(
        `Đã hủy ${shift.type === "supplemental" ? "Ca bổ sung" : "Khóa slot tạm"} của ${shift.staffName} ngày ${formatDateDdMmYyyy(shift.date)}.`
      );
      return true;
    },
    []
  );

  return {
    shifts,
    filterRole,
    setFilterRole,
    filterStaff,
    setFilterStaff,
    viewMode,
    setViewMode,
    isAddModalOpen,
    setIsAddModalOpen,
    editingShiftId,
    targetDate,
    setTargetDate,
    targetStartTime,
    setTargetStartTime,
    targetEndTime,
    setTargetEndTime,
    targetStaff,
    setTargetStaff,
    targetKind,
    setTargetKind,
    targetReason,
    setTargetReason,
    conflictWarning,
    setConflictWarning,
    staffRequests,
    requestRoleFilter,
    setRequestRoleFilter,
    reviewNotes,
    setReviewNotes,
    getCoverageAlertForDate,
    getPeriodKpis,
    openCreateModal,
    openEditModal,
    handleReviewStaffRequest,
    handleSubmitShift,
    handleDeleteShift,
  };
}
