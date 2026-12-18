"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, UserPlus } from "lucide-react";
import { ROUTES } from "@/constants/config.constant";

/** Redirect card directing Admin to the real SQL-backed account provisioning screen (/admin/users). */
export function StaffAccountCreateForm() {
  return (
    <div className="max-w-2xl mx-auto p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
          <Briefcase className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
            Cấp Quyền &amp; Tạo Tài Khoản Nhân Sự / Nhà Cung Cấp
          </h2>
          <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
            Mọi tài khoản nhân sự nội bộ và Nhà cung cấp được khởi tạo tập trung tại trang{" "}
            <strong className="text-zinc-800 dark:text-foreground">Quản lý Tài khoản</strong> để đồng bộ hồ sơ chuyên môn và phân quyền truy cập.
          </p>
        </div>
      </div>

      <div className="pt-1">
        <Link
          href={ROUTES.ADMIN_USERS}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs transition-colors shadow-sm"
        >
          <UserPlus className="w-4 h-4" />
          <span>Đi tới Quản lý Tài khoản</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
