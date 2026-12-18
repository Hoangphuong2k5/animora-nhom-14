"use client";

import React from "react";
import {
  AlertTriangle,
  CalendarCheck,
  ChevronDown,
  ChevronsUpDown,
  ChevronUp,
  Clock,
  Phone,
  Star,
  Timer,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import { getWeightRangeLabel } from "@/data/serviceBookingData";
import {
  evaluateCheckinGraceState,
  evaluateOnlineHoldCountdown,
} from "@/policies/bookingPolicy";
import type { BookingStatus } from "@/types";
import {
  type ExtendedBooking,
  getBookingPaymentMeta,
  getBookingStatusBadgeClass,
  getDisplayBookingStatus,
  resolveBookingPetPhoto,
} from "./bookingsTypesAndData";

export type BookingSortKey = "code" | "client" | "pet" | "time";

interface BookingsTableProps {
  readOnly?: boolean;
  now?: Date | null;
  totalFilteredCount: number;
  bookings: ExtendedBooking[];
  sortKey: BookingSortKey | null;
  sortOrder: "asc" | "desc";
  onToggleSort: (key: BookingSortKey) => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSelectBooking: (booking: ExtendedBooking) => void;
  onQuickConfirm?: (id: string, status: BookingStatus) => void;
}

/** Shared sortable, paginated bookings table with live 10m hold countdown & 15m check-in grace warning. */
export function BookingsTable({
  readOnly = false,
  now = null,
  totalFilteredCount,
  bookings,
  sortKey,
  sortOrder,
  onToggleSort,
  currentPage,
  totalPages,
  onPageChange,
  onSelectBooking,
}: BookingsTableProps) {
  const renderSortIcon = (key: BookingSortKey) => {
    if (sortKey !== key) return <ChevronsUpDown className="w-3 h-3 opacity-35" />;
    return sortOrder === "asc" ? (
      <ChevronUp className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
    );
  };

  return (
    <div className="p-3 sm:p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
      {totalFilteredCount === 0 ? (
        <div className="py-16 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-muted flex items-center justify-center mx-auto text-zinc-400">
            <CalendarCheck className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-zinc-600 dark:text-muted-foreground">
            Chưa có dữ liệu lịch hẹn phù hợp với bộ lọc
          </p>
        </div>
      ) : (
        <>
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                {(
                  [
                    { key: "code", label: "Mã lịch" },
                    { key: "client", label: "Khách hàng" },
                    { key: "pet", label: "Thú cưng" },
                  ] as const
                ).map((col) => (
                  <TableHead
                    key={col.key}
                    onClick={() => onToggleSort(col.key)}
                    className="py-2.5 px-1 text-zinc-500 dark:text-muted-foreground uppercase tracking-wide font-semibold text-[10.5px] cursor-pointer select-none hover:text-zinc-900 dark:hover:text-foreground whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      <span>{col.label}</span>
                      {renderSortIcon(col.key)}
                    </div>
                  </TableHead>
                ))}
                <TableHead className="py-2.5 px-1 text-zinc-500 dark:text-muted-foreground uppercase tracking-wide font-semibold text-[10.5px] whitespace-nowrap">
                  Dịch vụ
                </TableHead>
                <TableHead className="py-2.5 px-1 text-zinc-500 dark:text-muted-foreground uppercase tracking-wide font-semibold text-[10.5px] whitespace-nowrap">
                  Chuyên viên
                </TableHead>
                <TableHead
                  onClick={() => onToggleSort("time")}
                  className="py-2.5 px-1 text-zinc-500 dark:text-muted-foreground uppercase tracking-wide font-semibold text-[10.5px] cursor-pointer select-none hover:text-zinc-900 dark:hover:text-foreground whitespace-nowrap"
                >
                  <div className="flex items-center gap-0.5">
                    <span>Giờ hẹn</span>
                    {renderSortIcon("time")}
                  </div>
                </TableHead>
                <TableHead className="py-2.5 px-1 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wide font-semibold text-[10.5px] whitespace-nowrap">
                  Thanh toán
                </TableHead>
                <TableHead className="py-2.5 px-1 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wide font-semibold text-[10.5px] whitespace-nowrap">
                  Trạng thái
                </TableHead>
                <TableHead className="py-2.5 px-1 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wide font-semibold text-[10.5px] whitespace-nowrap">
                  {readOnly ? "Chi tiết" : "Thao tác"}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
              {bookings.map((b, idx) => {
                const status = getDisplayBookingStatus(b);
                const badgeClasses = getBookingStatusBadgeClass(status);

                const petSubtitle = [
                  b.petBreed || b.petType,
                  b.petWeight ||
                    (b.weightRange ? getWeightRangeLabel(b.weightRange, "vi") : ""),
                ]
                  .filter(Boolean)
                  .join(" · ");

                const { badgeLabel, badgeClass, isOnline } = getBookingPaymentMeta(b);
                const holdCountdown = now ? evaluateOnlineHoldCountdown(b, now) : null;
                const graceState = now ? evaluateCheckinGraceState(b, now) : null;
                const itemCount = Array.isArray(b.items) ? b.items.length : 0;

                return (
                  <TableRow
                    key={b.id || idx}
                    onClick={() => onSelectBooking(b)}
                    className={`border-zinc-100 dark:border-border/60 transition-colors group cursor-pointer ${
                      status === "Cần điều phối"
                        ? "bg-rose-50/45 dark:bg-rose-950/15 hover:bg-rose-50/80 dark:hover:bg-rose-950/25"
                        : "hover:bg-zinc-50 dark:hover:bg-muted/40"
                    }`}
                  >
                    <TableCell className="py-3 px-1">
                      <div
                        className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] max-w-[112px] truncate"
                        title={b.code || `BK-${b.id?.slice(0, 5) || idx + 101}`}
                      >
                        {b.code || `BK-${b.id?.slice(0, 5) || idx + 101}`}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1">
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded whitespace-nowrap ${
                            isOnline
                              ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                              : "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {isOnline ? "Online" : "Quầy"}
                        </span>
                        {b.bookingMode === "walk_in_now" && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            Làm ngay
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-1">
                      <div
                        className="font-bold text-zinc-900 dark:text-foreground max-w-[105px] truncate"
                        title={b.fullName}
                      >
                        {b.fullName}
                      </div>
                      <div className="text-[10.5px] text-zinc-400 flex items-center gap-0.5 whitespace-nowrap">
                        <Phone className="w-2.5 h-2.5 text-[#FF7F6B] shrink-0" />
                        <span>{b.phone}</span>
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-1">
                      <div className="flex items-center gap-1.5">
                        <img
                          src={resolveBookingPetPhoto(b)}
                          alt={b.petName || "Bé cưng"}
                          className="w-7 h-7 rounded-lg object-cover shrink-0 border border-zinc-200 dark:border-border"
                        />
                        <div className="min-w-0">
                          <div
                            className="font-bold text-zinc-900 dark:text-foreground truncate max-w-[78px]"
                            title={b.petName || "Bé cưng"}
                          >
                            {b.petName || "Bé cưng"}
                          </div>
                          <div
                            className="text-[10.5px] text-zinc-400 truncate max-w-[78px]"
                            title={petSubtitle}
                          >
                            {petSubtitle}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-1">
                      <div
                        className="font-bold text-zinc-900 dark:text-foreground max-w-[115px] truncate"
                        title={b.service}
                      >
                        {b.service}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mt-0.5">
                        {b.emergencyResolution === "pa1_reassigned" &&
                          typeof b.pa1OriginalTotalPrice === "number" &&
                          b.pa1OriginalTotalPrice >
                            (b.price || b.estimatedPrice || 0) && (
                            <span className="text-[10px] line-through text-zinc-400">
                              {b.pa1OriginalTotalPrice.toLocaleString("vi-VN")}₫
                            </span>
                          )}
                        <span className="text-[11px] font-semibold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                          {(b.price || b.estimatedPrice || 300000).toLocaleString("vi-VN")}₫
                        </span>
                        {b.emergencyResolution === "pa1_reassigned" && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            PA1 -15%
                          </span>
                        )}
                        {itemCount > 1 && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 whitespace-nowrap">
                            {itemCount} DV
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-1 text-zinc-500 font-medium">
                      <div
                        className="max-w-[110px] truncate text-zinc-700 dark:text-foreground/85"
                        title={b.staffName || b.doctorName || "BS. Nguyễn Văn Tuấn Anh"}
                      >
                        {b.staffName || b.doctorName || "BS. Nguyễn Văn Tuấn Anh"}
                      </div>
                      {b.isPreferredStaff &&
                        b.emergencyResolution !== "pa1_reassigned" && (
                          <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            +10% Đích danh
                          </span>
                        )}
                    </TableCell>

                    <TableCell className="py-3 px-1 whitespace-nowrap">
                      <div className="font-bold text-zinc-900 dark:text-foreground text-[11.5px]">
                        {b.timeSlot || b.startTime || "09:00"}
                      </div>
                      <div className="text-[10.5px] text-zinc-400">
                        {formatDateDdMmYyyy(b.date)}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-1 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${badgeClass}`}
                      >
                        {badgeLabel}
                      </span>
                    </TableCell>

                    <TableCell className="py-3 px-1 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap ${badgeClasses}`}
                        >
                          {status}
                        </span>

                        {/* Đếm ngược 10 phút Giữ chỗ Online (BR-BKG-08) */}
                        {holdCountdown?.isHold && !holdCountdown.isExpired && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[9.5px] font-bold whitespace-nowrap">
                            <Timer className="w-2.5 h-2.5 shrink-0" />
                            {holdCountdown.formattedMmSs}
                          </span>
                        )}

                        {/* Cảnh báo Ân hạn 15 phút & Quá 15p chưa Check-in */}
                        {graceState?.state === "grace" && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold whitespace-nowrap">
                            <Clock className="w-2.5 h-2.5 shrink-0" />
                            Ân hạn {graceState.graceRemainingMinutes}p
                          </span>
                        )}
                        {graceState?.state === "overdue_15m" && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-600/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[9.5px] font-bold whitespace-nowrap">
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            Quá 15p Check-in
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-1 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBooking(b);
                        }}
                        className={`inline-flex items-center justify-center whitespace-nowrap px-2.5 py-1 rounded-xl border font-bold text-[11px] transition-colors cursor-pointer shrink-0 ${
                          status === "Cần điều phối"
                            ? "bg-rose-600 hover:bg-rose-700 text-white border-rose-600"
                            : "bg-zinc-100 hover:bg-zinc-200 dark:bg-[#222735] dark:hover:bg-[#2C3347] border-zinc-200/80 dark:border-[#343C52] text-zinc-700 dark:text-[#F4F5F8]"
                        }`}
                      >
                        {status === "Cần điều phối" && !readOnly ? "Điều phối" : "Chi tiết"}
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={onPageChange}
          />
        </>
      )}
    </div>
  );
}
