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
  buildSystemSettingsAuditCsv,
  type SettingsAuditGroup,
  type SystemSettingsAuditEntry,
} from "@/policies/systemSettingsPolicy";

interface SettingsAuditDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: SystemSettingsAuditEntry[];
}

const AUDIT_GROUP_OPTIONS: ReadonlyArray<{
  value: "all" | SettingsAuditGroup;
  label: string;
}> = [
  { value: "all", label: "Tất cả 4 phân nhóm" },
  { value: "service_price", label: "Bảng giá & Dịch vụ" },
  { value: "operational_policy", label: "Chính sách Vận hành" },
  { value: "payment_payos", label: "Thanh toán & PayOS" },
  { value: "clinic_contact", label: "Phòng khám & Liên hệ" },
];

const GROUP_BADGE_MAP: Record<SettingsAuditGroup, string> = {
  service_price: "Bảng giá & Dịch vụ",
  operational_policy: "Chính sách Vận hành",
  payment_payos: "Thanh toán & PayOS",
  clinic_contact: "Phòng khám & Liên hệ",
};

export function SettingsAuditDrawer({
  open,
  onOpenChange,
  logs,
}: SettingsAuditDrawerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<"all" | SettingsAuditGroup>("all");

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (groupFilter !== "all" && log.group !== groupFilter) return false;
      if (!q) return true;
      return (
        log.actionLabel.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.targetKey.toLowerCase().includes(q) ||
        log.beforeState.toLowerCase().includes(q) ||
        log.afterState.toLowerCase().includes(q) ||
        log.reason.toLowerCase().includes(q)
      );
    });
  }, [logs, groupFilter, searchQuery]);

  const { paginatedItems, currentPage, setCurrentPage, totalPages } =
    usePagination(filteredLogs, 5);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      toast.info("Không có bản ghi Nhật ký cấu hình phù hợp để xuất CSV.");
      return;
    }
    const csv = buildSystemSettingsAuditCsv(filteredLogs);
    const filename = `animora_nhat_ky_cau_hinh_${getTodayLocalIso()}.csv`;
    triggerTextDownload(filename, csv, "text/csv;charset=utf-8");
    toast.success(`Đã xuất ${filteredLogs.length} bản ghi nhật ký ra file ${filename}`);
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
              <span>Nhật Ký Cấu Hình Hệ Thống (Bất Biến)</span>
            </SheetTitle>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
              {filteredLogs.length} / {logs.length} bản ghi
            </span>
          </div>
          <SheetDescription className="text-xs leading-relaxed">
            Ghi nhận đầy đủ Trước → Sau, người thao tác, thời điểm và lý do cho Bảng giá dịch vụ, 23 tham số chính sách, Thanh toán &amp; Liên hệ.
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
                placeholder="Tìm mã key, dịch vụ, lý do, người thao tác..."
                className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/25 transition-shadow"
              />
            </div>

            <Select
              value={groupFilter}
              onValueChange={(val) => {
                if (val) {
                  setGroupFilter(val as "all" | SettingsAuditGroup);
                  setCurrentPage(1);
                }
              }}
              items={Object.fromEntries(
                AUDIT_GROUP_OPTIONS.map((opt) => [opt.value, opt.label])
              )}
            >
              <SelectTrigger className="w-full sm:w-52 h-10 rounded-xl text-xs bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIT_GROUP_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 px-4 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-xs"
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
              Không tìm thấy bản ghi Nhật ký cấu hình phù hợp.
            </div>
          ) : (
            paginatedItems.map((log) => (
              <div
                key={log.id}
                className="p-4 rounded-2xl border border-border/80 bg-muted/20 hover:bg-muted/35 transition-colors space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0">
                      {GROUP_BADGE_MAP[log.group]}
                    </span>
                    <span className="font-bold text-sm text-foreground">
                      {log.actionLabel}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground shrink-0 tabular-nums">
                    <Clock className="w-3 h-3 opacity-70" />
                    <span>{formatDateTimeDdMmYyyy(log.createdAt)}</span>
                  </span>
                </div>

                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-background border border-border/70 text-[11px] font-semibold text-foreground/85">
                    {log.targetKey}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-background border border-border/70 min-w-0">
                    <div className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                      Trước thay đổi
                    </div>
                    <div className="text-xs text-foreground/85 mt-1 break-words leading-relaxed">
                      {log.beforeState}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-background border border-emerald-500/25 min-w-0">
                    <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-600 dark:text-emerald-400">
                      Sau thay đổi
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mt-1 break-words leading-relaxed">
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
                      Người thực hiện:{" "}
                      <strong className="font-semibold text-foreground/85">
                        {log.actorName}
                      </strong>
                    </span>
                  </span>
                </div>
              </div>
            ))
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
