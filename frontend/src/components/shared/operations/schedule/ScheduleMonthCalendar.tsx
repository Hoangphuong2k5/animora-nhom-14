"use client";

import React from "react";
import {
  AlertTriangle,
  CalendarCheck,
  Clock,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  type DailyCoverageAlert,
  DAYS_OF_WEEK,
  getIsoDateLocal,
  isPastDateIso,
  type ShiftSlot,
  type StaffScheduleRole,
} from "@/components/admin/schedule/scheduleData";

interface ScheduleMonthCalendarProps {
  readOnly?: boolean;
  now?: Date | null;
  shifts: ShiftSlot[];
  filterStaff: string;
  filterRole?: "all" | StaffScheduleRole;
  monthOffset: number;
  selectedDayNum: number | null;
  onSelectDay: (dayNum: number) => void;
  isDayDrawerOpen: boolean;
  onOpenDayDrawerChange: (open: boolean) => void;
  getCoverageAlertForDate?: (dateIso: string) => DailyCoverageAlert;
  onAssignShiftForDate?: (dateIso: string) => void;
  onSelectShift?: (shift: ShiftSlot, dayInfo?: { label: string; date: string; isoDate?: string }) => void;
}

/** Shared Monthly Calendar grid & Day Detail Drawer driven by real YYYY-MM-DD dates. */
export function ScheduleMonthCalendar({
  readOnly = false,
  now = null,
  shifts,
  filterStaff,
  filterRole = "all",
  monthOffset,
  selectedDayNum,
  onSelectDay,
  isDayDrawerOpen,
  onOpenDayDrawerChange,
  getCoverageAlertForDate,
  onAssignShiftForDate,
  onSelectShift,
}: ScheduleMonthCalendarProps) {
  const refDate = now ?? new Date(2026, 0, 1);
  const baseDate = new Date(refDate.getFullYear(), refDate.getMonth() + monthOffset, 1);
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOffset = (baseDate.getDay() + 6) % 7;
  const totalCells = Math.ceil((firstDayOffset + daysInMonth) / 7) * 7;

  const makeIso = (d: number) =>
    `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  const matchesFilters = (s: ShiftSlot) => {
    if (filterRole !== "all" && s.staffRole !== filterRole) return false;
    if (filterStaff !== "all" && s.staffId !== filterStaff) return false;
    return true;
  };

  const activeDay = Math.min(selectedDayNum ?? refDate.getDate(), daysInMonth);
  const activeDateIso = makeIso(activeDay);
  const activeDayIndex = (new Date(year, month, activeDay).getDay() + 6) % 7;
  const activeIsSunday = activeDayIndex === 6;
  const activeIsPast = isPastDateIso(activeDateIso, now);
  const activeDayShifts = shifts.filter(
    (s) => s.date === activeDateIso && matchesFilters(s)
  );
  const activeAlert = getCoverageAlertForDate?.(activeDateIso) ?? null;

  const todayIso = now ? getIsoDateLocal(now) : "";

  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-bold text-zinc-500 uppercase tracking-wider pb-2 border-b border-zinc-200/80 dark:border-border">
          {DAYS_OF_WEEK.map((d) => (
            <div key={d.label}>{d.label}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: totalCells }).map((_, idx) => {
            const dayNum = idx - firstDayOffset + 1;
            if (dayNum < 1 || dayNum > daysInMonth) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[108px] rounded-2xl bg-zinc-50/40 dark:bg-muted/20 border border-dashed border-zinc-100 dark:border-border/40"
                />
              );
            }

            const weekdayIdx = idx % 7;
            const isSunday = weekdayIdx === 6;
            const dateIso = makeIso(dayNum);
            const isToday = todayIso === dateIso;
            const isPast = isPastDateIso(dateIso, now);
            const isSelected =
              selectedDayNum !== null ? dayNum === selectedDayNum : isToday;

            if (isSunday) {
              return (
                <div
                  key={dayNum}
                  className="min-h-[108px] p-2 rounded-2xl border border-dashed border-zinc-200 dark:border-border/70 bg-zinc-100/70 dark:bg-muted/35 flex flex-col justify-between text-left opacity-70"
                >
                  <span className="text-xs font-extrabold text-zinc-400">
                    {dayNum}
                  </span>
                  <div className="text-[10px] font-semibold text-zinc-400 text-center py-2">
                    Nghỉ cố định (CN)
                  </div>
                </div>
              );
            }

            const dayItems = shifts.filter(
              (s) => s.date === dateIso && matchesFilters(s)
            );
            const bookingCount = dayItems.filter((s) => s.type === "booked").length;
            const supplementalCount = dayItems.filter(
              (s) => s.type === "supplemental" && !s.disabledByLeave
            ).length;
            const leaveCount = dayItems.filter((s) => s.source === "leave").length;
            const dayAlert = getCoverageAlertForDate?.(dateIso);
            const hasAlert = Boolean(
              dayAlert &&
                (dayAlert.missingVet ||
                  dayAlert.emptyReception ||
                  dayAlert.impactedBookingsCount > 0)
            );

            return (
              <button
                key={dayNum}
                type="button"
                onClick={() => {
                  onSelectDay(dayNum);
                  onOpenDayDrawerChange(true);
                }}
                className={`min-h-[108px] p-2 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#6B1F2E] bg-[#6B1F2E]/5 dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/10 ring-1 ring-[#6B1F2E]/20"
                    : hasAlert
                    ? "border-rose-300/80 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/15 hover:border-rose-400"
                    : isPast
                    ? "border-zinc-100/70 bg-zinc-50/30 dark:border-border/40 dark:bg-card/20 opacity-50 hover:opacity-80"
                    : "border-zinc-100 bg-zinc-50/50 dark:border-border/60 dark:bg-card/40 hover:border-zinc-300"
                }`}
              >
                <div className="flex items-center justify-between w-full gap-1">
                  <span
                    className={`text-xs font-extrabold ${
                      isToday
                        ? "px-1.5 py-0.5 rounded-md bg-[#6B1F2E] dark:bg-[#FF7F6B] text-white dark:text-zinc-950"
                        : isSelected
                        ? "text-[#6B1F2E] dark:text-[#FF7F6B]"
                        : "text-zinc-800 dark:text-foreground"
                    }`}
                  >
                    {dayNum}
                  </span>
                  {hasAlert && (
                    <span
                      title="Có cảnh báo độ phủ hoặc ca cần điều phối"
                      className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                    />
                  )}
                </div>

                <div className="space-y-1 mt-1.5 w-full">
                  {bookingCount > 0 && (
                    <div className="px-1.5 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 truncate">
                      {bookingCount} lịch hẹn
                    </div>
                  )}
                  {supplementalCount > 0 && (
                    <div className="px-1.5 py-0.5 rounded-lg text-[10px] font-bold bg-sky-500/12 text-sky-700 dark:text-sky-300 truncate">
                      +{supplementalCount} ca bổ sung
                    </div>
                  )}
                  {leaveCount > 0 && (
                    <div className="px-1.5 py-0.5 rounded-lg text-[10px] font-bold bg-zinc-200/80 dark:bg-muted text-zinc-600 dark:text-zinc-300 truncate">
                      {leaveCount} nghỉ phép
                    </div>
                  )}
                  {dayAlert?.emptyReception && (
                    <div className="px-1.5 py-0.5 rounded-lg text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 truncate">
                      Trống quầy LT
                    </div>
                  )}
                  {dayAlert?.missingVet && (
                    <div className="px-1.5 py-0.5 rounded-lg text-[9px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 truncate">
                      Thiếu BS trực
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Day Detail Drawer */}
      <Sheet open={isDayDrawerOpen} onOpenChange={onOpenDayDrawerChange}>
        <SheetContent
          side="right"
          showCloseButton={true}
          className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
        >
          <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
            <div className="text-[11px] font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] uppercase tracking-wider">
              {DAYS_OF_WEEK[activeDayIndex].label}
            </div>
            <SheetTitle className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2 mt-0.5">
              <CalendarCheck className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>
                Chi tiết ngày {String(activeDay).padStart(2, "0")}-
                {String(month + 1).padStart(2, "0")}-{year}
              </span>
            </SheetTitle>
            <SheetDescription className="text-xs text-zinc-500 mt-0.5">
              Tổng hợp lịch hẹn thực, ca bổ sung, khóa slot và nghỉ phép trong ngày
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="flex-1 min-h-0 overflow-hidden">
            <div className="p-6 space-y-3 text-xs">
              {activeAlert &&
                (activeAlert.missingVet ||
                  activeAlert.emptyReception ||
                  activeAlert.impactedBookingsCount > 0) && (
                  <div className="p-3.5 rounded-2xl border border-rose-300/80 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/25 space-y-1.5 text-rose-700 dark:text-rose-300">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Cảnh báo vận hành trong ngày
                    </div>
                    {activeAlert.missingVet && (
                      <p>• Không có Bác sĩ thú y trực khám (tất cả BS đều nghỉ).</p>
                    )}
                    {activeAlert.emptyReception && (
                      <p>
                        • Trống quầy Lễ tân — cần bố trí người trực thay (không khóa slot
                        khách).
                      </p>
                    )}
                    {activeAlert.impactedBookingsCount > 0 && (
                      <p>
                        • Có {activeAlert.impactedBookingsCount} lịch hẹn bị ảnh hưởng
                        bởi nghỉ đột xuất cần điều phối ngay.
                      </p>
                    )}
                  </div>
                )}

              {activeDayShifts.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center text-zinc-400 italic">
                  Không có lịch hẹn, ca bổ sung hay đơn nghỉ phép nào trong ngày này (nhân
                  sự trực chuẩn 08:00–17:00).
                </div>
              ) : (
                activeDayShifts.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => {
                      onOpenDayDrawerChange(false);
                      onSelectShift?.(sh, {
                        label: DAYS_OF_WEEK[activeDayIndex].label,
                        date: `${String(activeDay).padStart(2, "0")}/${String(
                          month + 1
                        ).padStart(2, "0")}`,
                        isoDate: activeDateIso,
                      });
                    }}
                    className="w-full text-left p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/30 hover:border-[#6B1F2E]/40 dark:hover:border-[#FF7F6B]/40 transition-all space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-zinc-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        {sh.source === "leave"
                          ? "Cả ngày (08:00 – 17:00)"
                          : `${sh.startTime} – ${sh.endTime}`}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          sh.type === "booked" && sh.needsEmergencyReassign
                            ? "bg-rose-600 text-white"
                            : sh.type === "booked"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : sh.type === "supplemental"
                            ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                            : sh.type === "blocked"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : sh.type === "emergency_leave"
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                            : "bg-zinc-200 dark:bg-muted text-zinc-500"
                        }`}
                      >
                        {sh.type === "booked" && sh.needsEmergencyReassign
                          ? "Cần điều phối"
                          : sh.type === "booked"
                          ? "Lịch hẹn khách"
                          : sh.type === "supplemental"
                          ? "Ca bổ sung"
                          : sh.type === "blocked"
                          ? "Khóa slot tạm"
                          : sh.type === "emergency_leave"
                          ? "Nghỉ đột xuất"
                          : "Nghỉ phép"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-bold text-sm text-zinc-900 dark:text-foreground">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sh.staffColor }}
                      />
                      <span>{sh.staffName}</span>
                    </div>
                    {sh.type === "booked" && (
                      <div className="text-[11px] text-zinc-500 pt-1 border-t border-zinc-200/60 dark:border-border/60">
                        <span className="font-semibold text-[#6B1F2E] dark:text-[#FF7F6B]">
                          {sh.petName || sh.customerName}
                        </span>{" "}
                        • {sh.service}
                      </div>
                    )}
                    {(sh.type === "supplemental" ||
                      sh.type === "blocked" ||
                      sh.source === "leave") &&
                      sh.reason && (
                        <div className="text-[11px] text-muted-foreground pt-1 border-t border-zinc-200/60 dark:border-border/60 flex items-center gap-1.5">
                          {sh.type === "supplemental" ? (
                            <Sparkles className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          ) : sh.type === "blocked" ? (
                            <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          )}
                          <span className="truncate">{sh.reason}</span>
                        </div>
                      )}
                  </button>
                ))
              )}
            </div>
          </ScrollArea>

          {!readOnly && onAssignShiftForDate && !activeIsSunday && !activeIsPast && (
            <div className="px-6 py-4 border-t border-border bg-zinc-50/60 dark:bg-muted/20 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onOpenDayDrawerChange(false);
                  onAssignShiftForDate(activeDateIso);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs cursor-pointer transition-colors shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo ca bổ sung / Khóa slot ngày này</span>
              </button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
