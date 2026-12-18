"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, History, Search } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  TablePagination,
  usePagination,
} from "@/components/ui/table-pagination";
import type {
  CustomerAuditCategory,
  CustomerAuditLogEntry,
} from "@/policies/customerPolicy";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

interface CustomerAuditLogDrawerProps {
  open: boolean;
  logs: CustomerAuditLogEntry[];
  onClose: () => void;
}

const CATEGORY_META: Record<
  CustomerAuditCategory,
  { label: string; badgeClass: string }
> = {
  account_lock: {
    label: "Khóa / Mở TK (AD)",
    badgeClass:
      "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  },
  pet_restore: {
    label: "Khôi phục Pet (QL)",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  },
  walk_in_ops: {
    label: "Vãng lai / Nâng cấp (LT)",
    badgeClass:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  internal_note: {
    label: "Ghi chú nội bộ (QL)",
    badgeClass:
      "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  postpaid_policy: {
    label: "Chính sách Trả sau",
    badgeClass:
      "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },
};

/** Contextual right drawer displaying immutable Customer Audit Logs (max-5 pagination + category filter). */
export function CustomerAuditLogDrawer({
  open,
  logs,
  onClose,
}: CustomerAuditLogDrawerProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | CustomerAuditCategory>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (category !== "all" && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.customerName.toLowerCase().includes(q) ||
        entry.customerPhone.includes(q.replace(/\D/g, "") || q) ||
        entry.actionLabel.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        (entry.reason || "").toLowerCase().includes(q) ||
        (entry.targetRef || "").toLowerCase().includes(q)
      );
    });
  }, [logs, search, category]);

  const { currentPage, setCurrentPage, totalPages, paginatedItems } =
    usePagination(filtered, 5);

  return (
    <Sheet
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-3xl p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
          <SheetTitle className="text-base font-heading font-extrabold flex items-center gap-2">
            <History className="w-5 h-5 text-[#FF7F6B]" />
            <span>Nhật Ký Hồ Sơ Khách Hàng (Audit Log)</span>
          </SheetTitle>
          <SheetDescription className="text-xs">
            Lưu bất biến (chỉ thêm) mọi thao tác tạo/nâng cấp khách vãng lai, QL
            khôi phục thú cưng ẩn, ghi chú nội bộ, AD khóa/mở tài khoản Web và
            khóa/mở Trả sau.
          </SheetDescription>
        </SheetHeader>

        <div className="px-6 py-3.5 border-b border-border/70 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm tên khách, SĐT, lý do xử lý, người thao tác..."
              className="w-full h-9 pl-9 pr-3 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: "all", label: `Tất cả (${logs.length})` },
                { id: "pet_restore", label: "Khôi phục Pet" },
                { id: "account_lock", label: "Khóa/Mở TK" },
                { id: "walk_in_ops", label: "Vãng lai" },
                { id: "internal_note", label: "Ghi chú" },
                { id: "postpaid_policy", label: "Trả sau" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setCategory(pill.id);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                  category === pill.id
                    ? "bg-[#6B1F2E] dark:bg-[#FF7F6B] text-white dark:text-zinc-950"
                    : "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground hover:bg-zinc-200 dark:hover:bg-muted/80"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <ScrollArea className="flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-3 text-xs">
            {paginatedItems.length === 0 ? (
              <div className="py-14 text-center text-zinc-400">
                Chưa có nhật ký hồ sơ nào khớp bộ lọc.
              </div>
            ) : (
              paginatedItems.map((entry) => {
                const meta = CATEGORY_META[entry.category];
                return (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/40 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="font-bold text-zinc-900 dark:text-foreground">
                          {entry.customerName}
                        </span>
                        <span className="text-[11px] font-mono text-zinc-400">
                          {entry.customerPhone}
                        </span>
                      </div>
                      <span className="text-[10px] text-zinc-400 font-mono">
                        {formatDateTimeDdMmYyyy(entry.createdAt)} ·{" "}
                        {entry.actorName}
                      </span>
                    </div>

                    <div className="font-semibold text-zinc-800 dark:text-foreground/90">
                      {entry.actionLabel}
                      {entry.targetRef ? (
                        <span className="ml-1.5 text-[10px] font-mono text-zinc-400">
                          [{entry.targetRef}]
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2 text-[11px]">
                      <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70 min-w-0">
                        <span className="text-[9px] uppercase font-bold text-zinc-400 block mb-0.5">
                          Trước thay đổi
                        </span>
                        <span className="text-zinc-600 dark:text-muted-foreground break-words">
                          {entry.beforeState}
                        </span>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-400 hidden sm:block shrink-0" />
                      <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-emerald-500/25 min-w-0">
                        <span className="text-[9px] uppercase font-bold text-emerald-600 dark:text-emerald-400 block mb-0.5">
                          Sau thay đổi
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-foreground break-words">
                          {entry.afterState}
                        </span>
                      </div>
                    </div>

                    {entry.reason && (
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground pt-0.5">
                        <strong className="text-zinc-700 dark:text-foreground/80">
                          Lý do:
                        </strong>{" "}
                        {entry.reason}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            <TablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              tone="manager"
            />
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
