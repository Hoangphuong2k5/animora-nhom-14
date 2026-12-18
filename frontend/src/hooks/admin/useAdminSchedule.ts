import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import type { AggregatedShiftRequest } from "@/sync/clinicalSync";
import {
  buildStaffScheduleProfilesFromRows,
  type DailyCoverageAlert,
  formatMinutesToTime,
  getDayIndexFromIso,
  getIsoDateLocal,
  isPastDateIso,
  mapDbStaffRoleToScheduleRole,
  parseTimeToMinutes,
  resolveMatrixBlockForTime,
  type ShiftSlot,
  STAFF_COLOR_PALETTE,
  type StaffScheduleProfile,
  type StaffScheduleRole,
  TIME_SLOTS,
  validateCustomShiftRange,
  WORK_END_MIN,
} from "@/components/admin/schedule/scheduleData";
import {
  createManagerExtraShiftApi,
  deleteManagerExtraShiftApi,
  fetchManagerBookingsApi,
  fetchManagerExtraShiftsApi,
  fetchManagerLeavesApi,
  fetchManagerStaffApi,
  reviewManagerLeaveApi,
  type ExtraShiftRow,
  type ManagerBookingRow,
  type ManagerLeaveRow,
  type SubordinateStaffRow,
} from "@/services/animora/managerApi";
import type { BookingStatus } from "@/types";

function normalizeDateToIso(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  return null;
}

