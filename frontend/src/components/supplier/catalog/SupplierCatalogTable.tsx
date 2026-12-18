"use client";

import React from "react";
import {
  Clock,
  Edit3,
  Loader2,
  Package,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { TablePagination } from "@/components/ui/table-pagination";
import { formatVnd } from "@/data/managerOpsData";
import type { SupplierProductRow } from "@/services/animora/supplierApi";
import type { SupplierCatalogFilter } from "@/hooks/supplier/useSupplierCatalog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getEffectiveSupplyStatus,
  SUPPLY_STATUS_META,
} from "./supplierCatalogConstants";

interface SupplierCatalogTableProps {
  loading: boolean;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  supplyFilter: SupplierCatalogFilter;
  onSupplyFilterChange: (val: SupplierCatalogFilter) => void;
  statusCounts: {
    total: number;
    newOfferings: number;
    available: number;
    lowStock: number;
    discontinued: number;
  };
  paginatedRows: SupplierProductRow[];
  safePage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSelectRow: (row: SupplierProductRow) => void;
  onOpenEditDialog: (row: SupplierProductRow) => void;
}

/** Thanh tìm kiếm, bộ lọc trạng thái và bảng danh mục cung ứng NCC. */
export const SupplierCatalogTable = ({
  loading,
  searchQuery,
  onSearchChange,
  supplyFilter,
  onSupplyFilterChange,
  statusCounts,
  paginatedRows,
  safePage,
  totalPages,
  onPageChange,
  onSelectRow,
  onOpenEditDialog,
}: SupplierCatalogTableProps) => {
  return (
    <>
      <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              onPageChange(1);
            }}
            placeholder="Tìm tên sản phẩm, mã SKU, danh mục..."
            className="w-full h-10 pl-9 pr-9 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                onPageChange(1);
              }}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          {(
            [
              { id: "ALL", label: `Tất cả (${statusCounts.total})` },
              {
                id: "NEW_OFFERING",
                label: `Chờ QL tiếp nhận (${statusCounts.newOfferings})`,
              },
              {
                id: "AVAILABLE",
                label: `Sẵn hàng (${statusCounts.available})`,
              },
              { id: "LOW_STOCK", label: `Sắp hết (${statusCounts.lowStock})` },
              {
                id: "DISCONTINUED",
                label: `Tạm ngưng (${statusCounts.discontinued})`,
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onSupplyFilterChange(opt.id);
                onPageChange(1);
              }}
              className={`px-3 py-1.5 rounded-xl font-bold border transition-colors cursor-pointer ${
                supplyFilter === opt.id
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-zinc-50 dark:bg-muted text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-border hover:bg-zinc-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Sản phẩm / Thuốc
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Số lượng sẵn có
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Trạng thái cung ứng
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Đơn giá nhập sỉ
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Thời gian giao
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Kho Animora
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Thao tác
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-zinc-400">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                    Đang tải danh mục sản phẩm...
                  </span>
                </TableCell>
              </TableRow>
            ) : paginatedRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-zinc-400">
                  Không có mặt hàng nào phù hợp bộ lọc.
                </TableCell>
              </TableRow>
            ) : (
              paginatedRows.map((row) => {
                const typeUpper = String(row.product_type || "").toUpperCase();
                const isRx =
                  Boolean(row.requires_prescription) ||
                  typeUpper.includes("MED") ||
                  typeUpper.includes("VAC") ||
                  typeUpper.includes("RX");
                const inClinicCatalog = Boolean(row.in_clinic_catalog ?? 1);
                const supplyKey = getEffectiveSupplyStatus(row);
                const statusMeta = SUPPLY_STATUS_META[supplyKey];
                const availStock = Number(row.available_stock ?? 0);
                const unitCost = Number(
                  row.supplier_unit_cost ??
                    row.cost_price ??
                    row.unit_price ??
                    0
                );
                const minThreshold = Number(
                  row.min_stock_threshold ?? (isRx ? 5 : 3)
                );

                return (
                  <TableRow
                    key={row.product_id}
                    onClick={() => onSelectRow(row)}
                    className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors"
                  >
                    <TableCell className="py-3.5 px-3 max-w-[340px] whitespace-normal">
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted/60 shrink-0 overflow-hidden flex items-center justify-center p-1 shadow-xs">
                          {row.thumbnail_url ? (
                            <img
                              src={row.thumbnail_url}
                              alt={row.product_name}
                              loading="lazy"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-zinc-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5 flex-wrap">
                            <span>{row.product_name}</span>
                            {!inClinicCatalog && (
                              <span
                                title="Sản phẩm chưa vào danh mục phòng khám — chờ Quản lý chọn Tiếp nhận từ NCC"
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/30"
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                Chờ Quản lý tiếp nhận
                              </span>
                            )}
                            {isRx && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                <ShieldAlert className="w-2.5 h-2.5" />
                                Rx/Y tế
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono">
                            SKU: {row.product_code}
                            {row.category_name ? ` · ${row.category_name}` : ""}
                          </div>
                          {row.supplier_note && (
                            <div className="text-[11px] text-amber-600 dark:text-amber-400 italic mt-0.5">
                              Ghi chú NCC: {row.supplier_note}
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                          availStock <= 0
                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                            : availStock <= 20
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                              : "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25"
                        }`}
                      >
                        {availStock} {row.unit_name || "đv"}
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusMeta.badgeCls}`}
                      >
                        {statusMeta.icon}
                        <span>{statusMeta.label}</span>
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {formatVnd(unitCost)}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {inClinicCatalog
                          ? `Bán lẻ: ${formatVnd(Number(row.unit_price ?? 0))}`
                          : "Chờ QL chốt giá bán"}
                      </div>
                    </TableCell>

                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-300 font-bold text-[11px]">
                        <Clock className="w-3 h-3 text-teal-600" />
                        {Number(row.lead_time_days ?? 3)} ngày
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      {!inClinicCatalog ? (
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-sky-500/10 text-sky-600 dark:text-sky-300 border-sky-500/25">
                            Chờ QL tiếp nhận
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            Chưa lên danh mục
                          </span>
                        </div>
                      ) : (
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              row.stock_quantity <= 0
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                                : row.stock_quantity <= minThreshold
                                  ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                            }`}
                          >
                            {row.stock_quantity} {row.unit_name || "đv"}
                          </span>
                          {row.stock_quantity <= 0 && (
                            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              Chờ nhập qua PO
                            </span>
                          )}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenEditDialog(row);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Cập nhật</span>
                      </button>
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
          onPageChange={onPageChange}
          tone="supplier"
        />
      </div>
    </>
  );
};
