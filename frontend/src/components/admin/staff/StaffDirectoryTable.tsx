"use client";

import React, { useMemo, useState } from "react";
import { Search, ShieldCheck, Star } from "lucide-react";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { isSundayDateIso } from "@/policies/expertPolicy";
import type { ReceptionistLeaveRequest } from "@/data/receptionistOpsData";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import type { ExpertStoreState } from "@/types/expert.type";
import type { CanonicalStaffRoleGroup, StaffItem } from "./staffData";

interface StaffDirectoryTableProps {
  staffList: StaffItem[];
  expertStores: Record<string, ExpertStoreState>;
  recLeaveReqs?: ReceptionistLeaveRequest[];
  servingTodayStaffIds?: Set<string>;
  onSelectStaff: (staff: StaffItem) => void;
}

type LiveStatusKind =
  | "sunday_off"
  | "emergency_leave"
  | "leave"
  | "serving"
  | "on_duty";

/**
 * BR-STF-08 & BR-STF-09 (Animora v1.5):
 * - Chuẩn 6 nhân sự (3 BS · 2 NVCS · 1 LT), không còn badge/luồng duyệt chứng chỉ trên web.
 * - Tính realtime Trạng thái hôm nay & Số ca tháng này từ dữ liệu sống + tìm kiếm & lọc 3 vai trò.
 */
