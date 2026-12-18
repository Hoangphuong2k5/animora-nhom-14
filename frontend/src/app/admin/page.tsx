"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Eye,
  FileSearch,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import { ROUTES } from "@/constants/config.constant";
import { useLiveDashboardSnapshot } from "@/hooks/portal/useLiveDashboardSnapshot";
import type { DashboardPeriodKey } from "@/policies/dashboardPolicy";
import {
  AdminGovernanceSection,
  AdminSystemAuditDrawer,
  PortalKpiStatCard,
  PortalLiveRevenueCharts,
  PortalWelcomeHero,
  type PortalKpiCardConfig,
} from "@/components/shared/portal/dashboard";

const PERIOD_TABS: ReadonlyArray<{ id: DashboardPeriodKey; label: string }> = [
  { id: "7d", label: "7 ngày" },
  { id: "30d", label: "30 ngày" },
  { id: "month", label: "Tháng này" },
];

export default function AdminDashboardPage() {
  const [period, setPeriod] = useState<DashboardPeriodKey>("30d");
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);
  const { snapshot, error, reload } = useLiveDashboardSnapshot(period, { portal: "admin" });

  const summary = snapshot?.adminSummary;

  const kpiCards: PortalKpiCardConfig[] = [
    {
      href: ROUTES.ADMIN_USERS,
      title: "Tài khoản 7 phân quyền",
      value: summary?.totalAccounts ?? 0,
      unit: "tài khoản",
      badgeText: `${summary?.activeAccounts ?? 0} hoạt động · ${
        summary?.lockedAccounts ?? 0
      } đang khóa`,
      Icon: Users,
      accentBar: "from-indigo-600 to-sky-400",
      iconBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
      badgeStyle:
        "bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20",
      dotColor: "bg-indigo-500",
      hoverBorder: "hover:border-indigo-300 dark:hover:border-indigo-500/30",
    },
    {
      href: ROUTES.ADMIN_FINANCE,
      title: `Thực thu toàn hệ thống (${snapshot?.periodLabel ?? "30 ngày"})`,
      value: `${(summary?.totalRevenueInPeriod ?? 0).toLocaleString("vi-VN")}₫`,
      badgeText: `Ròng: ${(summary?.netCashflowInPeriod ?? 0) >= 0 ? "+" : ""}${(
        summary?.netCashflowInPeriod ?? 0
      ).toLocaleString("vi-VN")}₫`,
      Icon: TrendingUp,
      accentBar: "from-emerald-500 to-teal-400",
      iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      badgeStyle:
        "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
      dotColor: "bg-emerald-500",
      hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/30",
    },
    {
      href: ROUTES.ADMIN_CUSTOMERS,
      title: "Lịch hẹn & Vi phạm 90N",
      value: summary?.bookingsInPeriodCount ?? 0,
      unit: "lịch",
      badgeText: `${summary?.lockedPostpaidCustomerCount ?? 0} khóa Trả sau · ${
        summary?.lateCancel30PctCount ?? 0
      } hủy 30%`,
      Icon: CalendarCheck,
      accentBar: "from-[#6B1F2E] to-[#FF7F6B]",
      iconBg:
        "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#6B1F2E]/25 dark:text-[#FF7F6B]",
      badgeStyle:
        "bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
      dotColor: "bg-amber-500",
      hoverBorder: "hover:border-[#6B1F2E]/30 dark:hover:border-[#FF7F6B]/30",
    },
    {
      onClick: () => setIsAuditDrawerOpen(true),
      title: "Audit Log & Sự vụ",
      value: summary?.totalAuditLogsCount ?? 0,
      unit: "bản ghi",
      badgeText: `${summary?.openSystemIssuesCount ?? 0} sự vụ theo dõi · Mở Drawer CSV`,
      Icon: FileSearch,
      accentBar: "from-rose-600 to-amber-500",
      iconBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
      badgeStyle:
        "bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20",
      dotColor: "bg-rose-500",
      hoverBorder: "hover:border-rose-300 dark:hover:border-rose-500/30",
    },
  ];

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2 font-medium">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void reload()}
            className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700 transition-colors shrink-0 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}
      <PortalWelcomeHero
        badgeText="Admin · Giám Sát Hệ Sinh Thái & Phân Quyền"
        title="Xin chào, Animora Administrator!"
        subtitle="Bảng điều khiển quản trị trung tâm: Quản trị tài khoản 7 vai trò (KH, BS, NVCS, LT, QL, AD, SUP), tra cứu dữ liệu vận hành ở chế độ chỉ xem và kiểm toán Audit Log toàn hệ thống."
        actions={
          <>
            <Link
              href={ROUTES.ADMIN_USERS}
              className="px-4 py-2.5 rounded-xl bg-white text-[#6B1F2E] font-bold text-xs hover:bg-[#FFF4E8] transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#FF7F6B]" />
              <span>Quản lý Người dùng</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsAuditDrawerOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition-all border border-white/20 flex items-center gap-2 cursor-pointer backdrop-blur-sm"
            >
              <FileSearch className="w-4 h-4 text-[#A7F3D0]" />
              <span>Audit Log &amp; CSV</span>
            </button>
            <Link
              href={ROUTES.ADMIN_SETTINGS}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition-all border border-white/20 flex items-center gap-2 cursor-pointer backdrop-blur-sm"
            >
              <ShieldAlert className="w-4 h-4 text-[#FFD166]" />
              <span>Cài đặt Hệ thống</span>
            </Link>
          </>
        }
      />

      {/* Bộ lọc kỳ + Role Badge Admin Chỉ Xem */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
            <Eye className="w-3.5 h-3.5" />
            <span>Admin · Chỉ xem dữ liệu vận hành</span>
          </span>
          <span className="text-xs text-zinc-500 dark:text-muted-foreground">
            Độc quyền quản trị Tài khoản, Phân quyền &amp; Kiểm toán Audit Log
          </span>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                period === tab.id
                  ? "bg-[#6B1F2E] text-white dark:bg-primary dark:text-primary-foreground shadow-xs"
                  : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 KPI Quản trị 1 hàng ngang (lg:grid-cols-4) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((kpi) => (
          <PortalKpiStatCard key={kpi.title} {...kpi} />
        ))}
      </div>

      {/* Biểu đồ Thực thu 3 nguồn + Donut Cơ cấu v1.5 (khớp 100% SSOT) */}
      {snapshot && (
        <PortalLiveRevenueCharts
          periodLabel={snapshot.periodLabel}
          financeHref={ROUTES.ADMIN_FINANCE}
          financeKpis={snapshot.financeKpis}
          chartBuckets={snapshot.chartBuckets}
          donutBreakdown={snapshot.donutBreakdown}
        />
      )}

      {/* Phân bổ 7 Role + 4 Sự vụ live chỉ xem + Hiệu suất & Audit Log mới nhất */}
      {snapshot && (
        <AdminGovernanceSection
          roleAccountSummary={snapshot.roleAccountSummary}
          adminSystemAlerts={snapshot.adminSystemAlerts}
          topServices={snapshot.topServices}
          staffRoster={snapshot.staffTodayRoster}
          recentAuditLogs={snapshot.unifiedAuditLogs}
          totalAuditLogsCount={snapshot.unifiedAuditLogs.length}
          onOpenAuditDrawer={() => setIsAuditDrawerOpen(true)}
        />
      )}

      {/* Drawer Nhật ký Audit Log Toàn Hệ Thống + Xuất CSV UTF-8 BOM */}
      <AdminSystemAuditDrawer
        open={isAuditDrawerOpen}
        onOpenChange={setIsAuditDrawerOpen}
        logs={snapshot?.unifiedAuditLogs ?? []}
      />
    </div>
  );
}
