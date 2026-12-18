"use client";

import React from "react";
import {
  AlertTriangle,
  Dog,
  Lock,
  Users,
  Wallet,
} from "lucide-react";
import type {
  CustomerDirectoryKpis,
  CustomerWorkspaceMode,
} from "@/policies/customerPolicy";

interface CustomerKpiStripProps {
  mode: CustomerWorkspaceMode;
  kpis: CustomerDirectoryKpis;
  activeViolationFilter: "all" | "normal" | "warning" | "locked_postpaid";
  activeStatusFilter: "all" | "active" | "locked" | "has_hidden_pets";
  activeAccountTypeFilter: "all" | "web" | "walk_in";
  onClickTotal: () => void;
  onClickPostpaidLocked: () => void;
  onClickHiddenPets: () => void;
  onClickLockedAccounts: () => void;
}

/** 4 interactive KPI summary cards for /manager/customers and /admin/customers. */
export function CustomerKpiStrip({
  mode,
  kpis,
  activeViolationFilter,
  activeStatusFilter,
  activeAccountTypeFilter,
  onClickTotal,
  onClickPostpaidLocked,
  onClickHiddenPets,
  onClickLockedAccounts,
}: CustomerKpiStripProps) {
  const isAllActive =
    activeViolationFilter === "all" &&
    activeStatusFilter === "all" &&
    activeAccountTypeFilter === "all";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {/* KPI 1: Tổng khách hàng */}
      <button
        type="button"
        onClick={onClickTotal}
        className={`text-left p-4 rounded-3xl border bg-white dark:bg-card shadow-sm transition-all cursor-pointer ${
          isAllActive
            ? "border-[#6B1F2E]/40 dark:border-[#FF7F6B]/50 ring-1 ring-[#6B1F2E]/15 dark:ring-[#FF7F6B]/20"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Tổng khách hàng
          </span>
          <div className="w-8 h-8 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
          {kpis.totalCustomers}
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-[11px] text-zinc-500 dark:text-muted-foreground">
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold">
            {kpis.webAccountCount} TK Web
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">
            {kpis.walkInCount} Vãng lai
          </span>
        </div>
      </button>

      {/* KPI 2: Đang khóa Trả sau (90 ngày) */}
      <button
        type="button"
        onClick={onClickPostpaidLocked}
        className={`text-left p-4 rounded-3xl border bg-white dark:bg-card shadow-sm transition-all cursor-pointer ${
          activeViolationFilter === "locked_postpaid"
            ? "border-rose-500/60 ring-2 ring-rose-500/20"
            : "border-zinc-200/80 dark:border-border hover:border-rose-300 dark:hover:border-rose-900/60"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Khóa Trả sau (90 ngày)
          </span>
          <div className="w-8 h-8 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-rose-600 dark:text-rose-400">
            {kpis.postpaidLockedCount}
          </span>
          <span className="text-xs font-medium text-zinc-400">khách</span>
        </div>
        <div className="mt-1.5 text-[11px] text-zinc-500 dark:text-muted-foreground flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">
            {kpis.warningViolationCount} cảnh báo 1/2
          </span>
          <span className="truncate">Bấm để lọc danh sách</span>
        </div>
      </button>

      {/* KPI 3: Thú cưng đang theo dõi & Đã ẩn */}
      <button
        type="button"
        onClick={onClickHiddenPets}
        className={`text-left p-4 rounded-3xl border bg-white dark:bg-card shadow-sm transition-all cursor-pointer ${
          activeStatusFilter === "has_hidden_pets"
            ? "border-amber-500/60 ring-2 ring-amber-500/20"
            : "border-zinc-200/80 dark:border-border hover:border-amber-300 dark:hover:border-amber-900/60"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Thú cưng (4 loài chuẩn)
          </span>
          <div className="w-8 h-8 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Dog className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {kpis.totalActivePets}
          </span>
          <span className="text-xs font-medium text-zinc-400">đang hiện</span>
        </div>
        <div className="mt-1.5 text-[11px] text-zinc-500 dark:text-muted-foreground flex items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-full font-semibold ${
              kpis.totalHiddenPets > 0
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-zinc-100 dark:bg-muted text-zinc-500"
            }`}
          >
            {kpis.totalHiddenPets} đã ẩn ({kpis.customersWithHiddenPetsCount} khách)
          </span>
        </div>
      </button>

      {/* KPI 4: Mode-aware (Chi tiêu hệ thống cho Manager / Tài khoản Web bị khóa cho Admin) */}
      {mode === "admin" ? (
        <button
          type="button"
          onClick={onClickLockedAccounts}
          className={`text-left p-4 rounded-3xl border bg-white dark:bg-card shadow-sm transition-all cursor-pointer ${
            activeStatusFilter === "locked"
              ? "border-rose-500/60 ring-2 ring-rose-500/20"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              TK Web bị khóa
            </span>
            <div className="w-8 h-8 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
              {kpis.lockedAccountCount}
            </span>
            <span className="text-xs font-medium text-zinc-400">tài khoản</span>
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500 dark:text-muted-foreground">
            Độc quyền Khóa / Mở khóa (AD)
          </div>
        </button>
      ) : (
        <div className="text-left p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Tổng chi tiêu
            </span>
            <div className="w-8 h-8 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-heading font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] truncate">
            {kpis.totalSystemSpend.toLocaleString("vi-VN")}₫
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500 dark:text-muted-foreground truncate">
            DV: {kpis.totalServiceSpend.toLocaleString("vi-VN")}₫ · Shop:{" "}
            {kpis.totalShopSpend.toLocaleString("vi-VN")}₫
          </div>
        </div>
      )}
    </div>
  );
}
