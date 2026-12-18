"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowRightLeft, ArrowUpRight } from "lucide-react";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import type { ManualRefundCompensationEntry } from "@/data/receptionistOpsData";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { formatPaymentMethodVi } from "./auditHelpers";

type LedgerFilterKind = "all" | "surcharge" | "refund";

interface ManualLedgerPanelProps {
  ledgers: ManualRefundCompensationEntry[];
  hasGlobalFilter: boolean;
}

export function ManualLedgerPanel({
  ledgers,
  hasGlobalFilter,
}: ManualLedgerPanelProps) {
  const [filter, setFilter] = useState<LedgerFilterKind>("all");

  const filtered = useMemo(() => {
    if (filter === "all") return ledgers;
    return ledgers.filter((l) => l.kind === filter);
  }, [ledgers, filter]);

  const { totalSurcharge, totalRefund } = useMemo(() => {
    let surcharge = 0;
    let refund = 0;
    for (const item of filtered) {
      if (item.kind === "surcharge") surcharge += item.amount || 0;
      else refund += item.amount || 0;
    }
    return { totalSurcharge: surcharge, totalRefund: refund };
  }, [filtered]);

  const { currentPage, setCurrentPage, totalPages, paginatedItems } =
    usePagination(filtered, 5);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: "Tất cả" },
              { id: "surcharge", label: "Thu bù (+)" },
              { id: "refund", label: "Hoàn tiền (−)" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setFilter(opt.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                filter === opt.id
                  ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B]"
                  : "bg-zinc-50 dark:bg-muted/60 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
            Thu bù: +{totalSurcharge.toLocaleString("vi-VN")}đ
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold">
            Hoàn khách: -{totalRefund.toLocaleString("vi-VN")}đ
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center space-y-1.5">
          <ArrowRightLeft className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-bold text-zinc-600 dark:text-zinc-300">
            {hasGlobalFilter || filter !== "all"
              ? "Không có phiếu hoàn/thu bù phù hợp bộ lọc."
              : "Chưa có phiếu hoàn hoặc thu bù tiền thủ công nào."}
          </p>
          <p className="text-xs text-zinc-400">
            Các khoản thu bù hoặc hoàn chênh lệch theo cân nặng / hủy dịch vụ sẽ
            hiển thị tại đây để đối chiếu cuối ca.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 dark:border-border">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-zinc-50/90 dark:bg-muted/40 border-b border-zinc-200/80 dark:border-border text-[11px] uppercase tracking-wide text-zinc-500 dark:text-muted-foreground">
                <th className="py-3 px-4 font-bold">Mã phiếu &amp; Loại</th>
                <th className="py-3 px-4 font-bold">Khách hàng &amp; Đơn</th>
                <th className="py-3 px-4 font-bold">Kênh &amp; Thời gian</th>
                <th className="py-3 px-4 font-bold">Lý do &amp; Người lập</th>
                <th className="py-3 px-4 font-bold text-right">Số tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-border/70 bg-white dark:bg-card">
              {paginatedItems.map((entry) => {
                const isRefund = entry.kind === "refund";
                return (
                  <tr
                    key={entry.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-muted/30 transition-colors"
                  >
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-mono font-extrabold text-zinc-900 dark:text-foreground">
                        {entry.code}
                      </div>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isRefund
                            ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {isRefund ? (
                          <ArrowUpRight className="w-3 h-3" />
                        ) : (
                          <ArrowDownLeft className="w-3 h-3" />
                        )}
                        {isRefund ? "Hoàn tiền khách" : "Thu bù chênh lệch"}
                      </span>
                    </td>

                    <td className="py-3 px-4 align-top">
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        {entry.customerName}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {entry.customerPhone} • Đơn{" "}
                        <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                          {entry.bookingCode}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-200">
                        {formatPaymentMethodVi(entry.method)}
                      </span>
                      <div className="text-[11px] text-zinc-400 mt-1">
                        {formatDateTimeDdMmYyyy(entry.createdAt)}
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top max-w-[260px]">
                      <div className="font-semibold text-zinc-800 dark:text-foreground">
                        {entry.reason}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Người lập: {entry.processedBy}
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <span
                        className={`text-sm font-extrabold font-mono ${
                          isRefund
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {isRefund ? "-" : "+"}
                        {entry.amount.toLocaleString("vi-VN")}đ
                      </span>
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
    </div>
  );
}

