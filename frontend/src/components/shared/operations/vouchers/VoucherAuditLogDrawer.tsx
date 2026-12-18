"use client";

import React, { useMemo, useState } from "react";
import { History } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { formatAuditDiffPair } from "@/utils/auditLogFormatter";
import type {
  VoucherAuditAction,
  VoucherAuditLogEntry,
} from "./voucherTypesAndData";

interface VoucherAuditLogDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: VoucherAuditLogEntry[];
}

const ACTION_META: Record<
  VoucherAuditAction,
  { label: string; badgeClass: string }
> = {
  CREATE: {
    label: "Tạo mới",
    badgeClass: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  },
  UPDATE: {
    label: "Sửa / Gia hạn",
    badgeClass: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  ISSUE_PA2: {
    label: "Cấp PA2 15%",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  PAUSE: {
    label: "Tạm dừng",
    badgeClass: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
  },
  ACTIVATE: {
    label: "Kích hoạt",
    badgeClass: "bg-teal-500/12 text-teal-700 dark:text-teal-300",
  },
  DELETE: {
    label: "Xóa mã",
    badgeClass: "bg-rose-500/12 text-rose-700 dark:text-rose-400",
  },
  REVERT: {
    label: "Hoàn lượt",
    badgeClass: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  },
};

const FILTER_LABELS: Record<"all" | VoucherAuditAction, string> = {
  all: "Mọi hành động",
  CREATE: "Tạo mới",
  UPDATE: "Sửa / Gia hạn",
  ISSUE_PA2: "Cấp PA2 15%",
  PAUSE: "Tạm dừng",
  ACTIVATE: "Kích hoạt",
  DELETE: "Xóa mã",
  REVERT: "Hoàn lượt tự động",
};

/**
 * Drawer Nhật ký Audit Log Voucher bất biến (mở cho cả Quản lý & Admin chỉ xem — BR-VCH-09).
 */
export function VoucherAuditLogDrawer({
  open,
  onOpenChange,
  logs,
}: VoucherAuditLogDrawerProps) {
  const [actionFilter, setActionFilter] = useState<"all" | VoucherAuditAction>(
    "all"
  );

  const filtered = useMemo(() => {
    if (actionFilter === "all") return logs;
    return logs.filter((l) => l.action === actionFilter);
  }, [logs, actionFilter]);

  const page = usePagination(filtered, 5);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-3xl overflow-y-auto p-6 space-y-4"
      >
        <SheetHeader className="pr-6">
          <SheetTitle className="text-base font-bold flex items-center gap-2">
            <History className="w-5 h-5 text-[#FF7F6B]" />
            Nhật Ký Thao Tác Voucher (Audit Log)
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Ghi nhận bất biến toàn bộ thao tác tạo, sửa/gia hạn, cấp PA2 15%,
            bật/tắt, xóa và hoàn lượt tự động (chỉ xem đối soát cho QL &amp; AD).
          </SheetDescription>
        </SheetHeader>

        <div className="flex items-center justify-between gap-2">
          <Select
            value={actionFilter}
            onValueChange={(val) => {
              if (val) {
                setActionFilter(val as "all" | VoucherAuditAction);
                page.setCurrentPage(1);
              }
            }}
          >
            <SelectTrigger className="w-48 h-9! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <SelectValue>{FILTER_LABELS[actionFilter]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="rounded-xl">
              {(Object.keys(FILTER_LABELS) as Array<"all" | VoucherAuditAction>).map(
                (k) => (
                  <SelectItem key={k} value={k}>
                    {FILTER_LABELS[k]}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </Select>

          <span className="text-xs text-zinc-500">
            {filtered.length} bản ghi
          </span>
        </div>

        {page.paginatedItems.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center text-xs text-zinc-500">
            Chưa có bản ghi nhật ký thao tác nào.
          </div>
        ) : (
          <div className="space-y-2.5">
            {page.paginatedItems.map((log) => {
              const meta = ACTION_META[log.action] || {
                label: log.action,
                badgeClass: "bg-zinc-100 text-zinc-600",
              };
              const hasDiffValues = Boolean(log.oldValues || log.newValues);
              const diff = hasDiffValues
                ? formatAuditDiffPair(log.oldValues, log.newValues, {
                    entityName: "dbo.vouchers",
                  })
                : null;
              return (
                <div
                  key={log.id}
                  className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/35 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-mono font-extrabold text-zinc-900 dark:text-foreground">
                        {log.voucherCode}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500">
                      {formatDateTimeDdMmYyyy(log.timestamp)}
                    </span>
                  </div>
                  <p className="text-zinc-700 dark:text-foreground/90 leading-relaxed break-words">
                    {log.detail}
                  </p>
                  {diff && (diff.before !== "—" || diff.after !== "—") && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70 min-w-0">
                        <span className="text-[9px] uppercase font-bold text-zinc-400 block">
                          Trước thay đổi
                        </span>
                        <span className="text-zinc-600 dark:text-muted-foreground break-words">
                          {diff.before}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-white dark:bg-card border border-emerald-500/25 min-w-0">
                        <span className="text-[9px] uppercase font-bold text-emerald-600 dark:text-emerald-400 block">
                          Sau thay đổi
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-foreground break-words">
                          {diff.after}
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="text-[11px] text-zinc-500">
                    Người thao tác: <strong>{log.actorLabel}</strong>
                  </div>
                </div>
              );
            })}

            <TablePagination
              currentPage={page.currentPage}
              totalPages={page.totalPages}
              onPageChange={page.setCurrentPage}
              tone="manager"
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
