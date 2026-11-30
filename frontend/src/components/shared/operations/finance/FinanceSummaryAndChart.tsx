"use client";

import React from "react";
import {
  ArrowDownRight,
  BarChart3,
  ShoppingBag,
  Stethoscope,
  Wallet,
} from "lucide-react";
import type {
  FinanceChartBucket,
  FinanceFilterState,
  FinanceKpiSummary,
} from "./financeTypesAndData";

export interface FinanceSummaryAndChartProps {
  kpis: FinanceKpiSummary;
  chartBuckets: FinanceChartBucket[];
  periodLabel: string;
  activeTypeFilter: FinanceFilterState["typeFilter"];
  onSelectTypeFilter: (next: FinanceFilterState["typeFilter"]) => void;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

function formatCompactVnd(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${Math.round(amount)}₫`;
}

/**
 * 4 KPI thực thu bấm lọc 1 hàng ngang (`lg:grid-cols-4`) + Biểu đồ 3 cột
 * so sánh Dịch vụ Online · Dịch vụ Tại quầy LT · Cửa hàng Shop (Animora v1.5).
 */
export function FinanceSummaryAndChart({
  kpis,
  chartBuckets,
  periodLabel,
  activeTypeFilter,
  onSelectTypeFilter,
}: FinanceSummaryAndChartProps) {
  const maxBarValue = Math.max(
    1,
    ...chartBuckets.flatMap((b) => [b.onlineSvc, b.counterSvc, b.shop])
  );

  const isServiceActive = activeTypeFilter === "in_service";
  const isShopActive = activeTypeFilter === "in_shop";
  const isOutActive = activeTypeFilter === "out";
  const isAllActive = activeTypeFilter === "all";

  return (
    <div className="space-y-5">
      {/* 4 thẻ KPI trên 1 hàng ngang chuẩn lg:grid-cols-4 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Doanh thu Dịch vụ (Thực thu) */}
        <button
          type="button"
          onClick={() =>
            onSelectTypeFilter(isServiceActive ? "all" : "in_service")
          }
          className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
            isServiceActive
              ? "border-[#6B1F2E]/50 dark:border-[#FF7F6B]/60 ring-1 ring-[#6B1F2E]/20"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Doanh thu Dịch vụ
            </span>
            <div className="w-8 h-8 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-heading font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] truncate">
            {formatVnd(kpis.serviceRevenue)}
          </div>
          <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="px-2 py-0.5 rounded-full font-semibold bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]">
              Online {formatCompactVnd(kpis.serviceOnlineRevenue)}
            </span>
            <span className="px-2 py-0.5 rounded-full font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300">
              Quầy {formatCompactVnd(kpis.serviceCounterRevenue)}
            </span>
            {kpis.servicePendingCounterCount > 0 && (
              <span
                className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300"
                title={`Chưa cộng KPI thực thu: ${formatVnd(
                  kpis.servicePendingCounterAmount
                )}`}
              >
                {kpis.servicePendingCounterCount} chờ thu quầy
              </span>
            )}
          </div>
        </button>

        {/* KPI 2: Doanh thu Cửa hàng (Thực thu) */}
        <button
          type="button"
          onClick={() => onSelectTypeFilter(isShopActive ? "all" : "in_shop")}
          className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
            isShopActive
              ? "border-amber-500/50 ring-1 ring-amber-500/25"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Doanh thu Cửa hàng
            </span>
            <div className="w-8 h-8 rounded-2xl bg-[#FF7F6B]/15 text-[#E85D4A] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-heading font-extrabold text-zinc-900 dark:text-foreground truncate">
            {formatVnd(kpis.shopRevenue)}
          </div>
          <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
              {kpis.shopCompletedCount} đơn đã thu
            </span>
            <span
              className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300"
              title={`Giá trị đang chờ thu COD: ${formatVnd(
                kpis.shopPendingCodAmount
              )}`}
            >
              {kpis.shopPendingCodCount} chờ COD
            </span>
          </div>
        </button>

        {/* KPI 3: Chi nhập kho & Hoàn tiền */}
        <button
          type="button"
          onClick={() => onSelectTypeFilter(isOutActive ? "all" : "out")}
          className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
            isOutActive
              ? "border-rose-500/50 ring-1 ring-rose-500/25"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Chi nhập kho &amp; Hoàn tiền
            </span>
            <div className="w-8 h-8 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-heading font-extrabold text-rose-600 dark:text-rose-400 truncate">
            -{formatVnd(kpis.totalOutflow)}
          </div>
          <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="px-2 py-0.5 rounded-full font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-400">
              Nhập kho {formatCompactVnd(kpis.stockImportExpense)}
            </span>
            <span className="px-2 py-0.5 rounded-full font-semibold bg-violet-500/12 text-violet-700 dark:text-violet-300">
              Hoàn {formatCompactVnd(kpis.refundTotal)}
            </span>
          </div>
        </button>

        {/* KPI 4: Dòng tiền ròng ước tính */}
        <button
          type="button"
          onClick={() => onSelectTypeFilter("all")}
          className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
            isAllActive
              ? "border-emerald-500/45 ring-1 ring-emerald-500/20"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Dòng tiền ròng ước tính
            </span>
            <div className="w-8 h-8 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`mt-2 text-xl font-heading font-extrabold truncate ${
              kpis.netCashflow >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {kpis.netCashflow >= 0 ? "" : "-"}
            {formatVnd(Math.abs(kpis.netCashflow))}
          </div>
          <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="px-2 py-0.5 rounded-full font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
              DV {kpis.serviceSharePct}% · Shop {kpis.shopSharePct}%
            </span>
            <span className="text-[10px] text-zinc-500 dark:text-muted-foreground">
              Chưa gồm lương &amp; vận hành ngoài
            </span>
          </div>
        </button>
      </div>

      {/* Biểu đồ 3 cột: Dịch vụ Online · Dịch vụ Tại quầy LT · Cửa hàng Shop */}
      <div className="p-5 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#FF7F6B]" />
                So Sánh Doanh Thu Thực Thu Theo Kênh
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]">
                {periodLabel}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Chỉ tính giao dịch đã thực thu (không cộng đơn COD chưa giao &amp;
              lịch hoàn thành chưa thu quầy)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#6B1F2E] dark:bg-[#C84B61]" />
              Dịch vụ Online
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
              Dịch vụ Tại quầy LT
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF7F6B]" />
              Cửa hàng Shop
            </span>
          </div>
        </div>

