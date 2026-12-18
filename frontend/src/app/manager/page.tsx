"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { ROUTES } from "@/constants/config.constant";
import { useLiveDashboardSnapshot } from "@/hooks/portal/useLiveDashboardSnapshot";
import type { DashboardPeriodKey } from "@/policies/dashboardPolicy";
import {
  ManagerActionCenterSection,
  ManagerPerformanceSection,
  ManagerTodayTimelineSection,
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

export default function ManagerDashboardPage() {
  const [period, setPeriod] = useState<DashboardPeriodKey>("30d");
  const [isLowStockModalOpen, setIsLowStockModalOpen] = useState(false);
  const { snapshot, error, reload } = useLiveDashboardSnapshot(period);

  const summary = snapshot?.managerSummary;

  const kpiCards: PortalKpiCardConfig[] = [
    {
      href: ROUTES.MANAGER_FINANCE,
      title: `Thực thu kỳ (${snapshot?.periodLabel ?? "30 ngày"})`,
      value: `${(summary?.totalRevenueInPeriod ?? 0).toLocaleString("vi-VN")}₫`,
      badgeText: `Dịch vụ ${snapshot?.financeKpis.serviceSharePct ?? 0}% · Shop ${
        snapshot?.financeKpis.shopSharePct ?? 0
      }%`,
      Icon: TrendingUp,
      accentBar: "from-[#6B1F2E] to-[#FF7F6B]",
      iconBg:
        "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#6B1F2E]/25 dark:text-[#FF7F6B]",
      badgeStyle:
        "bg-[#6B1F2E]/5 text-[#6B1F2E] border-[#6B1F2E]/20 dark:bg-[#FF7F6B]/10 dark:text-[#FF7F6B] dark:border-[#FF7F6B]/25",
      dotColor: "bg-[#FF7F6B]",
      hoverBorder: "hover:border-[#6B1F2E]/30 dark:hover:border-[#FF7F6B]/30",
    },
    {
      href:
        (summary?.emergencyNeedsCoordCount ?? 0) > 0
          ? `${ROUTES.MANAGER_BOOKINGS}?status=emergency`
          : ROUTES.MANAGER_BOOKINGS,
      title: "Lịch hẹn & Điều phối",
      value: summary?.bookingsInPeriodCount ?? 0,
      unit: "lịch",
      badgeText:
        (summary?.emergencyNeedsCoordCount ?? 0) > 0
          ? `${summary?.emergencyNeedsCoordCount} cần điều phối · ${summary?.todayBookingsCount ?? 0} hôm nay`
          : `${summary?.activeBookingsCount ?? 0} đang mở · ${summary?.pendingCounterPaymentCount ?? 0} chờ thu quầy`,
      Icon: CalendarCheck,
      accentBar: "from-amber-500 to-orange-400",
      iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      badgeStyle:
        (summary?.emergencyNeedsCoordCount ?? 0) > 0
          ? "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/25"
          : "bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
      dotColor:
        (summary?.emergencyNeedsCoordCount ?? 0) > 0
          ? "bg-rose-500"
          : "bg-amber-500",
      hoverBorder: "hover:border-amber-300 dark:hover:border-amber-500/30",
    },
    {
      href:
        (summary?.pendingLeaveRequestsCount ?? 0) > 0
          ? "/manager/staff?tab=requests"
          : ROUTES.MANAGER_STAFF,
      title: "Nhân sự trực & Nghỉ phép",
      value: snapshot?.isSunday
        ? "Nghỉ CN"
        : `${summary?.onDutyStaffTodayCount ?? 0}/${summary?.totalCoreStaffCount ?? 0}`,
      unit: snapshot?.isSunday ? "" : "trực hôm nay",
      badgeText: `${summary?.pendingLeaveRequestsCount ?? 0} đơn nghỉ chờ duyệt`,
      Icon: Users,
      accentBar: "from-emerald-500 to-teal-400",
      iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      badgeStyle:
        "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
      dotColor: "bg-emerald-500",
      hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/30",
    },
    {
      onClick: () => setIsLowStockModalOpen(true),
      title: "Shop & Kho cần nhập",
      value: summary?.reorderSkuCount ?? 0,
      unit: "sản phẩm",
      badgeText: `${summary?.pendingOrdersCount ?? 0} đơn Shop · ${summary?.openPoCount ?? 0} đơn nhập đang mở`,
      Icon: AlertTriangle,
      accentBar: "from-rose-600 to-amber-500",
      iconBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
      badgeStyle:
        (summary?.reorderSkuCount ?? 0) > 0
          ? "bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20"
          : "bg-sky-50 text-sky-700 border-sky-200/70 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20",
      dotColor:
        (summary?.reorderSkuCount ?? 0) > 0 ? "bg-rose-500" : "bg-sky-500",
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
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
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
        badgeText="Quản Lý · Trung Tâm Điều Hành Vận Hành"
        title="Xin chào, Animora Manager!"
        subtitle={
          snapshot ? (
            <>
              {snapshot.isSunday ? (
                <>
                  Hôm nay là <span className="font-bold text-[#FFD166]">Chủ Nhật (Nghỉ cố định)</span>.{" "}
                </>
              ) : (
                <>
                  Đang có{" "}
                  <span className="font-bold text-[#A7F3D0]">
                    {summary?.onDutyStaffTodayCount}/{summary?.totalCoreStaffCount} nhân sự trực
                  </span>{" "}
                  và{" "}
                  <span className="font-bold text-[#FF7F6B]">
                    {summary?.todayBookingsCount} ca hẹn hôm nay
                  </span>
                  .{" "}
                </>
              )}
              Cần chú ý:{" "}
              <span className="font-bold text-[#FFD166]">
                {summary?.emergencyNeedsCoordCount} ca cần điều phối
              </span>
              ,{" "}
              <span className="font-bold text-[#FF7F6B]">
                {summary?.pendingLeaveRequestsCount} đơn nghỉ phép
              </span>{" "}
              và{" "}
              <span className="font-bold text-[#FF7F6B]">
                {summary?.pendingOrdersCount} đơn Shop
              </span>{" "}
              chờ xử lý.
            </>
          ) : (
            "Đang đồng bộ dữ liệu vận hành thời gian thực từ toàn hệ sinh thái Animora..."
          )
        }
        actions={
          <>
            <Link
              href={ROUTES.MANAGER_BOOKINGS}
              className="px-4 py-2.5 rounded-xl bg-white text-[#6B1F2E] font-bold text-xs hover:bg-[#FFF4E8] transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4 text-[#FF7F6B]" />
              <span>Điều phối lịch hẹn</span>
            </Link>
            <Link
              href={ROUTES.MANAGER_STAFF}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition-all border border-white/20 flex items-center gap-2 cursor-pointer backdrop-blur-sm"
            >
              <Users className="w-4 h-4 text-[#A7F3D0]" />
              <span>Nhân sự &amp; Nghỉ phép</span>
            </Link>
            <Link
              href="/manager/shop?tab=orders"
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition-all border border-white/20 flex items-center gap-2 cursor-pointer backdrop-blur-sm"
            >
              <ShoppingBag className="w-4 h-4 text-[#FFD166]" />
              <span>Đơn hàng &amp; Kho hàng</span>
            </Link>
          </>
        }
      />

      {/* Bộ lọc kỳ thống nhất 7N / 30N / Tháng này */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-zinc-900 dark:text-foreground">
            Chỉ Số Vận Hành Trọng Tâm
          </h2>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground">
            Đồng bộ realtime qua 7 vai trò · Số liệu thực thu khớp 100% Tài chính
          </p>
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

      {/* 4 KPI 1 hàng ngang (lg:grid-cols-4) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((kpi) => (
          <PortalKpiStatCard key={kpi.title} {...kpi} />
        ))}
      </div>

      {/* Trung tâm Điều phối & Việc cần xử lý ngay */}
      {snapshot && (
        <ManagerActionCenterSection
          alerts={snapshot.managerActionAlerts}
          reorderItems={snapshot.reorderItems}
          isLowStockModalOpen={isLowStockModalOpen}
          onOpenLowStockModal={setIsLowStockModalOpen}
        />
      )}

      {/* Biểu đồ Thực thu 3 nguồn + Donut Cơ cấu v1.5 */}
      {snapshot && (
        <PortalLiveRevenueCharts
          periodLabel={snapshot.periodLabel}
          financeHref={ROUTES.MANAGER_FINANCE}
          financeKpis={snapshot.financeKpis}
          chartBuckets={snapshot.chartBuckets}
          donutBreakdown={snapshot.donutBreakdown}
        />
      )}

      {/* Top Dịch vụ/Shop + Trực ca 6 Nhân sự hôm nay */}
      {snapshot && (
        <ManagerPerformanceSection
          topServices={snapshot.topServices}
          topProducts={snapshot.topProducts}
          staffTodayRoster={snapshot.staffTodayRoster}
          isSunday={snapshot.isSunday}
          staffHref={ROUTES.MANAGER_STAFF}
          shopHref={ROUTES.MANAGER_SHOP}
        />
      )}

      {/* Bảng Timeline Lịch hẹn Hôm nay (5 dòng/trang, đúng RBAC QL chỉ xem/điều phối) */}
      {snapshot && (
        <ManagerTodayTimelineSection
          todayIso={snapshot.todayIso}
          isSunday={snapshot.isSunday}
          rows={snapshot.todayTimelineBookings}
        />
      )}
    </div>
  );
}
