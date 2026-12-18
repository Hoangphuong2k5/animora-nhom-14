"use client";

import React, { useMemo, useRef, useState } from "react";
import { AlertTriangle, Calendar } from "lucide-react";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  EmploymentType,
  ExpertAppointment,
  ExpertShift,
  ExpertType,
  LeaveReasonType,
  ShiftCode,
  ShiftRequest,
  ShiftRequestKind,
} from "@/types/expert.type";
import {
  canRequestRegularLeaveOnDate,
  evaluateMonthlyLeaveQuota,
  getMinRegularLeaveDateIso,
  isDateInPastWeek,
  isQuotaLimitedLeaveType,
  isSundayDateIso,
} from "@/policies/expertPolicy";
import { useLiveClinicSettings } from "@/hooks/portal/useLiveClinicSettings";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const LEAVE_TYPE_ITEMS: Record<Exclude<LeaveReasonType, "emergency">, string> = {
  rotational: "Nghỉ luân phiên (Trừ quỹ 4 ngày/tháng)",
  sick: "Nghỉ ốm (Không trừ quỹ tháng • Nộp gấp + minh chứng)",
  unpaid: "Nghỉ không lương (Không trừ quỹ tháng • Trừ công thực tế)",
};

interface ShiftRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    kind: ShiftRequestKind;
    leaveType?: LeaveReasonType;
    date: string;
    shift?: ShiftCode;
    reason: string;
    policyWarnings?: string[];
    exceedsMonthlyLeaveLimit?: boolean;
  }) => void;
  initialDate?: string;
  shifts: ExpertShift[];
  shiftRequests: ShiftRequest[];
  appointments?: ExpertAppointment[];
  expertId: string;
  employmentType?: EmploymentType;
  expertType?: ExpertType;
  isVet?: boolean;
}

