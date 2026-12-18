"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Info,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  EXPERT_SYNC_EVENT,
  downloadMonthlyAttendanceCsv,
} from "@/sync/clinicalSync";
import {
  RECEPTIONIST_SYNC_EVENT,
  evaluateReceptionistMonthlyLeaveQuota,
  getReceptionistMonthlyAbsenceDetails,
  type ReceptionistLeaveRequest,
} from "@/data/receptionistOpsData";
import {
  fetchManagerLeavesApi,
  fetchManagerStaffApi,
  type SubordinateStaffRow,
} from "@/services/animora/managerApi";
import {
  evaluateMonthlyLeaveQuota,
  getExpertMonthlyAbsenceDetails,
  getLeaveTypeLabel,
  mapBackendReasonGroupToLeaveType,
  type StaffMonthlyAbsenceDetail,
} from "@/policies/expertPolicy";
import type { ExpertStoreState } from "@/types/expert.type";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { panelCard, thClass } from "./useStaffOps";

type QuotaRoleFilter = "all" | "vet" | "care" | "receptionist";

interface LeaveQuotaPanelProps {
  readOnly?: boolean;
}

function shiftMonthYm(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  return `Tháng ${Number(m)}/${y}`;
}

/**
 * BR-STF-06 (Animora v1.5 Mục 5) — Bảng Quỹ Nghỉ Phép & Vắng Mặt dùng chung cho Quản lý & Admin:
 * - Đủ 6 nhân sự chuẩn (3 BS · 2 NVCS · 1 LT), dùng giờ địa phương UTC+7 (`getTodayLocalIso`).
 * - Tách 4 nhóm khớp 100%: Nghỉ luân phiên · Nghỉ ốm/Không lương · Nghỉ đột xuất · Còn lại (kèm Vượt quỹ).
 * - Chọn tháng đối chiếu, tách nhãn "+X chờ duyệt", mở rộng dòng xem từng ngày nghỉ & Xuất CSV cho kế toán.
 */
