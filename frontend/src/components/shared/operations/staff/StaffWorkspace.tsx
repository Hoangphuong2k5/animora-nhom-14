"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Calendar,
  Clock,
  Eye,
  MessageSquareWarning,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { ROUTES } from "@/constants/config.constant";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminStaff } from "@/hooks/admin/useAdminStaff";
import { getTodayLocalIso } from "@/utils/dateFormat";
import {
  evaluateMonthlyLeaveQuota,
  isSundayDateIso,
} from "@/policies/expertPolicy";
import { evaluateReceptionistMonthlyLeaveQuota } from "@/data/receptionistOpsData";
import { StaffDetailSheet } from "@/components/admin/staff/StaffDetailSheet";
import { StaffDirectoryTable } from "@/components/admin/staff/StaffDirectoryTable";
import type { StaffItem } from "@/components/admin/staff/staffData";
import { LeaveQuotaPanel } from "@/components/manager/staff/LeaveQuotaPanel";
import { LeaveRequestsPanel } from "@/components/manager/staff/LeaveRequestsPanel";
import { ReviewModerationPanel } from "@/components/manager/staff/ReviewModerationPanel";
import { StaffSalaryPanel } from "@/components/manager/staff/StaffSalaryPanel";

export type { StaffItem };

export interface StaffWorkspaceProps {
  mode?: "manager" | "readonly";
}

type StaffTabKey = "requests" | "quota" | "salary" | "directory" | "reviews";

/**
 * BR-STF-10 — Workspace thống nhất 4 Tab (1 hàng gọn gàng) cho cả Quản lý (/manager/staff) & Admin chỉ xem (/admin/staff):
 * 1. Nghỉ phép & Đột xuất (kèm 4 thẻ KPI vận hành đầu tab chính)
 * 2. Hạn mức & Vắng mặt (Quỹ 4 nhóm khớp 100% + Xuất CSV)
 * 3. Quản lý Lương (Mức lương cấp dưới + Guard chặn tự sửa mình + Nhật ký Audit Log hợp nhất)
 * 4. Đội ngũ nhân sự (6 nhân sự chuẩn v1.5 + Hồ sơ 360°)
 */
