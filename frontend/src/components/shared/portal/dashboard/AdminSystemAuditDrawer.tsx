"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, FileSearch, Search } from "lucide-react";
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
  buildSystemAuditLogsCsv,
  type SystemAuditModule,
  type UnifiedSystemAuditEntry,
} from "@/utils/dashboardPolicy";

interface AdminSystemAuditDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: UnifiedSystemAuditEntry[];
}

const MODULE_OPTIONS: ReadonlyArray<{
  value: "all" | SystemAuditModule;
  label: string;
}> = [
  { value: "all", label: "Mọi phân hệ (8 kho)" },
  { value: "system_settings", label: "Cài đặt, Chính sách & PayOS" },
  { value: "user_rbac", label: "Tài khoản & Phân quyền" },
  { value: "booking", label: "Lịch hẹn & Bảng giá" },
  { value: "staff", label: "Nhân sự, Nghỉ phép & Lương" },
  { value: "customer", label: "Khách hàng & Khóa TK" },
  { value: "pet", label: "Hồ sơ Thú cưng & Y tế" },
  { value: "stock", label: "Kho hàng & Đơn nhập NCC" },
  { value: "voucher", label: "Voucher & PA2 15%" },
];

/**
 * BR-DSH-08 / EC-DSH-09:
 * Drawer Tra cứu Audit Log Toàn Hệ Thống (6 kho bất biến, phân trang 5 dòng/trang, xuất CSV UTF-8 BOM).
 */
export function AdminSystemAuditDrawer({
  open,
  onOpenChange,
  logs,
}: AdminSystemAuditDrawerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [moduleFilter, setModuleFilter] = useState<"all" | SystemAuditModule>("all");

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (moduleFilter !== "all" && l.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        l.actionLabel.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.targetRef.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        (l.reason || "").toLowerCase().includes(q)
      );
    });
  }, [logs, moduleFilter, searchQuery]);

  const {
    paginatedItems,
    currentPage,
    setCurrentPage,
    totalPages,
  } = usePagination(filteredLogs, 5);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      toast.info("Không có bản ghi Audit Log nào phù hợp để xuất CSV.");
      return;
    }
    const csv = buildSystemAuditLogsCsv(filteredLogs);
    const filename = `animora_audit_log_toan_he_thong_${getTodayLocalIso()}.csv`;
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
            <span>Nhật Ký Audit Log Toàn Hệ Thống (Bất Biến)</span>
          </SheetTitle>
          <SheetDescription className="text-xs">
            Tổng hợp vết kiểm toán từ 8 phân hệ cốt lõi (Ai làm · Lúc nào · Trước → Sau · Lý do). Chế độ chỉ đọc.
          </SheetDescription>
        </SheetHeader>

        {/* Bộ lọc 1 hàng + Xuất CSV */}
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
              placeholder="Tìm mã, người thao tác, chi tiết, lý do..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <Select
            value={moduleFilter}
            onValueChange={(val) => {
              if (val) {
                setModuleFilter(val as "all" | SystemAuditModule);
                setCurrentPage(1);
              }
            }}
            items={Object.fromEntries(
              MODULE_OPTIONS.map((opt) => [opt.value, opt.label])
            )}
          >
            <SelectTrigger className="w-full sm:w-52 h-9 rounded-xl text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODULE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>

        {/* Danh sách Audit Log */}
        <div className="space-y-2.5">
          {paginatedItems.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-border text-center text-xs text-muted-foreground">
              Không tìm thấy bản ghi Audit Log phù hợp.
            </div>
          ) : (
            paginatedItems.map((log) => (
              <div
                key={`${log.module}-${log.id}`}
                className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-1.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] mb-1">
                      {log.moduleLabel}
                    </span>
                    <div className="font-bold text-foreground">
                      {log.actionLabel}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                    {log.createdAt}
                  </span>
                </div>

                <div className="text-foreground/90">
                  <span className="font-mono font-semibold">{log.targetRef}</span>
                  {" · "}
                  <span>{log.summary}</span>
                </div>

                {log.reason && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2.5 py-1 rounded-lg">
                    Lý do: {log.reason}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                  <span>Người thực hiện: {log.actorName}</span>
                  <Link
                    href={log.hrefAdmin}
                    onClick={() => onOpenChange(false)}
                    className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                  >
                    <span>Mở phân hệ</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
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
