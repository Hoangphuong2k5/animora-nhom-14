"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  FileSearch,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import type {
  DashboardActionAlert,
  DashboardTopServiceRow,
  RoleAccountBucket,
  StaffTodayRosterItem,
  UnifiedSystemAuditEntry,
} from "@/utils/dashboardPolicy";

interface AdminGovernanceSectionProps {
  roleAccountSummary: RoleAccountBucket[];
  adminSystemAlerts: DashboardActionAlert[];
  topServices: DashboardTopServiceRow[];
  staffRoster: StaffTodayRosterItem[];
  recentAuditLogs: UnifiedSystemAuditEntry[];
  totalAuditLogsCount: number;
  onOpenAuditDrawer: () => void;
}

const ALERT_TONE: Record<
  DashboardActionAlert["severity"],
  { card: string; tag: string; cta: string }
> = {
  critical: {
    card: "border-rose-200/80 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20 hover:border-rose-400",
    tag: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    cta: "text-rose-700 dark:text-rose-300",
  },
  warning: {
    card: "border-amber-200/80 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 hover:border-amber-400",
    tag: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    cta: "text-amber-700 dark:text-amber-300",
  },
  info: {
    card: "border-zinc-200/80 dark:border-border bg-white dark:bg-card hover:border-[#6B1F2E]/40 dark:hover:border-[#FF7F6B]/40",
    tag: "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]",
    cta: "text-[#6B1F2E] dark:text-[#FF7F6B]",
  },
};

/**
 * BR-DSH-05 & BR-DSH-08:
 * Khối chuyên biệt cho Admin (/admin):
 * 1. Phân bổ Tài khoản 7 Role v1.5 (live từ animora_admin_user_list_v3)
 * 2. 4 Thẻ Sự vụ Hệ thống Chỉ xem (đúng quy tắc 30% hủy <3h, bỏ 50% cũ)
 * 3. 2 cột: Hiệu suất Dịch vụ & Chuyên viên (chỉ xem) + Nhật ký Audit Log Toàn Hệ Thống mới nhất
 */
