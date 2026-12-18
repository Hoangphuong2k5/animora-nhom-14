import React from "react";
import { AlertTriangle, Clock, Lock, ShieldAlert, Sparkles } from "lucide-react";
import {
  type DailyCoverageAlert,
  DAYS_OF_WEEK,
  getIsoDateLocal,
  LUNCH_SLOT,
  type ShiftSlot,
  type StaffScheduleProfile,
  type StaffScheduleRole,
  TIME_SLOTS,
} from "./scheduleData";

export interface MatrixDayInfo {
  label: string;
  date: string;
  isoDate?: string;
}

interface ScheduleWeeklyMatrixProps {
  shifts: ShiftSlot[];
  staffProfiles?: StaffScheduleProfile[];
  filterStaff: string;
  onSelectFilterStaff: (staffId: string) => void;
  filterRole?: "all" | StaffScheduleRole;
  onSelectFilterRole?: (role: "all" | StaffScheduleRole) => void;
  daysOfWeek?: MatrixDayInfo[];
  getCoverageAlertForDate?: (dateIso: string) => DailyCoverageAlert;
  onSelectShift?: (shift: ShiftSlot, dayInfo?: MatrixDayInfo) => void;
}

function formatShortStaffName(name: string): string {
  const cleanName = name.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const parts = cleanName.split(/\s+/);
  if (parts[0] === "BS." || parts[0] === "LT.") {
    return `${parts[0]} ${parts.slice(-2).join(" ")}`;
  }
  return parts.slice(-2).join(" ");
}

