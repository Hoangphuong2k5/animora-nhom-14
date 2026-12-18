"use client";

import React, { useMemo, useState } from "react";
import { Clock, Download, FileSearch, Search, User } from "lucide-react";
import { toast } from "sonner";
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
import { triggerTextDownload } from "@/utils/downloadFile";
import { formatDateTimeDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  buildUserAuditLogsCsv,
  type UserAccountAuditLogEntry,
  type UserAuditCategory,
} from "@/policies/userAccountPolicy";

interface UserAuditLogDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: UserAccountAuditLogEntry[];
}

const CATEGORY_OPTIONS: ReadonlyArray<{
  value: "all" | UserAuditCategory;
  label: string;
}> = [
  { value: "all", label: "Tất cả 5 nhóm sự kiện" },
  { value: "create_account", label: "Cấp tài khoản mới" },
  { value: "role_change", label: "Đổi phân quyền vai trò" },
  { value: "account_lock", label: "Khóa / Mở tài khoản" },
  { value: "reset_password", label: "Đặt lại mật khẩu" },
  { value: "profile_sync", label: "Đồng bộ hồ sơ" },
];

const CATEGORY_BADGE: Record<
  UserAuditCategory,
  { label: string; cls: string }
> = {
  create_account: {
    label: "Cấp tài khoản",
    cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  role_change: {
    label: "Đổi vai trò",
    cls: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  },
  account_lock: {
    label: "Khóa / Mở TK",
    cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
  reset_password: {
    label: "Đặt lại MK",
    cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  profile_sync: {
    label: "Đồng bộ hồ sơ",
    cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  },
};

/**
 * BR-USR-09:
 * Drawer Nhật ký Tài khoản & Phân quyền bất biến (5 nhóm, phân trang 6 dòng/trang, Xuất CSV UTF-8 BOM).
 */
export function UserAuditLogDrawer({
  open,
  onOpenChange,
  logs,
}: UserAuditLogDrawerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | UserAuditCategory>("all");

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (categoryFilter !== "all" && l.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        l.actionLabel.toLowerCase().includes(q) ||
        l.targetUserName.toLowerCase().includes(q) ||
        l.targetEmail.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.beforeState.toLowerCase().includes(q) ||
        l.afterState.toLowerCase().includes(q) ||
        (l.reason || "").toLowerCase().includes(q)
      );
    });
  }, [logs, categoryFilter, searchQuery]);

  const { paginatedItems, currentPage, setCurrentPage, totalPages } =
    usePagination(filteredLogs, 5);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      toast.info("Không có bản ghi Audit Log nào phù hợp để xuất CSV.");
      return;
    }
    const csv = buildUserAuditLogsCsv(filteredLogs);
    const filename = `animora_audit_tai_khoan_phan_quyen_${getTodayLocalIso()}.csv`;
    triggerTextDownload(filename, csv, "text/csv;charset=utf-8");
    toast.success(`Đã xuất ${filteredLogs.length} bản ghi Audit Log (${filename}).`);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-3xl p-0 gap-0 flex flex-col h-full overflow-hidden"
      >
        {/* Header cố định */}
        <SheetHeader className="px-6 py-5 border-b border-border shrink-0 pr-12 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <SheetTitle className="text-lg font-heading font-extrabold flex items-center gap-2">
              <FileSearch className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
              <span>Nhật Ký Tài Khoản &amp; Phân Quyền (Audit Log)</span>
            </SheetTitle>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
              {filteredLogs.length} / {logs.length} bản ghi
            </span>
          </div>
          <SheetDescription className="text-xs leading-relaxed">
            Ghi nhận bất biến mọi thao tác cấp tài khoản, đổi vai trò, khóa/mở khóa và đặt lại mật khẩu (tuyệt đối ẩn giá trị mật khẩu).
          </SheetDescription>
        </SheetHeader>

        {/* Thanh bộ lọc cố định */}
        <div className="px-6 py-3.5 border-b border-border/70 bg-muted/20 shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm tên tài khoản, email, hành động, lý do..."
                className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/25 transition-shadow"
              />
            </div>

            <Select
              value={categoryFilter}
              onValueChange={(val) => {
                if (val) {
                  setCategoryFilter(val as "all" | UserAuditCategory);
                  setCurrentPage(1);
                }
              }}
              items={Object.fromEntries(
                CATEGORY_OPTIONS.map((opt) => [opt.value, opt.label])
              )}
            >
              <SelectTrigger className="w-full sm:w-56 h-10 rounded-xl text-xs bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 px-4 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Danh sách Audit Log cuộn độc lập */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-3">
          {paginatedItems.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-border text-center text-xs text-muted-foreground">
              Không có bản ghi Audit Log nào phù hợp.
            </div>
          ) : (
            paginatedItems.map((log) => {
              const badge = CATEGORY_BADGE[log.category];
              return (
                <div
                  key={log.id}
                  className="p-4 rounded-2xl border border-border/80 bg-muted/20 hover:bg-muted/35 transition-colors space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-bold text-sm text-foreground">
                        {log.actionLabel}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground shrink-0">
                      <Clock className="w-3 h-3 opacity-70" />
                      <span>{formatDateTimeDdMmYyyy(log.createdAt)}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-foreground/90">
                    <span className="font-bold text-foreground">
                      {log.targetUserName}
                    </span>
                    {log.targetEmail && (
                      <span className="px-2 py-0.5 rounded-md bg-background border border-border/70 font-mono text-[11px] text-muted-foreground">
                        {log.targetEmail}
                      </span>
                    )}
                    {log.targetUserId && (
                      <span className="text-[11px] font-mono text-muted-foreground">
                        #{log.targetUserId}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-background border border-border/70 min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Trước khi thay đổi
                      </div>
                      <div className="mt-1 text-xs text-foreground/85 break-words leading-relaxed">
                        {log.beforeState}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-background border border-emerald-500/25 min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Sau khi thay đổi
                      </div>
                      <div className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 break-words leading-relaxed">
                        {log.afterState}
                      </div>
                    </div>
                  </div>

                  {log.reason && (
                    <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-xl leading-relaxed break-words">
                      <span className="font-semibold">Lý do:</span> {log.reason}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 opacity-70" />
                      <span>
                        Người thao tác:{" "}
                        <strong className="font-semibold text-foreground/85">
                          {log.actorName}
                        </strong>
                      </span>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Phân trang cố định */}
        {totalPages > 1 && (
          <div className="px-6 py-3 border-t border-border/70 bg-background/80 shrink-0">
            <TablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
