"use client";

import React from "react";
import { Building2, Lock, ShieldCheck, Users } from "lucide-react";

export type UserKpiQuickFilter = "all" | "internal" | "external" | "locked";

export interface UserKpiStats {
  total: number;
  active: number;
  internalCount: number;
  vetAndCareCount: number;
  externalCount: number;
  supplierCount: number;
  lockedCount: number;
}

interface UserKpiStripProps {
  stats: UserKpiStats;
  activeQuickFilter: UserKpiQuickFilter;
  onSelectQuickFilter: (filter: UserKpiQuickFilter) => void;
}

/**
 * BR-USR-07:
 * 4 thẻ KPI bấm lọc 1 hàng ngang chuẩn Portal v1.5 (`lg:grid-cols-4`).
 */
export function UserKpiStrip({
  stats,
  activeQuickFilter,
  onSelectQuickFilter,
}: UserKpiStripProps) {
  const cards: Array<{
    id: UserKpiQuickFilter;
    label: string;
    value: number;
    unit: string;
    subtext: string;
    Icon: typeof Users;
    iconBg: string;
    activeRing: string;
    pillClass: string;
  }> = [
    {
      id: "all",
      label: "Tổng tài khoản 7 Role",
      value: stats.total,
      unit: "tài khoản",
      subtext: `${stats.active} hoạt động · 7 vai trò`,
      Icon: Users,
      iconBg:
        "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]",
      activeRing: "border-[#6B1F2E]/50 dark:border-[#FF7F6B]/50 ring-1 ring-[#6B1F2E]/20",
      pillClass:
        "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]",
    },
    {
      id: "internal",
      label: "Đội ngũ Nội bộ",
      value: stats.internalCount,
      unit: "nhân sự",
      subtext: `${stats.vetAndCareCount} BS & NVCS · AD · QL · LT`,
      Icon: ShieldCheck,
      iconBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
      activeRing: "border-indigo-500/50 ring-1 ring-indigo-500/20",
      pillClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    },
    {
      id: "external",
      label: "Khách Web & Đối tác NCC",
      value: stats.externalCount,
      unit: "tài khoản",
      subtext: `${stats.supplierCount} nhà cung cấp đang liên kết`,
      Icon: Building2,
      iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      activeRing: "border-emerald-500/50 ring-1 ring-emerald-500/20",
      pillClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    },
    {
      id: "locked",
      label: "Tài khoản Đang khóa",
      value: stats.lockedCount,
      unit: "đang khóa",
      subtext:
        stats.lockedCount > 0
          ? "Bấm để lọc danh sách đang khóa"
          : "Chưa có tài khoản bị khóa",
      Icon: Lock,
      iconBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
      activeRing: "border-rose-500/50 ring-1 ring-rose-500/20",
      pillClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const isActive = activeQuickFilter === card.id;
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onSelectQuickFilter(card.id)}
            className={`text-left p-4 rounded-2xl border bg-white dark:bg-card shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 ${
              isActive
                ? card.activeRing
                : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-border"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground block">
                  {card.label}
                </span>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
                    {card.value}
                  </span>
                  <span className="text-xs font-semibold text-zinc-400 dark:text-muted-foreground">
                    {card.unit}
                  </span>
                </div>
              </div>
              <span className={`p-2.5 rounded-xl shrink-0 ${card.iconBg}`}>
                <card.Icon className="w-4 h-4" />
              </span>
            </div>

            <div className="pt-2 border-t border-zinc-100 dark:border-border/60">
              <span
                className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold truncate max-w-full ${card.pillClass}`}
              >
                {card.subtext}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
