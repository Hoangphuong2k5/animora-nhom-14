"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Eye, History } from "lucide-react";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import type { ReceptionistAuditLogEntry } from "@/data/receptionistOpsData";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
  AUDIT_CATEGORY_META,
  type AuditActionCategory,
  formatCompactTargetCode,
  getAuditActionCategory,
} from "./auditHelpers";

type AuditCategoryFilter = "all" | AuditActionCategory;

interface AuditLogPanelProps {
  logs: ReceptionistAuditLogEntry[];
  hasGlobalFilter: boolean;
}

export function AuditLogPanel({ logs, hasGlobalFilter }: AuditLogPanelProps) {
  const [category, setCategory] = useState<AuditCategoryFilter>("all");
  const [selectedLog, setSelectedLog] =
    useState<ReceptionistAuditLogEntry | null>(null);

  const filtered = useMemo(() => {
    if (category === "all") return logs;
    return logs.filter(
      (log) => getAuditActionCategory(log.action) === category
    );
  }, [logs, category]);

  const { currentPage, setCurrentPage, totalPages, paginatedItems } =
    usePagination(filtered, 5);

  return (
    <div className="space-y-4">
      {/* Category quick filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
              category === "all"
                ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B]"
                : "bg-zinc-50 dark:bg-muted/60 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted"
            }`}
          >
            Tất cả ({logs.length})
          </button>
          {(Object.keys(AUDIT_CATEGORY_META) as AuditActionCategory[]).map(
            (catKey) => {
              const meta = AUDIT_CATEGORY_META[catKey];
              const isActive = category === catKey;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => {
                    setCategory(catKey);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border inline-flex items-center gap-1.5 ${
                    isActive
                      ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B]"
                      : "bg-zinc-50 dark:bg-muted/60 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isActive ? "bg-white dark:bg-zinc-950" : meta.dotClass
                    }`}
                  />
                  <span>{meta.label}</span>
                </button>
              );
            }
          )}
        </div>

        <span className="text-xs text-zinc-500 dark:text-muted-foreground">
          {filtered.length} thao tác • Bấm dòng để xem đối chiếu chi tiết
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center space-y-1.5">
          <History className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-bold text-zinc-600 dark:text-zinc-300">
            {hasGlobalFilter || category !== "all"
              ? "Không có nhật ký thao tác phù hợp bộ lọc."
              : "Chưa có nhật ký thao tác nào."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 dark:border-border">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-zinc-50/90 dark:bg-muted/40 border-b border-zinc-200/80 dark:border-border text-[11px] uppercase tracking-wide text-zinc-500 dark:text-muted-foreground">
                <th className="py-2.5 px-4 font-bold whitespace-nowrap">
                  Thời gian &amp; Người làm
                </th>
                <th className="py-2.5 px-4 font-bold">Thao tác &amp; Mã</th>
                <th className="py-2.5 px-4 font-bold">Kết quả thay đổi</th>
                <th className="py-2.5 px-4 font-bold text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-border/70 bg-white dark:bg-card">
              {paginatedItems.map((log) => {
                const meta =
                  AUDIT_CATEGORY_META[getAuditActionCategory(log.action)];
                const compactCode = formatCompactTargetCode(log.targetCode);
                return (
                  <tr
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-zinc-50/90 dark:hover:bg-muted/30 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-mono font-semibold text-zinc-800 dark:text-foreground">
                        {formatDateTimeDdMmYyyy(log.createdAt)}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {log.actorName}
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}
                      >
                        {log.actionLabel}
                      </span>
                      {compactCode && (
                        <div
                          title={log.targetCode}
                          className="font-mono text-[11px] text-zinc-500 mt-1"
                        >
                          Mã: <strong className="text-zinc-700 dark:text-zinc-300">{compactCode}</strong>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top max-w-[420px]">
                      <div className="font-semibold text-zinc-900 dark:text-foreground line-clamp-2">
                        {log.afterState}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 line-clamp-1">
                        <span className="text-zinc-400">Trước:</span>{" "}
                        {log.beforeState}
                      </div>
                      {log.reason && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5 line-clamp-1">
                          Ghi chú: <strong>{log.reason}</strong>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLog(log);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted text-zinc-600 dark:text-zinc-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        tone="manager"
      />

      {/* Detail Comparison Modal */}
      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-2xl">
          {selectedLog && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-extrabold flex items-center gap-2">
                  <History className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                  <span>{selectedLog.actionLabel}</span>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Thực hiện bởi <strong>{selectedLog.actorName}</strong> lúc{" "}
                  {formatDateTimeDdMmYyyy(selectedLog.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                {(selectedLog.targetCode || selectedLog.customerName) && (
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/80 dark:border-border flex flex-wrap gap-x-6 gap-y-1.5">
                    {selectedLog.targetCode && (
                      <div>
                        <span className="text-zinc-400">Mã đối chiếu: </span>
                        <span className="font-mono font-bold text-zinc-900 dark:text-foreground">
                          {selectedLog.targetCode}
                        </span>
                      </div>
                    )}
                    {selectedLog.customerName && (
                      <div>
                        <span className="text-zinc-400">Khách hàng: </span>
                        <strong className="text-zinc-900 dark:text-foreground">
                          {selectedLog.customerName}
                          {selectedLog.customerPhone
                            ? ` (${selectedLog.customerPhone})`
                            : ""}
                        </strong>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5">
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/80 dark:border-border min-w-0">
                    <div className="text-[10px] uppercase font-bold text-zinc-400 mb-1">
                      Trước thay đổi
                    </div>
                    <div className="text-zinc-700 dark:text-zinc-200 font-medium leading-relaxed break-words">
                      {selectedLog.beforeState}
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <ArrowRight className="w-4 h-4 text-zinc-400 rotate-90" />
                  </div>

                  <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/25 min-w-0">
                    <div className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                      Sau thay đổi
                    </div>
                    <div className="text-zinc-900 dark:text-foreground font-bold leading-relaxed break-words">
                      {selectedLog.afterState}
                    </div>
                  </div>
                </div>

                {selectedLog.reason && (
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900">
                    <span className="font-bold text-amber-900 dark:text-amber-300">
                      Lý do / Ghi chú:{" "}
                    </span>
                    <span className="text-zinc-800 dark:text-zinc-200">
                      {selectedLog.reason}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

