"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  Download,
  ExternalLink,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { TabsContent } from "@/components/ui/tabs";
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
import { TablePagination } from "@/components/ui/table-pagination";
import {
  STOCK_MOVEMENT_META,
  type StockMovementRecord,
  type StockMovementType,
  downloadStockMovementsCsv,
} from "@/utils/stockLedger";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

const TYPE_FILTER_LABELS: Record<"all" | StockMovementType, string> = {
  all: "Mọi loại giao dịch",
  import: "Nhập từ NCC (+)",
  sale: "Bán hàng (−)",
  usage: "Xuất dùng BS (−)",
  sale_return: "Hoàn bán (+)",
  defective_return: "Hàng lỗi (không cộng kho)",
  adjustment: "Điều chỉnh (±)",
};

const RANGE_LABELS: Record<"7" | "30" | "all", string> = {
  "7": "7 ngày gần nhất",
  "30": "30 ngày gần nhất",
  all: "Toàn bộ thời gian",
};

interface StockLedgerTabProps {
  movements: StockMovementRecord[];
  typeFilter: "all" | StockMovementType;
  onChangeTypeFilter: (next: "all" | StockMovementType) => void;
  bookingRoutePrefix: "/manager/bookings" | "/admin/bookings";
}

export function StockLedgerTab({
  movements,
  typeFilter,
  onChangeTypeFilter,
  bookingRoutePrefix,
}: StockLedgerTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dateRange, setDateRange] = useState<"7" | "30" | "all">("30");
  const [currentPage, setCurrentPage] = useState(1);
  const [referenceNowMs] = useState(() => Date.now());
  const PAGE_SIZE = 5;

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cutoffMs =
      dateRange === "all"
        ? 0
        : referenceNowMs - Number(dateRange) * 24 * 60 * 60 * 1000;

    return movements.filter((m) => {
      if (typeFilter !== "all" && m.type !== typeFilter) return false;
      if (cutoffMs > 0) {
        const ts = new Date(m.createdAt).getTime();
        if (!Number.isNaN(ts) && ts < cutoffMs) return false;
      }
      if (q) {
        const hay = [
          m.productName,
          m.productId,
          m.referenceCode,
          m.bookingCode,
          m.actorName,
          m.expertName,
          m.reason,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movements, typeFilter, dateRange, searchQuery, referenceNowMs]);

  const summary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    let totalReturnGood = 0;
    let totalDefectiveUnits = 0;

    for (const m of filteredMovements) {
      if (m.type === "import") {
        totalIn += Math.max(0, m.quantityDelta);
      } else if (m.type === "sale" || m.type === "usage") {
        totalOut += Math.abs(m.quantityDelta);
      } else if (m.type === "sale_return") {
        totalReturnGood += Math.max(0, m.quantityDelta);
      } else if (m.type === "defective_return") {
        totalDefectiveUnits += Math.max(0, m.rawQuantity);
      } else if (m.type === "adjustment") {
        if (m.quantityDelta >= 0) totalIn += m.quantityDelta;
        else totalOut += Math.abs(m.quantityDelta);
      }
    }
    return { totalIn, totalOut, totalReturnGood, totalDefectiveUnits };
  }, [filteredMovements]);

  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMovements.slice(start, start + PAGE_SIZE);
  }, [filteredMovements, safePage]);

  const handleExportCsv = () => {
    if (filteredMovements.length === 0) {
      toast.info("Không có giao dịch nào trong bộ lọc hiện tại để xuất CSV.");
      return;
    }
    downloadStockMovementsCsv(filteredMovements, typeFilter);
    toast.success(`Đã xuất ${filteredMovements.length} giao dịch Lịch sử kho ra file CSV!`);
  };

  return (
    <TabsContent value="ledger" className="space-y-4">
      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
          <div className="text-[11px] font-semibold text-zinc-500">
            Tổng nhập kho (+)
          </div>
          <div className="text-lg font-heading font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
            +{summary.totalIn} đơn vị
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
          <div className="text-[11px] font-semibold text-zinc-500">
            Tổng xuất bán &amp; BS dùng (−)
          </div>
          <div className="text-lg font-heading font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
            −{summary.totalOut} đơn vị
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
          <div className="text-[11px] font-semibold text-zinc-500">
            Hoàn bán nhập lại kho (+)
          </div>
          <div className="text-lg font-heading font-extrabold text-teal-600 dark:text-teal-400 mt-0.5">
            +{summary.totalReturnGood} đơn vị
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-amber-500/25 bg-amber-500/5">
          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
            <AlertOctagon className="w-3.5 h-3.5" />
            Hàng lỗi (không cộng kho)
          </div>
          <div className="text-lg font-heading font-extrabold text-amber-700 dark:text-amber-300 mt-0.5">
            {summary.totalDefectiveUnits} đơn vị
          </div>
        </div>
      </div>

      {/* Polished 2-row Filter Bar */}
      <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm sản phẩm, mã đơn / phiếu, bác sĩ, lý do..."
              className="w-full h-10 pl-9 pr-9 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={typeFilter}
              onValueChange={(val) => {
                if (val) {
                  onChangeTypeFilter(val as "all" | StockMovementType);
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger className="w-48 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                <SelectValue>{TYPE_FILTER_LABELS[typeFilter]}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="w-auto min-w-[220px] rounded-2xl">
                {(Object.keys(TYPE_FILTER_LABELS) as Array<"all" | StockMovementType>).map(
                  (key) => (
                    <SelectItem key={key} value={key}>
                      {TYPE_FILTER_LABELS[key]}
                    </SelectItem>
                  )
                )}
              </SelectContent>
            </Select>

            <Select
              value={dateRange}
              onValueChange={(val) => {
                if (val === "7" || val === "30" || val === "all") {
                  setDateRange(val);
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger className="w-44 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                <SelectValue>{RANGE_LABELS[dateRange]}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="w-auto min-w-[195px] rounded-2xl">
                <SelectItem value="7">7 ngày gần nhất</SelectItem>
                <SelectItem value="30">30 ngày gần nhất</SelectItem>
                <SelectItem value="all">Toàn bộ thời gian</SelectItem>
              </SelectContent>
            </Select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted hover:bg-zinc-100 dark:hover:bg-muted/80 text-xs font-bold text-zinc-700 dark:text-foreground inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              Xuất CSV
            </button>

            <span className="text-[11px] text-zinc-500 whitespace-nowrap self-center lg:ml-1">
              Hiển thị <strong className="text-zinc-800 dark:text-foreground">{filteredMovements.length}</strong> / {movements.length} giao dịch
            </span>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-[11px] uppercase font-semibold text-zinc-500 dark:text-muted-foreground">
                Thời điểm
              </TableHead>
              <TableHead className="py-3 px-3 text-[11px] uppercase font-semibold text-zinc-500 dark:text-muted-foreground">
                Loại giao dịch
              </TableHead>
              <TableHead className="py-3 px-3 text-[11px] uppercase font-semibold text-zinc-500 dark:text-muted-foreground">
                Sản phẩm
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-[11px] uppercase font-semibold text-zinc-500 dark:text-muted-foreground">
                Biến động kho
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-[11px] uppercase font-semibold text-zinc-500 dark:text-muted-foreground">
                Trước → Sau
              </TableHead>
              <TableHead className="py-3 px-3 text-[11px] uppercase font-semibold text-zinc-500 dark:text-muted-foreground">
                Mã đơn / Mã ca
              </TableHead>
              <TableHead className="py-3 px-3 text-[11px] uppercase font-semibold text-zinc-500 dark:text-muted-foreground">
                Người thực hiện &amp; Lý do
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60">
            {paginated.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-zinc-400">
                  Không có giao dịch lịch sử kho nào phù hợp bộ lọc.
                </TableCell>
              </TableRow>
            ) : (
              paginated.map((m) => {
                const meta = STOCK_MOVEMENT_META[m.type];
                const isDefective = m.type === "defective_return";
                const deltaDisplay = isDefective
                  ? `0 (${m.rawQuantity} lỗi)`
                  : m.quantityDelta > 0
                  ? `+${m.quantityDelta}`
                  : `${m.quantityDelta}`;

                return (
                  <TableRow
                    key={m.id}
                    className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60"
                  >
                    <TableCell className="py-3 px-3 whitespace-nowrap text-[11px] font-mono text-zinc-500">
                      {formatDateTimeDdMmYyyy(m.createdAt)}
                    </TableCell>
                    <TableCell className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 px-3 max-w-[230px] whitespace-normal">
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        {m.productName}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Mã SP: {m.productId}
                      </div>
                    </TableCell>
                    <TableCell className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`font-extrabold text-xs ${
                          isDefective
                            ? "text-amber-600 dark:text-amber-400"
                            : m.quantityDelta > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {deltaDisplay}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 px-3 text-center whitespace-nowrap font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                      {m.beforeStock} →{" "}
                      <strong className="text-zinc-900 dark:text-foreground">
                        {m.afterStock}
                      </strong>
                    </TableCell>
                    <TableCell className="py-3 px-3 whitespace-nowrap">
                      {m.bookingCode ? (
                        <Link
                          href={`${bookingRoutePrefix}?code=${encodeURIComponent(
                            m.bookingCode
                          )}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 font-mono text-[11px] font-bold hover:underline"
                        >
                          {m.bookingCode}
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : m.referenceCode ? (
                        <span className="font-mono text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                          {m.referenceCode}
                        </span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3 px-3 max-w-[260px] whitespace-normal">
                      <div className="font-semibold text-zinc-800 dark:text-foreground text-[11px]">
                        {m.expertName || m.actorName}
                      </div>
                      {m.reason && (
                        <div className="text-[11px] text-zinc-500 line-clamp-2 mt-0.5">
                          {m.reason}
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
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
        />

        <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-border/60 flex items-center justify-between text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Lịch sử kho chỉ ghi thêm mới — không thể chỉnh sửa hoặc xóa các giao dịch đã ghi nhận.
          </span>
        </div>
      </div>
    </TabsContent>
  );
}
