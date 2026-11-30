"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import type { PlannedBookingReassignment } from "@/utils/clinicalSync";

export interface EmergencyCreatedBannerData {
  staffName: string;
  role: "vet" | "care" | "receptionist";
  date: string;
  autoReassigned: PlannedBookingReassignment[];
  needsCoordination: PlannedBookingReassignment[];
  exceedsMonthlyLeaveLimit?: boolean;
  mergedPendingLeave?: boolean;
  coverStaffName?: string;
  invalidatedSupplementalCount?: number;
}

interface ImpactedAppointmentsBannerProps {
  data: EmergencyCreatedBannerData;
  onDismiss: () => void;
}

export function ImpactedAppointmentsBanner({
  data,
  onDismiss,
}: ImpactedAppointmentsBannerProps) {
  const {
    staffName,
    role,
    date,
    autoReassigned,
    needsCoordination,
    exceedsMonthlyLeaveLimit,
    mergedPendingLeave,
    coverStaffName,
    invalidatedSupplementalCount = 0,
  } = data;

  return (
    <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/85 dark:bg-amber-950/30 text-xs space-y-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-200 flex-wrap">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>
              {role === "receptionist"
                ? `Đã tạo hộ Nghỉ gấp Lễ tân cho ${staffName} ngày ${formatDateDdMmYyyy(date)} (không khóa slot khách)`
                : `Đã khóa lịch Nghỉ đột xuất của ${staffName} ngày ${formatDateDdMmYyyy(date)}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {exceedsMonthlyLeaveLimit && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                <AlertTriangle className="w-3 h-3" />
                Vượt hạn mức 4 ngày/tháng (Nghỉ không lương)
              </span>
            )}
            {mergedPendingLeave && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                Đã gộp từ đơn chờ duyệt cùng ngày (không trừ đúp quỹ)
              </span>
            )}
            {coverStaffName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                <UserCheck className="w-3 h-3" />
                Trực quầy thay: {coverStaffName}
              </span>
            )}
            {invalidatedSupplementalCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200/80 text-zinc-800 dark:bg-muted dark:text-zinc-200">
                Đã vô hiệu {invalidatedSupplementalCount} Ca bổ sung cùng ngày (EC-02)
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
        >
          Đóng
        </button>
      </div>

      {role === "receptionist" ? (
        <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
          Đã đồng bộ cảnh báo trống quầy sang Lịch làm việc và gửi thông báo tới cổng Lễ tân. Lịch hẹn khách hàng vẫn nhận bình thường.
        </p>
      ) : (
        <div className="space-y-2.5">
          {autoReassigned.length > 0 && (
            <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 space-y-1.5">
              <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Đã tự động chuyển {autoReassigned.length} lịch tự gán sang đồng nghiệp ít ca nhất:
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {autoReassigned.map((a) => (
                  <Link
                    key={a.bookingId || a.bookingCode}
                    href={`/manager/bookings?code=${encodeURIComponent(a.bookingCode)}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-card border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-zinc-800 dark:text-zinc-200 hover:border-emerald-500 transition-colors"
                  >
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {a.bookingCode}
                    </span>
                    <span className="text-zinc-400">({a.startTime})</span>
                    <ArrowRight className="w-3 h-3 text-zinc-400" />
                    <span className="font-bold">{a.toStaffName}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {needsCoordination.length > 0 ? (
            <div className="p-2.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {needsCoordination.length} lịch hẹn chuyển trạng thái &ldquo;Cần điều phối&rdquo; (hạn phản hồi 24h):
                  </span>
                </div>
                <Link
                  href="/manager/bookings?status=emergency"
                  className="px-3 py-1 rounded-xl bg-[#6B1F2E] text-white font-bold text-[11px] hover:bg-[#521723] transition-colors"
                >
                  Mở danh sách Cần điều phối →
                </Link>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {needsCoordination.map((a) => (
                  <Link
                    key={a.bookingId || a.bookingCode}
                    href={`/manager/bookings?code=${encodeURIComponent(a.bookingCode)}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-800 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                  >
                    <span className="font-mono">{a.bookingCode}</span>
                    <span className="text-zinc-500 font-normal">
                      ({a.startTime} • {a.isPreferredStaff ? "Đích danh +10%" : "Hết người thay"})
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            autoReassigned.length === 0 && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                Ngày này chưa có lịch hẹn khách hàng nào bị ảnh hưởng — slot đã được khóa an toàn.
              </p>
            )
          )}
        </div>
      )}
    </div>
  );
}