export function StaffWorkspace({ mode = "manager" }: StaffWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const staff = useAdminStaff();
  const [activeTab, setActiveTab] = useState<StaffTabKey>(
    isReadOnly ? "directory" : "requests"
  );

  useEffect(() => {
    const syncTabFromQuery = () => {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (
        tab === "directory" ||
        tab === "requests" ||
        tab === "quota" ||
        tab === "salary" ||
        tab === "reviews"
      ) {
        setActiveTab(tab);
      } else if (tab === "audit") {
        setActiveTab("salary");
      } else if (tab === "absences") {
        setActiveTab("quota");
      }
    };
    syncTabFromQuery();
    window.addEventListener("popstate", syncTabFromQuery);
    return () => window.removeEventListener("popstate", syncTabFromQuery);
  }, []);

  const kpis = useMemo(() => {
    const todayIso = getTodayLocalIso();
    const monthYm = todayIso.slice(0, 7);
    const isSunday = isSundayDateIso(todayIso);

    let onDutyToday = 0;
    let pendingRequests = 0;
    let emergencyThisMonth = 0;
    let atOrOverQuotaCount = 0;

    for (const [id, st] of Object.entries(staff.expertStores)) {
      if (!st) continue;
      const hasApprovedToday = st.shiftRequests.some(
        (r) => r.kind === "leave" && r.date === todayIso && r.status === "approved"
      );
      if (!isSunday && !hasApprovedToday) onDutyToday += 1;

      pendingRequests += st.shiftRequests.filter(
        (r) => r.kind === "leave" && r.status === "pending"
      ).length;

      emergencyThisMonth += st.shiftRequests.filter(
        (r) =>
          r.kind === "leave" &&
          r.leaveType === "emergency" &&
          r.date.startsWith(monthYm) &&
          r.status === "approved"
      ).length;

      const q = evaluateMonthlyLeaveQuota(st.shiftRequests, st.shifts, id, todayIso);
      if (q.usedDays >= q.maxDays) atOrOverQuotaCount += 1;
    }

    const receptionistMembers = staff.staffList.filter(
      (s) => s.roleGroup === "receptionist"
    );
    for (const rec of receptionistMembers) {
      const recApprovedToday = staff.recLeaveReqs.some(
        (r) =>
          String(r.staffId) === String(rec.id) &&
          r.date === todayIso &&
          r.status === "approved"
      );
      if (!isSunday && !recApprovedToday) onDutyToday += 1;

      const recQuota = evaluateReceptionistMonthlyLeaveQuota(
        staff.recLeaveReqs,
        String(rec.id),
        todayIso
      );
      if (recQuota.usedDays >= recQuota.maxDays) atOrOverQuotaCount += 1;
    }

    pendingRequests += staff.recLeaveReqs.filter(
      (r) => r.status === "pending"
    ).length;

    emergencyThisMonth += staff.recLeaveReqs.filter(
      (r) =>
        r.leaveType === "emergency" &&
        r.date.startsWith(monthYm) &&
        r.status === "approved"
    ).length;

    return {
      totalStaff: staff.staffList.length,
      onDutyToday,
      isSunday,
      pendingRequests,
      emergencyThisMonth,
      atOrOverQuotaCount,
    };
  }, [staff.expertStores, staff.recLeaveReqs, staff.staffList]);

  const pendingReportedReviewsCount = useMemo(
    () =>
      staff.serviceReviews.filter(
        (r) =>
          Boolean(r.is_reported) &&
          String(r.review_status || "PUBLISHED").toUpperCase() !== "HIDDEN"
      ).length,
    [staff.serviceReviews]
  );

  const tabs: Array<{
    value: StaffTabKey;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      value: "requests",
      label: "Nghỉ phép & Đột xuất",
      Icon: Calendar,
      badge: kpis.pendingRequests > 0 ? kpis.pendingRequests : undefined,
    },
    { value: "quota", label: "Hạn mức & Vắng mặt", Icon: Clock },
    { value: "salary", label: "Quản lý Lương", Icon: Banknote },
    { value: "directory", label: "Đội ngũ nhân sự", Icon: UserCheck },
    {
      value: "reviews",
      label: "Kiểm duyệt đánh giá",
      Icon: MessageSquareWarning,
      badge:
        pendingReportedReviewsCount > 0 ? pendingReportedReviewsCount : undefined,
    },
  ];

  return (
    <div className="space-y-5 animate-fade-in pb-10">
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val) setActiveTab(val as StaffTabKey);
        }}
        className="gap-5"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
                <UserCheck className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                {isReadOnly
                  ? "Tra Cứu Nhân Sự, Nghỉ Phép & Lương"
                  : "Nhân Sự, Nghỉ Phép & Quản Lý Lương"}
              </h1>
              {isReadOnly && (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300 text-[11px] font-bold">
                    <Eye className="w-3 h-3" />
                    Chế độ chỉ xem (Admin)
                  </span>
                  <Link
                    href={ROUTES.ADMIN_USERS}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-[11px] font-bold transition-colors shadow-xs"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Tạo tài khoản nhân sự (/admin/users)</span>
                  </Link>
                </>
              )}
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              {isReadOnly
                ? "Tra cứu toàn bộ đơn nghỉ phép/đột xuất, quỹ nghỉ 4 ngày/tháng, mức lương cấp dưới, hồ sơ nhân sự & Audit Log bất biến."
                : "Duyệt nghỉ phép kèm xem trước tác động, tạo nghỉ đột xuất, giám sát quỹ 4 ngày/tháng & quản lý lương cấp dưới có Audit Log."}
            </p>
          </div>

          <TabsList className="h-auto! flex-wrap gap-1.5 bg-white dark:bg-card border border-zinc-200/80 dark:border-border p-1.5 rounded-2xl shadow-sm w-fit">
            {tabs.map(({ value, label, Icon, badge }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                {badge !== undefined && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-rose-500 text-white">
                    {badge}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {staff.error && (
          <div className="p-3.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{staff.error}</span>
            </div>
            <button
              type="button"
              onClick={() => void staff.reload()}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
            >
              Thử tải lại
            </button>
          </div>
        )}

        {/* Tab 1: Nghỉ phép & Đột xuất (kèm 4 thẻ KPI vận hành đầu tab chính) */}
        <TabsContent value="requests" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-zinc-500 font-semibold">
                  Đang trực hôm nay
                </div>
                <div className="text-2xl font-extrabold text-zinc-900 dark:text-foreground mt-0.5">
                  {kpis.isSunday
                    ? "Nghỉ CN"
                    : `${kpis.onDutyToday} / ${kpis.totalStaff}`}
                </div>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-zinc-500 font-semibold">
                  Đơn nghỉ chờ duyệt
                </div>
                <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                  {kpis.pendingRequests}
                </div>
              </div>
              <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div
              className={`p-4 rounded-2xl bg-white dark:bg-card border shadow-xs flex items-center justify-between gap-3 ${
                kpis.emergencyThisMonth > 0
                  ? "border-rose-300/80 dark:border-rose-900"
                  : "border-zinc-200/80 dark:border-border"
              }`}
            >
              <div>
                <div className="text-[11px] text-zinc-500 font-semibold">
                  Nghỉ đột xuất tháng này
                </div>
                <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                  {kpis.emergencyThisMonth}
                </div>
              </div>
              <div className="w-10 h-10 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-zinc-500 font-semibold">
                  Chạm / vượt quỹ 4 ngày
                </div>
                <div className="text-2xl font-extrabold text-zinc-900 dark:text-foreground mt-0.5">
                  {kpis.atOrOverQuotaCount}{" "}
                  <span className="text-xs font-semibold text-zinc-400">
                    nhân sự
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
          </div>

          <LeaveRequestsPanel readOnly={isReadOnly} />
        </TabsContent>

        {/* Tab 2: Hạn mức & Vắng mặt */}
        <TabsContent value="quota" className="space-y-4">
          <LeaveQuotaPanel readOnly={isReadOnly} />
        </TabsContent>

        {/* Tab 3: Quản lý Lương */}
        <TabsContent value="salary" className="space-y-4">
          <StaffSalaryPanel readOnly={isReadOnly} />
        </TabsContent>

        {/* Tab 4: Đội ngũ nhân sự */}
        <TabsContent value="directory" className="space-y-4">
          <StaffDirectoryTable
            staffList={staff.staffList}
            expertStores={staff.expertStores}
            recLeaveReqs={staff.recLeaveReqs}
            servingTodayStaffIds={staff.servingTodayStaffIds}
            onSelectStaff={staff.setSelectedStaff}
          />
        </TabsContent>

        {/* Tab 5: Kiểm duyệt đánh giá dịch vụ */}
        <TabsContent value="reviews" className="space-y-4">
          <ReviewModerationPanel
            reviews={staff.serviceReviews}
            readOnly={isReadOnly}
            onReload={staff.reload}
          />
        </TabsContent>
      </Tabs>

      <StaffDetailSheet
        selectedStaff={staff.selectedStaff}
        expertStores={staff.expertStores}
        recLeaveReqs={staff.recLeaveReqs}
        salaries={staff.salaries}
        readOnly={isReadOnly}
        onNavigateTab={(tab) => setActiveTab(tab === "audit" ? "salary" : tab)}
        onClose={() => staff.setSelectedStaff(null)}
      />
    </div>
  );
}
