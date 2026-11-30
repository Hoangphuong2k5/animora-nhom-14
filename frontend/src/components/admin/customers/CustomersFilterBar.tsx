"use client";

import React from "react";
import {
  Filter,
  History,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CustomersFilterBarProps {
  totalMatched: number;
  totalCustomers: number;
  auditLogCount: number;
  searchQuery: string;
  onChangeSearch: (val: string) => void;
  accountTypeFilter: "all" | "web" | "walk_in";
  onChangeAccountType: (val: "all" | "web" | "walk_in") => void;
  violationFilter: "all" | "normal" | "warning" | "locked_postpaid";
  onChangeViolation: (
    val: "all" | "normal" | "warning" | "locked_postpaid"
  ) => void;
  statusFilter: "all" | "active" | "locked" | "has_hidden_pets";
  onChangeStatus: (
    val: "all" | "active" | "locked" | "has_hidden_pets"
  ) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onOpenAuditDrawer: () => void;
}

const VIOLATION_OPTIONS: Array<{
  value: "all" | "normal" | "warning" | "locked_postpaid";
  label: string;
  dotClass: string;
}> = [
  { value: "all", label: "Mọi mức Trả sau", dotClass: "bg-zinc-400" },
  { value: "normal", label: "Bình thường (0/2)", dotClass: "bg-emerald-500" },
  {
    value: "warning",
    label: "Cảnh báo vi phạm (1/2)",
    dotClass: "bg-amber-500",
  },
  {
    value: "locked_postpaid",
    label: "Đang khóa Trả sau (2/2)",
    dotClass: "bg-rose-500",
  },
];

const STATUS_OPTIONS: Array<{
  value: "all" | "active" | "locked" | "has_hidden_pets";
  label: string;
  dotClass: string;
}> = [
  { value: "all", label: "Tất cả trạng thái", dotClass: "bg-zinc-400" },
  { value: "active", label: "Đang hoạt động", dotClass: "bg-emerald-500" },
  { value: "locked", label: "TK Web bị khóa", dotClass: "bg-rose-500" },
  {
    value: "has_hidden_pets",
    label: "Có thú cưng đã ẩn",
    dotClass: "bg-amber-500",
  },
];

/** Polished multi-dimensional filter bar with segmented account-type pills, crisp dropdowns & Audit Log trigger. */
export function CustomersFilterBar({
  totalMatched,
  totalCustomers,
  auditLogCount,
  searchQuery,
  onChangeSearch,
  accountTypeFilter,
  onChangeAccountType,
  violationFilter,
  onChangeViolation,
  statusFilter,
  onChangeStatus,
  hasActiveFilters,
  onResetFilters,
  onOpenAuditDrawer,
}: CustomersFilterBarProps) {
  const activeViolationOpt =
    VIOLATION_OPTIONS.find((o) => o.value === violationFilter) ??
    VIOLATION_OPTIONS[0];
  const activeStatusOpt =
    STATUS_OPTIONS.find((o) => o.value === statusFilter) ?? STATUS_OPTIONS[0];

  return (
    <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3">
      {/* Row 1: Search + Segmented Account Type Pills + Audit Log Button */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Tìm tên khách, email, SĐT 10 số (+84 / dấu cách), tên thú cưng..."
            className="w-full h-10 pl-10 pr-9 rounded-2xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/70 text-zinc-900 dark:text-foreground placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]/70 focus:border-[#FF7F6B]/60 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch("")}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-zinc-200/80 dark:bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600 text-zinc-600 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Segmented pills: Loại khách */}
        <div className="inline-flex items-center p-1 rounded-2xl bg-[#FBF6F7] dark:bg-muted/80 border border-zinc-200/70 dark:border-border self-start lg:self-auto shrink-0">
          {(
            [
              { id: "all", label: "Tất cả" },
              { id: "web", label: "TK Web" },
              { id: "walk_in", label: "Vãng lai" },
            ] as const
          ).map((pill) => {
            const isActive = accountTypeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onChangeAccountType(pill.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "bg-[#6B1F2E] dark:bg-[#FF7F6B] text-white dark:text-zinc-950 shadow-xs"
                    : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Audit Log Drawer trigger */}
        <button
          type="button"
          onClick={onOpenAuditDrawer}
          className="h-10 px-4 rounded-2xl bg-[#FBF6F7] hover:bg-[#6B1F2E]/10 dark:bg-muted/80 dark:hover:bg-muted border border-[#6B1F2E]/20 dark:border-border text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
        >
          <History className="w-3.5 h-3.5" />
          <span>Nhật ký hồ sơ ({auditLogCount})</span>
        </button>
      </div>

      {/* Row 2: Compact Secondary Filters + Live Counter */}
      <div className="pt-2.5 border-t border-zinc-100 dark:border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 mr-0.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Lọc thêm:</span>
          </span>

          {/* Quyền Trả sau (90N) */}
          <Select
            value={violationFilter}
            onValueChange={(v) => {
              if (v) {
                onChangeViolation(
                  v as "all" | "normal" | "warning" | "locked_postpaid"
                );
              }
            }}
          >
            <SelectTrigger
              className={`h-8.5 w-auto min-w-[185px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                violationFilter !== "all"
                  ? "bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300"
                  : "bg-zinc-50 dark:bg-muted/60 border-zinc-200 dark:border-border text-zinc-700 dark:text-foreground/90"
              }`}
            >
              <SelectValue>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>{activeViolationOpt.label}</span>
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              className="w-auto min-w-[225px] rounded-2xl p-1 border border-zinc-200/80 dark:border-border shadow-xl"
            >
              {VIOLATION_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  className="text-xs py-2 pl-3 pr-9 rounded-xl font-medium"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`}
                  />
                  <span>{opt.label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Trạng thái hồ sơ */}
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              if (v) {
                onChangeStatus(
                  v as "all" | "active" | "locked" | "has_hidden_pets"
                );
              }
            }}
          >
            <SelectTrigger
              className={`h-8.5 w-auto min-w-[175px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter !== "all"
                  ? "bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-300"
                  : "bg-zinc-50 dark:bg-muted/60 border-zinc-200 dark:border-border text-zinc-700 dark:text-foreground/90"
              }`}
            >
              <SelectValue>
                <span className="inline-flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>{activeStatusOpt.label}</span>
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              className="w-auto min-w-[215px] rounded-2xl p-1 border border-zinc-200/80 dark:border-border shadow-xl"
            >
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  className="text-xs py-2 pl-3 pr-9 rounded-xl font-medium"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`}
                  />
                  <span>{opt.label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-8.5 px-3 rounded-xl border border-zinc-200 dark:border-border text-[11px] font-bold text-zinc-600 dark:text-muted-foreground hover:bg-zinc-100 dark:hover:bg-muted inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Xóa bộ lọc</span>
            </button>
          )}
        </div>

        <div className="text-[11px] text-zinc-500 dark:text-muted-foreground shrink-0">
          Hiển thị{" "}
          <strong className="text-zinc-900 dark:text-foreground">
            {totalMatched}
          </strong>{" "}
          / {totalCustomers} hồ sơ
        </div>
      </div>
    </div>
  );
}
