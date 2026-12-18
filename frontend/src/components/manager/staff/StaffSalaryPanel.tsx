"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Edit3,
  Eye,
  Info,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTimeDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
  SALARY_SYNC_EVENT,
  canManagerEditSalary,
  type SalaryAuditLogEntry,
  type StaffSalaryRecord,
} from "@/sync/clinicalSync";
import { RECEPTIONIST_SYNC_EVENT } from "@/data/receptionistOpsData";
import {
  fetchManagerAllSalaryHistoryApi,
  fetchManagerLeavesApi,
  fetchManagerStaffApi,
  updateManagerStaffSalaryApi,
} from "@/services/animora/managerApi";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { inputClass, panelCard, primaryBtn, thClass } from "./useStaffOps";
import { StaffAuditLogPanel } from "./StaffAuditLogPanel";

export type { SalaryAuditLogEntry, StaffSalaryRecord };

interface StaffSalaryPanelProps {
  readOnly?: boolean;
}

/**
 * BR-STF-07 / Phần IV.1 (Animora v1.5) – Quản lý mức lương cấp dưới (BS, NVCS, LT):
 * - Chỉ xem & điều chỉnh mức lương cơ bản, kèm Audit Log bất biến (append-only).
 * - Tuyệt đối KHÔNG tự tính bảng lương thực lĩnh (kế toán tính ngoài hệ thống).
 * - Số ca BS hoàn thành đếm realtime từ `animora_bookings_v2` (chỉ tham khảo); kèm cột Ngày vượt quỹ (Không lương).
 * - Guard chặn cứng QL tự sửa lương chính mình (`targetUserId !== currentUserId`) & hỗ trợ `readOnly` cho Admin.
 */