export function ShiftRequestModal({
  isOpen,
  onClose,
  onSubmit,
  initialDate,
  shifts,
  shiftRequests,
  appointments = [],
  expertId,
  expertType,
  isVet,
}: ShiftRequestModalProps) {
  const effectiveIsVet = isVet ?? expertType === "vet";
  const [todayIso] = useState<string>(() => getTodayLocalIso());

  const currentTodayIso = todayIso || "";
  const minAllowedDate = currentTodayIso
    ? getMinRegularLeaveDateIso(currentTodayIso)
    : "";

  const effectiveInitialDate =
    currentTodayIso &&
    initialDate &&
    initialDate >= minAllowedDate &&
    !isSundayDateIso(initialDate)
      ? initialDate
      : minAllowedDate || currentTodayIso;

  const [leaveType, setLeaveType] = useState<LeaveReasonType>("rotational");
  const [customReqDate, setCustomReqDate] = useState<string | null>(null);
  const [reqReason, setReqReason] = useState<string>("");
  const [evidenceNote, setEvidenceNote] = useState<string>("");

  const reqDate = customReqDate ?? effectiveInitialDate;
  const setReqDate = (val: string) => setCustomReqDate(val);

  const isPastWeek = Boolean(currentTodayIso && isDateInPastWeek(reqDate, currentTodayIso));
  const isSunday = Boolean(reqDate && isSundayDateIso(reqDate));
  const hasDuplicateLeaveOnDate = shiftRequests.some(
    (r) => r.kind === "leave" && r.date === reqDate && r.status !== "rejected"
  );

  const { policies: livePolicies } = useLiveClinicSettings();

  const bookingCheck = useMemo(
    () =>
      canRequestRegularLeaveOnDate(
        reqDate,
        appointments,
        expertId,
        currentTodayIso || undefined,
        { leaveType }
      ),
    [reqDate, appointments, expertId, currentTodayIso, leaveType, livePolicies]
  );

  const isUnderAdvanceNotice = Boolean(bookingCheck.isUnderAdvanceNotice);
  const liveLeadDays = livePolicies.leavePlannedMinLeadDays;
  const hasCustomerBookingOnDate = bookingCheck.conflictingAppointments.length > 0;
  const reassignableCount = bookingCheck.reassignableAppointments.length;

  const leaveQuota = useMemo(
    () => evaluateMonthlyLeaveQuota(shiftRequests, shifts, expertId, reqDate),
    [shiftRequests, shifts, expertId, reqDate]
  );

  const isQuotaLimitedType = isQuotaLimitedLeaveType(leaveType);
  const isQuotaBlocked = isQuotaLimitedType && leaveQuota.isAtOrOverLimit;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      isPastWeek ||
      isSunday ||
      isUnderAdvanceNotice ||
      isQuotaBlocked ||
      hasDuplicateLeaveOnDate ||
      hasCustomerBookingOnDate
    ) {
      return;
    }

    const trimmedReason = reqReason.trim();
    const combinedReason =
      leaveType === "sick" && evidenceNote.trim()
        ? trimmedReason
          ? `${trimmedReason} (Minh chứng: ${evidenceNote.trim()})`
          : `Minh chứng: ${evidenceNote.trim()}`
        : trimmedReason;

    onSubmit({
      kind: "leave",
      leaveType,
      date: reqDate,
      shift: undefined,
      reason: combinedReason,
      policyWarnings: undefined,
      exceedsMonthlyLeaveLimit: false,
    });
    setReqReason("");
    setEvidenceNote("");
    setCustomReqDate(null);
    onClose();
  };

  const reqDateInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setCustomReqDate(null);
          setEvidenceNote("");
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={true}
        className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-zinc-900 dark:text-foreground p-6 gap-4 shadow-2xl"
      >
        <DialogHeader className="pb-3 pr-8 border-b border-zinc-100 dark:border-border">
          <DialogTitle className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
            Gửi Đơn Xin Nghỉ
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-500">
            {effectiveIsVet
              ? `Bác sĩ thú y (Full-time): chọn loại đơn nghỉ phù hợp. Lịch tự phân công sẽ tự chuyển cho đồng nghiệp khi Quản lý duyệt.`
              : `Nhân viên chăm sóc (Full-time): chọn loại đơn nghỉ phù hợp. Lịch tự phân công sẽ tự chuyển cho đồng nghiệp khi Quản lý duyệt.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Loại đơn nghỉ *
            </label>
            <Select
              value={leaveType}
              onValueChange={(val) => {
                if (val !== null) setLeaveType(val as LeaveReasonType);
              }}
              items={LEAVE_TYPE_ITEMS}
            >
              <SelectTrigger className="w-full h-10! px-3 rounded-xl border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs font-bold text-zinc-900 dark:text-foreground cursor-pointer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                    Có giới hạn quỹ (4 ngày/tháng)
                  </SelectLabel>
                  <SelectItem value="rotational">{LEAVE_TYPE_ITEMS.rotational}</SelectItem>
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Không giới hạn quỹ 4 ngày/tháng
                  </SelectLabel>
                  <SelectItem value="sick">{LEAVE_TYPE_ITEMS.sick}</SelectItem>
                  <SelectItem value="unpaid">{LEAVE_TYPE_ITEMS.unpaid}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          {/* Past week alert */}
          {isPastWeek && (
            <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                Không thể tạo yêu cầu cho các tuần đã qua trong tháng (đơn nghỉ phép thường nhận từ{" "}
                {formatDateDdMmYyyy(minAllowedDate)} trở đi).
              </span>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Ngày xin nghỉ (Cả ngày) *
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const el = reqDateInputRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
                  el?.showPicker?.();
                  el?.focus();
                }}
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-zinc-900 dark:text-foreground flex items-center justify-between gap-2 text-left text-xs font-bold cursor-pointer hover:border-[#6B1F2E] dark:hover:border-[#FF7F6B] transition-colors"
              >
                <span>{reqDate ? formatDateDdMmYyyy(reqDate) : "dd-mm-yyyy"}</span>
                <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
              <input
                ref={reqDateInputRef}
                type="date"
                required
                min={currentTodayIso || undefined}
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
            </div>
          </div>

          {/* Sunday alert */}
          {isSunday && !isPastWeek && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Chủ Nhật ({formatDateDdMmYyyy(reqDate)}) là ngày nghỉ cố định của trung tâm (lịch làm việc Thứ 2 – Thứ 7). Bạn không cần gửi đơn xin nghỉ để tránh bị trừ oan quỹ 4 ngày/tháng.
              </span>
            </div>
          )}

          {/* Under advance notice alert (BR-STF-01 / EC-STF-01) */}
          {isUnderAdvanceNotice && !isPastWeek && !isSunday && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[11px] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">
                  Chưa đủ mốc báo trước tối thiểu {liveLeadDays} ngày
                </div>
                <p className="leading-relaxed">
                  Đơn <strong>{leaveType === "unpaid" ? "Nghỉ không lương" : "Nghỉ luân phiên"}</strong> cần gửi trước ít nhất {liveLeadDays} ngày (từ{" "}
                  <strong>{formatDateDdMmYyyy(minAllowedDate)}</strong> trở đi).
                  {!hasCustomerBookingOnDate && reassignableCount > 0 && (
                    <>
                      {" "}
                      Ngày này có <strong>{reassignableCount} lịch tự phân công</strong> (hệ thống vẫn tự chuyển được cho đồng nghiệp rảnh).
                    </>
                  )}{" "}
                  Nếu bị ốm cần nộp gấp từ hôm nay, hãy chọn loại đơn <strong>Nghỉ ốm</strong> hoặc báo Quản lý tạo <strong>Nghỉ đột xuất</strong>.
                </p>
              </div>
            </div>
          )}

          {hasCustomerBookingOnDate && (
            <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-[11px] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">
                  Ngày {formatDateDdMmYyyy(reqDate)} có {bookingCheck.conflictingAppointments.length} lịch hẹn khách chọn đích danh bạn (+10%)!
                </div>
                <p>
                  Theo quy định phòng khám, không thể xin nghỉ phép thường khi đã có lịch chọn đích danh. Nếu bận đột xuất, vui lòng liên hệ Quản lý xử lý theo quy trình <strong>Nghỉ đột xuất</strong>.
                </p>
              </div>
            </div>
          )}

          {!hasCustomerBookingOnDate && !isUnderAdvanceNotice && !isSunday && !isPastWeek && reassignableCount > 0 && (
            <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/80 dark:border-sky-900/50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 text-[11px] flex items-start gap-2">
              <Calendar className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>
                Ngày này có <strong>{reassignableCount} lịch tự gán</strong> (không chọn đích danh). Bạn vẫn được gửi đơn — trong lúc chờ duyệt hệ thống sẽ tạm giữ (hold) không gán thêm ca mới, và khi Quản lý duyệt sẽ tự chuyển sang đồng nghiệp ít ca nhất.
              </span>
            </div>
          )}

          <div className="space-y-3">
            <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/40 text-[11px] text-zinc-700 dark:text-zinc-300 font-medium flex items-center gap-2">
              <Calendar className="w-4 h-4 shrink-0 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>
                Nghỉ cả ngày: Khi Quản lý duyệt, hệ thống ngừng nhận lịch đặt mới trong ngày; mọi lịch tự phân công hiện có sẽ tự động chuyển cho đồng nghiệp cùng vai trò ít ca nhất.
              </span>
            </div>

            {isQuotaLimitedType ? (
              <div
                className={`p-3 rounded-xl border text-[11px] flex items-start gap-2 ${
                  isQuotaBlocked
                    ? "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200"
                    : "border-zinc-200 bg-zinc-50 dark:border-border dark:bg-muted/40 text-zinc-600 dark:text-zinc-300"
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <div className="font-bold">
                    Quỹ Nghỉ luân phiên tháng {leaveQuota.month}: {leaveQuota.quotaUsedDays}/{leaveQuota.maxDays} ngày đã sử dụng
                  </div>
                  {isQuotaBlocked ? (
                    <p className="mt-0.5 font-semibold text-rose-700 dark:text-rose-300">
                      {leaveQuota.warningMessage}
                    </p>
                  ) : (
                    <p className="mt-0.5">
                      Còn lại {leaveQuota.remainingDays} ngày trong quỹ tháng. Đơn nghỉ đã duyệt sẽ không thể hủy.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200 text-[11px] flex items-start gap-2">
                <Calendar className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <div>
                  <div className="font-bold">
                    Không tính vào quỹ 4 ngày/tháng (Nghỉ luân phiên còn {leaveQuota.remainingDays}/{leaveQuota.maxDays} ngày)
                  </div>
                  <p className="mt-0.5">
                    {leaveType === "sick"
                      ? "Nghỉ ốm cho phép nộp gấp từ hôm nay và ghi chú minh chứng (giấy khám, đơn thuốc hoặc bổ sung sau cho Quản lý). Tính theo chế độ hoặc không hưởng lương tùy quy chế."
                      : "Nghỉ không lương không giới hạn vào quỹ 4 ngày/tháng và sẽ được ghi nhận để trừ công thực tế khi chốt công."}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Lý do (tùy chọn)
            </label>
            <Textarea
              rows={3}
              value={reqReason}
              onChange={(e) => setReqReason(e.target.value)}
              placeholder="Nhập lý do cụ thể nếu có (có thể bỏ trống)..."
              className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-zinc-900 dark:text-foreground text-xs"
            />
            {leaveType === "sick" && (
              <div className="space-y-1 pt-1">
                <label className="font-bold text-zinc-700 dark:text-foreground/80">
                  Minh chứng y tế (tùy chọn / bổ sung sau)
                </label>
                <input
                  type="text"
                  value={evidenceNote}
                  onChange={(e) => setEvidenceNote(e.target.value)}
                  placeholder="VD: Đã gửi ảnh đơn thuốc / hẹn nộp giấy khám ngày mai..."
                  maxLength={150}
                  className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-zinc-900 dark:text-foreground text-xs"
                />
              </div>
            )}
          </div>

          {hasDuplicateLeaveOnDate && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-[11px] font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Bạn đã có đơn xin nghỉ phép cho ngày {formatDateDdMmYyyy(reqDate)} (đang chờ duyệt hoặc đã duyệt). Vui lòng chọn ngày khác.
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setCustomReqDate(null);
                setEvidenceNote("");
                onClose();
              }}
              className="px-4 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={
                isPastWeek ||
                isSunday ||
                isUnderAdvanceNotice ||
                isQuotaBlocked ||
                hasDuplicateLeaveOnDate ||
                hasCustomerBookingOnDate
              }
              className={`px-5 py-2 rounded-xl font-bold text-white transition-colors cursor-pointer ${
                isPastWeek ||
                isSunday ||
                isUnderAdvanceNotice ||
                isQuotaBlocked ||
                hasDuplicateLeaveOnDate ||
                hasCustomerBookingOnDate
                  ? "bg-zinc-400 dark:bg-zinc-700 cursor-not-allowed opacity-60"
                  : "bg-[#6B1F2E] hover:bg-[#521723]"
              }`}
            >
              {isPastWeek
                ? "Không thể gửi (Tuần đã qua)"
                : isSunday
                ? "Chủ Nhật nghỉ cố định"
                : isUnderAdvanceNotice
                ? leaveType === "sick"
                  ? "Không chọn ngày quá khứ"
                  : `Cần báo trước ≥ ${liveLeadDays} ngày`
                : isQuotaBlocked
                ? "Hết quỹ luân phiên tháng"
                : hasCustomerBookingOnDate
                ? "Có lịch chọn đích danh (+10%)"
                : hasDuplicateLeaveOnDate
                ? "Trùng ngày đã xin nghỉ"
                : "Gửi Quản lý duyệt"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
