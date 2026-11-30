"use client";

import React from "react";
import {
  AlertTriangle,
  ClipboardCheck,
  Package,
  ShoppingCart,
  Truck,
} from "lucide-react";
import type { ShopTabId } from "@/components/manager/shop/shopTypesAndData";

export interface ShopKpiStats {
  activeProductsCount: number;
  hiddenProductsCount: number;
  reorderNeededCount: number;
  lowStockCount: number;
  pendingOrdersCount: number;
  packingOrdersCount: number;
  shippingOrdersCount: number;
  pendingReturnsCount: number;
  pendingMedRequestsCount: number;
  openPoCount: number;
  sentPendingPoCount: number;
  deliveringOrDockPoCount: number;
}

interface ShopKpiStripProps {
  stats: ShopKpiStats;
  activeTab: ShopTabId;
  onSelectTab: (tab: ShopTabId, presetFilter?: string) => void;
}

export function ShopKpiStrip({
  stats,
  activeTab,
  onSelectTab,
}: ShopKpiStripProps) {
  const totalOrdersInProgress =
    stats.pendingOrdersCount + stats.packingOrdersCount;
  const totalApprovals =
    stats.pendingReturnsCount + stats.pendingMedRequestsCount;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {/* KPI 1: Kho hàng & Cần nhập */}
      <button
        type="button"
        onClick={() =>
          onSelectTab(
            "products",
            stats.reorderNeededCount > 0 ? "reorder" : "all"
          )
        }
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer group ${
          activeTab === "products"
            ? "border-[#6B1F2E]/40 dark:border-[#FF7F6B]/50 bg-white dark:bg-card shadow-sm"
            : "border-zinc-200/80 dark:border-border bg-white dark:bg-card hover:border-[#6B1F2E]/30 dark:hover:border-[#FF7F6B]/40"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Danh mục &amp; Kho hàng
          </span>
          <span className="w-8 h-8 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {stats.activeProductsCount}
          </span>
          <span className="text-xs font-medium text-zinc-500">
            SP đang bán
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          {stats.reorderNeededCount > 0 ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
              <AlertTriangle className="w-3 h-3" />
              {stats.reorderNeededCount} cần nhập
            </span>
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
              Đủ hàng theo định mức
            </span>
          )}
          {stats.lowStockCount > 0 && (
            <span className="px-2 py-0.5 rounded-full font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400">
              {stats.lowStockCount} sắp hết (&lt; 5)
            </span>
          )}
          {stats.hiddenProductsCount > 0 && (
            <span className="text-zinc-400">
              · {stats.hiddenProductsCount} ẩn
            </span>
          )}
        </div>
      </button>

      {/* KPI 2: Đơn hàng Shop đang xử lý */}
      <button
        type="button"
        onClick={() => onSelectTab("orders", stats.pendingOrdersCount > 0 ? "pending" : "all")}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer group ${
          activeTab === "orders"
            ? "border-[#6B1F2E]/40 dark:border-[#FF7F6B]/50 bg-white dark:bg-card shadow-sm"
            : "border-zinc-200/80 dark:border-border bg-white dark:bg-card hover:border-[#6B1F2E]/30 dark:hover:border-[#FF7F6B]/40"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Đơn Shop cần xử lý
          </span>
          <span className="w-8 h-8 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {totalOrdersInProgress}
          </span>
          <span className="text-xs font-medium text-zinc-500">
            đơn cần đóng gói
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300">
            {stats.pendingOrdersCount} chờ xác nhận
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-400">
            {stats.packingOrdersCount} đóng gói
          </span>
          {stats.shippingOrdersCount > 0 && (
            <span className="text-zinc-400">
              · {stats.shippingOrdersCount} đang giao
            </span>
          )}
        </div>
      </button>

      {/* KPI 3: Chờ duyệt (Đổi trả + Đề xuất BS) */}
      <button
        type="button"
        onClick={() =>
          onSelectTab(
            stats.pendingReturnsCount > 0 ? "returns" : "medicine-box"
          )
        }
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer group ${
          activeTab === "returns" || activeTab === "medicine-box"
            ? "border-[#6B1F2E]/40 dark:border-[#FF7F6B]/50 bg-white dark:bg-card shadow-sm"
            : "border-zinc-200/80 dark:border-border bg-white dark:bg-card hover:border-[#6B1F2E]/30 dark:hover:border-[#FF7F6B]/40"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Chờ QL duyệt
          </span>
          <span className="w-8 h-8 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span
            className={`text-2xl font-heading font-extrabold ${
              totalApprovals > 0
                ? "text-rose-600 dark:text-[#FF7F6B]"
                : "text-zinc-900 dark:text-foreground"
            }`}
          >
            {totalApprovals}
          </span>
          <span className="text-xs font-medium text-zinc-500">
            yêu cầu chờ xử lý
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
            {stats.pendingReturnsCount} đổi trả
          </span>
          <span className="px-2 py-0.5 rounded-full font-bold bg-violet-500/10 text-violet-700 dark:text-violet-400">
            {stats.pendingMedRequestsCount} đề xuất BS
          </span>
        </div>
      </button>

      {/* KPI 4: Đơn nhập đang mở */}
      <button
        type="button"
        onClick={() =>
          onSelectTab(
            "suppliers",
            stats.sentPendingPoCount > 0 ? "sent" : "all"
          )
        }
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer group ${
          activeTab === "suppliers"
            ? "border-[#6B1F2E]/40 dark:border-[#FF7F6B]/50 bg-white dark:bg-card shadow-sm"
            : "border-zinc-200/80 dark:border-border bg-white dark:bg-card hover:border-[#6B1F2E]/30 dark:hover:border-[#FF7F6B]/40"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Đơn nhập đang mở
          </span>
          <span className="w-8 h-8 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {stats.openPoCount}
          </span>
          <span className="text-xs font-medium text-zinc-500">
            đơn chưa hoàn tất
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          {stats.sentPendingPoCount > 0 && (
            <span className="px-2 py-0.5 rounded-full font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              {stats.sentPendingPoCount} chờ NCC xác nhận
            </span>
          )}
          <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            {stats.deliveringOrDockPoCount} đang/đã giao kho
          </span>
        </div>
      </button>
    </div>
  );
}