export function StaffSalaryPanel({ readOnly = false }: StaffSalaryPanelProps) {
  const { user: currentUser } = useAuth();
  const currentMonthYm = useMemo(() => getTodayLocalIso().slice(0, 7), []);

  const [salaries, setSalaries] = useState<StaffSalaryRecord[]>([]);
  const [logs, setLogs] = useState<SalaryAuditLogEntry[]>([]);
  const [vetCasesById, setVetCasesById] = useState<Record<string, number>>({});
  const [overLimitDaysById, setOverLimitDaysById] = useState<
    Record<string, number>
  >({});

  const refreshAll = useCallback(async () => {
    try {
      const [staffRows, leaveRows] = await Promise.all([
        fetchManagerStaffApi(),
        fetchManagerLeavesApi().catch(() => []),
      ]);

      const nextSalaries: StaffSalaryRecord[] = staffRows.map((s) => ({
        userId: String(s.user_id),
        fullName: s.full_name,
        role:
          s.staff_role === "BS"
            ? "vet"
            : s.staff_role === "LT"
              ? "receptionist"
              : "care",
        roleLabel:
          s.staff_role === "BS"
            ? "Bác sĩ thú y"
            : s.staff_role === "LT"
              ? "Lễ tân"
              : "NV Chăm sóc thú cưng",
        baseSalary: Number(s.current_salary ?? 0),
        updatedAt: s.created_at || new Date().toISOString(),
        updatedBy: "AnimoraDB",
      }));
      setSalaries(nextSalaries);

      const casesMap: Record<string, number> = {};
      const overMap: Record<string, number> = {};
      for (const s of staffRows) {
        const uid = String(s.user_id);
        if (s.staff_role === "BS") {
          casesMap[uid] = Number(s.current_month_completed_shifts ?? 0);
        }
        overMap[uid] = leaveRows.filter(
          (l) =>
            String(l.staff_user_id) === uid &&
            String(l.leave_status || "").toUpperCase() === "APPROVED" &&
            Boolean(l.is_over_quota_unpaid) &&
            String(l.leave_date || "").startsWith(currentMonthYm)
        ).length;
      }
      setVetCasesById(casesMap);
      setOverLimitDaysById(overMap);

      const historyRows = await fetchManagerAllSalaryHistoryApi().catch(() => []);
      const mappedLogs: SalaryAuditLogEntry[] = historyRows
        .map((h) => ({
          id: String(h.salary_log_id),
          targetUserId: String(h.target_user_id),
          targetName: h.target_name || `User #${h.target_user_id}`,
          oldSalary: Number(h.old_salary ?? 0),
          newSalary: Number(h.new_salary ?? 0),
          reason: h.reason,
          changedBy: h.changed_by_name || `User #${h.changed_by_user_id}`,
          changedAt: h.created_at,
        }))
        .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
      setLogs(mappedLogs);
    } catch {
      // handled gracefully
    }
  }, [currentMonthYm]);

  useEffect(() => {
    let cancelled = false;
    const triggerRefresh = () => {
      if (!cancelled) void refreshAll();
    };
    queueMicrotask(triggerRefresh);
    window.addEventListener(SALARY_SYNC_EVENT, triggerRefresh);
    window.addEventListener(EXPERT_SYNC_EVENT, triggerRefresh);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, triggerRefresh);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, triggerRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener(SALARY_SYNC_EVENT, triggerRefresh);
      window.removeEventListener(EXPERT_SYNC_EVENT, triggerRefresh);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, triggerRefresh);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, triggerRefresh);
    };
  }, [refreshAll]);

  const [roleFilter, setRoleFilter] = useState<
    "all" | "vet" | "care" | "receptionist"
  >("all");
  const [editingRecord, setEditingRecord] = useState<StaffSalaryRecord | null>(
    null
  );
  const [newSalaryStr, setNewSalaryStr] = useState("");
  const [reason, setReason] = useState("");

  const filteredSalaries = useMemo(
    () =>
      roleFilter === "all"
        ? salaries
        : salaries.filter((s) => s.role === roleFilter),
    [salaries, roleFilter]
  );

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedSalaries,
  } = usePagination(filteredSalaries, 5);

  const openEditModal = (record: StaffSalaryRecord) => {
    const guard = canManagerEditSalary({
      currentUserId: currentUser?.id,
      currentUserRole: currentUser?.role,
      targetUserId: record.userId,
      targetRole: record.role,
      readOnly,
    });
    if (!guard.allowed) {
      toast.error(guard.reason || "Không được phép chỉnh sửa mức lương này.");
      return;
    }
    setEditingRecord(record);
    setNewSalaryStr(String(record.baseSalary));
    setReason("");
  };

  const handleSaveSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || readOnly) return;

    const parsedSalary = parseInt(newSalaryStr.replace(/\D/g, ""), 10) || 0;
    if (reason.trim().length < 3) {
      toast.error("Vui lòng nhập lý do điều chỉnh lương (tối thiểu 3 ký tự).");
      return;
    }
    try {
      await updateManagerStaffSalaryApi(editingRecord.userId, {
        newSalary: parsedSalary,
        reason: reason.trim(),
      });
      await refreshAll();
      setEditingRecord(null);
      toast.success(
        `Đã cập nhật mức lương cho ${editingRecord.fullName} và ghi Audit Log!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể lưu mức lương."
      );
    }
  };

  const monthLabel = `Tháng ${Number(currentMonthYm.slice(5, 7))}/${currentMonthYm.slice(0, 4)}`;

  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-900/40 text-xs text-sky-900 dark:text-sky-200 flex items-center gap-2.5">
        <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
        <p className="text-[11px] opacity-95 leading-relaxed">
          <strong className="font-bold">Lưu ý:</strong> Bảng này ghi nhận mức lương cơ bản của nhân sự; việc tính lương thực lĩnh do bộ phận kế toán xử lý riêng.
        </p>
      </div>

      {/* Bảng lương nhân sự cấp dưới */}
      <div className={panelCard}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <Banknote className="w-5 h-5 text-[#FF7F6B]" />
              Mức Lương Nhân Sự Cấp Dưới (BS · NVCS · Lễ tân)
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Dữ liệu tham khảo {monthLabel} • {salaries.length} nhân sự cấp dưới • {logs.length} lượt điều chỉnh
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {readOnly && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300 text-[11px] font-bold">
                <Eye className="w-3.5 h-3.5" />
                Chỉ xem (Admin)
              </span>
            )}
            <div className="inline-flex flex-wrap items-center gap-1 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-xl text-xs">
              {[
                { id: "all", label: `Tất cả (${salaries.length})` },
                {
                  id: "vet",
                  label: `Bác sĩ (${salaries.filter((s) => s.role === "vet").length})`,
                },
                {
                  id: "care",
                  label: `NV Chăm sóc (${salaries.filter((s) => s.role === "care").length})`,
                },
                {
                  id: "receptionist",
                  label: `Lễ tân (${salaries.filter((s) => s.role === "receptionist").length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setRoleFilter(tab.id as typeof roleFilter);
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
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent">
                <TableHead className={thClass}>Nhân sự</TableHead>
                <TableHead className={thClass}>Vai trò</TableHead>
                <TableHead className={`${thClass} text-center`}>
                  Số ca BS hoàn thành
                  <div className="text-[9px] font-normal normal-case text-zinc-400">
                    (Tham khảo {monthLabel})
                  </div>
                </TableHead>
                <TableHead className={`${thClass} text-center`}>
                  Vượt quỹ (K.lương)
                  <div className="text-[9px] font-normal normal-case text-zinc-400">
                    (Tham khảo {monthLabel})
                  </div>
                </TableHead>
                <TableHead className={`${thClass} text-right`}>
                  Mức lương cơ bản
                </TableHead>
                <TableHead className={thClass}>Cập nhật gần nhất</TableHead>
                <TableHead className={`${thClass} text-right`}>Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60">
              {paginatedSalaries.map((rec) => {
                const guard = canManagerEditSalary({
                  currentUserId: currentUser?.id,
                  currentUserRole: currentUser?.role,
                  targetUserId: rec.userId,
                  targetRole: rec.role,
                  readOnly,
                });
                const overDays = overLimitDaysById[rec.userId] ?? 0;
                const vetCases = vetCasesById[rec.userId] ?? 0;

                return (
                  <TableRow
                    key={rec.userId}
                    className="hover:bg-zinc-50 dark:hover:bg-muted/40 transition-colors"
                  >
                    <TableCell className="py-3.5 px-3">
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        {rec.fullName}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400">
                        {rec.userId}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 px-3">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          rec.role === "vet"
                            ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20"
                            : rec.role === "care"
                            ? "bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                        }`}
                      >
                        {rec.roleLabel}
                      </span>
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-center">
                      {rec.role === "vet" ? (
                        <span
                          title="Số ca hoàn thành realtime chỉ dùng tham khảo, không dùng tự tính lương"
                          className="font-bold text-zinc-800 dark:text-foreground"
                        >
                          {vetCases} ca
                        </span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      {overDays > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                          <AlertTriangle className="w-3 h-3" />
                          Vượt {overDays} ngày
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          0 ngày
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-right font-extrabold tabular-nums text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {rec.baseSalary.toLocaleString("vi-VN")}₫
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-[11px] text-zinc-500 dark:text-muted-foreground whitespace-nowrap">
                      <div>{formatDateTimeDdMmYyyy(rec.updatedAt)}</div>
                      <div className="text-[10px] text-zinc-400">
                        Bởi: {rec.updatedBy}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-right whitespace-nowrap">
                      {readOnly ? (
                        <span className="text-[10px] text-zinc-400 italic">
                          Chỉ xem
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!guard.allowed}
                          onClick={() => openEditModal(rec)}
                          title={guard.reason || "Điều chỉnh mức lương cơ bản"}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted font-bold text-[11px] text-zinc-700 dark:text-foreground cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Sửa lương</span>
                        </button>
                      )}
                    </TableCell>
                  </TableRow>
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

      {/* Nhật ký Điều chỉnh Lương bất biến (scope="salary") */}
      <StaffAuditLogPanel scope="salary" />

      {/* Modal sửa mức lương (chỉ mở khi !readOnly) */}
      {!readOnly && (
        <Dialog
          open={Boolean(editingRecord)}
          onOpenChange={(open) => {
            if (!open) setEditingRecord(null);
          }}
        >
          <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Banknote className="w-4 h-4 text-[#FF7F6B]" />
                Điều Chỉnh Mức Lương Cơ Bản
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Mọi thay đổi được lưu bất biến vào Audit Log sửa lương để kế toán đối chiếu.
              </DialogDescription>
            </DialogHeader>

            {editingRecord && (
              <form onSubmit={handleSaveSalary} className="space-y-3.5 text-xs">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/60 border border-zinc-200/70 dark:border-border flex items-center justify-between">
                  <div>
                    <div className="font-bold text-zinc-900 dark:text-foreground">
                      {editingRecord.fullName}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {editingRecord.roleLabel}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-zinc-400">Mức hiện tại</div>
                    <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {editingRecord.baseSalary.toLocaleString("vi-VN")}₫
                    </div>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-zinc-700 dark:text-foreground block mb-1">
                    Mức lương mới (VND) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={newSalaryStr}
                    onChange={(e) =>
                      setNewSalaryStr(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="18500000"
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="font-bold text-zinc-700 dark:text-foreground block mb-1">
                    Lý do điều chỉnh <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Ví dụ: Tăng bậc lương định kỳ, điều chỉnh phụ cấp trách nhiệm..."
                    className={inputClass}
                  />
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Log sau khi lưu không thể sửa hoặc xóa.</span>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingRecord(null)}
                    className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button type="submit" className={primaryBtn}>
                    Lưu &amp; Ghi Log
                  </button>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
