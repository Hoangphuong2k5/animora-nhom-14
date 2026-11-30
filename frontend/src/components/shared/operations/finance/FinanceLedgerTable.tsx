"use client";

import React from "react";
import Link from "next/link";
import {
  CreditCard,
  ExternalLink,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import type {
  FinanceFilterState,
  FinancePaymentMethod,
  FinanceTxStatus,
  FinanceTxType,
  FinanceWorkspaceMode,
  UnifiedFinanceTransaction,
} from "./financeTypesAndData";

interface FinanceLedgerTableProps {
  mode: FinanceWorkspaceMode;
  filter: FinanceFilterState;
  onChangeFilter: (patch: Partial<FinanceFilterState>) => void;
  onResetFilters: () => void;
  transactions: UnifiedFinanceTransaction[];
  totalMatchedCount: number;
  totalPeriodCount: number;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const TX_TYPE_BADGE: Record<
  FinanceTxType,
  { label: string; className: string }
> = {
  in_service: {
    label: "Thu Dịch vụ",
    className:
      "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]",
  },
  in_shop: {
    label: "Thu Cửa hàng",
    className: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
  },
  in_surcharge: {
    label: "Thu bù quầy LT",
    className: "bg-teal-500/12 text-teal-700 dark:text-teal-300",
  },
  out_stock: {
    label: "Chi nhập kho",
    className: "bg-rose-500/12 text-rose-700 dark:text-rose-400",
  },
  out_refund: {
    label: "Hoàn tiền khách",
    className: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  },
};

const TX_STATUS_BADGE: Record<
  FinanceTxStatus,
  { label: string; className: string }
> = {
  completed: {
    label: "Thành công",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  },
  pending_cod: {
    label: "Chờ thu COD",
    className: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  pending_counter: {
    label: "Chờ thu quầy",
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  refunded: {
    label: "Đã hoàn tiền",
    className: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  },
};

const TYPE_FILTER_LABELS: Record<FinanceFilterState["typeFilter"], string> = {
  all: "Mọi loại giao dịch",
  in: "Tất cả khoản Thu (+)",
  out: "Tất cả khoản Chi (−)",
  in_service: "Thu Dịch vụ",
  in_shop: "Thu Cửa hàng",
  in_surcharge: "Thu bù quầy LT",
  out_stock: "Chi nhập kho",
  out_refund: "Hoàn tiền khách",
};

const CHANNEL_FILTER_LABELS: Record<
  FinanceFilterState["channelFilter"],
  string
> = {
  all: "Mọi kênh",
  online: "Kênh Online",
  counter: "Tại quầy (LT)",
};

const PAYMENT_FILTER_LABELS: Record<
  FinanceFilterState["paymentMethodFilter"],
  string
> = {
  all: "Mọi phương thức",
  "PayOS QR": "PayOS QR",
  "Chuyển khoản": "Chuyển khoản",
  "Tiền mặt / COD": "Tiền mặt / COD",
};

function resolveDeepLinkHref(
  tx: UnifiedFinanceTransaction,
  mode: FinanceWorkspaceMode
): string | null {
  const prefix = mode === "readonly" ? "/admin" : "/manager";
  const refCode = tx.referenceCode || tx.code;
  if (!refCode) return null;
  if (tx.referenceType === "booking") {
    return `${prefix}/bookings?code=${encodeURIComponent(refCode)}`;
  }
  if (tx.referenceType === "shop_order") {
    return `${prefix}/shop?tab=orders&code=${encodeURIComponent(refCode)}`;
  }
  if (tx.referenceType === "po") {
    return `${prefix}/shop?tab=suppliers&po=${encodeURIComponent(refCode)}`;
  }
  return null;
}

/**
 * Bảng Lịch Sử Giao Dịch Dòng Tiền chuẩn Animora v1.5:
 * - Thanh lọc gọn 1 hàng (Tìm kiếm + 3 Select dropdown + Xóa lọc)
 * - Trạng thái thực (Thành công / Chờ thu COD / Chờ thu quầy / Đã hoàn tiền)
 * - Deep-link 1 chạm sang Lịch hẹn / Đơn hàng Shop / Đơn nhập NCC theo role.
 */
export function FinanceLedgerTable({
  mode,
  filter,
  onChangeFilter,
  onResetFilters,
  transactions,
  totalMatchedCount,
  totalPeriodCount,
  currentPage,
  totalPages,
  onPageChange,
}: FinanceLedgerTableProps) {
  const hasActiveFilter =
    filter.searchQuery.trim() !== "" ||
    filter.typeFilter !== "all" ||
    filter.channelFilter !== "all" ||
    filter.paymentMethodFilter !== "all";

  return (
    <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#FF7F6B]" />
            Lịch Sử Giao Dịch Dòng Tiền
          </h3>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
            Đồng bộ trực tiếp từ Lịch hẹn, Quầy Lễ tân, Đơn hàng Shop và Phiếu
            nhập kho đạt chuẩn
          </p>
        </div>

        <span className="text-xs text-zinc-500 dark:text-muted-foreground">
          Hiển thị{" "}
          <strong className="text-zinc-900 dark:text-foreground">
            {totalMatchedCount}
          </strong>{" "}
          / {totalPeriodCount} giao dịch
        </span>
      </div>

      {/* Thanh bộ lọc gọn 1 hàng */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filter.searchQuery}
            onChange={(e) => onChangeFilter({ searchQuery: e.target.value })}
            placeholder="Tìm mã GD, mã lịch/đơn, khách hàng, diễn giải..."
            className="w-full h-9 pl-9 pr-8 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50/70 dark:bg-muted/40 text-xs text-zinc-900 dark:text-foreground placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/25 dark:focus:ring-[#FF7F6B]/30"
          />
          {filter.searchQuery && (
            <button
              type="button"
              onClick={() => onChangeFilter({ searchQuery: "" })}
              aria-label="Xóa từ khóa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={filter.typeFilter}
            onValueChange={(val) => {
              if (val) {
                onChangeFilter({
                  typeFilter: val as FinanceFilterState["typeFilter"],
                });
              }
            }}
          >
            <SelectTrigger className="w-44 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <SelectValue>{TYPE_FILTER_LABELS[filter.typeFilter]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="w-auto min-w-[190px] rounded-xl">
              {(
                Object.keys(TYPE_FILTER_LABELS) as Array<
                  FinanceFilterState["typeFilter"]
                >
              ).map((k) => (
                <SelectItem key={k} value={k}>
                  {TYPE_FILTER_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filter.channelFilter}
            onValueChange={(val) => {
              if (val) {
                onChangeFilter({
                  channelFilter: val as FinanceFilterState["channelFilter"],
                });
              }
            }}
          >
            <SelectTrigger className="w-36 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <SelectValue>
                {CHANNEL_FILTER_LABELS[filter.channelFilter]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="w-auto min-w-[155px] rounded-xl">
              {(
                Object.keys(CHANNEL_FILTER_LABELS) as Array<
                  FinanceFilterState["channelFilter"]
                >
              ).map((k) => (
                <SelectItem key={k} value={k}>
                  {CHANNEL_FILTER_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filter.paymentMethodFilter}
            onValueChange={(val) => {
              if (val) {
                onChangeFilter({
                  paymentMethodFilter: val as
                    | "all"
                    | FinancePaymentMethod,
                });
              }
            }}
          >
            <SelectTrigger className="w-40 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <SelectValue>
                {PAYMENT_FILTER_LABELS[filter.paymentMethodFilter]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="w-auto min-w-[170px] rounded-xl">
              {(
                Object.keys(PAYMENT_FILTER_LABELS) as Array<
                  FinanceFilterState["paymentMethodFilter"]
                >
              ).map((k) => (
                <SelectItem key={k} value={k}>
                  {PAYMENT_FILTER_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-9 px-3 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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
              Mã GD
            </TableHead>
            <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Loại &amp; Kênh
            </TableHead>
            <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Nội dung diễn giải
            </TableHead>
            <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Số tiền
            </TableHead>
            <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Phương thức
            </TableHead>
            <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Thời gian
            </TableHead>
            <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
              Trạng thái
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
          {transactions.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={7}
                className="py-10 text-center text-zinc-500 dark:text-muted-foreground"
              >
                Không tìm thấy giao dịch phù hợp với bộ lọc hiện tại.
              </TableCell>
            </TableRow>
          ) : (
            transactions.map((tx) => {
              const isIncoming = tx.type.startsWith("in_");
              const typeBadge = TX_TYPE_BADGE[tx.type];
              const statusBadge = TX_STATUS_BADGE[tx.status];
              const href = resolveDeepLinkHref(tx, mode);

              return (
                <TableRow
                  key={tx.id}
                  className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors"
                >
                  <TableCell className="py-3.5 px-3 whitespace-nowrap">
                    {href ? (
                      <Link
                        href={href}
                        className="inline-flex items-center gap-1 font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline"
                        title={`Mở chứng từ gốc ${tx.referenceCode || tx.code}`}
                      >
                        {tx.code}
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </Link>
                    ) : (
                      <span className="font-mono font-bold text-zinc-900 dark:text-foreground">
                        {tx.code}
                      </span>
                    )}
                    {tx.actorName && (
                      <div className="text-[10px] text-zinc-500 dark:text-muted-foreground mt-0.5 truncate max-w-[140px]">
                        {tx.actorName}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-3.5 px-3">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${typeBadge.className}`}
                      >
                        {typeBadge.label}
                      </span>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          tx.channel === "online"
                            ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                            : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {tx.channel === "online" ? "Online" : "Tại quầy LT"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 font-medium text-zinc-800 dark:text-foreground/90 max-w-[300px] whitespace-normal">
                    {tx.description}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-right whitespace-nowrap">
                    <div
                      className={`font-extrabold ${
                        !tx.countsTowardRealized
                          ? "text-zinc-500 dark:text-zinc-400"
                          : isIncoming
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {isIncoming ? "+" : "-"}
                      {tx.amount.toLocaleString("vi-VN")}₫
                    </div>
                    {!tx.countsTowardRealized && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                        Chưa cộng thực thu
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-300">
                      {tx.paymentMethod}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-zinc-500 dark:text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                    {formatDateTimeDdMmYyyy(tx.date)}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusBadge.className}`}
                    >
                      {statusBadge.label}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />
    </div>
  );
}
