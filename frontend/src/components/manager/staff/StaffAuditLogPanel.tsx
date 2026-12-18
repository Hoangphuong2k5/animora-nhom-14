"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, Search } from "lucide-react";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import {
  EXPERT_SYNC_EVENT,
  SALARY_SYNC_EVENT,
  STAFF_AUDIT_SYNC_EVENT,
  type StaffAuditCategory,
  type StaffAuditLogEntry,
} from "@/sync/clinicalSync";
import { RECEPTIONIST_SYNC_EVENT } from "@/data/receptionistOpsData";
import {
  fetchManagerAllSalaryHistoryApi,
  fetchManagerAuditLogsApi,
} from "@/services/animora/managerApi";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { panelCard } from "./useStaffOps";
import {
  formatAuditActionLabel,
  formatAuditActorName,
  formatAuditDiffPair,
  formatAuditEntityLabel,
  isStaffAuditRow,
  safeParseAuditJson,
} from "@/utils/auditLogFormatter";

const CATEGORY_META: Record<
  StaffAuditCategory,
  { label: string; badgeCls: string }
> = {
  leave_regular: {
    label: "Nghỉ phép thường",
    badgeCls:
      "bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/20",
  },
  leave_emergency: {
    label: "Nghỉ đột xuất",
    badgeCls:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/20",
  },
  salary: {
    label: "Điều chỉnh lương",
    badgeCls:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20",
  },
  schedule_sync: {
    label: "Đồng bộ Lịch (EC-02)",
    badgeCls:
      "bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20",
  },
};

export type StaffAuditScope = "all" | "salary" | "leave";

interface StaffAuditLogPanelProps {
  scope?: StaffAuditScope;
  compact?: boolean;
}

/**
 * BR-STF-10 / Phần IV.1 (Animora v1.5) — Nhật ký Audit Log Nhân sự & Lương bất biến (Chỉ thêm).
 * - `scope="salary"`: Hiển thị trong Tab Quản lý Lương (chỉ log điều chỉnh mức lương cấp dưới).
 * - `scope="leave"`: Hiển thị trong Drawer "Nhật ký xử lý" tại Tab Nghỉ phép & Đột xuất
 *   (gồm gửi/tự hủy/duyệt/từ chối nghỉ thường, nghỉ đột xuất & vô hiệu Ca bổ sung EC-02).
 */
