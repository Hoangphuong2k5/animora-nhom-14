"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Building2,
  Clock,
  ConciergeBell,
  FileSearch,
  Lock,
  Scissors,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Star,
  Stethoscope,
  User,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  DashboardActionAlert,
  DashboardTopServiceRow,
  RoleAccountBucket,
  StaffTodayRosterItem,
  UnifiedSystemAuditEntry,
} from "@/policies/dashboardPolicy";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

interface AdminGovernanceSectionProps {
  roleAccountSummary: RoleAccountBucket[];
  adminSystemAlerts: DashboardActionAlert[];
  topServices: DashboardTopServiceRow[];
  staffRoster: StaffTodayRosterItem[];
  recentAuditLogs: UnifiedSystemAuditEntry[];
  totalAuditLogsCount: number;
  onOpenAuditDrawer: () => void;
}

const ROLE_CARD_ACCENT: Record<
  string,
  {
    Icon: React.ElementType;
    iconBg: string;
    badge: string;
    bar: string;
    hoverBorder: string;
  }
> = {
  admin: {
    Icon: Shield,
    iconBg: "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]",
    badge: "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]",
    bar: "bg-[#6B1F2E] dark:bg-[#FF7F6B]",
    hoverBorder: "hover:border-[#6B1F2E]/40 dark:hover:border-[#FF7F6B]/45",
  },
  manager: {
    Icon: UserCheck,
    iconBg: "bg-indigo-500/12 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300",
    badge: "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
    bar: "bg-indigo-500",
    hoverBorder: "hover:border-indigo-400/50",
  },
  vet: {
    Icon: Stethoscope,
    iconBg: "bg-sky-500/12 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300",
    badge: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    bar: "bg-sky-500",
    hoverBorder: "hover:border-sky-400/50",
  },
  care_staff: {
    Icon: Scissors,
    iconBg: "bg-amber-500/12 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300",
    badge: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    bar: "bg-amber-500",
    hoverBorder: "hover:border-amber-400/50",
  },
  receptionist: {
    Icon: ConciergeBell,
    iconBg: "bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300",
    badge: "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    bar: "bg-rose-500",
    hoverBorder: "hover:border-rose-400/50",
  },
  user: {
    Icon: Users,
    iconBg: "bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300",
    badge: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    bar: "bg-emerald-500",
    hoverBorder: "hover:border-emerald-400/50",
  },
  supplier: {
    Icon: Building2,
    iconBg: "bg-purple-500/12 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300",
    badge: "bg-purple-500/10 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300",
    bar: "bg-purple-500",
    hoverBorder: "hover:border-purple-400/50",
  },
};

const ALERT_TONE: Record<
  DashboardActionAlert["severity"],
  { card: string; stripe: string; tag: string; countBadge: string; cta: string }
> = {
  critical: {
    card: "border-rose-200/90 dark:border-rose-500/35 bg-white dark:bg-card hover:border-rose-400 hover:shadow-md",
    stripe: "bg-gradient-to-r from-rose-500 to-rose-400",
    tag: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20",
    countBadge: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25",
    cta: "text-rose-700 dark:text-rose-300",
  },
  warning: {
    card: "border-amber-200/90 dark:border-amber-500/35 bg-white dark:bg-card hover:border-amber-400 hover:shadow-md",
    stripe: "bg-gradient-to-r from-amber-500 to-orange-400",
    tag: "bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/20",
    countBadge: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25",
    cta: "text-amber-700 dark:text-amber-300",
  },
  info: {
    card: "border-zinc-200/80 dark:border-border bg-white dark:bg-card hover:border-[#6B1F2E]/35 dark:hover:border-[#FF7F6B]/40 hover:shadow-md",
    stripe: "bg-gradient-to-r from-emerald-500/60 to-teal-400/50",
    tag: "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground border border-zinc-200/70 dark:border-border",
    countBadge: "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground border border-zinc-200/70 dark:border-border",
    cta: "text-[#6B1F2E] dark:text-[#FF7F6B]",
  },
};

const AUDIT_MODULE_BADGE: Record<string, string> = {
  booking: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
  customer: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  user_rbac: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
  system_settings: "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/20",
  staff: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  pet: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20",
  stock: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20",
  voucher: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20",
};