        <div
          className={`grid gap-3 pt-2 text-center text-xs ${
            chartBuckets.length <= 4
              ? "grid-cols-2 sm:grid-cols-4 max-w-4xl mx-auto"
              : chartBuckets.length === 6
              ? "grid-cols-3 sm:grid-cols-6"
              : "grid-cols-3 sm:grid-cols-7"
          }`}
        >
          {chartBuckets.map((bar) => (
            <div key={bar.label} className="flex flex-col items-center gap-2">
              <div className="w-full max-w-[92px] h-36 flex items-end justify-center gap-1 bg-zinc-50 dark:bg-muted/50 p-2 rounded-2xl border border-zinc-100 dark:border-border/60">
                <div
                  className="w-1/3 bg-[#6B1F2E] dark:bg-[#C84B61] rounded-t-lg rounded-b-sm transition-all duration-300"
                  style={{
                    height:
                      bar.onlineSvc > 0
                        ? `${Math.max(8, (bar.onlineSvc / maxBarValue) * 100)}%`
                        : "3px",
                  }}
                  title={`Dịch vụ Online: ${formatVnd(bar.onlineSvc)}`}
                />
                <div
                  className="w-1/3 bg-sky-500 rounded-t-lg rounded-b-sm transition-all duration-300"
                  style={{
                    height:
                      bar.counterSvc > 0
                        ? `${Math.max(
                            8,
                            (bar.counterSvc / maxBarValue) * 100
                          )}%`
                        : "3px",
                  }}
                  title={`Dịch vụ Tại quầy LT: ${formatVnd(bar.counterSvc)}`}
                />
                <div
                  className="w-1/3 bg-[#FF7F6B] rounded-t-lg rounded-b-sm transition-all duration-300"
                  style={{
                    height:
                      bar.shop > 0
                        ? `${Math.max(8, (bar.shop / maxBarValue) * 100)}%`
                        : "3px",
                  }}
                  title={`Cửa hàng Shop: ${formatVnd(bar.shop)}`}
                />
              </div>
              <span className="font-bold text-zinc-700 dark:text-foreground/85">
                {bar.label}
              </span>
              <span className="text-[10px] text-zinc-500 dark:text-muted-foreground font-mono">
                {bar.total > 0 ? formatCompactVnd(bar.total) : "0₫"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
