"use client";

import React from "react";
import { ShieldAlert, Sparkles, Ticket, Wallet } from "lucide-react";

export interface VoucherKpiMetrics {
  totalCount: number;
  activeCount: number;
  pausedCount: number;
  upcomingCount: number;
  exhaustedCount: number;
  totalUsedCount: number;
  totalMaxUsage: number;
  redemptionRatePct: number;
  realizedDiscountBudget: number;
  usedRecordsCount: number;
  revertedRecordsCount: number;
  pa2TotalCount: number;
  pa2UnusedCount: number;
  pa2UsedCount: number;
}

interface VoucherKpiStripProps {
  metrics: VoucherKpiMetrics;
  activeTab: "vouchers" | "usage";
  statusFilter: string;
  sourceFilter: "all" | "promo" | "pa2";
  onClickTotalActive: () => void;
  onClickUsageRate: () => void;
  onClickBudgetUsageTab: () => void;
  onClickPa2Comp: () => void;
}

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

/**
 * 4 thẻ KPI bấm lọc trên 1 hàng ngang (`lg:grid-cols-4`) chuẩn Manager Portal v1.5.
 */
export function VoucherKpiStrip({
  metrics,
  activeTab,
  statusFilter,
  sourceFilter,
  onClickTotalActive,
  onClickUsageRate,
  onClickBudgetUsageTab,
  onClickPa2Comp,
}: VoucherKpiStripProps) {
  const isTotalActive =
    activeTab === "vouchers" && statusFilter === "all" && sourceFilter === "all";
  const isExhaustedActive =
    activeTab === "vouchers" && statusFilter === "exhausted";
  const isUsageTabActive = activeTab === "usage";
  const isPa2Active = activeTab === "vouchers" && sourceFilter === "pa2";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {/* KPI 1: Tổng mã & Đang chạy */}
      <button
        type="button"
        onClick={onClickTotalActive}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isTotalActive
            ? "border-[#6B1F2E]/50 dark:border-[#FF7F6B]/60 ring-1 ring-[#6B1F2E]/15"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Tổng mã Voucher
          </span>
          <div className="w-8 h-8 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
            <Ticket className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {metrics.totalCount}
          </span>
          <span className="text-xs text-zinc-500">mã khuyến mãi</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
            {metrics.activeCount} đang chạy
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300">
            {metrics.pausedCount} tạm dừng
          </span>
          {metrics.upcomingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300">
              {metrics.upcomingCount} sắp tới
            </span>
          )}
        </div>
      </button>

      {/* KPI 2: Lượt sử dụng & Tỷ lệ quy đổi */}
      <button
        type="button"
        onClick={onClickUsageRate}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isExhaustedActive
            ? "border-rose-500/50 ring-1 ring-rose-500/20"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Lượt đã sử dụng
          </span>
          <div className="w-8 h-8 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {metrics.totalUsedCount}
          </span>
          <span className="text-xs text-zinc-500">
            / {metrics.totalMaxUsage} lượt
          </span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300">
            Quy đổi {metrics.redemptionRatePct}%
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-400">
            {metrics.exhaustedCount} đã hết lượt
          </span>
        </div>
      </button>

      {/* KPI 3: Ngân sách đã giảm thực tế */}
      <button
        type="button"
        onClick={onClickBudgetUsageTab}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isUsageTabActive
            ? "border-emerald-500/50 ring-1 ring-emerald-500/20"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Ngân sách đã giảm
          </span>
          <div className="w-8 h-8 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 text-xl font-heading font-extrabold text-emerald-600 dark:text-emerald-400 truncate">
          {fmtVnd(metrics.realizedDiscountBudget)}
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
            {metrics.usedRecordsCount} lượt thực
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
            {metrics.revertedRecordsCount} hoàn lượt
          </span>
        </div>
      </button>

      {/* KPI 4: Voucher Đền bù Nghỉ đột xuất (PA2 15%) */}
      <button
        type="button"
        onClick={onClickPa2Comp}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isPa2Active
            ? "border-amber-500/55 ring-1 ring-amber-500/25"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Đền bù PA2 (15%)
          </span>
          <div className="w-8 h-8 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {metrics.pa2TotalCount}
          </span>
          <span className="text-xs text-zinc-500">mã cấp đích danh</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300">
            {metrics.pa2UnusedCount} chờ dùng
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
            {metrics.pa2UsedCount} đã dùng
          </span>
        </div>
      </button>
    </div>
  );
}
