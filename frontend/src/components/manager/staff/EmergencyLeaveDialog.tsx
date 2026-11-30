"use client";

import React, { useMemo, useRef, useState } from "react";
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
import { isSundayDateIso } from "@/utils/expertPolicy";
import {
  createEmergencyLeaveByManager,
  previewEmergencyLeaveImpact,
} from "@/utils/clinicalSync";
import {
  DEFAULT_RECEPTIONIST_PROFILE,
  createUrgentReceptionistLeaveByManager,
  evaluateReceptionistMonthlyLeaveQuota,
  readReceptionistLeaveRequests,
} from "@/data/receptionistOpsData";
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
  const todayIso = useMemo(
    () => (typeof window !== "undefined" ? getTodayLocalIso() : "2026-11-24"),
    []
  );

  const [staffId, setStaffId] = useState<string>("exp-vet-01");
  const [date, setDate] = useState<string>(todayIso);
  const [reason, setReason] = useState<string>("");
  const [coverStaffName, setCoverStaffName] = useState<string>("");

  const isReceptionist = staffId === DEFAULT_RECEPTIONIST_PROFILE.id;
  const isPastDate = Boolean(date && date < todayIso);
  const isSunday = Boolean(date && isSundayDateIso(date));

  const staffOptions = useMemo(() => {
    const experts = expertProfiles.map((p) => ({
      id: p.id,
      fullName: p.fullName,
      role: (p.expertType === "vet" ? "vet" : "care") as "vet" | "care" | "receptionist",
      roleLabel: p.expertType === "vet" ? "Bác sĩ thú y" : "NV Chăm sóc",
    }));
    return [
      ...experts,
      {
        id: DEFAULT_RECEPTIONIST_PROFILE.id,
        fullName: DEFAULT_RECEPTIONIST_PROFILE.fullName,
        role: "receptionist" as const,
        roleLabel: "Lễ tân",
      },
    ];
  }, [expertProfiles]);

  const selectedStaff = staffOptions.find((s) => s.id === staffId) ?? staffOptions[0];

  const expertPreview = useMemo(() => {
    if (!open || isReceptionist || !date || isPastDate || isSunday) return null;
    return previewEmergencyLeaveImpact(staffId, date);
  }, [open, isReceptionist, staffId, date, isPastDate, isSunday]);

  const recPreview = useMemo(() => {
    if (!open || !isReceptionist || !date || isPastDate || isSunday) return null;
    const allRec = readReceptionistLeaveRequests();
    const hasPendingSameDate = allRec.some(
      (r) => r.staffId === staffId && r.date === date && r.status === "pending"
    );
    const withoutPending = hasPendingSameDate
      ? allRec.filter(
          (r) => !(r.staffId === staffId && r.date === date && r.status === "pending")
        )
      : allRec;
    const quota = evaluateReceptionistMonthlyLeaveQuota(
      withoutPending,
      staffId,
      date
    );
    return {
      usedDaysBefore: quota.usedDays,
      maxDays: quota.maxDays,
      willExceedQuota: quota.exceedsOnNewRequest,
      hasPendingSameDate,
    };
  }, [open, isReceptionist, staffId, date, isPastDate, isSunday]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPastDate || isSunday) return;

    if (isReceptionist) {
      const res = createUrgentReceptionistLeaveByManager({
        staffId: DEFAULT_RECEPTIONIST_PROFILE.id,
        staffName: DEFAULT_RECEPTIONIST_PROFILE.fullName,
        staffEmail: DEFAULT_RECEPTIONIST_PROFILE.email,
        date,
        reason,
        coverStaffName,
        managerName: managerDisplayName,
      });
      if (!res.ok) {
        toast.error(res.error || "Không thể tạo hộ nghỉ gấp cho Lễ tân.");
        return;
      }
      onCreated({
        staffName: DEFAULT_RECEPTIONIST_PROFILE.fullName,
        role: "receptionist",
        date,
        autoReassigned: [],
        needsCoordination: [],
        exceedsMonthlyLeaveLimit: res.exceedsMonthlyLeaveLimit,
        mergedPendingLeave: res.mergedPendingLeave,
        coverStaffName: coverStaffName.trim(),
      });
      setReason("");
      setCoverStaffName("");
      onOpenChange(false);
      toast.success(
        `Đã tạo hộ Nghỉ gấp cho ${DEFAULT_RECEPTIONIST_PROFILE.fullName} (Trực thay: ${coverStaffName.trim()}).`
      );
      return;
    }

    const res = createEmergencyLeaveByManager(
      staffId,
      date,
      reason,
      managerDisplayName
    );
    if (!res.ok) {
      toast.error(res.error || "Không thể tạo bản ghi nghỉ đột xuất.");
      return;
    }
    const staffName = selectedStaff?.fullName || staffId;
    onCreated({
      staffName,
      role: selectedStaff?.role === "vet" ? "vet" : "care",
      date,
      autoReassigned: res.autoReassigned,
      needsCoordination: res.needsCoordination,
      exceedsMonthlyLeaveLimit: res.exceedsMonthlyLeaveLimit,
      mergedPendingLeave: res.mergedPendingLeave,
      invalidatedSupplementalCount: res.invalidatedSupplementalCount,
    });
    setReason("");
    onOpenChange(false);
    toast.success(
      `Đã tạo Nghỉ đột xuất cho ${staffName}: tự chuyển ${res.autoReassigned.length} ca · cần điều phối ${res.needsCoordination.length} ca.`
    );
  };

  const canSubmit =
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
