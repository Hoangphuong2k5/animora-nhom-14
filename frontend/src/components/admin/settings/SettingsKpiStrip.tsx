"use client";

import React from "react";
import {
  CreditCard,
  FileSearch,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { POLICY_PARAMETER_SPECS } from "@/policies/systemSettingsPolicy";

export type SettingsTabId = "services" | "policies" | "payment" | "clinic";

export interface SettingsKpiStripProps {
  activeTab: SettingsTabId;
  totalServicesCount: number;
  activeServicesCount: number;
  vetServicesCount: number;
  spaServicesCount: number;
  customizedPolicyCount: number;
  enabledPaymentMethodsCount: number;
  payosEnvironment: "sandbox" | "live";
  payosStatus: "connected" | "degraded" | "unchecked";
  totalAuditCount: number;
  onSelectTab: (tab: SettingsTabId) => void;
  onOpenAuditDrawer: () => void;
}

export function SettingsKpiStrip({
  activeTab,
  totalServicesCount,
  activeServicesCount,
  vetServicesCount,
  spaServicesCount,
  customizedPolicyCount,
  enabledPaymentMethodsCount,
  payosEnvironment,
  payosStatus,
  totalAuditCount,
  onSelectTab,
  onOpenAuditDrawer,
}: SettingsKpiStripProps) {
  const cards = [
    {
      id: "kpi-services",
      label: "DỊCH VỤ ĐANG MỞ",
      value: `${activeServicesCount}/${totalServicesCount}`,
      unit: "dịch vụ",
      pill: `${vetServicesCount} Thú y · ${spaServicesCount} Spa`,
      pillTone:
        "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]",
      icon: Scale,
      iconTone:
        "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]",
      active: activeTab === "services",
      onClick: () => onSelectTab("services"),
    },
    {
      id: "kpi-policies",
      label: "THAM SỐ CHÍNH SÁCH",
      value: String(POLICY_PARAMETER_SPECS.length),
      unit: "quy chuẩn",
      pill:
        customizedPolicyCount > 0
          ? `${customizedPolicyCount} tham số đang tùy chỉnh`
          : "Đang chạy chuẩn mặc định",
      pillTone:
        customizedPolicyCount > 0
          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
          : "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
      icon: ShieldCheck,
      iconTone: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
      active: activeTab === "policies",
      onClick: () => onSelectTab("policies"),
    },
    {
      id: "kpi-payment",
      label: "THANH TOÁN & PAYOS",
      value: `${enabledPaymentMethodsCount}/3`,
      unit: "kênh bật",
      pill:
        payosStatus === "connected"
          ? `PayOS ${payosEnvironment === "live" ? "Live" : "Sandbox"} · Sẵn sàng`
          : "PayOS đang tạm ngắt / cần kiểm tra",
      pillTone:
        payosStatus === "connected"
          ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
          : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      icon: CreditCard,
      iconTone: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
      active: activeTab === "payment",
      onClick: () => onSelectTab("payment"),
    },
    {
      id: "kpi-audit",
      label: "NHẬT KÝ CẤU HÌNH",
      value: String(totalAuditCount),
      unit: "bản ghi",
      pill: "Bất biến · 4 phân nhóm kiểm toán",
      pillTone: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
      icon: FileSearch,
      iconTone: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
      active: false,
      onClick: onOpenAuditDrawer,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.id}
            type="button"
            onClick={card.onClick}
            className={`text-left p-5 rounded-3xl border bg-white dark:bg-card transition-all cursor-pointer shadow-xs hover:shadow-md ${
              card.active
                ? "border-[#6B1F2E]/50 dark:border-[#FF7F6B]/50 ring-1 ring-[#6B1F2E]/20 dark:ring-[#FF7F6B]/20"
                : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-border/90"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold tracking-wider uppercase text-zinc-500 dark:text-muted-foreground">
                  {card.label}
                </div>
                <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
                    {card.value}
                  </span>
                  <span className="text-xs font-medium text-zinc-500 dark:text-muted-foreground">
                    {card.unit}
                  </span>
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${card.iconTone}`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-3">
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-xl text-[11px] font-bold ${card.pillTone}`}
              >
                {card.pill}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
