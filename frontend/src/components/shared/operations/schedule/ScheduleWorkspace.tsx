"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Lock,
  Pencil,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import { useAdminSchedule } from "@/hooks/admin/useAdminSchedule";
import {
  DAYS_OF_WEEK,
  getIsoDateLocal,
  isPastDateIso,
  type ShiftSlot,
} from "@/components/admin/schedule/scheduleData";
import { AssignShiftDialog } from "@/components/admin/schedule/AssignShiftDialog";
import {
  type MatrixDayInfo,
  ScheduleWeeklyMatrix,
} from "@/components/admin/schedule/ScheduleWeeklyMatrix";
import { StaffShiftApprovalList } from "@/components/admin/schedule/StaffShiftApprovalList";
import { ScheduleMonthCalendar } from "./ScheduleMonthCalendar";

export interface ScheduleWorkspaceProps {
  mode?: "manager" | "readonly";
}

/** Shared Staff Schedule Matrix, Month Calendar, KPI Bar & Context-Aware Shift Drawer. */
export function ScheduleWorkspace({ mode = "manager" }: ScheduleWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const schedule = useAdminSchedule();
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(null);
  const [isDayDrawerOpen, setIsDayDrawerOpen] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const [selectedShift, setSelectedShift] = useState<{
    shift: ShiftSlot;
    dayLabel?: string;
    dayDate?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setNow(new Date());
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const { weekDays, weekLabel } = useMemo(() => {
    if (!now) {
      return {
        weekDays: DAYS_OF_WEEK as MatrixDayInfo[],
        weekLabel: "Tuần này",
      };
    }
    const dow = now.getDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const baseMonday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + mondayOffset + weekOffset * 7
    );
    const dayLabels = [
      "Thứ 2",
      "Thứ 3",
      "Thứ 4",
      "Thứ 5",
      "Thứ 6",
      "Thứ 7",
      "Chủ Nhật",
    ];
    const pad = (n: number) => String(n).padStart(2, "0");

    const days = Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + idx);
      return {
        label: dayLabels[idx],
        date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`,
        isoDate: getIsoDateLocal(d),
        fullDate: d,
      };
    });

    const start = days[0].fullDate;
    const end = days[6].fullDate;
    const startShort = `${pad(start.getDate())}/${pad(start.getMonth() + 1)}`;
    const endShort = `${pad(end.getDate())}/${pad(end.getMonth() + 1)}`;

    let label =
      start.getFullYear() === end.getFullYear()
        ? `${startShort} – ${endShort}/${end.getFullYear()}`
        : `${startShort}/${start.getFullYear()} – ${endShort}/${end.getFullYear()}`;
    if (weekOffset === 0) label = `Tuần này (${startShort} – ${endShort})`;
    else if (weekOffset === 1) label = `Tuần sau (${startShort} – ${endShort})`;
    else if (weekOffset === -1) label = `Tuần trước (${startShort} – ${endShort})`;

    return { weekDays: days, weekLabel: label };
  }, [now, weekOffset]);

  const monthMeta = useMemo(() => {
    if (!now) return { month: 1, year: 2026, dateIsos: [] as string[] };
    const mDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const y = mDate.getFullYear();
    const m = mDate.getMonth();
    const totalDays = new Date(y, m + 1, 0).getDate();
    const dateIsos = Array.from({ length: totalDays }).map(
      (_, i) =>
        `${y}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`
    );
    return { month: m + 1, year: y, dateIsos };
  }, [now, monthOffset]);

  const activePeriodDateIsos = useMemo(() => {
    if (schedule.viewMode === "week") {
      return weekDays
        .map((d) => d.isoDate)
        .filter((v): v is string => Boolean(v));
    }
    return monthMeta.dateIsos;
  }, [monthMeta.dateIsos, schedule.viewMode, weekDays]);

  const kpis = useMemo(
    () => schedule.getPeriodKpis(activePeriodDateIsos),
    [activePeriodDateIsos, schedule]
  );

  const selectedShiftIsPast = selectedShift
    ? isPastDateIso(selectedShift.shift.date, now)
    : false;
  const canEditSelectedShift = Boolean(
    !isReadOnly &&
      selectedShift &&
      selectedShift.shift.source === "manager_custom" &&
      !selectedShiftIsPast
  );

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
            <span>
              {isReadOnly
                ? "Tra Cứu Lịch Làm Việc & Ca Trực"
                : "Lịch Làm Việc & Xếp Ca Chuyên Viên"}
            </span>
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {isReadOnly
              ? "Tra cứu lịch Full-time T2–T7 (08:00–17:00), khóa nghỉ trưa 12:00–13:00 và nghỉ cố định Chủ Nhật"
              : "Đồng bộ thời gian thực từ Lịch hẹn, Nghỉ phép & Ca bổ sung · Full-time T2–T7 (08:00–17:00)"}
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {schedule.viewMode === "week" ? (
            <div className="flex items-center gap-1.5">
              <div className="inline-flex h-9 items-center rounded-xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card px-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setWeekOffset((p) => p - 1)}
                  title="Tuần trước"
                  aria-label="Tuần trước"
                  className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 text-zinc-600 dark:text-foreground/80" />
                </button>
                <span className="px-2.5 text-xs font-bold text-zinc-800 dark:text-foreground/90 whitespace-nowrap">
                  {weekLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setWeekOffset((p) => p + 1)}
                  title="Tuần sau"
                  aria-label="Tuần sau"
                  className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4 text-zinc-600 dark:text-foreground/80" />
                </button>
              </div>
              {weekOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
                  className="inline-flex h-9 items-center px-3 rounded-xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card text-xs font-bold text-zinc-700 dark:text-foreground/85 hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer whitespace-nowrap"
                >
                  Tuần này
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <div className="inline-flex h-9 items-center rounded-xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card px-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMonthOffset((m) => m - 1);
                    setSelectedDayNum(null);
                  }}
                  title="Tháng trước"
                  aria-label="Tháng trước"
                  className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 text-zinc-600 dark:text-foreground/80" />
                </button>
                <span className="px-2.5 text-xs font-bold text-zinc-800 dark:text-foreground/90 whitespace-nowrap">
                  Tháng {monthMeta.month} / {monthMeta.year}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMonthOffset((m) => m + 1);
                    setSelectedDayNum(null);
                  }}
                  title="Tháng sau"
                  aria-label="Tháng sau"
                  className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4 text-zinc-600 dark:text-foreground/80" />
                </button>
              </div>
              {monthOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMonthOffset(0);
                    setSelectedDayNum(null);
                  }}
                  className="inline-flex h-9 items-center px-3 rounded-xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card text-xs font-bold text-zinc-700 dark:text-foreground/85 hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer whitespace-nowrap"
                >
                  Tháng này
                </button>
              )}
            </div>
          )}

          <Tabs
            value={schedule.viewMode}
            onValueChange={(val) => {
              if (val) schedule.setViewMode(val as "week" | "month");
            }}
          >
            <TabsList className="h-auto! flex-wrap gap-1.5 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-2xl">
              <TabsTrigger
                value="week"
                className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
              >
                Theo Tuần
              </TabsTrigger>
              <TabsTrigger
                value="month"
                className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
              >
                Theo Tháng
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => schedule.openCreateModal()}
              className="px-4 py-2 rounded-2xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo ca bổ sung</span>
            </button>
          )}
        </div>
      </div>

      {/* Thanh 4 KPI gọn theo tuần / tháng đang xem */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-zinc-500">
              Lịch hẹn khách ({schedule.viewMode === "week" ? "tuần" : "tháng"})
            </div>
            <div className="text-xl font-extrabold text-zinc-900 dark:text-foreground mt-0.5">
              {kpis.totalBookings}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-zinc-500">
              Ca bổ sung cao điểm
            </div>
            <div className="text-xl font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
              {kpis.supplementalCount}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-zinc-500">
              Lượt nghỉ phép / Đột xuất
            </div>
            <div className="text-xl font-extrabold text-zinc-800 dark:text-foreground mt-0.5">
              {kpis.leaveCount}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-zinc-200/70 dark:bg-muted text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
            <CalendarOff className="w-4 h-4" />
          </div>
        </div>

        <div
          className={`p-4 rounded-2xl border shadow-xs flex items-center justify-between gap-3 ${
            kpis.coverageAlertCount > 0
              ? "border-rose-300 dark:border-rose-800/80 bg-rose-50/60 dark:bg-rose-950/20"
              : "border-zinc-200/80 dark:border-border bg-white dark:bg-card"
          }`}
        >
          <div>
            <div className="text-[11px] font-semibold text-zinc-500">
              Cảnh báo độ phủ &amp; điều phối
            </div>
            <div
              className={`text-xl font-extrabold mt-0.5 ${
                kpis.coverageAlertCount > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {kpis.coverageAlertCount}
            </div>
          </div>
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              kpis.coverageAlertCount > 0
                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Chế độ xem Tuần / Tháng */}
      {schedule.viewMode === "week" ? (
        <ScheduleWeeklyMatrix
          shifts={schedule.shifts}
          staffProfiles={schedule.staffProfiles}
          filterStaff={schedule.filterStaff}
          onSelectFilterStaff={schedule.setFilterStaff}
          filterRole={schedule.filterRole}
          onSelectFilterRole={schedule.setFilterRole}
          daysOfWeek={weekDays}
          getCoverageAlertForDate={schedule.getCoverageAlertForDate}
          onSelectShift={(shift, dayInfo) =>
            setSelectedShift({
              shift,
              dayLabel: dayInfo?.label ?? DAYS_OF_WEEK[shift.dayIndex]?.label,
              dayDate: dayInfo?.date,
            })
          }
        />
      ) : (
        <ScheduleMonthCalendar
          readOnly={isReadOnly}
          now={now}
          shifts={schedule.shifts}
          filterStaff={schedule.filterStaff}
          filterRole={schedule.filterRole}
          monthOffset={monthOffset}
          selectedDayNum={selectedDayNum}
          onSelectDay={setSelectedDayNum}
          isDayDrawerOpen={isDayDrawerOpen}
          onOpenDayDrawerChange={setIsDayDrawerOpen}
          getCoverageAlertForDate={schedule.getCoverageAlertForDate}
          onAssignShiftForDate={
            isReadOnly
              ? undefined
              : (dateIso) => schedule.openCreateModal(dateIso)
          }
          onSelectShift={(shift, dayInfo) =>
            setSelectedShift({
              shift,
              dayLabel: dayInfo?.label ?? DAYS_OF_WEEK[shift.dayIndex]?.label,
              dayDate: dayInfo?.date,
            })
          }
        />
      )}

      {/* Admin read-only vẫn xem được lịch sử duyệt nghỉ */}
      {isReadOnly && (
        <StaffShiftApprovalList
          staffRequests={schedule.staffRequests}
          requestRoleFilter={schedule.requestRoleFilter}
          onChangeRoleFilter={schedule.setRequestRoleFilter}
        />
      )}

      {/* Dialog Tạo / Sửa Ca bổ sung & Khóa slot tạm */}
      {!isReadOnly && (
        <AssignShiftDialog
          open={schedule.isAddModalOpen}
          onOpenChange={schedule.setIsAddModalOpen}
          isEditing={Boolean(schedule.editingShiftId)}
          staffProfiles={schedule.staffProfiles}
          conflictWarning={schedule.conflictWarning}
          onClearConflict={() => schedule.setConflictWarning(null)}
          targetStaff={schedule.targetStaff}
          onChangeTargetStaff={schedule.setTargetStaff}
          targetDate={schedule.targetDate}
          onChangeTargetDate={schedule.setTargetDate}
          targetStartTime={schedule.targetStartTime}
          onChangeTargetStartTime={schedule.setTargetStartTime}
          targetEndTime={schedule.targetEndTime}
          onChangeTargetEndTime={schedule.setTargetEndTime}
          targetKind={schedule.targetKind}
          onChangeTargetKind={schedule.setTargetKind}
          targetReason={schedule.targetReason}
          onChangeTargetReason={schedule.setTargetReason}
          onSubmit={schedule.handleSubmitShift}
        />
      )}

      {/* Context-Aware Shift Detail Drawer */}
      <Sheet
        open={Boolean(selectedShift)}
        onOpenChange={(open) => {
          if (!open) setSelectedShift(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full sm:max-w-md bg-popover text-popover-foreground border-l border-border p-6 overflow-y-auto"
        >
          {selectedShift && (
            <>
              <SheetHeader className="pb-4 border-b border-border/70 pr-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      selectedShift.shift.type === "booked" &&
                      selectedShift.shift.needsEmergencyReassign
                        ? "bg-rose-600 text-white"
                        : selectedShift.shift.type === "booked"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : selectedShift.shift.type === "supplemental"
                        ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                        : selectedShift.shift.type === "blocked"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : selectedShift.shift.type === "emergency_leave"
                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                        : "bg-zinc-500/15 text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {selectedShift.shift.type === "booked" &&
                    selectedShift.shift.needsEmergencyReassign
                      ? "Ca có khách · Cần điều phối"
                      : selectedShift.shift.type === "booked"
                      ? "Ca có khách"
                      : selectedShift.shift.type === "supplemental"
                      ? "Ca bổ sung (Cao điểm)"
                      : selectedShift.shift.type === "blocked"
                      ? "Khóa slot tạm"
                      : selectedShift.shift.type === "emergency_leave"
                      ? "Nghỉ đột xuất"
                      : "Nghỉ phép đã duyệt"}
                  </span>
                  {selectedShift.shift.bookingCode && (
                    <span className="font-mono text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {selectedShift.shift.bookingCode}
                    </span>
                  )}
                </div>
                <SheetTitle className="text-lg font-heading font-bold mt-2">
                  Chi tiết lịch trực
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  Thông tin nhân sự, khung giờ thực tế và thao tác điều phối liên kết.
                </SheetDescription>
              </SheetHeader>

              <div className="mt-5 space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-muted/40 border border-border/70 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" />
                      Nhân sự
                    </span>
                    <span className="font-bold text-foreground flex items-center gap-1.5 text-right">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: selectedShift.shift.staffColor }}
                      />
                      {selectedShift.shift.staffName}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      Ngày trực
                    </span>
                    <span className="font-semibold text-foreground">
                      {selectedShift.dayLabel ||
                        DAYS_OF_WEEK[selectedShift.shift.dayIndex]?.label}{" "}
                      ({formatDateDdMmYyyy(selectedShift.shift.date)})
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Khung giờ
                    </span>
                    <span className="font-mono font-bold text-foreground">
                      {selectedShift.shift.source === "leave"
                        ? "Cả ngày (08:00 – 17:00)"
                        : `${selectedShift.shift.startTime} – ${selectedShift.shift.endTime}`}
                    </span>
                  </div>

                  {selectedShift.shift.createdBy && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                      <span className="text-muted-foreground">Người tạo / sửa</span>
                      <span className="font-semibold text-foreground">
                        {selectedShift.shift.createdBy}
                      </span>
                    </div>
                  )}
                </div>

                {/* Ngữ cảnh 1: Booking thật */}
                {selectedShift.shift.type === "booked" && (
                  <div className="space-y-3">
                    {selectedShift.shift.needsEmergencyReassign && (
                      <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          Lịch hẹn bị ảnh hưởng bởi Nghỉ đột xuất
                        </div>
                        <p className="text-[11px]">
                          Vui lòng mở trang Lịch hẹn để điều phối PA1 (Đổi chuyên viên),
                          PA2 (Dời lịch) hoặc Hủy &amp; hoàn tiền.
                        </p>
                      </div>
                    )}

                    <div className="p-4 rounded-2xl bg-[#6B1F2E]/5 dark:bg-[#FF7F6B]/10 border border-[#6B1F2E]/20 dark:border-[#FF7F6B]/25 space-y-2.5">
                      <div className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Thông tin lịch hẹn</span>
                      </div>
                      {selectedShift.shift.customerName && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Khách hàng</span>
                          <span className="font-semibold text-foreground">
                            {selectedShift.shift.customerName}
                          </span>
                        </div>
                      )}
                      {selectedShift.shift.petName && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Thú cưng</span>
                          <span className="font-bold text-foreground">
                            {selectedShift.shift.petName}
                          </span>
                        </div>
                      )}
                      {selectedShift.shift.service && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Dịch vụ</span>
                          <span className="font-semibold text-foreground text-right">
                            {selectedShift.shift.service}
                          </span>
                        </div>
                      )}
                    </div>

                    {!isReadOnly && selectedShift.shift.bookingCode && (
                      <Link
                        href={`/manager/bookings?code=${encodeURIComponent(
                          selectedShift.shift.bookingCode
                        )}`}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs transition-colors shadow-xs"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Mở điều phối tại Lịch hẹn</span>
                      </Link>
                    )}
                  </div>
                )}

                {/* Ngữ cảnh 2: Ca bổ sung / Khóa slot tạm */}
                {selectedShift.shift.source === "manager_custom" && (
                  <div className="space-y-3">
                    {selectedShift.shift.disabledByLeave && (
                      <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-medium">
                        Ca này đã tự động vô hiệu hóa vì nhân sự có lịch Nghỉ phép /
                        Nghỉ đột xuất trong ngày.
                      </div>
                    )}

                    <div
                      className={`p-4 rounded-2xl border space-y-1.5 ${
                        selectedShift.shift.type === "supplemental"
                          ? "bg-sky-500/10 border-sky-500/25 text-sky-800 dark:text-sky-300"
                          : "bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300"
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        {selectedShift.shift.type === "supplemental" ? (
                          <Sparkles className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>Lý do / Ghi chú</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        {selectedShift.shift.reason || "Không có ghi chú thêm."}
                      </p>
                    </div>

                    {selectedShiftIsPast && !isReadOnly && (
                      <div className="p-3 rounded-xl bg-muted/60 text-muted-foreground text-[11px] italic">
                        Ca thuộc ngày đã qua — chỉ xem, không thể chỉnh sửa hay hủy.
                      </div>
                    )}

                    {canEditSelectedShift && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const target = selectedShift.shift;
                            setSelectedShift(null);
                            schedule.openEditModal(target);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted hover:bg-zinc-50 dark:hover:bg-muted/80 font-bold text-xs cursor-pointer transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Chỉnh sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ok = schedule.handleDeleteShift(selectedShift.shift);
                            if (ok) setSelectedShift(null);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hủy ca này</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Ngữ cảnh 3: Nghỉ phép / Nghỉ đột xuất */}
                {selectedShift.shift.source === "leave" && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-2xl bg-muted/60 border border-border space-y-2">
                      <div className="font-bold text-foreground flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-rose-500" />
                        <span>Lý do nghỉ</span>
                      </div>
                      <p className="text-muted-foreground leading-relaxed">
                        {selectedShift.shift.reason || "Nghỉ phép theo quỹ 4 ngày/tháng."}
                      </p>
                      {selectedShift.shift.staffRole === "receptionist" && (
                        <div className="mt-2 p-2.5 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                          Cảnh báo: Trống quầy Lễ tân — cần bố trí người trực thay (không
                          khóa slot đặt lịch của khách).
                        </div>
                      )}
                      {typeof selectedShift.shift.impactedBookingCount === "number" &&
                        selectedShift.shift.impactedBookingCount > 0 && (
                          <div className="mt-2 p-2.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                            Có {selectedShift.shift.impactedBookingCount} lịch hẹn trong
                            ngày đang chờ điều phối.
                          </div>
                        )}
                    </div>

                    {!isReadOnly && (
                      <Link
                        href="/manager/staff?tab=requests"
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted hover:bg-zinc-50 dark:hover:bg-muted/80 font-bold text-xs transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Đi tới Quản lý Nghỉ phép</span>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
