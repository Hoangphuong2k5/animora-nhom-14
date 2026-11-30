"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  PackageCheck,
  PlusCircle,
  TrendingUp,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import type {
  FinanceWorkspaceMode,
  TopProductSalesRow,
} from "./financeTypesAndData";

interface FinanceTopProductsTabProps {
  topProducts: TopProductSalesRow[];
  reorderProducts: TopProductSalesRow[];
  mode: FinanceWorkspaceMode;
  periodLabel: string;
}

const CATEGORY_LABEL: Record<string, string> = {
  food: "Thức ăn & Dinh dưỡng",
  care: "Chăm sóc & Vệ sinh",
  toys: "Đồ chơi",
  accessories: "Phụ kiện",
  medicine: "Thuốc & Vắc-xin",
};

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

/**
 * Tab 4: Sản phẩm bán chạy & Gợi ý nhập kho theo công thức SSOT Module 6.4
 * (Màn hình Dashboard #3 trong Animora v1.5 Phần IV.2).
 * Nút tạo đơn nhập NCC chỉ hiển thị cho Manager (ẩn hoàn toàn với Admin readonly).
 */
export function FinanceTopProductsTab({
  topProducts,
  reorderProducts,
  mode,
  periodLabel,
}: FinanceTopProductsTabProps) {
  const isManager = mode === "manager";
  const shopRoute = isManager ? "/manager/shop" : "/admin/shop";

  const topPage = usePagination(topProducts, 5);
  const reorderPage = usePagination(reorderProducts, 5);

  return (
    <div className="space-y-5">
      {/* Bảng 1: Top sản phẩm bán chạy */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#FF7F6B]" />
              Top Sản Phẩm Bán Chạy ({periodLabel})
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Xếp hạng theo doanh thu và sản lượng bán thực tế (loại trừ đơn hủy
              &amp; đổi trả)
            </p>
          </div>
          <Link
            href={`${shopRoute}?tab=products`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-zinc-200 dark:border-border text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-muted transition-colors w-fit"
          >
            {isManager ? "Mở Kho hàng & NCC" : "Tra cứu Kho hàng"}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Sản phẩm
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Đã bán
              </TableHead>
              <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Doanh thu bán
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Tồn hiện tại
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Tốc độ / ngày
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                NCC mặc định
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
            {topPage.paginatedItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-zinc-500 dark:text-muted-foreground"
                >
                  Chưa có dữ liệu sản phẩm bán ra trong kỳ {periodLabel}.
                </TableCell>
              </TableRow>
            ) : (
              topPage.paginatedItems.map((item) => (
                <TableRow
                  key={item.productId}
                  className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60"
                >
                  <TableCell className="py-3.5 px-3 max-w-[280px] whitespace-normal">
                    <div className="font-bold text-zinc-900 dark:text-foreground">
                      {item.productName}
                    </div>
                    <span className="inline-block mt-0.5 text-[10px] font-semibold text-zinc-500">
                      {CATEGORY_LABEL[item.category] || item.category}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center font-bold text-zinc-900 dark:text-foreground">
                    {item.soldQty}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    {fmtVnd(item.revenue)}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full font-bold ${
                        item.currentStock === 0
                          ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                          : item.currentStock < 5
                          ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                          : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                      }`}
                    >
                      {item.currentStock}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center font-mono">
                    {item.dailyVelocity}/ngày
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-zinc-600 dark:text-zinc-300 max-w-[220px] whitespace-normal">
                    {item.supplierName}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <TablePagination
          currentPage={topPage.currentPage}
          totalPages={topPage.totalPages}
          onPageChange={topPage.setCurrentPage}
        />
      </div>

      {/* Bảng 2: Cảnh báo & Gợi ý nhập kho theo công thức Module 6.4 */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Gợi Ý Nhập Kho Tự Động (Công thức Module 6.4)
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Đã loại trừ ngày hết hàng khi tính tốc độ bán và trừ sẵn hàng đang
              giao về từ đơn nhập NCC
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300 w-fit">
            {reorderProducts.length} mặt hàng cần chú ý
          </span>
        </div>

        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Sản phẩm
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Tồn kho
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Đang giao (PO)
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Tốc độ / ngày
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Gợi ý nhập
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                NCC mặc định
              </TableHead>
              {isManager && (
                <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Thao tác
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
            {reorderPage.paginatedItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={isManager ? 7 : 6}
                  className="py-8 text-center text-zinc-500 dark:text-muted-foreground"
                >
                  <div className="inline-flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <PackageCheck className="w-4 h-4" />
                    Tất cả mặt hàng đang bán đều đủ tồn kho dự trữ.
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              reorderPage.paginatedItems.map((item) => (
                <TableRow
                  key={item.productId}
                  className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60"
                >
                  <TableCell className="py-3.5 px-3 max-w-[260px] whitespace-normal">
                    <div className="font-bold text-zinc-900 dark:text-foreground">
                      {item.productName}
                    </div>
                    <span className="text-[10px] text-zinc-500">
                      {CATEGORY_LABEL[item.category] || item.category}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full font-bold ${
                        item.currentStock === 0
                          ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                          : "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {item.currentStock}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center font-mono text-sky-600 dark:text-sky-400 font-semibold">
                    {item.inTransitQty}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center font-mono">
                    {item.dailyVelocity}/ngày
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center">
                    <span className="inline-block px-2.5 py-0.5 rounded-full font-extrabold bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]">
                      +{Math.max(1, item.suggestedQty)}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-zinc-600 dark:text-zinc-300 max-w-[210px] whitespace-normal">
                    {item.supplierName}
                  </TableCell>
                  {isManager && (
                    <TableCell className="py-3.5 px-3 text-right whitespace-nowrap">
                      <Link
                        href={`/manager/shop?tab=suppliers&createPO=1&productId=${encodeURIComponent(
                          item.productId
                        )}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-[11px] shadow-xs transition-colors"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Tạo đơn nhập
                      </Link>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <TablePagination
          currentPage={reorderPage.currentPage}
          totalPages={reorderPage.totalPages}
          onPageChange={reorderPage.setCurrentPage}
        />
      </div>
    </div>
  );
}
