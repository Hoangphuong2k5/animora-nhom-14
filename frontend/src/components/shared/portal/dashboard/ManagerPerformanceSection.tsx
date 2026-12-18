"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, ShoppingBag, Star, Users } from "lucide-react";
import type {
  DashboardTopServiceRow,
  StaffTodayRosterItem,
} from "@/policies/dashboardPolicy";
import type { TopProductSalesRow } from "@/policies/financePolicy";

interface ManagerPerformanceSectionProps {
  topServices: DashboardTopServiceRow[];
  topProducts: TopProductSalesRow[];
  staffTodayRoster: StaffTodayRosterItem[];
  isSunday: boolean;
  staffHref: string;
  shopHref: string;
}

const DUTY_BADGE_STYLE: Record<
  StaffTodayRosterItem["dutyStatusToday"],
  string
> = {
  on_duty:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  leave_regular:
    "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25",
  leave_emergency:
    "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/25",
  sunday_off:
    "bg-zinc-200/80 dark:bg-muted text-zinc-600 dark:text-muted-foreground border-zinc-300/70 dark:border-border",
};

/**
 * BR-DSH-07:
 * 2 cột chuyên biệt cho Quản lý:
 * - Cột trái: Top Dịch Vụ & Bán Chạy Shop (2 tab gọn)
 * - Cột phải: Trực Ca Hôm Nay (đủ 6 nhân sự v1.5) & Hiệu Suất Kỳ (tham khảo điều phối, không tính lương)
 */
export function ManagerPerformanceSection({
  topServices,
  topProducts,
  staffTodayRoster,
  isSunday,
  staffHref,
  shopHref,
}: ManagerPerformanceSectionProps) {
  const [leftTab, setLeftTab] = useState<"services" | "products">("services");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      {/* Cột trái: Top Dịch vụ & Bán chạy Shop */}
      <div className="h-full p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-4">
        <div className="flex-1 flex flex-col space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              {leftTab === "services" ? (
                <Award className="w-4 h-4 text-[#FF7F6B]" />
              ) : (
                <ShoppingBag className="w-4 h-4 text-emerald-500" />
              )}
              <span>
                {leftTab === "services"
                  ? "Top Dịch Vụ Trong Kỳ"
                  : "Top Sản Phẩm Bán Chạy"}
              </span>
            </h3>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-muted text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setLeftTab("services")}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  leftTab === "services"
                    ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                    : "text-zinc-500 dark:text-muted-foreground"
                }`}
              >
                Dịch vụ
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("products")}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  leftTab === "products"
                    ? "bg-white dark:bg-card text-emerald-700 dark:text-emerald-400 shadow-xs"
                    : "text-zinc-500 dark:text-muted-foreground"
                }`}
              >
                Shop
              </button>
            </div>
          </div>

          {leftTab === "services" ? (
            <div className="flex-1 flex flex-col justify-between">
              {topServices.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500 dark:text-muted-foreground">
                  Chưa có lượt dịch vụ phát sinh trong kỳ lọc.
                </div>
              ) : (
                topServices.slice(0, 5).map((svc) => (
                  <div
                    key={svc.name}
                    className="flex items-center justify-between gap-3 text-xs py-2 border-b border-zinc-100 dark:border-border/60 last:border-none"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-zinc-800 dark:text-foreground truncate">
                        {svc.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 dark:text-muted-foreground">
                        {svc.category}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {svc.bookingsCount} lượt
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 dark:text-muted-foreground">
                        {svc.revenue.toLocaleString("vi-VN")}₫
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              {topProducts.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500 dark:text-muted-foreground">
                  Chưa có sản phẩm bán ra trong kỳ lọc.
                </div>
              ) : (
                topProducts.slice(0, 5).map((prod) => (
                  <div
                    key={prod.productId}
                    className="flex items-center justify-between gap-3 text-xs py-2 border-b border-zinc-100 dark:border-border/60 last:border-none"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-zinc-800 dark:text-foreground truncate">
                        {prod.productName}
                      </div>
                      <div className="text-[11px] text-zinc-400 dark:text-muted-foreground">
                        Tồn: {prod.currentStock} · NCC: {prod.supplierName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {prod.soldQty} sp
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 dark:text-muted-foreground">
                        {prod.revenue.toLocaleString("vi-VN")}₫
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-zinc-100 dark:border-border flex items-center justify-between text-[11px]">
          <span className="text-zinc-400 dark:text-muted-foreground">
            {leftTab === "services"
              ? "Loại trừ đơn Đã hủy / Hết hạn giữ chỗ"
              : "Loại trừ đơn hủy & đổi trả"}
          </span>
          <Link
            href={shopHref}
            className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
          >
            <span>Xem Cửa hàng</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Cột phải: Trực ca 6 nhân sự hôm nay & Hiệu suất kỳ */}
      <div className="h-full p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-500" />
                <span>Trực Ca Hôm Nay (6 Nhân Sự)</span>
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                {isSunday
                  ? "Chủ Nhật phòng khám nghỉ cố định (T2–T7, 08:00–17:00)"
                  : "Chỉ tham khảo điều phối — tuyệt đối không dùng tự tính lương"}
              </p>
            </div>
            <Link
              href={staffHref}
              className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Nhân sự</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {staffTodayRoster.map((staff) => (
              <div
                key={staff.staffId}
                className="flex items-center justify-between gap-3 py-1.5 border-b border-zinc-100 dark:border-border/60 last:border-none"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={staff.avatar}
                    alt={staff.staffName}
                    className="w-9 h-9 rounded-full object-cover border border-zinc-200 dark:border-border shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-zinc-900 dark:text-foreground truncate">
                      {staff.staffName}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-[10px] font-semibold text-zinc-500 dark:text-muted-foreground">
                        {staff.roleLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${DUTY_BADGE_STYLE[staff.dutyStatusToday]}`}
                      >
                        {staff.dutyLabelToday}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {staff.roleCode === "receptionist" ? (
                    <span className="text-[11px] font-semibold text-zinc-500 dark:text-muted-foreground">
                      Quầy lễ tân
                    </span>
                  ) : (
                    <>
                      <div className="flex items-center gap-1 text-xs font-extrabold text-amber-600 dark:text-amber-400 justify-end">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        <span>
                          {staff.averageRating !== null
                            ? staff.averageRating.toFixed(1)
                            : "—"}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                        {staff.completedCasesInPeriod} ca xong
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
