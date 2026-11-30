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

function formatAuditTimestampVi(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}-${mm}-${yyyy} ${hh}:${mi}`;
}
import {
  buildSystemSettingsAuditCsv,
  type SettingsAuditGroup,
  type SystemSettingsAuditEntry,
} from "@/utils/systemSettingsPolicy";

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
        className="w-full sm:max-w-2xl overflow-y-auto p-6 space-y-5"
      >
        <SheetHeader className="pr-8">
          <SheetTitle className="text-base font-bold flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Nhật Ký Cấu Hình Hệ Thống (Bất Biến)</span>
          </SheetTitle>
          <SheetDescription className="text-xs">
            Ghi nhận đầy đủ Trước → Sau, người thao tác, thời điểm và lý do cho Bảng giá dịch vụ, 19 tham số chính sách, Thanh toán &amp; Liên hệ.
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
              placeholder="Tìm mã key, dịch vụ, lý do, người thao tác..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-xs outline-none focus:ring-2 focus:ring-primary/20"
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
            <SelectTrigger className="w-full sm:w-48 h-9 rounded-xl text-xs">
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
            className="px-3.5 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {paginatedItems.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-border text-center text-xs text-muted-foreground">
              Không tìm thấy bản ghi Nhật ký cấu hình phù hợp.
            </div>
          ) : (
            paginatedItems.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl border border-border bg-muted/20 space-y-1.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {GROUP_BADGE_MAP[log.group]}
                      </span>
                      <code className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-mono text-muted-foreground">
                        {log.targetKey}
                      </code>
                    </div>
                    <div className="font-bold text-foreground">
                      {log.actionLabel}
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground whitespace-nowrap shrink-0 tabular-nums">
                    {formatAuditTimestampVi(log.createdAt)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div className="p-2 rounded-xl bg-background/70 border border-border/60">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">
                      Trước thay đổi
                    </div>
                    <div className="text-foreground mt-0.5 break-words">
                      {log.beforeState}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-background/70 border border-border/60">
                    <div className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">
                      Sau thay đổi
                    </div>
                    <div className="text-foreground mt-0.5 break-words font-semibold">
                      {log.afterState}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                  <span>
                    Lý do: <strong className="text-foreground">{log.reason}</strong>
                  </span>
                  <span>
                    Bởi: <strong className="text-foreground">{log.actorName}</strong>
                  </span>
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
