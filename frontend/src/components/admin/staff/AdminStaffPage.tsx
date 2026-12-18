"use client";

import React from "react";
import Link from "next/link";
import { UserCheck, UserPlus } from "lucide-react";
import { ROUTES } from "@/constants/config.constant";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAdminStaff } from "@/hooks/admin/useAdminStaff";
import { StaffDirectoryTable } from "./StaffDirectoryTable";
import { StaffAbsenceQuotaTable } from "./StaffAbsenceQuotaTable";
import { StaffDetailSheet } from "./StaffDetailSheet";

/** Main admin staff lookup workspace (directory & absence quotas, read-only). */
export function AdminStaffPage() {
  const staff = useAdminStaff();

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <Tabs
        value={staff.activeTab}
        onValueChange={(val) => {
          if (val) staff.setActiveTab(val as "directory" | "absences");
        }}
        className="gap-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
                <UserCheck className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                Tra Cứu Chuyên Viên &amp; Nhân Sự
              </h1>
              <Link
                href={ROUTES.ADMIN_USERS}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-[11px] font-bold transition-colors shadow-xs"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tạo tài khoản nhân sự (/admin/users)</span>
              </Link>
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              Tra cứu hồ sơ chuyên môn nhân viên (chỉ đọc) và theo dõi vắng mặt (tối đa 4
              ngày/tháng • Nhân sự Full-time)
            </p>
          </div>

          <TabsList className="h-auto! flex-wrap gap-1.5 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-2xl self-start sm:self-auto">
            <TabsTrigger
              value="directory"
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
            >
              Đội ngũ nhân sự
            </TabsTrigger>
            <TabsTrigger
              value="absences"
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
            >
              Theo dõi vắng mặt
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="directory" className="space-y-4">
          <StaffDirectoryTable
            staffList={staff.staffList}
            expertStores={staff.expertStores}
            onSelectStaff={staff.setSelectedStaff}
          />
        </TabsContent>

        <TabsContent value="absences" className="space-y-4">
          <StaffAbsenceQuotaTable
            todayIso={staff.todayIso}
            rows={staff.absenceRows}
          />
        </TabsContent>
      </Tabs>

      <StaffDetailSheet
        selectedStaff={staff.selectedStaff}
        expertStores={staff.expertStores}
        onClose={() => staff.setSelectedStaff(null)}
      />
    </div>
  );
}
