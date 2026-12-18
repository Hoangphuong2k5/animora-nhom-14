"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  History,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import type {
  PetDirectoryAuditCategory,
  PetDirectoryAuditEntry,
} from "@/policies/petDirectoryPolicy";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

const CATEGORY_META: Record<
  PetDirectoryAuditCategory,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  medical_update: {
    label: "BS cập nhật & khóa y tế",
    badgeClass:
      "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
    icon: <Lock className="w-3 h-3" />,
  },
  customer_note_confirm: {
    label: "BS xác nhận ghi chú KH",
    badgeClass:
      "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25",
    icon: <CheckCircle2 className="w-3 h-3" />,
  },
  pet_restore: {
    label: "QL khôi phục thú cưng",
    badgeClass:
      "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    icon: <RotateCcw className="w-3 h-3" />,
  },
  walkin_pet_create: {
    label: "LT tạo bé vãng lai",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
    icon: <UserPlus className="w-3 h-3" />,
  },
};

interface PetAuditLogDrawerProps {
  open: boolean;
  logs: PetDirectoryAuditEntry[];
  onClose: () => void;
}

export function PetAuditLogDrawer({
  open,
  logs,
  onClose,
}: PetAuditLogDrawerProps) {
  const [category, setCategory] = useState<"all" | PetDirectoryAuditCategory>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (category !== "all" && entry.category !== category) return false;
      if (!q) return true;
      const hay = [
        entry.petName,
        entry.ownerName,
        entry.ownerPhone,
        entry.actorName,
        entry.actionLabel,
        entry.beforeState,
        entry.afterState,
        entry.reason,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [logs, category, query]);

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems,
  } = usePagination(filtered, 5);

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-3xl p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        <SheetHeader className="px-6 py-4 pr-12 border-b border-border shrink-0">
          <SheetTitle className="text-base font-heading font-extrabold flex items-center gap-2">
            <History className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Nhật Ký Hồ Sơ &amp; Y Tế Thú Cưng ({logs.length})</span>
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Audit Log bất biến (chỉ thêm) cho toàn bộ thao tác BS khóa/sửa 4 trường y tế, xác nhận ghi chú KH, QL khôi phục thú cưng ẩn và LT tạo bé vãng lai.
          </SheetDescription>
        </SheetHeader>

        <div className="px-6 py-3 border-b border-border shrink-0 space-y-2.5 bg-zinc-50/70 dark:bg-muted/30">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm theo tên bé, bác sĩ, người thao tác, nội dung thay đổi..."
              className="w-full h-9 pl-8 pr-8 rounded-xl text-xs border border-zinc-200 dark:border-border bg-white dark:bg-card text-foreground"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCurrentPage(1);
                }}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: `Tất cả (${logs.length})` },
                { id: "medical_update", label: "Y tế BS" },
                { id: "customer_note_confirm", label: "Xác nhận ghi chú" },
                { id: "pet_restore", label: "Khôi phục QL" },
                { id: "walkin_pet_create", label: "Vãng lai" },
              ] as Array<{ id: "all" | PetDirectoryAuditCategory; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCategory(item.id);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                  category === item.id
                    ? "bg-[#6B1F2E] dark:bg-primary text-white dark:text-primary-foreground"
                    : "bg-white dark:bg-card border border-zinc-200 dark:border-border text-zinc-600 dark:text-muted-foreground hover:bg-zinc-100 dark:hover:bg-muted"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <ScrollArea className="flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-3 text-xs">
            {paginatedItems.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                Không có bản ghi Audit Log nào phù hợp bộ lọc hiện tại.
              </div>
            ) : (
              paginatedItems.map((entry) => {
                const meta = CATEGORY_META[entry.category] ?? CATEGORY_META.medical_update;
                return (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-2xl border border-border bg-card space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {formatDateTimeDdMmYyyy(entry.createdAt)}
                      </span>
                    </div>

                    <div>
                      <div className="font-bold text-foreground">
                        {entry.actionLabel} — Bé {entry.petName}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Thực hiện: <strong>{entry.actorName}</strong>
                        {entry.sourceLabel ? ` · Nguồn: ${entry.sourceLabel}` : ""}
                        {entry.ownerName ? ` · Chủ nuôi: ${entry.ownerName}` : ""}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border text-[11px] space-y-1">
                      <div className="text-zinc-500 dark:text-muted-foreground break-words">
                        <span className="font-semibold">Trước:</span>{" "}
                        {entry.beforeState}
                      </div>
                      <div className="text-zinc-900 dark:text-foreground break-words">
                        <span className="font-semibold text-[#6B1F2E] dark:text-[#FF7F6B]">
                          Sau:
                        </span>{" "}
                        {entry.afterState}
                      </div>
                      {entry.reason && (
                        <div className="text-zinc-600 dark:text-zinc-300 pt-0.5 border-t border-zinc-200/60 dark:border-border/60 break-words">
                          <span className="font-semibold">Lý do:</span>{" "}
                          {entry.reason}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            <TablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </div>
        </ScrollArea>

        <div className="px-6 py-3 border-t border-border shrink-0 flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Nhật ký chỉ ghi thêm mới — không cho phép sửa/xóa</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-muted hover:bg-muted/80 font-bold text-foreground cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
