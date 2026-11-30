"use client";

import React, { useMemo, useState } from "react";
import { Download, FileSearch, Search } from "lucide-react";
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
import { getTodayLocalIso } from "@/utils/dateFormat";
import {
  buildUserAuditLogsCsv,
  type UserAccountAuditLogEntry,
  type UserAuditCategory,
} from "@/utils/userAccountPolicy";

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

/**
 * BR-USR-09:
 * Drawer Nhật ký Tài khoản & Phân quyền bất biến (5 nhóm, phân trang 5 dòng/trang, Xuất CSV UTF-8 BOM).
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
        className="w-full sm:max-w-2xl overflow-y-auto p-6 space-y-5"
      >
        <SheetHeader className="pr-8">
          <SheetTitle className="text-base font-bold flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Nhật Ký Tài Khoản &amp; Phân Quyền (Audit Log)</span>
          </SheetTitle>
          <SheetDescription className="text-xs">
            Ghi nhận bất biến mọi thao tác cấp tài khoản, đổi vai trò, khóa/mở khóa và đặt lại mật khẩu (tuyệt đối ẩn giá trị mật khẩu).
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm tên tài khoản, email, hành động, lý do..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/20"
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
            <SelectTrigger className="w-full sm:w-52 h-9 rounded-xl text-xs">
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
            className="px-3.5 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {paginatedItems.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-border text-center text-xs text-muted-foreground">
              Không có bản ghi Audit Log nào phù hợp.
            </div>
          ) : (
            paginatedItems.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-1.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-foreground">{log.actionLabel}</div>
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                    {log.createdAt}
                  </span>
                </div>
                <div className="text-[11px] text-foreground/90">
                  <strong>{log.targetUserName}</strong> ({log.targetEmail})
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {log.beforeState} → {log.afterState}
                </div>
                {log.reason && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2.5 py-1 rounded-lg">
                    Lý do: {log.reason}
                  </div>
                )}
                <div className="text-[10px] text-muted-foreground">
                  Người thao tác: {log.actorName}
                </div>
              </div>
            ))
          )}
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
        />
      </SheetContent>
    </Sheet>
  );
}