const RANK_BADGE_STYLES = [
  "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-700/60 dark:text-zinc-200 border-zinc-300/70 dark:border-zinc-600",
  "bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25",
];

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
  const totalAccounts = roleAccountSummary.reduce((sum, b) => sum + b.total, 0);
  const activeAlertsCount = adminSystemAlerts.filter((a) => a.count > 0).length;

  return (
    <div className="space-y-8">
      {/* 1. Phân bổ Tài khoản 7 Role v1.5 */}
      <section className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
                  Phân Bổ Tài Khoản 7 Phân Quyền (RBAC)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                  {totalAccounts} tài khoản
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
                Đồng bộ trực tiếp theo 7 nhóm phân quyền trên toàn hệ thống
              </p>
            </div>
          </div>
          <Link
            href="/admin/users"
            className="px-3.5 py-2 rounded-xl bg-[#6B1F2E]/8 hover:bg-[#6B1F2E]/15 dark:bg-[#FF7F6B]/12 dark:hover:bg-[#FF7F6B]/20 text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Quản trị Tài khoản</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {roleAccountSummary.map((bucket) => {
            const accent = ROLE_CARD_ACCENT[bucket.role] ?? ROLE_CARD_ACCENT.admin;
            const RoleIcon = accent.Icon;
            const sharePct =
              totalAccounts > 0
                ? Math.max(8, Math.round((bucket.total / totalAccounts) * 100))
                : 0;
            return (
              <Link
                key={bucket.role}
                href={`/admin/users?role=${encodeURIComponent(bucket.role)}`}
                className={`p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/50 dark:bg-muted/25 hover:bg-white dark:hover:bg-card hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col justify-between gap-2.5 ${accent.hoverBorder}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0 ${accent.iconBg}`}
                    >
                      <RoleIcon className="w-3.5 h-3.5" />
                    </span>
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md ${accent.badge}`}
                    >
                      {bucket.shortLabel}
                    </span>
                  </div>
                  {bucket.locked > 0 && (
                    <span
                      title={`${bucket.locked} tài khoản đang bị khóa`}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                    >
                      <Lock className="w-2.5 h-2.5" />
                      {bucket.locked}
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground tabular-nums leading-none">
                    {bucket.total}
                  </div>
                  <div className="text-[11px] font-semibold text-zinc-500 dark:text-muted-foreground truncate mt-1">
                    {bucket.label}
                  </div>
                </div>

                <div className="h-1 w-full rounded-full bg-zinc-200/70 dark:bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full ${accent.bar} opacity-75`}
                    style={{ width: `${sharePct}%` }}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 2. 4 Thẻ Sự Vụ Hệ Thống Cần Theo Dõi (Chỉ xem) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
                  Sự Vụ Hệ Thống Cần Theo Dõi
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    activeAlertsCount > 0
                      ? "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25"
                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                  }`}
                >
                  {activeAlertsCount > 0
                    ? `${activeAlertsCount}/${adminSystemAlerts.length} nhóm có sự vụ`
                    : "Tất cả ổn định"}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                Giám sát tập trung ở chế độ chỉ xem — bấm vào từng thẻ để tra cứu chi tiết
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {adminSystemAlerts.map((alert) => {
            const tone = ALERT_TONE[alert.severity];
            return (
              <Link
                key={alert.id}
                href={alert.href}
                className={`rounded-2xl border overflow-hidden transition-all group flex flex-col justify-between cursor-pointer hover:-translate-y-0.5 shadow-xs ${tone.card}`}
              >
                <div className={`h-1 w-full ${tone.stripe}`} />
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${tone.tag}`}
                      >
                        {alert.tag}
                      </span>
                      <span
                        className={`min-w-7 h-7 px-2 rounded-xl text-xs font-heading font-extrabold inline-flex items-center justify-center tabular-nums ${tone.countBadge}`}
                      >
                        {alert.count}
                      </span>
                    </div>

                    <div>
                      <div className="text-[13.5px] font-bold text-zinc-900 dark:text-foreground leading-snug">
                        {alert.title}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-1.5 leading-relaxed">
                        {alert.description}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`pt-3 border-t border-zinc-100 dark:border-border/60 text-xs font-bold inline-flex items-center justify-between ${tone.cta}`}
                  >
                    <span>{alert.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. Nửa dưới 2 cột: Hiệu suất Chỉ xem + Audit Log Hợp nhất mới nhất */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Cột trái: Hiệu suất Dịch vụ & 5 Chuyên viên (Chỉ xem) */}
        <div className="h-full p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex-1 flex flex-col space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                    perfTab === "services"
                      ? "bg-[#FF7F6B]/12 text-[#FF7F6B]"
                      : "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {perfTab === "services" ? (
                    <Award className="w-4.5 h-4.5" />
                  ) : (
                    <Users className="w-4.5 h-4.5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-foreground leading-tight">
                    {perfTab === "services"
                      ? "Top Dịch Vụ Kỳ Này"
                      : "Hiệu Suất 5 Chuyên Viên"}
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                    {perfTab === "services"
                      ? "Xếp hạng theo doanh thu dịch vụ trong kỳ"
                      : "Đánh giá sao & số ca hoàn tất trong kỳ"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-muted text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPerfTab("services")}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    perfTab === "services"
                      ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                      : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-800"
                  }`}
                >
                  Dịch vụ
                </button>
                <button
                  type="button"
                  onClick={() => setPerfTab("staff")}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    perfTab === "staff"
                      ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                      : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-800"
                  }`}
                >
                  Chuyên viên
                </button>
              </div>
            </div>

            {perfTab === "services" ? (
              <div className="flex-1 flex flex-col justify-between gap-2">
                {topServices.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-500 dark:text-muted-foreground">
                    Chưa có lượt dịch vụ phát sinh trong kỳ lọc.
                  </div>
                ) : (
                  (() => {
                    const topFive = topServices.slice(0, 5);
                    const maxRev = Math.max(1, ...topFive.map((s) => s.revenue));
                    return topFive.map((svc, idx) => {
                      const revPct = Math.max(
                        8,
                        Math.round((svc.revenue / maxRev) * 100)
                      );
                      const isMedical = svc.category
                        .toLowerCase()
                        .includes("thú y");
                      return (
                        <div
                          key={svc.name}
                          className="p-2.5 rounded-2xl border border-zinc-100 dark:border-border/60 bg-zinc-50/40 dark:bg-muted/20 hover:bg-zinc-50 dark:hover:bg-muted/35 transition-colors space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-lg text-[11px] font-heading font-extrabold border inline-flex items-center justify-center shrink-0 tabular-nums ${
                                  RANK_BADGE_STYLES[idx] ||
                                  "bg-zinc-100 text-zinc-500 dark:bg-muted dark:text-muted-foreground border-zinc-200/80 dark:border-border"
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="font-bold text-zinc-900 dark:text-foreground truncate">
                                  {svc.name}
                                </div>
                                <span
                                  className={`inline-block mt-0.5 px-1.5 py-0.2 rounded-md text-[10px] font-semibold ${
                                    isMedical
                                      ? "bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                      : "bg-pink-500/10 text-pink-700 dark:text-pink-300"
                                  }`}
                                >
                                  {svc.category}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                                {svc.revenue.toLocaleString("vi-VN")}₫
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-muted-foreground tabular-nums">
                                {svc.bookingsCount} lượt
                              </div>
                            </div>
                          </div>
                          <div className="h-1 w-full rounded-full bg-zinc-200/70 dark:bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#6B1F2E] to-[#FF7F6B] opacity-80"
                              style={{ width: `${revPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between gap-2">
                {coreSpecialists.map((st) => (
                  <div
                    key={st.staffId}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-2xl border border-zinc-100 dark:border-border/60 bg-zinc-50/40 dark:bg-muted/20 hover:bg-zinc-50 dark:hover:bg-muted/35 transition-colors"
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
                      <div className="flex items-center gap-1 text-xs font-extrabold text-amber-600 dark:text-amber-400 justify-end tabular-nums">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        <span>
                          {st.averageRating !== null
                            ? st.averageRating.toFixed(1)
                            : "—"}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground tabular-nums">
                        {st.completedCasesInPeriod} ca xong
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-zinc-100 dark:border-border flex items-center justify-between text-[11px]">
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
        <div className="h-full p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex-1 flex flex-col space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
                  <FileSearch className="w-4.5 h-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-zinc-900 dark:text-foreground leading-tight">
                      Nhật Ký Audit Log Hệ Thống
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                      {totalAuditLogsCount}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                    Tổng hợp bất biến từ các phân hệ cốt lõi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAuditDrawer}
                className="px-3.5 py-2 rounded-xl bg-[#6B1F2E]/8 hover:bg-[#6B1F2E]/15 dark:bg-[#FF7F6B]/12 dark:hover:bg-[#FF7F6B]/20 text-[#6B1F2E] dark:text-[#FF7F6B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>Mở Drawer &amp; Xuất CSV</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 flex flex-col justify-between gap-2.5">
              {recentAuditLogs.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500 dark:text-muted-foreground">
                  Chưa có bản ghi Audit Log nào trong hệ thống.
                </div>
              ) : (
                recentAuditLogs.slice(0, 4).map((log) => {
                  const modBadgeCls =
                    AUDIT_MODULE_BADGE[log.module] ||
                    "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground border-zinc-200/70 dark:border-border";
                  return (
                    <Link
                      key={`${log.module}-${log.id}`}
                      href={log.hrefAdmin}
                      className="block p-3 rounded-2xl border border-zinc-200/70 dark:border-border/70 bg-zinc-50/40 dark:bg-muted/20 hover:bg-white dark:hover:bg-card hover:border-[#6B1F2E]/30 dark:hover:border-[#FF7F6B]/35 hover:shadow-xs transition-all space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-zinc-900 dark:text-foreground truncate">
                          {log.actionLabel}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${modBadgeCls}`}
                        >
                          {log.moduleLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-muted-foreground min-w-0">
                        <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-card border border-zinc-200/80 dark:border-border font-semibold text-[10px] text-zinc-700 dark:text-foreground/85 shrink-0 max-w-[170px] truncate">
                          {log.targetRef}
                        </span>
                        <span className="truncate min-w-0">{log.summary}</span>
                      </div>
                      <div className="flex items-center justify-between text-[10.5px] text-zinc-400 dark:text-muted-foreground pt-0.5">
                        <span className="inline-flex items-center gap-1 truncate">
                          <User className="w-3 h-3 opacity-70 shrink-0" />
                          <span className="truncate">{log.actorName}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
                          <Clock className="w-3 h-3 opacity-70 shrink-0" />
                          <span>{formatDateTimeDdMmYyyy(log.createdAt)}</span>
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