/** Staff role & color legend + 7-day real-date weekly shift matrix grid with coverage alerts. */
export function ScheduleWeeklyMatrix({
  shifts,
  staffProfiles,
  filterStaff,
  onSelectFilterStaff,
  filterRole = "all",
  onSelectFilterRole,
  daysOfWeek = DAYS_OF_WEEK,
  getCoverageAlertForDate,
  onSelectShift,
}: ScheduleWeeklyMatrixProps) {
  const todayIso = getIsoDateLocal(new Date());
  const resolvedStaffProfiles = staffProfiles ?? [];

  const visibleStaffProfiles = resolvedStaffProfiles.filter(
    (st) => filterRole === "all" || st.role === filterRole
  );

  const matchesFilters = (s: ShiftSlot) => {
    if (filterRole !== "all" && s.staffRole !== filterRole) return false;
    if (filterStaff !== "all" && s.staffId !== filterStaff) return false;
    return true;
  };

  const matchShiftToDay = (s: ShiftSlot, dayIdx: number, dayIso?: string) => {
    if (dayIso) return s.date === dayIso;
    return s.dayIndex === dayIdx;
  };

  return (
    <>
      {/* Thanh lọc Vai trò + Mã màu nhân sự + Chú giải trạng thái */}
      <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3 text-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {onSelectFilterRole && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-zinc-500 mr-1">Nhóm nhân sự:</span>
              {[
                { id: "all", label: `Tất cả (${resolvedStaffProfiles.length})` },
                {
                  id: "vet",
                  label: `Bác sĩ (${resolvedStaffProfiles.filter((s) => s.role === "vet").length})`,
                },
                {
                  id: "care",
                  label: `NV Chăm sóc (${resolvedStaffProfiles.filter((s) => s.role === "care").length})`,
                },
                {
                  id: "receptionist",
                  label: `Lễ tân (${resolvedStaffProfiles.filter((s) => s.role === "receptionist").length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onSelectFilterRole(tab.id as "all" | StaffScheduleRole);
                    onSelectFilterStaff("all");
                  }}
                  className={`px-2.5 py-1 rounded-xl font-bold transition-all cursor-pointer ${
                    filterRole === tab.id
                      ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 shadow-xs"
                      : "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Ca có khách
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-500" /> Ca bổ sung
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Khóa slot tạm
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500" /> Nghỉ đột xuất / Cần điều phối
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-zinc-400" /> Nghỉ phép thường
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-border/60">
          <span className="font-bold text-zinc-500">Nhân sự:</span>
          {visibleStaffProfiles.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() =>
                onSelectFilterStaff(filterStaff === st.id ? "all" : st.id)
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border transition-all cursor-pointer ${
                filterStaff === st.id
                  ? "ring-2 ring-zinc-900 dark:ring-primary font-extrabold"
                  : "opacity-90 hover:opacity-100"
              } ${st.bgLight}`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: st.color }}
              />
              <span>{st.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Ma trận tuần theo ngày thực YYYY-MM-DD */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-x-auto">
        <div className="min-w-[880px]">
          {/* Header cột ngày + Cảnh báo độ phủ trực */}
          <div className="grid grid-cols-8 gap-2 border-b border-zinc-200 dark:border-border pb-3 mb-3 text-xs">
            <div className="font-bold text-zinc-400 uppercase tracking-wider py-1">
              Khung giờ
            </div>
            {daysOfWeek.map((d, idx) => {
              const isToday = Boolean(d.isoDate && d.isoDate === todayIso);
              const alert =
                d.isoDate && getCoverageAlertForDate
                  ? getCoverageAlertForDate(d.isoDate)
                  : null;
              return (
                <div
                  key={d.isoDate ?? idx}
                  className={`text-center rounded-xl px-1.5 py-1 ${
                    isToday
                      ? "bg-[#6B1F2E]/8 dark:bg-[#FF7F6B]/12 ring-1 ring-[#6B1F2E]/30 dark:ring-[#FF7F6B]/30"
                      : ""
                  }`}
                >
                  <div className="font-bold text-zinc-900 dark:text-foreground flex items-center justify-center gap-1">
                    <span>{d.label}</span>
                    {isToday && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-[#6B1F2E] dark:bg-[#FF7F6B] text-white dark:text-zinc-950 font-extrabold">
                        Nay
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-400">{d.date}</div>

                  {alert &&
                    (alert.missingVet ||
                      alert.emptyReception ||
                      alert.impactedBookingsCount > 0) && (
                      <div className="mt-1.5 flex flex-col gap-1 items-center">
                        {alert.missingVet && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Thiếu BS trực
                          </span>
                        )}
                        {alert.emptyReception && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                            Trống quầy LT
                          </span>
                        )}
                        {alert.impactedBookingsCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                            {alert.impactedBookingsCount} ca cần điều phối
                          </span>
                        )}
                      </div>
                    )}
                </div>
              );
            })}
          </div>

          <div className="space-y-3">
            {/* Dải Nghỉ cả ngày (Phép thường & Nghỉ đột xuất) */}
            <div className="grid grid-cols-8 gap-2 items-stretch text-xs">
              <div className="flex items-center font-bold text-zinc-500 bg-zinc-50 dark:bg-muted/60 rounded-2xl px-2.5 py-2 text-[11px]">
                <span>Nghỉ cả ngày</span>
              </div>
              {daysOfWeek.map((dayInfo, dayIdx) => {
                if (dayIdx === 6) {
                  return (
                    <div
                      key={`leave-cn-${dayIdx}`}
                      className="min-h-[44px] p-1.5 rounded-2xl border border-dashed border-zinc-200 dark:border-border bg-zinc-100/70 dark:bg-muted/40 flex items-center justify-center text-[10px] font-semibold text-zinc-400"
                    >
                      Đóng cửa
                    </div>
                  );
                }
                const dayLeaves = shifts.filter(
                  (s) =>
                    s.source === "leave" &&
                    matchShiftToDay(s, dayIdx, dayInfo.isoDate) &&
                    matchesFilters(s)
                );
                return (
                  <div
                    key={`leave-${dayInfo.isoDate ?? dayIdx}`}
                    className="min-h-[44px] p-1.5 rounded-2xl border border-zinc-100 dark:border-border/80 bg-zinc-50/40 dark:bg-card/40 flex flex-col justify-center gap-1"
                  >
                    {dayLeaves.length === 0 ? (
                      <div className="text-center text-[10px] text-emerald-600/70 dark:text-emerald-400/70 font-medium">
                        Đủ nhân sự
                      </div>
                    ) : (
                      dayLeaves.map((lv) => (
                        <button
                          key={lv.id}
                          type="button"
                          onClick={() => onSelectShift?.(lv, dayInfo)}
                          className={`w-full text-left px-2 py-1 rounded-lg border text-[10px] font-bold transition-all cursor-pointer truncate ${
                            lv.type === "emergency_leave"
                              ? "bg-rose-500/15 border-rose-400/50 text-rose-700 dark:text-rose-300"
                              : lv.staffRole === "receptionist"
                              ? "bg-amber-500/15 border-amber-400/50 text-amber-700 dark:text-amber-300"
                              : "bg-zinc-200/70 dark:bg-muted border-zinc-300/60 dark:border-border text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          <div className="flex items-center gap-1 truncate">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: lv.staffColor }}
                            />
                            <span className="truncate">
                              {formatShortStaffName(lv.staffName)}
                            </span>
                          </div>
                          <div className="text-[9px] font-semibold opacity-85 truncate">
                            {lv.type === "emergency_leave"
                              ? "Nghỉ đột xuất"
                              : lv.staffRole === "receptionist"
                              ? "Nghỉ · Trống quầy"
                              : "Nghỉ phép"}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                );
              })}
            </div>

            {/* 4 block 2h + dải Nghỉ trưa cố định 12:00 - 13:00 */}
            {[
              TIME_SLOTS[0],
              TIME_SLOTS[1],
              LUNCH_SLOT,
              TIME_SLOTS[2],
              TIME_SLOTS[3],
            ].map((slot) => {
              if (slot === LUNCH_SLOT) {
                return (
                  <div
                    key={slot}
                    className="grid grid-cols-8 gap-2 items-stretch text-xs"
                  >
                    <div className="flex items-center font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl px-2.5 py-2 text-[11px]">
                      <Clock className="w-3.5 h-3.5 text-amber-500 mr-1.5 shrink-0" />
                      <span>{LUNCH_SLOT}</span>
                    </div>
                    <div className="col-span-7 flex items-center justify-center rounded-2xl border border-dashed border-amber-300/80 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      Nghỉ trưa cố định (12:00 – 13:00) · Khóa slot toàn trung tâm
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={slot}
                  className="grid grid-cols-8 gap-2 items-stretch text-xs"
                >
                  <div className="flex items-center font-semibold text-zinc-500 bg-zinc-50 dark:bg-muted/60 rounded-2xl px-2.5 py-2 text-[11px]">
                    <Clock className="w-3.5 h-3.5 text-zinc-400 mr-1.5 shrink-0" />
                    <span>{slot}</span>
                  </div>

                  {daysOfWeek.map((dayInfo, dayIdx) => {
                    if (dayIdx === 6) {
                      return (
                        <div
                          key={`cn-${dayIdx}`}
                          className="min-h-[84px] p-1.5 rounded-2xl border border-dashed border-zinc-200 dark:border-border bg-zinc-100/70 dark:bg-muted/40 flex items-center justify-center text-center text-[10px] font-semibold text-zinc-400 dark:text-muted-foreground"
                        >
                          Nghỉ cố định (CN)
                        </div>
                      );
                    }

                    const matchingShifts = shifts.filter(
                      (s) =>
                        s.source !== "leave" &&
                        matchShiftToDay(s, dayIdx, dayInfo.isoDate) &&
                        s.timeSlot === slot &&
                        matchesFilters(s)
                    );

                    return (
                      <div
                        key={dayInfo.isoDate ?? dayIdx}
                        className="min-h-[84px] p-1.5 rounded-2xl border border-zinc-100 dark:border-border/80 bg-zinc-50/50 dark:bg-card/40 space-y-1.5 flex flex-col justify-center"
                      >
                        {matchingShifts.length === 0 ? (
                          <div className="text-center text-[10px] text-zinc-300 dark:text-muted-foreground italic">
                            Trống
                          </div>
                        ) : (
                          matchingShifts.map((sh) => {
                            const isEmergencyImpacted =
                              sh.type === "booked" && Boolean(sh.needsEmergencyReassign);
                            const isDisabled = Boolean(sh.disabledByLeave);

                            return (
                              <button
                                key={sh.id}
                                type="button"
                                onClick={() => onSelectShift?.(sh, dayInfo)}
                                className={`w-full text-left p-2 rounded-xl border text-[11px] transition-all hover:shadow-sm cursor-pointer ${
                                  isDisabled
                                    ? "bg-zinc-100/80 dark:bg-muted/40 border-dashed border-zinc-300 dark:border-border opacity-55 line-through"
                                    : isEmergencyImpacted
                                    ? "bg-rose-50 dark:bg-rose-950/35 border-rose-400 dark:border-rose-700 ring-1 ring-rose-400/40"
                                    : sh.type === "booked"
                                    ? "bg-white dark:bg-muted border-zinc-200 dark:border-border hover:border-[#6B1F2E]/40 dark:hover:border-primary/40"
                                    : sh.type === "supplemental"
                                    ? "bg-sky-50 dark:bg-sky-950/25 border-sky-200 dark:border-sky-900/50 text-sky-800 dark:text-sky-300 hover:border-sky-400"
                                    : sh.type === "blocked"
                                    ? "bg-amber-50 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300 hover:border-amber-400"
                                    : "bg-zinc-100 dark:bg-muted text-zinc-400 border-transparent"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[9px] font-mono text-zinc-400 mb-0.5">
                                  <span>
                                    {sh.startTime}–{sh.endTime}
                                  </span>
                                  {isEmergencyImpacted && (
                                    <span className="px-1 py-0.2 rounded bg-rose-600 text-white font-sans font-bold">
                                      Điều phối
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 font-bold text-zinc-900 dark:text-foreground truncate">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: sh.staffColor }}
                                  />
                                  <span className="truncate">
                                    {formatShortStaffName(sh.staffName)}
                                  </span>
                                </div>

                                {sh.type === "booked" && (
                                  <div className="mt-1 text-[10px] space-y-0.5">
                                    <div className="font-semibold text-[#6B1F2E] dark:text-[#FF7F6B] truncate">
                                      {sh.petName || sh.customerName}
                                    </div>
                                    <div className="text-zinc-400 truncate">
                                      {sh.service}
                                    </div>
                                  </div>
                                )}

                                {sh.type === "supplemental" && (
                                  <div className="mt-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1 truncate">
                                    <Sparkles className="w-3 h-3 shrink-0" />
                                    <span className="truncate">
                                      {isDisabled ? "Hủy do nghỉ phép" : "Ca bổ sung"}
                                    </span>
                                  </div>
                                )}

                                {sh.type === "blocked" && (
                                  <div className="mt-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1 truncate">
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span className="truncate">Khóa slot tạm</span>
                                  </div>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
