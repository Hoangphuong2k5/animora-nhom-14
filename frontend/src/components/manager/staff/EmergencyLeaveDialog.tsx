"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Info,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import { isSundayDateIso } from "@/policies/expertPolicy";
import {
  createManagerEmergencyLeaveApi,
  fetchManagerBookingsApi,
  fetchManagerExtraShiftsApi,
  fetchManagerLeavesApi,
  fetchManagerStaffApi,
  type ExtraShiftRow,
  type ManagerBookingRow,
  type ManagerLeaveRow,
  type SubordinateStaffRow,
} from "@/services/animora/managerApi";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ExpertProfile } from "@/types/expert.type";
import type { EmergencyCreatedBannerData } from "./ImpactedAppointmentsBanner";

interface EmergencyLeaveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expertProfiles: ExpertProfile[];
  managerDisplayName?: string;
  onCreated: (result: EmergencyCreatedBannerData) => void;
}

const COVER_STAFF_PRESETS = [
  "Quản lý phòng khám (trực quầy hỗ trợ)",
  "Phan Thị Đình Thùy (hỗ trợ quầy luân phiên)",
  "Nguyễn Văn Tuấn Anh (hỗ trợ quầy luân phiên)",
];

export function EmergencyLeaveDialog({
  open,
  onOpenChange,
  expertProfiles,
  managerDisplayName = "Quản lý phòng khám",
  onCreated,
}: EmergencyLeaveDialogProps) {
  const dateInputRef = useRef<HTMLInputElement>(null);
  const [todayIso, setTodayIso] = useState<string>("");
  const [allStaff, setAllStaff] = useState<SubordinateStaffRow[]>([]);
  const [allLeaves, setAllLeaves] = useState<ManagerLeaveRow[]>([]);
  const [allBookings, setAllBookings] = useState<ManagerBookingRow[]>([]);
  const [allExtraShifts, setAllExtraShifts] = useState<ExtraShiftRow[]>([]);
  const [staffId, setStaffId] = useState<string>("");
  const [date, setDate] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [coverStaffName, setCoverStaffName] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  void managerDisplayName;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const t = getTodayLocalIso();
      setTodayIso(t);
      setDate((prev) => prev || t);
    });
    if (open) {
      void Promise.all([
        fetchManagerStaffApi(),
        fetchManagerLeavesApi().catch(() => [] as ManagerLeaveRow[]),
        fetchManagerBookingsApi().catch(() => [] as ManagerBookingRow[]),
        fetchManagerExtraShiftsApi().catch(() => [] as ExtraShiftRow[]),
      ])
        .then(([rows, leaves, bookings, extraShifts]) => {
          if (cancelled) return;
          setAllStaff(rows);
          setAllLeaves(leaves);
          setAllBookings(bookings);
          setAllExtraShifts(extraShifts);
          if (rows.length > 0) {
            setStaffId((prev) => prev || String(rows[0].user_id));
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [open]);

  const staffOptions = useMemo(() => {
    if (allStaff.length > 0) {
      return allStaff.map((s) => ({
        id: String(s.user_id),
        fullName: s.full_name,
        role: (s.staff_role === "BS"
          ? "vet"
          : s.staff_role === "LT"
            ? "receptionist"
            : "care") as "vet" | "care" | "receptionist",
        roleLabel:
          s.staff_role === "BS"
            ? "Bác sĩ thú y"
            : s.staff_role === "LT"
              ? "Lễ tân"
              : "NV Chăm sóc",
      }));
    }
    return expertProfiles.map((p) => ({
      id: p.id,
      fullName: p.fullName,
      role: (p.expertType === "vet" ? "vet" : "care") as
        | "vet"
        | "care"
        | "receptionist",
      roleLabel: p.expertType === "vet" ? "Bác sĩ thú y" : "NV Chăm sóc",
    }));
  }, [allStaff, expertProfiles]);

  const selectedStaff =
    staffOptions.find((s) => s.id === staffId) ?? staffOptions[0];
  const isReceptionist = selectedStaff?.role === "receptionist";
  const isPastDate = Boolean(todayIso && date && date < todayIso);
  const isSunday = Boolean(date && isSundayDateIso(date));

  const expertPreview = useMemo(() => {
    if (!open || !selectedStaff || isReceptionist || !date || isPastDate || isSunday) {
      return null;
    }
    const ym = date.slice(0, 7);
    const usedDaysBefore = allLeaves.filter(
      (l) =>
        String(l.staff_user_id) === selectedStaff.id &&
        String(l.leave_status || "").toUpperCase() === "APPROVED" &&
        String(l.leave_date || "").slice(0, 7) === ym
    ).length;
    const hasPendingSameDate = allLeaves.some(
      (l) =>
        String(l.staff_user_id) === selectedStaff.id &&
        String(l.leave_status || "").toUpperCase() === "PENDING" &&
        String(l.leave_date || "").slice(0, 10) === date
    );
    const roleCode = selectedStaff.role === "vet" ? "BS" : "NVCS";
    const approvedLeaveOnDate = new Set(
      allLeaves
        .filter(
          (l) =>
            String(l.leave_date || "").slice(0, 10) === date &&
            String(l.leave_status || "").toUpperCase() === "APPROVED"
        )
        .map((l) => String(l.staff_user_id))
    );
    const freePeers = allStaff.filter(
      (s) =>
        s.staff_role === roleCode &&
        Boolean(s.is_active) &&
        String(s.user_id) !== selectedStaff.id &&
        !approvedLeaveOnDate.has(String(s.user_id))
    );
    const dayBookings = allBookings.filter(
      (b) =>
        String(b.scheduled_date || "").slice(0, 10) === date &&
        !["CANCELLED", "NO_SHOW", "HOLD_EXPIRED", "COMPLETED"].includes(
          String(b.appointment_status || "").toUpperCase()
        )
    );
    const staffDayBookings = dayBookings.filter(
      (b) => String(b.staff_user_id ?? "") === selectedStaff.id
    );
    const plannedAutoReassign: ManagerBookingRow[] = [];
    const plannedNeedsCoordination: ManagerBookingRow[] = [];
    for (const b of staffDayBookings) {
      const isPref =
        Boolean(b.is_preferred_staff) || Number(b.preferred_surcharge_total ?? 0) > 0;
      if (isPref || freePeers.length === 0) {
        plannedNeedsCoordination.push(b);
      } else {
        plannedAutoReassign.push(b);
      }
    }
    const invalidatedSupplementalCount = allExtraShifts.filter(
      (es) =>
        String(es.staff_user_id) === selectedStaff.id &&
        String(es.work_date || "").slice(0, 10) === date
    ).length;

    return {
      usedDaysBefore,
      maxDays: 4,
      willExceedQuota: usedDaysBefore >= 4,
      hasPendingSameDate,
      willLeaveZeroVets: roleCode === "BS" && freePeers.length === 0,
      plannedAutoReassign,
      plannedNeedsCoordination,
      invalidatedSupplementalCount,
    };
  }, [
    open,
    selectedStaff,
    isReceptionist,
    date,
    isPastDate,
    isSunday,
    allLeaves,
    allStaff,
    allBookings,
    allExtraShifts,
  ]);

  const recPreview = useMemo(() => {
    if (!open || !selectedStaff || !isReceptionist || !date || isPastDate || isSunday) {
      return null;
    }
    const ym = date.slice(0, 7);
    const usedDaysBefore = allLeaves.filter(
      (l) =>
        String(l.staff_user_id) === selectedStaff.id &&
        String(l.leave_status || "").toUpperCase() === "APPROVED" &&
        String(l.leave_date || "").slice(0, 7) === ym
    ).length;
    const hasPendingSameDate = allLeaves.some(
      (l) =>
        String(l.staff_user_id) === selectedStaff.id &&
        String(l.leave_status || "").toUpperCase() === "PENDING" &&
        String(l.leave_date || "").slice(0, 10) === date
    );
    return {
      usedDaysBefore,
      maxDays: 4,
      willExceedQuota: usedDaysBefore >= 4,
      hasPendingSameDate,
    };
  }, [open, selectedStaff, isReceptionist, date, isPastDate, isSunday, allLeaves]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPastDate || isSunday || !selectedStaff || submitting) return;

    const numericStaffId = Number(selectedStaff.id);
    if (!Number.isFinite(numericStaffId) || numericStaffId <= 0) {
      toast.error("Mã nhân sự không hợp lệ.");
      return;
    }

    setSubmitting(true);
    try {
      const cleanCoverName = coverStaffName.trim();
      const created = await createManagerEmergencyLeaveApi({
        staffUserId: numericStaffId,
        leaveDate: date,
        leaveReasonGroup: "EMERGENCY",
        reasonDetail: reason.trim(),
        ...(isReceptionist ? { replacementStaffNote: cleanCoverName } : {}),
      });
      onCreated({
        staffName: selectedStaff.fullName,
        role: selectedStaff.role,
        date,
        autoReassigned: (created?.autoReassigned || []).map((a) => {
          const [startTime = "09:00", endTime = "10:00"] = String(
            a.timeSlot || ""
          )
            .split("-")
            .map((s) => s.trim());
          return {
            bookingId: a.bookingId,
            bookingCode: a.bookingCode,
            customerName: a.customerName,
            petName: a.petName,
            serviceName: a.serviceName,
            timeSlot: a.timeSlot,
            startTime,
            endTime,
            isPreferredStaff: false,
            fromStaffId: selectedStaff.id,
            fromStaffName: selectedStaff.fullName,
            toStaffId: "",
            toStaffName: a.newStaffName || "Đồng nghiệp",
          };
        }),
        needsCoordination: (created?.needsCoordination || []).map((n) => {
          const [startTime = "09:00", endTime = "10:00"] = String(
            n.timeSlot || ""
          )
            .split("-")
            .map((s) => s.trim());
          return {
            bookingId: n.bookingId,
            bookingCode: n.bookingCode,
            customerName: n.customerName,
            petName: n.petName,
            serviceName: n.serviceName,
            timeSlot: n.timeSlot,
            startTime,
            endTime,
            isPreferredStaff: true,
            fromStaffId: selectedStaff.id,
            fromStaffName: selectedStaff.fullName,
            reason: n.reason,
          };
        }),
        exceedsMonthlyLeaveLimit: Boolean(created?.isOverQuotaUnpaid),
        mergedPendingLeave: Boolean(created?.mergedPendingLeave),
        invalidatedSupplementalCount: Number(created?.invalidatedExtraShifts ?? 0),
        ...(isReceptionist ? { coverStaffName: coverStaffName.trim() } : {}),
      });
      setReason("");
      setCoverStaffName("");
      onOpenChange(false);
      toast.success(
        `Đã tạo Nghỉ đột xuất cho ${selectedStaff.fullName}!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể tạo bản ghi nghỉ đột xuất."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    !submitting &&
    Boolean(selectedStaff) &&
    !isPastDate &&
    !isSunday &&
    reason.trim().length >= 4 &&
    (!isReceptionist || coverStaffName.trim().length >= 2);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <ShieldAlert className="w-4 h-4" />
            Ghi Nhận Nghỉ Đột Xuất / Nghỉ Gấp
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            BS/NVCS gọi video call báo Quản lý → khóa slot ngay, tự chuyển ca tự gán và đưa ca đích danh/hết người thay vào Cần điều phối (24h). Với Lễ tân: tạo hộ nghỉ gấp kèm người trực thay (không khóa slot khách).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {/* Staff selector */}
          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground block">
              Nhân sự (Bác sĩ · NV Chăm sóc · Lễ tân) *
            </label>
            <Select
              value={staffId}
              onValueChange={(val) => {
                if (val) setStaffId(val);
              }}
            >
              <SelectTrigger className="w-full h-9 rounded-xl text-xs font-semibold">
                <SelectValue>
                  {selectedStaff
                    ? `${selectedStaff.fullName} (${selectedStaff.roleLabel})`
                    : "Chọn nhân sự"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {staffOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.fullName} ({s.roleLabel})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Date picker */}
          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground block">
              Ngày nghỉ (Cả ngày, T2–T7, từ hôm nay trở đi) *
            </label>
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                const input = dateInputRef.current;
                if (!input) return;
                if (typeof input.showPicker === "function") {
                  input.showPicker();
                } else {
                  input.focus();
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  const input = dateInputRef.current;
                  if (input && typeof input.showPicker === "function") {
                    input.showPicker();
                  }
                }
              }}
              className="relative w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs font-bold flex items-center justify-between cursor-pointer hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors"
            >
              <span className="font-mono text-zinc-900 dark:text-foreground">
                {date ? formatDateDdMmYyyy(date) : "dd-MM-yyyy"}
              </span>
              <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                ref={dateInputRef}
                type="date"
                required
                min={todayIso}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Chọn ngày nghỉ đột xuất"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>

            {isPastDate && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                Không thể tạo nghỉ đột xuất cho ngày đã qua (chọn từ {formatDateDdMmYyyy(todayIso)} trở đi).
              </p>
            )}
            {isSunday && !isPastDate && (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                Chủ Nhật là ngày nghỉ cố định toàn trung tâm (T2–T7), không cần tạo nghỉ đột xuất.
              </p>
            )}
          </div>

          {/* Live Quota & Impact Preview */}
          {!isPastDate && !isSunday && expertPreview && (
            <div className="p-3 rounded-xl border border-zinc-200/80 dark:border-border bg-zinc-50/90 dark:bg-muted/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-zinc-800 dark:text-foreground">
                  Xem trước tác động ({formatDateDdMmYyyy(date)})
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    expertPreview.willExceedQuota
                      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                      : "bg-zinc-200/80 text-zinc-700 dark:bg-muted dark:text-zinc-200"
                  }`}
                >
                  Quỹ tháng: {expertPreview.usedDaysBefore}/{expertPreview.maxDays} ngày
                </span>
              </div>

              {expertPreview.willExceedQuota && (
                <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-800 dark:text-rose-300 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Đã hết quỹ 4 ngày/tháng — hệ thống <strong>vẫn cho tạo</strong> và tự gắn cờ{" "}
                    <strong>Vượt hạn mức (Nghỉ không lương)</strong> để kế toán đối chiếu.
                  </span>
                </div>
              )}

              {expertPreview.hasPendingSameDate && (
                <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-[11px] text-sky-800 dark:text-sky-300 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Nhân sự đang có đơn nghỉ phép thường chờ duyệt cùng ngày này — hệ thống sẽ{" "}
                    <strong>tự gộp thành Nghỉ đột xuất</strong> (chỉ trừ 1 ngày quỹ).
                  </span>
                </div>
              )}

              {expertPreview.willLeaveZeroVets && (
                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-300 flex items-start gap-1.5 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Cảnh báo độ phủ: Ngày {formatDateDdMmYyyy(date)} sẽ còn <strong>0 Bác sĩ trực khám</strong>.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <div className="p-2 rounded-lg bg-white dark:bg-card border border-zinc-200/70 dark:border-border">
                  <div className="text-[10px] text-zinc-500">Tự chuyển đồng nghiệp</div>
                  <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    {expertPreview.plannedAutoReassign.length} ca tự gán
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-card border border-zinc-200/70 dark:border-border">
                  <div className="text-[10px] text-zinc-500">Chuyển Cần điều phối (24h)</div>
                  <div className="font-extrabold text-rose-600 dark:text-rose-400">
                    {expertPreview.plannedNeedsCoordination.length} ca đích danh / hết người
                  </div>
                </div>
              </div>

              {expertPreview.invalidatedSupplementalCount > 0 && (
                <div className="text-[11px] text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    Tự động vô hiệu {expertPreview.invalidatedSupplementalCount} Ca bổ sung cao điểm cùng ngày.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Receptionist Preview & Mandatory Cover Staff */}
          {!isPastDate && !isSunday && isReceptionist && recPreview && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sky-900 dark:text-sky-200">
                    Tạo hộ Nghỉ gấp Lễ tân (Không khóa slot khách)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      recPreview.willExceedQuota
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                        : "bg-white dark:bg-card text-sky-700 dark:text-sky-300"
                    }`}
                  >
                    Quỹ tháng: {recPreview.usedDaysBefore}/{recPreview.maxDays} ngày
                  </span>
                </div>
                <p className="text-[11px] text-sky-800 dark:text-sky-300">
                  Nghỉ gấp Lễ tân không ảnh hưởng lịch hẹn khách đặt nhưng gây{" "}
                  <strong>trống quầy Lễ tân</strong> — bắt buộc ghi nhận người trực quầy thay thế.
                </p>
                {recPreview.willExceedQuota && (
                  <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                    • Đã hết quỹ 4 ngày/tháng — tự gắn cờ Vượt hạn mức (Nghỉ không lương).
                  </p>
                )}
                {recPreview.hasPendingSameDate && (
                  <p className="text-[11px] font-semibold text-sky-900 dark:text-sky-200">
                    • Sẽ tự gộp đơn nghỉ thường chờ duyệt cùng ngày (chỉ trừ 1 ngày quỹ).
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-zinc-700 dark:text-foreground flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                  <span>Người trực quầy thay thế *</span>
                </label>
                <input
                  type="text"
                  required
                  value={coverStaffName}
                  onChange={(e) => setCoverStaffName(e.target.value)}
                  placeholder="Nhập tên nhân sự / quản lý trực quầy thay thế..."
                  className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {COVER_STAFF_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCoverStaffName(preset)}
                      className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-muted hover:bg-zinc-200 dark:hover:bg-muted/80 text-[10px] font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer transition-colors"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Reason */}
          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground block">
              Lý do &amp; ghi nhận xác minh *
            </label>
            <Textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isReceptionist
                  ? "VD: LT báo gấp việc gia đình đột xuất lúc 07:30, đã xác minh và phân công người trực quầy thay..."
                  : "VD: NV gọi video call lúc 07:15 báo sốt cao đột xuất, đã xác minh..."
              }
              className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-xs cursor-pointer transition-colors"
            >
              {isReceptionist
                ? "Tạo hộ Nghỉ gấp Lễ tân"
                : "Khóa lịch & Tạo nghỉ đột xuất"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