export function StaffAuditLogPanel({
  scope = "all",
  compact = false,
}: StaffAuditLogPanelProps) {
  const [logs, setLogs] = useState<StaffAuditLogEntry[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | StaffAuditCategory
  >("all");
  const [searchQuery, setSearchQuery] = useState("");

  const refreshLogs = useCallback(async () => {
    try {
      const [hrAuditRows, salaryRows] = await Promise.all([
        scope === "salary"
          ? Promise.resolve([])
          : fetchManagerAuditLogsApi({ auditGroup: "HR_ADMIN", limit: 120 }).catch(
              () => []
            ),
        scope === "leave"
          ? Promise.resolve([])
          : fetchManagerAllSalaryHistoryApi().catch(() => []),
      ]);

      const mappedSalary: StaffAuditLogEntry[] = salaryRows.map((s) => ({
        id: `sal-${s.salary_log_id}`,
        category: "salary",
        targetStaffId: String(s.target_user_id),
        targetStaffName: s.target_name || `User #${s.target_user_id}`,
        targetStaffRole:
          s.target_role === "BS"
            ? "vet"
            : s.target_role === "LT"
              ? "receptionist"
              : "care",
        actionLabel: "Điều chỉnh mức lương cơ bản",
        actorId: String(s.changed_by_user_id ?? "system"),
        actorName: s.changed_by_name || `User #${s.changed_by_user_id}`,
        targetRef: `SAL-${s.salary_log_id}`,
        beforeState: `${Number(s.old_salary ?? 0).toLocaleString("vi-VN")}₫`,
        afterState: `${Number(s.new_salary ?? 0).toLocaleString("vi-VN")}₫`,
        reason: s.reason,
        createdAt: s.created_at,
      }));

      const mappedHr: StaffAuditLogEntry[] = hrAuditRows
        .filter((row) => isStaffAuditRow(row))
        .map((row) => {
          const act = String(row.action_type || "").toUpperCase();
          const oldObj = safeParseAuditJson(row.old_values);
          const newObj = safeParseAuditJson(row.new_values);
          const category: StaffAuditCategory = act.includes("EMERGENCY")
            ? "leave_emergency"
            : act.includes("EXTRA_SHIFT")
              ? "schedule_sync"
              : act.includes("SALARY")
                ? "salary"
                : "leave_regular";
          const { before, after } = formatAuditDiffPair(
            row.old_values,
            row.new_values,
            {
              entityName: row.entity_name,
              entityId: row.entity_id,
              actionType: row.action_type,
            }
          );
          const entityLabel = formatAuditEntityLabel(
            row.entity_name,
            row.entity_id,
            oldObj,
            newObj
          );
          const staffName = String(
            newObj?.staff_name ??
              newObj?.full_name ??
              oldObj?.staff_name ??
              oldObj?.full_name ??
              ""
          ).trim();
          return {
            id: `hr-${row.audit_log_id}`,
            category,
            targetStaffId: String(row.entity_id || ""),
            targetStaffName: staffName || entityLabel,
            targetStaffRole: "vet",
            actionLabel: formatAuditActionLabel(row.action_type, oldObj, newObj),
            actorId: String(row.actor_user_id ?? "system"),
            actorName: formatAuditActorName(row.actor_name, row.actor_role, "Quản lý"),
            targetRef: staffName ? entityLabel : undefined,
            beforeState: before,
            afterState: after,
            reason: row.reason || undefined,
            createdAt: row.created_at,
          };
        });

      const merged = [...mappedSalary, ...mappedHr].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      setLogs(merged);
    } catch {
      // handled gracefully
    }
  }, [scope]);

  useEffect(() => {
    const trigger = () => {
      void refreshLogs();
    };
    queueMicrotask(trigger);
    window.addEventListener(STAFF_AUDIT_SYNC_EVENT, trigger);
    window.addEventListener(SALARY_SYNC_EVENT, trigger);
    window.addEventListener(EXPERT_SYNC_EVENT, trigger);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, trigger);
    return () => {
      window.removeEventListener(STAFF_AUDIT_SYNC_EVENT, trigger);
      window.removeEventListener(SALARY_SYNC_EVENT, trigger);
      window.removeEventListener(EXPERT_SYNC_EVENT, trigger);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, trigger);
    };
  }, [refreshLogs]);

  const scopedLogs = useMemo(() => {
    if (scope === "salary") {
      return logs.filter((l) => l.category === "salary");
    }
    if (scope === "leave") {
      return logs.filter((l) => l.category !== "salary");
    }
    return logs;
  }, [logs, scope]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedLogs
      .filter((l) => {
        if (scope === "salary") return true;
        return categoryFilter === "all" || l.category === categoryFilter;
      })
      .filter((l) => {
        if (!q) return true;
        return (
          l.targetStaffName.toLowerCase().includes(q) ||
          l.actionLabel.toLowerCase().includes(q) ||
          l.actorName.toLowerCase().includes(q) ||
          (l.reason?.toLowerCase().includes(q) ?? false) ||
          (l.targetRef?.toLowerCase().includes(q) ?? false)
        );
      });
  }, [scopedLogs, scope, categoryFilter, searchQuery]);

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedLogs,
  } = usePagination(filtered, 5);

  const filterChips: Array<{ id: "all" | StaffAuditCategory; label: string }> =
    scope === "leave"
      ? [
          { id: "all", label: `Tất cả (${scopedLogs.length})` },
          { id: "leave_regular", label: "Nghỉ phép thường" },
          { id: "leave_emergency", label: "Nghỉ đột xuất" },
          { id: "schedule_sync", label: "Đồng bộ Lịch (EC-02)" },
        ]
      : [
          { id: "all", label: `Tất cả (${scopedLogs.length})` },
          { id: "leave_regular", label: "Nghỉ phép thường" },
          { id: "leave_emergency", label: "Nghỉ đột xuất" },
          { id: "salary", label: "Điều chỉnh lương" },
          { id: "schedule_sync", label: "Đồng bộ Lịch (EC-02)" },
        ];

  const headerTitle =
    scope === "salary"
      ? "Nhật Ký Điều Chỉnh Lương (Audit Log — Chỉ thêm • Bất biến)"
      : scope === "leave"
      ? "Nhật Ký Xử Lý Nghỉ Phép & Đồng Bộ Lịch (Chỉ thêm • Bất biến)"
      : "Nhật Ký Audit Log Nhân Sự & Lương (Chỉ thêm • Bất biến)";

  const headerDesc =
    scope === "salary"
      ? "Ghi nhận tự động mọi lần điều chỉnh mức lương cơ bản cấp dưới (Trước → Sau, lý do và người thực hiện)."
      : scope === "leave"
      ? "Ghi nhận bất biến mọi thao tác gửi/tự hủy/duyệt/từ chối đơn nghỉ (BS, NVCS, LT), tạo nghỉ đột xuất, tự chuyển ca & vô hiệu Ca bổ sung (EC-02)."
      : "Ghi nhận tự động mọi thao tác gửi/hủy/duyệt/từ chối đơn nghỉ (BS, NVCS, LT), tạo nghỉ đột xuất, vô hiệu ca bổ sung & điều chỉnh lương cấp dưới.";

  return (
    <div className={compact ? "space-y-4" : `${panelCard} space-y-4`}>
      {!compact ? (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-[#FF7F6B]" />
              {headerTitle}
            </h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">{headerDesc}</p>
          </div>

          <div className="flex items-center gap-3 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm nhân sự, lý do, mã..."
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/50 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
              />
            </div>
            {scope === "salary" && (
              <span className="text-[11px] font-mono text-zinc-400 whitespace-nowrap shrink-0">
                {filtered.length} bản ghi
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="relative w-full">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Tìm nhân sự, mã đơn, lý do xử lý..."
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/50 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
          />
        </div>
      )}

      {/* Category Filter Chips (ẩn khi chỉ xem Audit Log Lương) */}
      {scope !== "salary" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {filterChips.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(tab.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-full font-bold transition-colors cursor-pointer ${
                  categoryFilter === tab.id
                    ? "bg-[#FF7F6B] text-white shadow-xs"
                    : "bg-zinc-100 dark:bg-muted/70 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-muted"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-mono text-zinc-400">
            {filtered.length} bản ghi
          </span>
        </div>
      )}

      {/* Paginated Log List (max 5 / trang) */}
      <div className="space-y-2.5">
        {paginatedLogs.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-border rounded-2xl">
            {scope === "leave"
              ? "Chưa có nhật ký xử lý nghỉ phép nào khớp bộ lọc."
              : scope === "salary"
              ? "Chưa có bản ghi điều chỉnh lương nào khớp bộ lọc."
              : "Chưa có bản ghi Audit Log nào phù hợp bộ lọc."}
          </div>
        ) : (
          paginatedLogs.map((entry) => {
            const meta = CATEGORY_META[entry.category];
            return (
              <div
                key={entry.id}
                className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/25 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${meta.badgeCls}`}
                    >
                      {meta.label}
                    </span>
                    <span className="font-bold text-zinc-900 dark:text-foreground">
                      {entry.targetStaffName}
                    </span>
                    <span className="text-zinc-500">• {entry.actionLabel}</span>
                    {entry.targetRef && (
                      <span className="font-mono text-[10px] text-zinc-400">
                        [{entry.targetRef}]
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    {formatDateTimeDdMmYyyy(entry.createdAt)} •{" "}
                    <span className="font-sans font-semibold text-zinc-600 dark:text-zinc-300">
                      {entry.actorName}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border min-w-0">
                    <div className="text-[9px] font-extrabold uppercase tracking-wider text-zinc-400">
                      Trước khi thay đổi
                    </div>
                    <div className="text-zinc-700 dark:text-zinc-300 font-medium mt-0.5 break-words">
                      {entry.beforeState}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border min-w-0">
                    <div className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Sau khi thay đổi
                    </div>
                    <div className="text-emerald-700 dark:text-emerald-300 font-bold mt-0.5 break-words">
                      {entry.afterState}
                    </div>
                  </div>
                </div>

                {entry.reason && (
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    <strong className="text-zinc-700 dark:text-zinc-300">
                      Lý do / Ghi chú:
                    </strong>{" "}
                    {entry.reason}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}
