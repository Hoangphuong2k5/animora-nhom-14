"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  Download,
  ExternalLink,
  FileSearch,
  Search,
  User,
} from "lucide-react";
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
  buildSystemAuditLogsCsv,
  type SystemAuditModule,
  type UnifiedSystemAuditEntry,
} from "@/policies/dashboardPolicy";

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
 * Drawer Tra cứu Audit Log Toàn Hệ Thống (8 kho bất biến, phân trang 6 dòng/trang, xuất CSV UTF-8 BOM).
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
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-3xl p-0 gap-0 flex flex-col h-full overflow-hidden"
      >
        {/* Header cố định */}
        <SheetHeader className="px-6 py-5 border-b border-border shrink-0 pr-12 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <SheetTitle className="text-lg font-heading font-extrabold flex items-center gap-2">
              <FileSearch className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
              <span>Nhật Ký Audit Log Toàn Hệ Thống (Bất Biến)</span>
            </SheetTitle>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
              {filteredLogs.length} / {logs.length} bản ghi
            </span>
          </div>
          <SheetDescription className="text-xs leading-relaxed">
            Tổng hợp vết kiểm toán từ 8 phân hệ cốt lõi (Ai làm · Lúc nào · Trước → Sau · Lý do). Chế độ chỉ đọc.
          </SheetDescription>
        </SheetHeader>

        {/* Thanh bộ lọc cố định rộng rãi */}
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
                placeholder="Tìm mã, người thao tác, chi tiết, lý do..."
                className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/25 transition-shadow"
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
              <SelectTrigger className="w-full sm:w-56 h-10 rounded-xl text-xs bg-background">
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
              Không tìm thấy bản ghi Audit Log phù hợp.
            </div>
          ) : (
            paginatedItems.map((log) => (
              <div
                key={`${log.module}-${log.id}`}
                className="p-4 rounded-2xl border border-border/80 bg-muted/20 hover:bg-muted/35 transition-colors space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0">
                      {log.moduleLabel}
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

                <div className="flex flex-wrap items-baseline gap-2 leading-relaxed text-[13px] text-foreground/90">
                  <span className="px-2 py-0.5 rounded-md bg-background border border-border/70 font-mono text-[11px] font-semibold text-foreground shrink-0">
                    {log.targetRef}
                  </span>
                  <span className="min-w-0 break-words">{log.summary}</span>
                </div>

                {log.reason && (
                  <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-xl leading-relaxed">
                    <span className="font-semibold">Lý do:</span> {log.reason}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 opacity-70" />
                    <span>
                      Người thực hiện:{" "}
                      <strong className="font-semibold text-foreground/85">
                        {log.actorName}
                      </strong>
                    </span>
                  </span>
                  <Link
                    href={log.hrefAdmin}
                    onClick={() => onOpenChange(false)}
                    className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Mở phân hệ</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Phân trang cố định dưới cùng */}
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