function normalizeStartTime(raw?: string): string {
  if (!raw) return "09:00";
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "09:00";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function mapSqlBookingStatus(st: string): BookingStatus {
  switch (String(st || "").toUpperCase()) {
    case "PENDING_PAYMENT":
    case "HOLDING":
      return "Giữ chỗ";
    case "EXPIRED":
    case "HOLD_EXPIRED":
      return "Hết hạn giữ chỗ";
    case "CONFIRMED":
      return "Đã xác nhận";
    case "CHECKED_IN":
      return "Đã đến";
    case "IN_PROGRESS":
      return "Đang làm";
    case "COMPLETED":
      return "Hoàn thành";
    case "CANCELLED":
      return "Đã hủy";
    case "NO_SHOW":
      return "Không đến";
    case "NEEDS_REASSIGNMENT":
      return "Cần điều phối";
    default:
      return "Mới";
  }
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
 * Live SQL-backed Schedule & Extra-Shift Manager Hook (`/api/v1/manager/*`).
 */
export function useAdminSchedule() {
  const [bookings, setBookings] = useState<ManagerBookingRow[]>([]);
  const [leaves, setLeaves] = useState<ManagerLeaveRow[]>([]);
  const [extraShifts, setExtraShifts] = useState<ExtraShiftRow[]>([]);
  const [staffRows, setStaffRows] = useState<SubordinateStaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterRole, setFilterRole] = useState<"all" | StaffScheduleRole>("all");
  const [filterStaff, setFilterStaff] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"week" | "month">("week");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);

  const [targetDate, setTargetDate] = useState<string>(() => pickDefaultEditableDate());
  const [targetStartTime, setTargetStartTime] = useState<string>("08:00");
  const [targetEndTime, setTargetEndTime] = useState<string>("10:00");
  const [targetStaff, setTargetStaff] = useState<string>("");
  const [targetKind, setTargetKind] = useState<"supplemental" | "blocked">("supplemental");
  const [targetReason, setTargetReason] = useState<string>("");
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  const [requestRoleFilter, setRequestRoleFilter] = useState<
    "all" | "care" | "vet" | "pending"
  >("all");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const syncAllStores = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bRows, lRows, eRows, sRows] = await Promise.all([
        fetchManagerBookingsApi(),
        fetchManagerLeavesApi(),
        fetchManagerExtraShiftsApi(),
        fetchManagerStaffApi(),
      ]);
      setBookings(bRows);
      setLeaves(lRows);
      setExtraShifts(eRows);
      setStaffRows(sRows);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải lịch làm việc từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void syncAllStores();
    });
    return () => {
      cancelled = true;
    };
  }, [syncAllStores]);

  const staffRequests = useMemo<AggregatedShiftRequest[]>(() => {
    return leaves
      .filter((l) => l.staff_role !== "LT")
      .map((l) => {
        const st = String(l.leave_status || "").toUpperCase();
        return {
          expertId: String(l.staff_user_id),
          profile: {
            id: String(l.staff_user_id),
            fullName: l.staff_name,
            email: l.staff_email || "",
            phone: "",
            avatar: "",
            expertType: l.staff_role === "BS" ? "vet" : "groomer",
            employmentType: "full_time",
            bio: "",
            yearsOfExperience: 3,
            specialties: [],
            certificates: [],
            joinedAt: "2026-01-01",
          },
          request: {
            id: String(l.leave_request_id),
            expertId: String(l.staff_user_id),
            kind: "leave",
            date: String(l.leave_date || "").slice(0, 10),
            reason: l.reason_detail || l.leave_reason_group,
            leaveType:
              String(l.leave_category || "").toUpperCase() === "EMERGENCY"
                ? "emergency"
                : "rotational",
            status:
              st === "APPROVED"
                ? "approved"
                : st === "REJECTED" || st === "CANCELLED"
                  ? "rejected"
                  : "pending",
            exceedsMonthlyLeaveLimit: Boolean(l.is_over_quota_unpaid),
            adminNote: l.review_note || undefined,
            createdAt: l.created_at || new Date().toISOString(),
          },
        };
      });
  }, [leaves]);

  const staffProfiles = useMemo<StaffScheduleProfile[]>(() => {
    const base = buildStaffScheduleProfilesFromRows(staffRows);
    const byId = new Map<string, StaffScheduleProfile>(base.map((p) => [p.id, p]));
    const ensureProfile = (
      userId?: number | null,
      name?: string | null,
      rawRole?: string | null
    ) => {
      if (!userId) return;
      const id = String(userId);
      if (byId.has(id)) return;
      const { role, roleLabel } = mapDbStaffRoleToScheduleRole(rawRole);
      const palette = STAFF_COLOR_PALETTE[byId.size % STAFF_COLOR_PALETTE.length];
      byId.set(id, {
        id,
        linkedExpertId: role !== "receptionist" ? id : undefined,
        receptionistStaffId: role === "receptionist" ? id : undefined,
        role,
        roleLabel,
        name: name?.trim() || `Nhân sự #${id}`,
        color: palette.color,
        bgLight: palette.bgLight,
      });
    };

    for (const l of leaves) {
      ensureProfile(l.staff_user_id, l.staff_name, l.staff_role);
    }
    for (const b of bookings) {
      ensureProfile(b.staff_user_id, b.staff_name, b.staff_role);
    }
    for (const es of extraShifts) {
      ensureProfile(es.staff_user_id, es.staff_name, es.staff_role);
    }

    return Array.from(byId.values());
  }, [bookings, extraShifts, leaves, staffRows]);

  const effectiveTargetStaff =
    targetStaff && staffProfiles.some((p) => p.id === targetStaff)
      ? targetStaff
      : staffProfiles[0]?.id || "";

  const resolveScheduleStaff = useCallback(
    (input: {
      staffUserId?: number | null;
      staffName?: string | null;
      staffRole?: string | null;
    }): StaffScheduleProfile => {
      if (input.staffUserId) {
        const byId = staffProfiles.find((p) => p.id === String(input.staffUserId));
        if (byId) return byId;
      }
      if (input.staffName) {
        const norm = input.staffName.trim().toLowerCase();
        const byName = staffProfiles.find((p) => p.name.trim().toLowerCase() === norm);
        if (byName) return byName;
      }
      const { role, roleLabel } = mapDbStaffRoleToScheduleRole(input.staffRole);
      const fallbackId = input.staffUserId
        ? String(input.staffUserId)
        : input.staffName?.trim() || "unassigned";
      const palette = STAFF_COLOR_PALETTE[0];
      return {
        id: fallbackId,
        role,
        roleLabel,
        name: input.staffName?.trim() || "Chưa phân công",
        color: palette.color,
        bgLight: palette.bgLight,
      };
    },
    [staffProfiles]
  );

  const shifts = useMemo<ShiftSlot[]>(() => {
    const items: ShiftSlot[] = [];
    const leaveLookup = new Map<string, { isEmergency: boolean; reason: string }>();

    for (const l of leaves) {
      if (String(l.leave_status || "").toUpperCase() !== "APPROVED") continue;
      const dateIso = normalizeDateToIso(l.leave_date);
      if (!dateIso) continue;
      const staff = resolveScheduleStaff({
        staffUserId: l.staff_user_id,
        staffName: l.staff_name,
        staffRole: l.staff_role,
      });
      const isEmergency = String(l.leave_category || "").toUpperCase() === "EMERGENCY";
      leaveLookup.set(`${dateIso}|${staff.id}`, {
        isEmergency,
        reason: l.reason_detail,
      });
      items.push({
        id: `leave-${l.leave_request_id}`,
        date: dateIso,
        dayIndex: getDayIndexFromIso(dateIso),
        timeSlot: TIME_SLOTS[0],
        startTime: "08:00",
        endTime: "17:00",
        staffId: staff.id,
        staffName: l.staff_name || staff.name,
        staffRole: staff.role,
        staffColor: staff.color,
        type: isEmergency ? "emergency_leave" : "leave",
        source: "leave",
        leaveType: isEmergency ? "emergency" : "rotational",
        reason: l.reason_detail,
        impactedBookingCount: Number(l.affected_appointments_count ?? 0),
        updatedAt: l.created_at,
      });
    }

    for (const b of bookings) {
      const stUpper = String(b.appointment_status || "").toUpperCase();
      if (stUpper === "CANCELLED" || stUpper === "EXPIRED" || stUpper === "NO_SHOW") {
        continue;
      }
      const dateIso = normalizeDateToIso(b.scheduled_date);
      if (!dateIso) continue;
      const staff = resolveScheduleStaff({
        staffUserId: b.staff_user_id,
        staffName: b.staff_name,
        staffRole: b.staff_role,
      });
      const startTime = normalizeStartTime(b.start_time);
      const endTime = b.end_time
        ? normalizeStartTime(b.end_time)
        : formatMinutesToTime(
            Math.min(
              WORK_END_MIN,
              parseTimeToMinutes(startTime) + Number(b.total_duration_minutes ?? 45)
            )
          );
      const hasLeave = leaveLookup.has(`${dateIso}|${staff.id}`);

      items.push({
        id: `bk-${b.appointment_id}`,
        date: dateIso,
        dayIndex: getDayIndexFromIso(dateIso),
        timeSlot: resolveMatrixBlockForTime(startTime),
        startTime,
        endTime,
        staffId: staff.id,
        staffName: b.staff_name || staff.name,
        staffRole: staff.role,
        staffColor: staff.color,
        type: "booked",
        source: "booking",
        bookingId: String(b.appointment_id),
        bookingCode: b.appointment_code || `DL-${b.appointment_id}`,
        bookingStatus: mapSqlBookingStatus(b.appointment_status),
        customerName: b.customer_name,
        petName: b.pet_name,
        service: b.service_name || "Dịch vụ Animora",
        needsEmergencyReassign:
          stUpper === "NEEDS_REASSIGNMENT" ||
          Boolean(b.pending_reassignment_id) ||
          (hasLeave && stUpper !== "COMPLETED"),
      });
    }

    for (const es of extraShifts) {
      const dateIso = normalizeDateToIso(es.work_date);
      if (!dateIso) continue;
      const staff = resolveScheduleStaff({
        staffUserId: es.staff_user_id,
        staffName: es.staff_name,
        staffRole: es.staff_role,
      });
      const startTime = normalizeStartTime(es.start_time);
      const endTime = normalizeStartTime(es.end_time);
      const hasLeave = leaveLookup.has(`${dateIso}|${staff.id}`);
      const isTempLock =
        String(es.shift_kind || "EXTRA_SHIFT").trim().toUpperCase() === "TEMP_LOCK";

      items.push({
        id: String(es.extra_shift_id),
        date: dateIso,
        dayIndex: getDayIndexFromIso(dateIso),
        timeSlot: resolveMatrixBlockForTime(startTime),
        startTime,
        endTime,
        staffId: staff.id,
        staffName: es.staff_name || staff.name,
        staffRole: staff.role,
        staffColor: staff.color,
        type: isTempLock ? "blocked" : "supplemental",
        source: "manager_custom",
        disabledByLeave: hasLeave,
        reason: es.reason,
        createdBy: "Manager",
        updatedAt: es.created_at,
      });
    }

    return items.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.startTime.localeCompare(b.startTime);
    });
  }, [bookings, extraShifts, leaves, resolveScheduleStaff]);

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
      const dayLeaves = shifts.filter((s) => s.date === dateIso && s.source === "leave");
      const vetProfiles = staffProfiles.filter((s) => s.role === "vet");
      const recProfiles = staffProfiles.filter((s) => s.role === "receptionist");
      const absentVets = vetProfiles
        .filter((v) => dayLeaves.some((l) => l.staffId === v.id))
        .map((v) => v.name);
      const absentReceptionists = recProfiles
        .filter((r) => dayLeaves.some((l) => l.staffId === r.id))
        .map((r) => r.name);
      const impactedBookingsCount = shifts.filter(
        (s) => s.date === dateIso && s.type === "booked" && Boolean(s.needsEmergencyReassign)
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
    [shifts, staffProfiles]
  );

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
        if (alert.missingVet || alert.emptyReception || alert.impactedBookingsCount > 0) {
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

  const openCreateModal = useCallback(
    (presetDateIso?: string) => {
      const defaultStaff =
        staffProfiles.find((p) => p.role !== "receptionist") || staffProfiles[0];
      setEditingShiftId(null);
      setTargetDate(presetDateIso || pickDefaultEditableDate());
      setTargetStartTime("08:00");
      setTargetEndTime("10:00");
      setTargetStaff(defaultStaff?.id || "");
      setTargetKind(defaultStaff?.role === "receptionist" ? "blocked" : "supplemental");
      setTargetReason("");
      setConflictWarning(null);
      setIsAddModalOpen(true);
    },
    [staffProfiles]
  );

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
    _expertId: string,
    reqId: string,
    staffName: string,
    decision: "approved" | "rejected"
  ) => {
    void _expertId;
    const note = reviewNotes[reqId];
    void (async () => {
      try {
        await reviewManagerLeaveApi(reqId, {
          leaveStatus: decision === "approved" ? "APPROVED" : "REJECTED",
          reviewNote: note?.trim() || undefined,
        });
        toast.success(
          decision === "approved"
            ? `Đã duyệt yêu cầu nghỉ phép của ${staffName}!`
            : `Đã từ chối yêu cầu nghỉ phép của ${staffName}.`
        );
        await syncAllStores();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể xử lý đơn nghỉ phép."
        );
      }
    })();
  };

  const handleSubmitShift = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateCustomShiftRange({
      date: targetDate,
      startTime: targetStartTime,
      endTime: targetEndTime,
      staffId: effectiveTargetStaff,
      kind: targetKind,
      existingItems: shifts,
      ignoreId: editingShiftId ?? undefined,
      staffProfiles,
    });
    if (validationErr) {
      setConflictWarning(validationErr);
      toast.error(validationErr);
      return;
    }

    const matchedSqlStaff = staffRows.find(
      (s) => String(s.user_id) === effectiveTargetStaff
    );

    if (!matchedSqlStaff) {
      toast.error("Không tìm thấy nhân sự tương ứng trên máy chủ.");
      return;
    }

    const resolvedReason =
      targetReason.trim() ||
      (targetKind === "supplemental"
        ? "Ca bổ sung khi cao điểm"
        : "Khóa slot tạm (họp / bảo trì)");
    const prevEditingId = editingShiftId;
    const prevExtraShift = prevEditingId
      ? extraShifts.find((es) => String(es.extra_shift_id) === prevEditingId)
      : undefined;

    const resolvedShiftKind: "EXTRA_SHIFT" | "TEMP_LOCK" =
      targetKind === "blocked" ? "TEMP_LOCK" : "EXTRA_SHIFT";
    const kindLabel = targetKind === "blocked" ? "khóa slot tạm" : "ca bổ sung";

    void (async () => {
      let deletedPrevious = false;
      try {
        if (prevEditingId) {
          await deleteManagerExtraShiftApi(prevEditingId);
          deletedPrevious = true;
        }
        await createManagerExtraShiftApi({
          staffUserId: matchedSqlStaff.user_id,
          workDate: targetDate,
          startTime: targetStartTime,
          endTime: targetEndTime,
          shiftKind: resolvedShiftKind,
          reason: resolvedReason,
        });
        setIsAddModalOpen(false);
        setEditingShiftId(null);
        setConflictWarning(null);
        toast.success(
          prevEditingId
            ? `Đã cập nhật ${kindLabel} cho ${matchedSqlStaff.full_name} ngày ${formatDateDdMmYyyy(targetDate)}!`
            : `Đã lưu ${kindLabel} cho ${matchedSqlStaff.full_name} ngày ${formatDateDdMmYyyy(targetDate)}!`
        );
        await syncAllStores();
      } catch (err) {
        if (deletedPrevious && prevExtraShift) {
          await createManagerExtraShiftApi({
            staffUserId: prevExtraShift.staff_user_id,
            workDate: String(prevExtraShift.work_date || "").slice(0, 10),
            startTime: normalizeStartTime(prevExtraShift.start_time),
            endTime: normalizeStartTime(prevExtraShift.end_time),
            shiftKind: prevExtraShift.shift_kind || "EXTRA_SHIFT",
            reason: prevExtraShift.reason || "Khôi phục ca bổ sung",
          }).catch(() => undefined);
          await syncAllStores();
        }
        const msg = err instanceof Error ? err.message : `Không thể lưu ${kindLabel}.`;
        setConflictWarning(msg);
        toast.error(msg);
      }
    })();
  };

  const handleDeleteShift = useCallback(
    (shift: ShiftSlot): boolean => {
      if (shift.source !== "manager_custom") {
        toast.error("Chỉ có thể hủy Ca bổ sung do Quản lý tạo.");
        return false;
      }
      if (isPastDateIso(shift.date)) {
        toast.error("Không thể hủy ca thuộc ngày đã qua.");
        return false;
      }
      void (async () => {
        try {
          await deleteManagerExtraShiftApi(shift.id);
          toast.success(
            `Đã hủy ca bổ sung của ${shift.staffName} ngày ${formatDateDdMmYyyy(shift.date)}.`
          );
          await syncAllStores();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Không thể xóa ca bổ sung.");
        }
      })();
      return true;
    },
    [syncAllStores]
  );

  return {
    shifts,
    staffProfiles,
    loading,
    error,
    reload: syncAllStores,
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
    targetStaff: effectiveTargetStaff,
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
