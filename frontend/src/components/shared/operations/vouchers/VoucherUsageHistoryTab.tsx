"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, ReceiptText, RotateCcw, Search, X } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import type { VoucherUsageRecord } from "./voucherTypesAndData";

interface VoucherUsageHistoryTabProps {
  usageHistory: VoucherUsageRecord[];
  isReadOnly: boolean;
  onSelectVoucherCode: (code: string) => void;
}

const REF_TYPE_LABELS: Record<"all" | "shop_order" | "booking", string> = {
  all: "Mọi phạm vi",
  shop_order: "Đơn hàng Shop",
  booking: "Lịch hẹn Dịch vụ",
};

const USAGE_STATUS_LABELS: Record<"all" | "Used" | "Reverted", string> = {
  all: "Mọi trạng thái",
  Used: "Đã dùng (Thực giảm)",
  Reverted: "Đã hoàn lượt",
};

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

/**
 * Tab 2: Lịch sử sử dụng & Hoàn lượt Voucher across Shop & Dịch vụ (5 dòng/trang)
 * kèm deep-link 1 chạm sang Đơn hàng Shop (`ORD-...`) và Lịch hẹn (`DL-...`).
 */
export function VoucherUsageHistoryTab({
  usageHistory,
  isReadOnly,
  onSelectVoucherCode,
}: VoucherUsageHistoryTabProps) {
  const routePrefix = isReadOnly ? "/admin" : "/manager";
  const [searchQuery, setSearchQuery] = useState("");
  const [refFilter, setRefFilter] = useState<"all" | "shop_order" | "booking">(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<"all" | "Used" | "Reverted">(
    "all"
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return usageHistory.filter((row) => {
      const refType = row.referenceType ?? "shop_order";
      if (refFilter !== "all" && refType !== refFilter) return false;
      if (statusFilter !== "all" && row.usageStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = [
          row.voucherCode,
          row.orderCode,
          row.customerName,
          row.customerPhone,
          row.revertReason,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [usageHistory, searchQuery, refFilter, statusFilter]);

  const page = usePagination(filtered, 5);
  const hasFilter =
    searchQuery.trim() !== "" || refFilter !== "all" || statusFilter !== "all";

  return (
    <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
            <ReceiptText className="w-5 h-5 text-[#FF7F6B]" />
            Lịch Sử Áp Dụng &amp; Hoàn Lượt Voucher
          </h3>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
            Đối soát số tiền đã giảm theo từng đơn hàng Shop và lịch hẹn Dịch
            vụ; đơn hủy hợp lệ / đổi trả tự chuyển trạng thái Đã hoàn lượt
          </p>
        </div>
        <span className="text-xs text-zinc-500">
          Hiển thị{" "}
          <strong className="text-zinc-900 dark:text-foreground">
            {filtered.length}
          </strong>{" "}
          / {usageHistory.length} lượt
        </span>
      </div>

      {/* Thanh lọc 1 hàng gọn */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              page.setCurrentPage(1);
            }}
            placeholder="Tìm mã voucher, mã đơn/lịch, tên hoặc SĐT khách..."
            className="w-full h-9 pl-9 pr-8 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50/70 dark:bg-muted/40 text-xs text-zinc-900 dark:text-foreground placeholder:text-zinc-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                page.setCurrentPage(1);
              }}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={refFilter}
            onValueChange={(val) => {
              if (val) {
                setRefFilter(val as "all" | "shop_order" | "booking");
                page.setCurrentPage(1);
              }
            }}
          >
            <SelectTrigger className="w-40 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <SelectValue>{REF_TYPE_LABELS[refFilter]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="rounded-xl">
              <SelectItem value="all">{REF_TYPE_LABELS.all}</SelectItem>
              <SelectItem value="shop_order">
                {REF_TYPE_LABELS.shop_order}
              </SelectItem>
              <SelectItem value="booking">{REF_TYPE_LABELS.booking}</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val) {
                setStatusFilter(val as "all" | "Used" | "Reverted");
                page.setCurrentPage(1);
              }
            }}
          >
            <SelectTrigger className="w-44 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <SelectValue>{USAGE_STATUS_LABELS[statusFilter]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="rounded-xl">
              <SelectItem value="all">{USAGE_STATUS_LABELS.all}</SelectItem>
              <SelectItem value="Used">{USAGE_STATUS_LABELS.Used}</SelectItem>
              <SelectItem value="Reverted">
                {USAGE_STATUS_LABELS.Reverted}
              </SelectItem>
            </SelectContent>
          </Select>

          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setRefFilter("all");
                setStatusFilter("all");
                page.setCurrentPage(1);
              }}
              className="h-9 px-3 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại
            </button>
          )}
        </div>
      </div>

      <Table className="w-full text-left text-xs">
        <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
          <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
            <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Mã Voucher
            </TableHead>
            <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Chứng từ áp dụng
            </TableHead>
            <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Khách hàng
            </TableHead>
            <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Tiền đã giảm
            </TableHead>
            <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Trạng thái
            </TableHead>
            <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Thời điểm &amp; Ghi chú
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
          {page.paginatedItems.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={6}
                className="py-10 text-center text-zinc-500 dark:text-muted-foreground"
              >
                Không có lượt áp dụng voucher nào khớp với bộ lọc hiện tại.
              </TableCell>
            </TableRow>
          ) : (
            page.paginatedItems.map((row) => {
              const isBooking = row.referenceType === "booking";
              const href = isBooking
                ? `${routePrefix}/bookings?code=${encodeURIComponent(
                    row.orderCode
                  )}`
                : `${routePrefix}/shop?tab=orders&code=${encodeURIComponent(
                    row.orderCode
                  )}`;
              return (
                <TableRow
                  key={row.id}
                  className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60"
                >
                  <TableCell className="py-3.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectVoucherCode(row.voucherCode)}
                      className="px-2.5 py-1 rounded-xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] font-mono font-extrabold text-xs hover:underline cursor-pointer"
                    >
                      {row.voucherCode}
                    </button>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 whitespace-nowrap">
                    <Link
                      href={href}
                      className="inline-flex items-center gap-1 font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline"
                    >
                      {row.orderCode}
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                    <div className="mt-0.5">
                      <span
                        className={`inline-block px-2 py-0.2 rounded-full text-[10px] font-semibold ${
                          isBooking
                            ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                            : "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
                        }`}
                      >
                        {isBooking ? "Lịch Dịch vụ" : "Đơn Shop"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3.5 px-3">
                    <div className="font-semibold text-zinc-900 dark:text-foreground">
                      {row.customerName || "Khách hàng"}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {row.customerPhone || row.customerKey}
                    </div>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-right whitespace-nowrap">
                    <span
                      className={`font-extrabold ${
                        row.usageStatus === "Used"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-zinc-400 line-through"
                      }`}
                    >
                      -{fmtVnd(row.discountAmount)}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        row.usageStatus === "Used"
                          ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                          : "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {row.usageStatus === "Used" ? "Đã dùng" : "Đã hoàn lượt"}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 max-w-[260px] whitespace-normal">
                    <div className="font-mono text-[11px] text-zinc-600 dark:text-muted-foreground">
                      {formatDateTimeDdMmYyyy(row.usedAt)}
                    </div>
                    {row.revertReason && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                        Hoàn lượt: {row.revertReason}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      <TablePagination
        currentPage={page.currentPage}
        totalPages={page.totalPages}
        onPageChange={page.setCurrentPage}
        tone="manager"
      />
    </div>
  );
}
