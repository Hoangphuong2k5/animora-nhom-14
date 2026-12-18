"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, PieChart, TrendingUp } from "lucide-react";
import type {
  FinanceChartBucket,
  FinanceKpiSummary,
} from "@/policies/financePolicy";
import type { DashboardDonutSlice } from "@/policies/dashboardPolicy";

interface PortalLiveRevenueChartsProps {
  periodLabel: string;
  financeHref: string;
  financeKpis: FinanceKpiSummary;
  chartBuckets: FinanceChartBucket[];
  donutBreakdown: DashboardDonutSlice[];
}

function formatCompactVnd(amount: number): string {
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)}Tr`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${amount.toLocaleString("vi-VN")}đ`;
}

/**
 * BR-DSH-06 / EC-DSH-03:
 * Biểu đồ 100% dữ liệu sống từ SSOT financePolicy (T2–T7, bỏ Chủ Nhật & bỏ Lưu trú).
 */
export function PortalLiveRevenueCharts({
  periodLabel,
  financeHref,
  financeKpis,
  chartBuckets,
  donutBreakdown,
}: PortalLiveRevenueChartsProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safeBuckets = chartBuckets.length > 0 ? chartBuckets : [];
  const maxTotal = Math.max(1, ...safeBuckets.map((b) => b.total));
  const totalDonutRev = donutBreakdown.reduce((s, d) => s + d.revenue, 0);
  const totalDonutCount = donutBreakdown.reduce((s, d) => s + d.count, 0);

  const radius = 64;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * radius;

  const donutSegments = donutBreakdown.reduce<
    Array<DashboardDonutSlice & { dashArray: string; dashOffset: number }>
  >((acc, slice) => {
    const prevOffset =
      acc.length > 0
        ? Math.abs(acc[acc.length - 1].dashOffset) +
          (acc[acc.length - 1].percent / 100) * circumference
        : 0;
    const segLen =
      totalDonutRev > 0 ? (slice.percent / 100) * circumference : 0;
    acc.push({
      ...slice,
      dashArray: `${segLen} ${circumference}`,
      dashOffset: -prevOffset,
    });
    return acc;
  }, []);

  const hoveredBucket =
    hoveredIdx !== null && safeBuckets[hoveredIdx]
      ? safeBuckets[hoveredIdx]
      : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 1. Xu hướng Thực thu 3 nguồn (T2–T7, khớp SSOT /finance) */}
      <div className="lg:col-span-2 p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#FF7F6B]" />
              <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
                Xu Hướng Thực Thu 3 Nguồn ({periodLabel})
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Đồng bộ trực tiếp với Báo cáo Tài chính (T2–T7 · chỉ tính đơn đã thu tiền)
            </p>
          </div>
          <Link
            href={financeHref}
            className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
          >
            <span>Báo cáo Tài chính</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Summary Metric Ribbon */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-[#6B1F2E]/5 dark:bg-primary/10 border border-[#6B1F2E]/10 dark:border-primary/20">
          <div>
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-muted-foreground uppercase tracking-wider block">
              Tổng thực thu kỳ
            </span>
            <span className="text-lg font-heading font-extrabold text-[#6B1F2E] dark:text-primary">
              {financeKpis.totalInflow.toLocaleString("vi-VN")}₫
            </span>
          </div>
          <div className="sm:border-l sm:border-zinc-200 dark:sm:border-border sm:pl-3">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-muted-foreground uppercase tracking-wider block">
              Dòng tiền ròng ước tính
            </span>
            <span
              className={`text-lg font-heading font-extrabold ${
                financeKpis.netCashflow >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {financeKpis.netCashflow >= 0 ? "+" : ""}
              {financeKpis.netCashflow.toLocaleString("vi-VN")}₫
            </span>
          </div>
          <div className="sm:border-l sm:border-zinc-200 dark:sm:border-border sm:pl-3">
            <span className="text-[11px] font-semibold text-zinc-500 dark:text-muted-foreground uppercase tracking-wider block">
              Tỷ trọng Dịch vụ / Shop
            </span>
            <span className="text-sm font-bold text-zinc-800 dark:text-foreground inline-flex items-center gap-1 mt-1">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                {financeKpis.serviceSharePct}% DV · {financeKpis.shopSharePct}% Shop
              </span>
            </span>
          </div>
        </div>

        {/* Stacked 3-Channel Column Chart */}
        <div className="relative pt-8">
          {hoveredBucket && (
            <div className="absolute top-0 right-0 z-10 px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-popover text-white dark:text-popover-foreground border border-transparent dark:border-border text-[11px] shadow-lg pointer-events-none flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="font-bold">{hoveredBucket.label}:</span>
              <span className="text-[#FF7F6B] font-extrabold">
                {hoveredBucket.total.toLocaleString("vi-VN")}₫
              </span>
              <span className="text-zinc-300 dark:text-muted-foreground">
                Online {formatCompactVnd(hoveredBucket.onlineSvc)} · Quầy{" "}
                {formatCompactVnd(hoveredBucket.counterSvc)} · Shop{" "}
                {formatCompactVnd(hoveredBucket.shop)}
              </span>
            </div>
          )}

          {safeBuckets.length === 0 || financeKpis.totalInflow === 0 ? (
            <div className="h-44 rounded-2xl border border-dashed border-zinc-200 dark:border-border flex items-center justify-center text-xs text-zinc-500 dark:text-muted-foreground">
              Chưa có giao dịch thực thu phát sinh trong kỳ lọc này (0₫).
            </div>
          ) : (
            <div className="h-48 flex items-end justify-between gap-2 sm:gap-3 px-1">
              {safeBuckets.map((b, idx) => {
                const totalHeightPct = Math.max(
                  4,
                  Math.round((b.total / maxTotal) * 100)
                );
                const onlinePct =
                  b.total > 0 ? (b.onlineSvc / b.total) * 100 : 0;
                const counterPct =
                  b.total > 0 ? (b.counterSvc / b.total) * 100 : 0;
                const shopPct = b.total > 0 ? (b.shop / b.total) * 100 : 0;

                return (
                  <div
                    key={`${b.label}-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="flex-1 flex flex-col items-center gap-2 h-full justify-end group cursor-pointer min-w-0"
                  >
                    <span className="text-[10px] font-mono font-semibold text-zinc-400 dark:text-muted-foreground group-hover:text-foreground transition-colors truncate max-w-full">
                      {b.total > 0 ? formatCompactVnd(b.total) : "0"}
                    </span>
                    <div className="w-full max-w-11 h-34 bg-zinc-100 dark:bg-muted/40 rounded-xl p-1 flex flex-col justify-end overflow-hidden">
                      <div
                        style={{ height: `${totalHeightPct}%` }}
                        className="w-full rounded-lg overflow-hidden flex flex-col justify-end transition-all duration-300 group-hover:brightness-110"
                      >
                        {shopPct > 0 && (
                          <div
                            style={{ height: `${shopPct}%` }}
                            className="w-full bg-emerald-500"
                          />
                        )}
                        {counterPct > 0 && (
                          <div
                            style={{ height: `${counterPct}%` }}
                            className="w-full bg-[#FF7F6B]"
                          />
                        )}
                        {onlinePct > 0 && (
                          <div
                            style={{ height: `${onlinePct}%` }}
                            className="w-full bg-[#6B1F2E] dark:bg-[#9E354A]"
                          />
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-zinc-500 dark:text-muted-foreground group-hover:text-zinc-900 dark:group-hover:text-foreground truncate max-w-full">
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 pt-3 mt-3 border-t border-zinc-100 dark:border-border text-[11px] text-zinc-600 dark:text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#6B1F2E] dark:bg-[#9E354A]" />
              Dịch vụ Online
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#FF7F6B]" />
              Dịch vụ Tại quầy LT
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              Cửa hàng Shop
            </span>
          </div>
        </div>
      </div>

      {/* 2. Donut Cơ cấu Doanh thu chuẩn v1.5 (Bỏ hoàn toàn Lưu trú / Khách sạn) */}
      <div className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <PieChart className="w-4 h-4 text-[#FF7F6B]" />
            <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
              Cơ Cấu Doanh Thu
            </h2>
          </div>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
            3 mảng cốt lõi trong phạm vi (Thú y · Spa · Shop)
          </p>
        </div>

        <div className="flex flex-col items-center justify-center my-auto py-2">
          <div className="relative w-44 h-44 flex items-center justify-center">
            <svg
              className="w-full h-full -rotate-90 transform"
              viewBox="0 0 180 180"
            >
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="transparent"
                stroke="currentColor"
                strokeWidth={strokeWidth}
                className="text-zinc-100 dark:text-muted/50"
              />
              {totalDonutRev > 0 &&
                donutSegments.map((s) => (
                  <circle
                    key={s.id}
                    cx="90"
                    cy="90"
                    r={radius}
                    fill="transparent"
                    stroke={s.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={s.dashArray}
                    strokeDashoffset={s.dashOffset}
                    className="transition-all duration-500 hover:opacity-85"
                  />
                ))}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
              <span className="text-[10px] font-bold text-zinc-400 dark:text-muted-foreground uppercase tracking-widest">
                Thực thu
              </span>
              <span className="text-xl font-extrabold font-heading text-[#6B1F2E] dark:text-primary">
                {totalDonutRev > 0 ? formatCompactVnd(totalDonutRev) : "0₫"}
              </span>
              <span className="text-[10px] text-zinc-500 dark:text-muted-foreground font-semibold">
                {totalDonutCount} lượt ghi nhận
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-border">
          {donutBreakdown.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between text-xs gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-medium text-zinc-700 dark:text-foreground truncate">
                  {item.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-zinc-400 dark:text-muted-foreground text-[11px] font-mono">
                  {formatCompactVnd(item.revenue)}
                </span>
                <span className="font-bold text-zinc-900 dark:text-foreground w-9 text-right">
                  {item.percent}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
