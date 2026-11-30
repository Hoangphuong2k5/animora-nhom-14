"use client";

import React, { useMemo } from "react";
import { CalendarClock, Info, Users } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import type { DoctorPerformanceRow } from "./financeTypesAndData";

interface FinanceDoctorPerformanceTabProps {
  rows: DoctorPerformanceRow[];
  periodLabel: string;
}

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

/**
 * Tab 3: Hiệu suất Bác sĩ & NVCS + Công suất lịch hẹn (Màn hình Dashboard #2 v1.5).
 * Gắn nhãn rõ ràng "Chỉ tham khảo điều phối — tuyệt đối không dùng để tính lương".
 */
export function FinanceDoctorPerformanceTab({
  rows,
  periodLabel,
}: FinanceDoctorPerformanceTabProps) {
  const totals = useMemo(() => {
    const totalBookings = rows.reduce((s, r) => s + r.totalBookings, 0);
    const completedCount = rows.reduce((s, r) => s + r.completedCount, 0);
    const avgCompletion =
      totalBookings > 0 ? Math.round((completedCount / totalBookings) * 100) : 0;
    const avgUtil =
      rows.length > 0
        ? Math.round(
            rows.reduce((s, r) => s + r.estimatedUtilizationPct, 0) /
              rows.length
          )
        : 0;
    return { totalBookings, completedCount, avgCompletion, avgUtil };
  }, [rows]);

  const page = usePagination(rows, 5);

  return (
    <div className="space-y-5">
      {/* Disclaimer bắt buộc theo Animora v1.5 Phần IV.1 & IV.2 */}
      <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/8 dark:bg-amber-500/10 flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
        <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <strong className="font-bold">
            Chỉ tham khảo điều phối — không dùng để tự tính lương:
          </strong>{" "}
          Số liệu thống kê số ca và công suất lịch hẹn (theo lịch cố định{" "}
          <span className="font-semibold">T2–T7 · 08:00–17:00</span>, trừ giờ
          nghỉ trưa <span className="font-semibold">12:00–13:00</span>) chỉ phục
          vụ Quản lý cân đối nhân sự. Hệ thống Animora không tự động tính
          lương từ số ca.
        </div>
      </div>

      {/* 3 thẻ chỉ số tổng quan hiệu suất */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Tổng lịch phân bổ ({periodLabel})
          </span>
          <div className="mt-1 text-xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {totals.totalBookings}{" "}
            <span className="text-xs font-medium text-zinc-500">lịch hẹn</span>
          </div>
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
            {totals.completedCount} ca đã hoàn thành
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Tỷ lệ hoàn thành trung bình
          </span>
          <div className="mt-1 text-xl font-heading font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
            {totals.avgCompletion}%
          </div>
          <span className="text-xs text-zinc-500">
            Tính trên 3 Bác sĩ &amp; 2 NV Chăm sóc
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Công suất khung giờ ước tính
          </span>
          <div className="mt-1 text-xl font-heading font-extrabold text-sky-600 dark:text-sky-400">
            {totals.avgUtil}%
          </div>
          <span className="text-xs text-zinc-500">
            7 slot/ngày làm việc · Nghỉ cố định Chủ Nhật
          </span>
        </div>
      </div>

      {/* Bảng chi tiết từng Bác sĩ / NV Chăm sóc */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <Users className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              Hiệu Suất Bác Sĩ &amp; Nhân Viên Chăm Sóc
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Tổng hợp trực tiếp từ dữ liệu lịch hẹn sống trong kỳ {periodLabel}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
            <CalendarClock className="w-3.5 h-3.5" />
            {rows.length} chuyên viên cốt lõi
          </span>
        </div>

        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Chuyên viên
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Tổng lịch
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Hoàn thành
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Đang / Sắp tới
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Hủy / Không đến
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Tỷ lệ xong
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Công suất ước tính
              </TableHead>
              <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Doanh thu ca (tham khảo)
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
            {page.paginatedItems.map((row) => (
              <TableRow
                key={row.staffId}
                className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60"
              >
                <TableCell className="py-3.5 px-3">
                  <div className="font-bold text-zinc-900 dark:text-foreground">
                    {row.staffName}
                  </div>
                  <span
                    className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      row.roleLabel === "Bác sĩ thú y"
                        ? "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]"
                        : "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                    }`}
                  >
                    {row.roleLabel}
                  </span>
                </TableCell>
                <TableCell className="py-3.5 px-3 text-center font-bold text-zinc-900 dark:text-foreground">
                  {row.totalBookings}
                </TableCell>
                <TableCell className="py-3.5 px-3 text-center">
                  <span className="inline-block px-2 py-0.5 rounded-full font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                    {row.completedCount}
                  </span>
                </TableCell>
                <TableCell className="py-3.5 px-3 text-center font-semibold text-sky-600 dark:text-sky-400">
                  {row.activeCount}
                </TableCell>
                <TableCell className="py-3.5 px-3 text-center">
                  <span className="text-zinc-600 dark:text-zinc-300">
                    {row.cancelledCount} hủy
                  </span>
                  {row.noShowCount > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-600 dark:text-rose-400">
                      {row.noShowCount} vắng
                    </span>
                  )}
                </TableCell>
                <TableCell className="py-3.5 px-3 text-center font-bold">
                  {row.completionRatePct}%
                </TableCell>
                <TableCell className="py-3.5 px-3 min-w-[140px]">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-zinc-100 dark:bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6B1F2E] dark:bg-[#FF7F6B] transition-all"
                        style={{
                          width: `${Math.max(4, row.estimatedUtilizationPct)}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono font-bold text-[11px] w-9 text-right">
                      {row.estimatedUtilizationPct}%
                    </span>
                  </div>
                </TableCell>
                <TableCell className="py-3.5 px-3 text-right font-extrabold text-zinc-900 dark:text-foreground whitespace-nowrap">
                  {fmtVnd(row.generatedServiceRevenue)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <TablePagination
          currentPage={page.currentPage}
          totalPages={page.totalPages}
          onPageChange={page.setCurrentPage}
        />
      </div>
    </div>
  );
}