export function StaffDirectoryTable({
  staffList,
  expertStores,
  recLeaveReqs = [],
  servingTodayStaffIds,
  onSelectStaff,
}: StaffDirectoryTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | CanonicalStaffRoleGroup>(
    "all"
  );

  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const isTodaySunday = useMemo(() => isSundayDateIso(todayIso), [todayIso]);

  const enrichedStaff = useMemo(() => {
    return staffList.map((st) => {
      let liveStatus: LiveStatusKind = isTodaySunday ? "sunday_off" : "on_duty";

      if (!isTodaySunday) {
        if (st.roleGroup === "receptionist") {
          const todayLeave = recLeaveReqs.find(
            (r) =>
              r.staffId === st.id &&
              r.date === todayIso &&
              r.status === "approved"
          );
          if (todayLeave) {
            liveStatus =
              todayLeave.leaveType === "emergency" ? "emergency_leave" : "leave";
          }
        } else if (st.linkedExpertId) {
          const eStore = expertStores[st.linkedExpertId];
          const todayLeave = eStore?.shiftRequests.find(
            (r) =>
              r.kind === "leave" &&
              r.date === todayIso &&
              r.status === "approved"
          );
          if (todayLeave) {
            liveStatus =
              todayLeave.leaveType === "emergency" ? "emergency_leave" : "leave";
          } else if (servingTodayStaffIds?.has(st.linkedExpertId)) {
            liveStatus = "serving";
          }
        }
      }

      const monthlyCasesLive =
        st.roleGroup === "receptionist" ? null : Number(st.monthlyCases ?? 0);

      return {
        ...st,
        liveStatus,
        monthlyCasesLive,
      };
    });
  }, [
    staffList,
    isTodaySunday,
    recLeaveReqs,
    todayIso,
    expertStores,
    servingTodayStaffIds,
  ]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedStaff
      .filter((st) => roleFilter === "all" || st.roleGroup === roleFilter)
      .filter((st) => {
        if (!q) return true;
        return (
          st.name.toLowerCase().includes(q) ||
          st.phone.toLowerCase().includes(q) ||
          st.specialty.toLowerCase().includes(q) ||
          (st.licenseNumber?.toLowerCase().includes(q) ?? false)
        );
      });
  }, [enrichedStaff, roleFilter, searchQuery]);

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedStaff,
  } = usePagination(filtered, 5);

  const counts = useMemo(
    () => ({
      all: staffList.length,
      vet: staffList.filter((s) => s.roleGroup === "vet").length,
      care: staffList.filter((s) => s.roleGroup === "care").length,
      receptionist: staffList.filter((s) => s.roleGroup === "receptionist").length,
    }),
    [staffList]
  );

  const renderStatusPill = (status: LiveStatusKind) => {
    switch (status) {
      case "sunday_off":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-muted text-zinc-500">
            Nghỉ cố định CN
          </span>
        );
      case "emergency_leave":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            Nghỉ đột xuất
          </span>
        );
      case "leave":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Nghỉ phép
          </span>
        );
      case "serving":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
            Đang phục vụ
          </span>
        );
      default:
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            Đang trực
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4 overflow-hidden">
      {/* Toolbar: Search + 3-role filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-xl text-xs w-fit">
          {(
            [
              { id: "all", label: `Tất cả (${counts.all})` },
              { id: "vet", label: `Bác sĩ (${counts.vet})` },
              { id: "care", label: `NV Chăm sóc (${counts.care})` },
              { id: "receptionist", label: `Lễ tân (${counts.receptionist})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRoleFilter(tab.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                roleFilter === tab.id
                  ? "bg-[#6B1F2E] text-white dark:bg-primary dark:text-primary-foreground shadow-xs"
                  : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Tìm tên, SĐT, số CCHN, chuyên môn..."
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/50 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Nhân sự
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Vị trí &amp; Hồ sơ chuyên môn
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Kinh nghiệm
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Đánh giá TB
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Hoạt động tháng này
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Trạng thái hôm nay
              </TableHead>
              <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Hồ sơ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
            {paginatedStaff.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-zinc-400">
                  Không tìm thấy nhân sự phù hợp bộ lọc.
                </TableCell>
              </TableRow>
            )}
            {paginatedStaff.map((st) => (
              <TableRow
                key={st.id}
                className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors group"
              >
                <TableCell className="py-3.5 px-3">
                  <div className="flex items-center gap-3">
                    {st.avatar ? (
                      <img
                        src={st.avatar}
                        alt={st.name}
                        className="w-10 h-10 rounded-2xl object-cover border border-zinc-200 dark:border-border shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30 flex items-center justify-center font-extrabold text-xs shrink-0">
                        {st.name
                          .split(" ")
                          .filter(Boolean)
                          .slice(-2)
                          .map((p) => p[0])
                          .join("")
                          .toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-zinc-900 dark:text-foreground text-sm">
                        {st.name}
                      </div>
                      <div className="text-[11px] text-zinc-400">{st.phone}</div>
                    </div>
                  </div>
                </TableCell>

                <TableCell className="py-3.5 px-3 max-w-[270px] whitespace-normal">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {st.roleType}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-zinc-100 text-zinc-700 dark:bg-muted dark:text-zinc-300">
                      Full-time
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {st.specialty}
                  </div>
                  {st.licenseNumber && (
                    <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>CCHN: {st.licenseNumber}</span>
                    </div>
                  )}
                </TableCell>

                <TableCell className="py-3.5 px-3 text-zinc-600 dark:text-muted-foreground font-medium whitespace-nowrap">
                  {st.experience}
                </TableCell>

                <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                  {st.reviewCount > 0 ? (
                    <div className="inline-flex items-center gap-1 font-extrabold text-amber-500">
                      <Star className="w-3.5 h-3.5 fill-amber-500" />
                      <span>{st.rating.toFixed(1)}</span>
                      <span className="text-[10px] text-zinc-400 font-normal">
                        ({st.reviewCount})
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-zinc-400 font-medium">
                      Chưa có
                    </span>
                  )}
                </TableCell>

                <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                  {st.monthlyCasesLive === null ? (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300">
                      Trực quầy lễ tân
                    </span>
                  ) : (
                    <span className="font-bold text-zinc-900 dark:text-foreground">
                      {st.monthlyCasesLive} ca
                    </span>
                  )}
                </TableCell>

                <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                  {renderStatusPill(st.liveStatus)}
                </TableCell>

                <TableCell className="py-3.5 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onSelectStaff(st)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 font-bold text-zinc-700 dark:text-foreground/85 transition-colors cursor-pointer"
                  >
                    Xem hồ sơ
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}
