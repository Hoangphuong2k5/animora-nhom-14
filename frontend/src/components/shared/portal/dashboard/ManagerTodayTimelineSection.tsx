"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Clock,
  Coffee,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import type { TodayTimelineBookingRow } from "@/policies/dashboardPolicy";

interface ManagerTodayTimelineSectionProps {
  todayIso: string;
  isSunday: boolean;
  rows: TodayTimelineBookingRow[];
}

type TimelineFilter = "all" | "active" | "emergency" | "completed" | "closed";

const STATUS_BADGE: Record<string, string> = {
  "Cần điều phối":
    "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  "Đang làm":
    "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  "Đã đến":
    "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  "Đã xác nhận":
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  "Giữ chỗ":
    "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  "Hoàn thành":
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  "Đã hủy":
    "bg-zinc-200 dark:bg-muted text-zinc-600 dark:text-muted-foreground border-zinc-300 dark:border-border",
  "Không đến":
    "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
};

/**
 * BR-DSH-07 / EC-DSH-01:
 * Bảng Timeline Lịch Hẹn Hôm Nay (phân trang 5 dòng/trang, đúng RBAC QL chỉ xem/điều phối — không nút Check-in/Thu tiền của LT).
 */
export function ManagerTodayTimelineSection({
  todayIso,
  isSunday,
  rows,
}: ManagerTodayTimelineSectionProps) {
  const [filter, setFilter] = useState<TimelineFilter>("all");

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (filter === "all") return true;
      if (filter === "emergency") return r.isEmergencyNeedsCoord;
      if (filter === "active") {
        return (
          r.status === "Giữ chỗ" ||
          r.status === "Đã xác nhận" ||
          r.status === "Đã đến" ||
          r.status === "Đang làm"
        );
      }
      if (filter === "completed") return r.status === "Hoàn thành";
      return (
        r.status === "Đã hủy" ||
        r.status === "Không đến" ||
        r.status === "Hết hạn giữ chỗ"
      );
    });
  }, [rows, filter]);

  const {
    paginatedItems,
    currentPage,
    setCurrentPage,
    totalPages,
  } = usePagination(filteredRows, 5);

  return (
    <section className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <CalendarClock className="w-4 h-4 text-[#FF7F6B] shrink-0" />
              <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
                Timeline Lịch Hẹn Hôm Nay ({formatDateDdMmYyyy(todayIso)})
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-foreground whitespace-nowrap">
                {rows.length} ca
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Theo dõi &amp; điều phối từ cổng Quản lý (thao tác Check-in / Thu tiền thuộc độc quyền Quầy Lễ tân)
            </p>
          </div>

          <Link
            href="/manager/bookings"
            className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 mt-0.5"
          >
            <span>Tất cả lịch hẹn</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-muted text-[11px] font-bold w-fit max-w-full">
          {(
            [
              { id: "all", label: "Tất cả" },
              { id: "active", label: "Đang / Sắp tới" },
              { id: "emergency", label: "Cần điều phối" },
              { id: "completed", label: "Hoàn thành" },
              { id: "closed", label: "Hủy / K.đến" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setFilter(opt.id);
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                filter === opt.id
                  ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                  : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-800 dark:hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {isSunday ? (
        <div className="p-8 rounded-2xl border border-dashed border-zinc-200 dark:border-border bg-zinc-50/70 dark:bg-muted/20 text-center space-y-1.5">
          <Coffee className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B] mx-auto" />
          <div className="text-sm font-bold text-zinc-800 dark:text-foreground">
            Chủ Nhật phòng khám nghỉ cố định
          </div>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground">
            Khung hoạt động chuẩn Animora: Thứ 2 – Thứ 7, 08:00–17:00 (nghỉ trưa 12:00–13:00).
          </p>
        </div>
      ) : paginatedItems.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center text-xs text-zinc-500 dark:text-muted-foreground">
          Không có lịch hẹn nào khớp bộ lọc trong ngày {formatDateDdMmYyyy(todayIso)}.
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-zinc-200/70 dark:border-border">
            <Table>
              <TableHeader>
                <TableRow className="bg-zinc-50/80 dark:bg-muted/40">
                  <TableHead className="text-[11px] font-bold">Giờ / Mã</TableHead>
                  <TableHead className="text-[11px] font-bold">Thú cưng &amp; Khách</TableHead>
                  <TableHead className="text-[11px] font-bold">Dịch vụ &amp; Chuyên viên</TableHead>
                  <TableHead className="text-[11px] font-bold">Kênh / Thanh toán</TableHead>
                  <TableHead className="text-[11px] font-bold">Trạng thái</TableHead>
                  <TableHead className="text-[11px] font-bold text-right">Tra cứu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedItems.map((row) => (
                  <TableRow
                    key={row.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-muted/30 text-xs"
                  >
                    <TableCell className="whitespace-nowrap">
                      <div className="font-mono font-bold text-zinc-900 dark:text-foreground flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#FF7F6B]" />
                        <span>{row.timeSlot}</span>
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 dark:text-muted-foreground">
                        {row.code}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        {row.petName}{" "}
                        <span className="font-normal text-zinc-500 dark:text-muted-foreground">
                          ({row.petSpecies})
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                        {row.ownerName}
                        {row.ownerPhone ? ` · ${row.ownerPhone}` : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-zinc-800 dark:text-foreground flex items-center gap-1.5 flex-wrap">
                        <span>{row.service}</span>
                        {row.isPreferredStaff && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            <Sparkles className="w-2.5 h-2.5" />
                            +10%
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                        {row.staffName}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="font-semibold text-zinc-700 dark:text-foreground">
                        {row.channel === "counter" ? "Quầy LT" : "Online"} ·{" "}
                        {row.amount.toLocaleString("vi-VN")}₫
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                        {row.paymentStatus === "paid"
                          ? "Đã thanh toán"
                          : row.paymentStatus === "partial_fee"
                          ? "Thu phí hủy 30% / giữ chỗ"
                          : row.paymentStatus === "refunded"
                          ? "Đã hoàn tiền"
                          : "Chưa thanh toán"}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          STATUS_BADGE[row.status] ||
                          "bg-zinc-100 text-zinc-700 border-zinc-200"
                        }`}
                      >
                        {row.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Link
                        href={`/manager/bookings?code=${encodeURIComponent(row.code)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6B1F2E]/10 hover:bg-[#6B1F2E]/20 dark:bg-[#FF7F6B]/15 dark:hover:bg-[#FF7F6B]/25 text-[#6B1F2E] dark:text-[#FF7F6B] font-bold text-[11px] transition-colors"
                      >
                        <span>{row.isEmergencyNeedsCoord ? "Điều phối" : "Chi tiết"}</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </>
      )}
    </section>
  );
}