export function LeaveQuotaPanel({ readOnly = false }: LeaveQuotaPanelProps) {
  const currentMonthYm = useMemo(() => getTodayLocalIso().slice(0, 7), []);
  const [selectedMonthYm, setSelectedMonthYm] = useState<string>(currentMonthYm);
  const [roleFilter, setRoleFilter] = useState<QuotaRoleFilter>("all");
  const [expandedStaffIds, setExpandedStaffIds] = useState<Record<string, boolean>>({});

  const [stores, setStores] = useState<Record<string, ExpertStoreState>>({});
  const [recStaffRows, setRecStaffRows] = useState<SubordinateStaffRow[]>([]);
  const [recLeaveReqs, setRecLeaveReqs] = useState<ReceptionistLeaveRequest[]>([]);

  const refreshStores = useCallback(async () => {
    try {
      const [staffRows, leaveRows] = await Promise.all([
        fetchManagerStaffApi(),
        fetchManagerLeavesApi(),
      ]);

      const nextStores: Record<string, ExpertStoreState> = {};
      for (const s of staffRows) {
        if (s.staff_role === "LT") continue;
        const uid = String(s.user_id);
        nextStores[uid] = {
          version: 1,
          profile: {
            id: uid,
            fullName: s.full_name,
            email: s.email,
            phone: s.phone_number || "",
            avatar: "",
            expertType: s.staff_role === "BS" ? "vet" : "groomer",
            employmentType: "full_time",
            bio: s.specialization || "",
            specialties: s.specialization ? [s.specialization] : [],
            certificates: [],
            joinedAt: (s.created_at || "2026-01-01").slice(0, 10),
          },
          appointments: [],
          prescriptions: [],
          medicalRecords: [],
          healthEntries: [],
          weightLogs: [],
          shifts: [],
          shiftRequests: leaveRows
            .filter((l) => String(l.staff_user_id) === uid)
            .map((l) => {
              const st = String(l.leave_status || "").toUpperCase();
              return {
                id: String(l.leave_request_id),
                expertId: uid,
                kind: "leave" as const,
                leaveType: mapBackendReasonGroupToLeaveType(
                  l.leave_category,
                  l.leave_reason_group
                ),
                date: String(l.leave_date || "").slice(0, 10),
                reason: l.reason_detail || l.leave_reason_group,
                status:
                  st === "APPROVED"
                    ? ("approved" as const)
                    : st === "REJECTED" || st === "CANCELLED"
                      ? ("rejected" as const)
                      : ("pending" as const),
                createdAt: l.created_at || new Date().toISOString(),
                exceedsMonthlyLeaveLimit: Boolean(l.is_over_quota_unpaid),
              };
            }),
          reviews: [],
          notifications: [],
        };
      }
      setStores(nextStores);
      setRecStaffRows(staffRows.filter((s) => s.staff_role === "LT"));
      setRecLeaveReqs(
        leaveRows
          .filter((l) => l.staff_role === "LT")
          .map((l) => {
            const st = String(l.leave_status || "").toUpperCase();
            return {
              id: String(l.leave_request_id),
              staffId: String(l.staff_user_id),
              staffName: l.staff_name,
              staffEmail: l.staff_email || "",
              date: String(l.leave_date || "").slice(0, 10),
              leaveType: mapBackendReasonGroupToLeaveType(
                l.leave_category,
                l.leave_reason_group
              ),
              reason: l.reason_detail || l.leave_reason_group,
              status:
                st === "APPROVED"
                  ? "approved"
                  : st === "REJECTED" || st === "CANCELLED"
                    ? "rejected"
                    : "pending",
              createdAt: l.created_at || new Date().toISOString(),
              exceedsMonthlyLeaveLimit: Boolean(l.is_over_quota_unpaid),
            };
          })
      );
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const triggerRefresh = () => {
      if (!cancelled) void refreshStores();
    };
    queueMicrotask(triggerRefresh);
    window.addEventListener(EXPERT_SYNC_EVENT, triggerRefresh);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, triggerRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener(EXPERT_SYNC_EVENT, triggerRefresh);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, triggerRefresh);
    };
  }, [refreshStores]);

  const targetMonthAnchor = `${selectedMonthYm}-01`;

  const specialistQuotas = useMemo(() => {
    const experts = Object.entries(stores).map(([id, st]) => {
      const quota = evaluateMonthlyLeaveQuota(
        st.shiftRequests,
        st.shifts,
        id,
        targetMonthAnchor
      );
      const details = getExpertMonthlyAbsenceDetails(
        st.shiftRequests,
        st.shifts,
        id,
        selectedMonthYm
      );
      const role: QuotaRoleFilter =
        st.profile.expertType === "vet" ? "vet" : "care";
      return {
        id,
        fullName: st.profile.fullName,
        role,
        roleLabel: role === "vet" ? "Bác sĩ thú y" : "NV Chăm sóc",
        quota,
        details,
        overLimitDays: Math.max(0, quota.quotaUsedDays - quota.maxDays),
      };
    });

    const recMap = new Map<string, string>();
    for (const s of recStaffRows) {
      recMap.set(String(s.user_id), s.full_name);
    }
    for (const r of recLeaveReqs) {
      if (!recMap.has(r.staffId)) {
        recMap.set(r.staffId, r.staffName);
      }
    }

    const receptionists = Array.from(recMap.entries()).map(
      ([staffId, fullName]) => {
        const quota = evaluateReceptionistMonthlyLeaveQuota(
          recLeaveReqs,
          staffId,
          targetMonthAnchor
        );
        const details = getReceptionistMonthlyAbsenceDetails(
          recLeaveReqs,
          staffId,
          selectedMonthYm
        );
        return {
          id: staffId,
          fullName,
          role: "receptionist" as const,
          roleLabel: "Lễ tân",
          quota,
          details,
          overLimitDays: Math.max(0, quota.quotaUsedDays - quota.maxDays),
        };
      }
    );

    return [...experts, ...receptionists];
  }, [stores, recStaffRows, recLeaveReqs, targetMonthAnchor, selectedMonthYm]);

  const filteredQuotas = useMemo(
    () =>
      roleFilter === "all"
        ? specialistQuotas
        : specialistQuotas.filter((s) => s.role === roleFilter),
    [specialistQuotas, roleFilter]
  );

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedQuotas,
  } = usePagination(filteredQuotas, 5);

  const summary = useMemo(() => {
    const totalStaff = specialistQuotas.length;
    const overLimitCount = specialistQuotas.filter(
      (s) => s.quota.quotaUsedDays >= s.quota.maxDays
    ).length;
    const emergencyDaysTotal = specialistQuotas.reduce(
      (acc, s) => acc + s.quota.emergencyDays,
      0
    );
    return {
      totalStaff,
      overLimitCount,
      withinLimitCount: totalStaff - overLimitCount,
      emergencyDaysTotal,
    };
  }, [specialistQuotas]);

  const toggleExpand = (id: string) => {
    setExpandedStaffIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportCsv = () => {
    downloadMonthlyAttendanceCsv(
      selectedMonthYm,
      filteredQuotas.map((item) => ({
        staffId: item.id,
        fullName: item.fullName,
        roleLabel: item.roleLabel,
        month: selectedMonthYm,
        rotationalDays: item.quota.rotationalDays,
        sickAndUnpaidDays: item.quota.sickDays + item.quota.unpaidDays,
        emergencyDays: item.quota.emergencyDays,
        usedDays: item.quota.usedDays,
        pendingDays: item.quota.pendingDays,
        remainingDays: item.quota.remainingDays,
        overLimitDays: item.overLimitDays,
        datesSummary: item.details
          .map(
            (d) =>
              `${formatDateDdMmYyyy(d.date)} (${getLeaveTypeLabel(d.leaveType)}${
                d.status === "pending" ? " - Chờ duyệt" : ""
              }${d.exceedsMonthlyLeaveLimit ? " - Vượt quỹ" : ""})`
          )
          .join("; "),
      }))
    );
    toast.success(
      `Đã xuất file CSV tổng hợp ngày nghỉ ${formatMonthLabel(selectedMonthYm)} cho kế toán đối chiếu!`
    );
  };

  return (
    <div className="space-y-4">
      {/* Thẻ tóm tắt quỹ nghỉ tháng */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-foreground">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-zinc-400 font-semibold uppercase tracking-wide">
              Nhân sự theo dõi ({formatMonthLabel(selectedMonthYm)})
            </div>
            <div className="text-base font-extrabold text-zinc-900 dark:text-foreground leading-tight">
              {summary.totalStaff} nhân sự Full-time
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-zinc-400 font-semibold uppercase tracking-wide">
              Trong hạn mức (&lt; 4 ngày)
            </div>
            <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 leading-tight">
              {summary.withinLimitCount} nhân sự
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-zinc-400 font-semibold uppercase tracking-wide">
              Chạm / vượt hạn mức • Đột xuất
            </div>
            <div className="text-base font-extrabold text-rose-600 dark:text-rose-400 leading-tight">
              {summary.overLimitCount} nhân sự · {summary.emergencyDaysTotal} ngày đột xuất
            </div>
          </div>
        </div>
      </div>

      {/* Bảng chi tiết 4 nhóm khớp 100% */}
      <div className={`${panelCard} space-y-3.5`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <h4 className="text-sm font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              Bảng Quỹ Nghỉ Phép {formatMonthLabel(selectedMonthYm)} (Tách 4 Nhóm Khớp 100%)
            </h4>
            <Popover>
              <PopoverTrigger
                type="button"
                aria-label="Thông tin quy tắc quỹ nghỉ phép"
                title="Xem quy tắc quỹ nghỉ phép"
                className="inline-flex items-center justify-center rounded-full p-1 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 transition-colors cursor-pointer"
              >
                <Info className="w-4 h-4" />
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-80 sm:w-96 p-3.5 rounded-2xl text-xs space-y-2 leading-relaxed"
              >
                <div className="font-bold text-zinc-900 dark:text-foreground">
                  Phân tách Quỹ nghỉ phép (Reset ngày 01 hàng tháng)
                </div>
                <p className="text-zinc-600 dark:text-zinc-300">
                  <strong>Quỹ 4 ngày/tháng</strong> chỉ tính{" "}
                  <strong>Nghỉ luân phiên</strong> + <strong>Nghỉ đột xuất</strong>.{" "}
                  <strong>Nghỉ ốm</strong> &amp; <strong>Nghỉ không lương</strong> được theo dõi riêng,{" "}
                  <strong>không trừ vào quỹ 4 ngày/tháng</strong>.
                </p>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Month Switcher */}
            <div className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectedMonthYm((m) => shiftMonthYm(m, -1))}
                title="Tháng trước"
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-card cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 font-bold text-zinc-800 dark:text-foreground flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                {formatMonthLabel(selectedMonthYm)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonthYm((m) => shiftMonthYm(m, 1))}
                title="Tháng sau"
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-card cursor-pointer transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {selectedMonthYm !== currentMonthYm && (
                <button
                  type="button"
                  onClick={() => setSelectedMonthYm(currentMonthYm)}
                  className="ml-1 px-2 py-1 rounded-lg bg-[#6B1F2E] text-white text-[10px] font-bold cursor-pointer"
                >
                  Tháng này
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-xs font-bold text-zinc-700 dark:text-foreground cursor-pointer transition-colors"
              title="Xuất bảng tổng hợp ngày nghỉ (không tự tính tiền lương)"
            >
              <Download className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Xuất CSV kế toán</span>
            </button>
          </div>
        </div>

        {/* Role filter pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-100 dark:border-border/60">
          <div className="inline-flex flex-wrap items-center gap-1 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-xl text-xs">
            {(
              [
                { id: "all", label: `Tất cả (${specialistQuotas.length})` },
                {
                  id: "vet",
                  label: `Bác sĩ (${specialistQuotas.filter((s) => s.role === "vet").length})`,
                },
                {
                  id: "care",
                  label: `NV Chăm sóc (${specialistQuotas.filter((s) => s.role === "care").length})`,
                },
                {
                  id: "receptionist",
                  label: `Lễ tân (${specialistQuotas.filter((s) => s.role === "receptionist").length})`,
                },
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

          <span className="text-[11px] text-zinc-400">
            Bấm vào từng nhân sự để xem danh sách ngày nghỉ chi tiết{readOnly ? " • Chế độ chỉ xem" : ""}
          </span>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60">
              <TableRow className="hover:bg-transparent border-zinc-200/80 dark:border-border/60">
                <TableHead className={`${thClass} px-2.5 whitespace-normal leading-tight`}>
                  Nhân sự
                </TableHead>
                <TableHead className={`${thClass} px-2.5 whitespace-normal leading-tight`}>
                  Vai trò
                </TableHead>
                <TableHead className={`${thClass} px-2 text-center whitespace-normal leading-tight`}>
                  Nghỉ luân phiên
                </TableHead>
                <TableHead className={`${thClass} px-2 text-center whitespace-normal leading-tight`}>
                  Nghỉ ốm / K.lương
                </TableHead>
                <TableHead className={`${thClass} px-2 text-center whitespace-normal leading-tight`}>
                  Nghỉ đột xuất
                </TableHead>
                <TableHead className={`${thClass} px-2 text-center whitespace-normal leading-tight`}>
                  Quỹ đã dùng
                </TableHead>
                <TableHead className={`${thClass} px-2 text-center whitespace-normal leading-tight`}>
                  Còn lại / Tiến độ
                </TableHead>
                <TableHead className={`${thClass} px-2.5 text-right whitespace-normal leading-tight`}>
                  Trạng thái
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedQuotas.map((item) => {
                const q = item.quota;
                const sickAndUnpaid = q.uncappedDays;
                const percent = Math.min(100, Math.round((q.quotaUsedDays / q.maxDays) * 100));
                const isOver = q.quotaUsedDays > q.maxDays;
                const isAtOrOver = q.quotaUsedDays >= q.maxDays;
                const isNearLimit = q.quotaUsedDays === q.maxDays - 1;
                const isExpanded = Boolean(expandedStaffIds[item.id]);

                return (
                  <React.Fragment key={item.id}>
                    <TableRow
                      onClick={() => toggleExpand(item.id)}
                      className="border-zinc-200/70 dark:border-border/60 hover:bg-zinc-50/70 dark:hover:bg-muted/40 transition-colors cursor-pointer"
                    >
                      <TableCell className="py-3 px-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-zinc-400">
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div>
                            <div className="font-bold text-zinc-900 dark:text-foreground">
                              {item.fullName}
                            </div>
                            <div className="text-[10px] text-zinc-400 font-mono">
                              {item.id}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="py-3 px-2.5">
                        <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                          {item.roleLabel}
                        </div>
                        <span className="inline-block px-2 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          Full-time
                        </span>
                      </TableCell>

                      <TableCell className="py-3 px-2 text-center font-bold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {q.rotationalDays} ngày
                      </TableCell>

                      <TableCell className="py-3 px-2 text-center font-bold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        <div>{sickAndUnpaid} ngày</div>
                        {sickAndUnpaid > 0 && (
                          <div className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Không trừ quỹ
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-3 px-2 text-center font-bold whitespace-nowrap">
                        <span
                          className={
                            q.emergencyDays > 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-zinc-400"
                          }
                        >
                          {q.emergencyDays} ngày
                        </span>
                      </TableCell>

                      <TableCell className="py-3 px-2 text-center whitespace-nowrap">
                        <div
                          className={`font-extrabold text-sm ${
                            isAtOrOver
                              ? "text-rose-600 dark:text-rose-400"
                              : isNearLimit
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-zinc-900 dark:text-foreground"
                          }`}
                        >
                          {q.quotaUsedDays} / {q.maxDays} ngày
                        </div>
                        {q.pendingDays > 0 && (
                          <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                            (gồm {q.pendingDays} chờ duyệt)
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-3 px-2 text-center w-32">
                        <div className="w-full bg-zinc-200 dark:bg-muted rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-2 rounded-full transition-all ${
                              isAtOrOver
                                ? "bg-rose-500"
                                : isNearLimit
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                            }`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1 whitespace-nowrap font-semibold">
                          {isOver
                            ? `Còn 0 • Vượt ${item.overLimitDays} ngày`
                            : `Còn lại ${q.remainingDays} ngày`}
                        </div>
                      </TableCell>

                      <TableCell className="py-3 px-2.5 text-right whitespace-nowrap">
                        {isOver ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Vượt {item.overLimitDays} ngày (Không lương)</span>
                          </span>
                        ) : isAtOrOver ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Đã chạm trần 4 ngày</span>
                          </span>
                        ) : isNearLimit ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800">
                            <span>Sắp chạm hạn mức</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Trong hạn mức</span>
                          </span>
                        )}
                      </TableCell>
                    </TableRow>

                    {isExpanded && (
                      <TableRow className="bg-zinc-50/70 dark:bg-muted/25 hover:bg-zinc-50/70 dark:hover:bg-muted/25">
                        <TableCell colSpan={8} className="py-3 px-4">
                          {item.details.length === 0 ? (
                            <div className="text-[11px] text-zinc-400 italic">
                              Nhân sự chưa phát sinh ngày nghỉ nào trong{" "}
                              {formatMonthLabel(selectedMonthYm)}.
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                                Chi tiết {item.details.length} ngày nghỉ trong{" "}
                                {formatMonthLabel(selectedMonthYm)}:
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {item.details.map((d: StaffMonthlyAbsenceDetail) => (
                                  <div
                                    key={d.id}
                                    className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border flex flex-col gap-1 text-[11px]"
                                  >
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <span className="font-mono font-bold text-zinc-900 dark:text-foreground">
                                        {formatDateDdMmYyyy(d.date)}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                            d.leaveType === "emergency"
                                              ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                              : "bg-zinc-100 text-zinc-700 dark:bg-muted dark:text-zinc-300"
                                          }`}
                                        >
                                          {getLeaveTypeLabel(d.leaveType)}
                                        </span>
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                            d.status === "approved"
                                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                          }`}
                                        >
                                          {d.status === "approved"
                                            ? "Đã duyệt"
                                            : "Chờ duyệt"}
                                        </span>
                                        {d.exceedsMonthlyLeaveLimit && (
                                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-600 text-white">
                                            Vượt quỹ
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="text-zinc-600 dark:text-zinc-300">
                                      {d.reason}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
}