export function AdminGovernanceSection({
  roleAccountSummary,
  adminSystemAlerts,
  topServices,
  staffRoster,
  recentAuditLogs,
  totalAuditLogsCount,
  onOpenAuditDrawer,
}: AdminGovernanceSectionProps) {
  const [perfTab, setPerfTab] = useState<"services" | "staff">("services");

  const coreSpecialists = staffRoster.filter(
    (s) => s.roleCode !== "receptionist"
  );

  return (
    <div className="space-y-8">
      {/* 1. Phân bổ Tài khoản 7 Role v1.5 */}
      <section className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
                Phân Bổ Tài Khoản 7 Phân Quyền (RBAC)
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Dữ liệu tài khoản live toàn hệ sinh thái (KH · BS · NVCS · LT · QL · AD · SUP)
            </p>
          </div>
          <Link
            href="/admin/users"
            className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
          >
            <span>Quản trị Tài khoản</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {roleAccountSummary.map((bucket) => (
            <Link
              key={bucket.role}
              href="/admin/users"
              className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/30 hover:border-[#6B1F2E]/40 dark:hover:border-[#FF7F6B]/40 transition-all space-y-1.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
                  {bucket.shortLabel}
                </span>
                {bucket.locked > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                    <Lock className="w-2.5 h-2.5" />
                    {bucket.locked}
                  </span>
                )}
              </div>
              <div className="text-xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
                {bucket.total}
              </div>
              <div className="text-[11px] font-medium text-zinc-500 dark:text-muted-foreground truncate">
                {bucket.label}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 2. 4 Thẻ Sự Vụ Hệ Thống Cần Theo Dõi (Chỉ xem) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-500" />
            <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
              Sự Vụ Hệ Thống Cần Theo Dõi (Admin · Chỉ Xem)
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              {adminSystemAlerts.length} nhóm giám sát
            </span>
          </div>
          <span className="text-[11px] text-zinc-500 dark:text-muted-foreground">
            Mọi liên kết đều mở ở chế độ tra cứu /admin/*
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {adminSystemAlerts.map((alert) => {
            const tone = ALERT_TONE[alert.severity];
            return (
              <Link
                key={alert.id}
                href={alert.href}
                className={`p-5 rounded-2xl border transition-all group flex flex-col justify-between space-y-3 cursor-pointer ${tone.card}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${tone.tag}`}
                  >
                    {alert.tag}
                  </span>
                  <span className="text-xs font-mono font-extrabold text-zinc-700 dark:text-foreground">
                    {alert.count}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-foreground leading-snug">
                    {alert.title}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-1 leading-relaxed">
                    {alert.description}
                  </p>
                </div>
                <div
                  className={`text-xs font-bold inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform ${tone.cta}`}
                >
                  <span>{alert.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. Nửa dưới 2 cột: Hiệu suất Chỉ xem + Audit Log Hợp nhất mới nhất */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cột trái: Hiệu suất Dịch vụ & 5 Chuyên viên (Chỉ xem) */}
        <div className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                {perfTab === "services" ? (
                  <Award className="w-4 h-4 text-[#FF7F6B]" />
                ) : (
                  <Users className="w-4 h-4 text-amber-500" />
                )}
                <span>
                  {perfTab === "services"
                    ? "Top Dịch Vụ Kỳ Này"
                    : "Hiệu Suất 5 Chuyên Viên"}
                </span>
              </h3>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-muted text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPerfTab("services")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    perfTab === "services"
                      ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                      : "text-zinc-500 dark:text-muted-foreground"
                  }`}
                >
                  Dịch vụ
                </button>
                <button
                  type="button"
                  onClick={() => setPerfTab("staff")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    perfTab === "staff"
                      ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                      : "text-zinc-500 dark:text-muted-foreground"
                  }`}
                >
                  Chuyên viên
                </button>
              </div>
            </div>

            {perfTab === "services" ? (
              <div className="space-y-3">
                {topServices.length === 0 ? (
                  <div className="py-8 text-center text-xs text-zinc-500 dark:text-muted-foreground">
                    Chưa có lượt dịch vụ phát sinh trong kỳ lọc.
                  </div>
                ) : (
                  topServices.slice(0, 5).map((svc) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-zinc-100 dark:border-border/60 last:border-none"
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
              <div className="space-y-2.5">
                {coreSpecialists.map((st) => (
                  <div
                    key={st.staffId}
                    className="flex items-center justify-between gap-3 py-1.5 border-b border-zinc-100 dark:border-border/60 last:border-none"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={st.avatar}
                        alt={st.staffName}
                        className="w-9 h-9 rounded-full object-cover border border-zinc-200 dark:border-border shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-zinc-900 dark:text-foreground truncate">
                          {st.staffName}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                          {st.roleLabel} · Công suất ~{st.estimatedUtilizationPct}%
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="flex items-center gap-1 text-xs font-extrabold text-amber-600 dark:text-amber-400 justify-end">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        <span>
                          {st.averageRating !== null
                            ? st.averageRating.toFixed(1)
                            : "—"}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                        {st.completedCasesInPeriod} ca xong
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-zinc-100 dark:border-border flex items-center justify-between text-[11px]">
            <span className="text-zinc-400 dark:text-muted-foreground">
              Chỉ tham khảo giám sát — không dùng tính lương
            </span>
            <Link
              href="/admin/staff"
              className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
            >
              <span>Nhân sự</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Cột phải: Nhật ký Audit Log Toàn Hệ Thống (Mới nhất) */}
        <div className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                  <FileSearch className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                  <span>Nhật Ký Audit Log Hệ Thống</span>
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                  Tổng hợp bất biến từ 6 phân hệ ({totalAuditLogsCount} bản ghi)
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAuditDrawer}
                className="px-3 py-1.5 rounded-xl bg-[#6B1F2E]/10 hover:bg-[#6B1F2E]/20 dark:bg-[#FF7F6B]/15 dark:hover:bg-[#FF7F6B]/25 text-[#6B1F2E] dark:text-[#FF7F6B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Mở Drawer &amp; Xuất CSV</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {recentAuditLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500 dark:text-muted-foreground">
                  Chưa có bản ghi Audit Log nào trong hệ thống.
                </div>
              ) : (
                recentAuditLogs.slice(0, 6).map((log) => (
                  <Link
                    key={`${log.module}-${log.id}`}
                    href={log.hrefAdmin}
                    className="block p-2.5 rounded-xl border border-zinc-100 dark:border-border/70 hover:bg-zinc-50 dark:hover:bg-muted/40 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-zinc-900 dark:text-foreground truncate">
                        {log.actionLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground shrink-0">
                        {log.moduleLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-600 dark:text-muted-foreground truncate">
                      {log.targetRef} · {log.summary}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 dark:text-muted-foreground">
                      <span>Bởi: {log.actorName}</span>
                      <span className="font-mono">{log.createdAt}</span>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
