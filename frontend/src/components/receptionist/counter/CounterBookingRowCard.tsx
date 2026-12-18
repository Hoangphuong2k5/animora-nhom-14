"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  MoreHorizontal,
  PawPrint,
  Phone,
  Pill,
  UserX,
  XCircle,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import type { evaluateCheckinGraceState } from "@/policies/bookingPolicy";
import {
  type ExtendedBooking,
  getBookingPaymentMeta,
  isBookingPaid,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import { getWeightRangeLabel } from "@/data/serviceBookingData";
import type {
  CounterBookingPrescriptionSummary,
  CustomerViolationAssessment,
} from "@/data/receptionistOpsData";

export function isClosedOrExpiredBookingStatus(status: string): boolean {
  return (
    status === "Đã hủy" ||
    status === "Không đến" ||
    status === "Hết hạn giữ chỗ"
  );
}

export function hasActualWeightRecorded(b: ExtendedBooking): boolean {
  return Boolean(
    (typeof b.actualWeightKg === "number" && b.actualWeightKg > 0) ||
      b.weightAdjustmentStatus === "accepted" ||
      b.weightAdjustmentStatus === "declined_returned"
  );
}

interface CounterBookingRowCardProps {
  booking: ExtendedBooking;
  declaredKg: number;
  vetKg: number | null;
  violationInfo: CustomerViolationAssessment;
  overdue15m: boolean;
  graceState: ReturnType<typeof evaluateCheckinGraceState>;
  bookingPrescriptions: CounterBookingPrescriptionSummary[];
  unpaidRx?: CounterBookingPrescriptionSummary;
  hideMoreMenu?: boolean;
  showCashierActions?: boolean;
  onCheckIn: (b: ExtendedBooking) => void;
  onDelay30m: (b: ExtendedBooking) => void;
  onOpenReschedule: (b: ExtendedBooking) => void;
  onOpenCancel: (b: ExtendedBooking) => void;
  onMarkNoShow: (b: ExtendedBooking) => void;
  onOpenWeightModal: (b: ExtendedBooking) => void;
  onOpenCollectRx: (
    b: ExtendedBooking,
    summary: CounterBookingPrescriptionSummary
  ) => void;
  onOpenCollectPayment: (b: ExtendedBooking) => void;
  onOpenWeightRefund: (b: ExtendedBooking) => void;
}

function getStatusVisual(status: string): {
  borderClass: string;
  badgeClass: string;
} {
  if (status === "Hoàn thành") {
    return {
      borderClass: "border-l-emerald-500",
      badgeClass:
        "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    };
  }
  if (status === "Đã đến" || status === "Đang làm") {
    return {
      borderClass: "border-l-amber-500",
      badgeClass:
        "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    };
  }
  if (status === "Cần điều phối") {
    return {
      borderClass: "border-l-orange-500",
      badgeClass:
        "bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/30",
    };
  }
  if (status === "Không đến") {
    return {
      borderClass: "border-l-rose-500",
      badgeClass:
        "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
    };
  }
  if (status === "Đã hủy" || status === "Hết hạn giữ chỗ") {
    return {
      borderClass: "border-l-zinc-300 dark:border-l-zinc-600",
      badgeClass:
        "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-border",
    };
  }
  return {
    borderClass: "border-l-sky-500",
    badgeClass:
      "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25",
  };
}

export function CounterBookingRowCard({
  booking: b,
  declaredKg,
  vetKg,
  violationInfo,
  overdue15m,
  graceState,
  bookingPrescriptions,
  unpaidRx,
  hideMoreMenu = false,
  showCashierActions = false,
  onCheckIn,
  onDelay30m,
  onOpenReschedule,
  onOpenCancel,
  onMarkNoShow,
  onOpenWeightModal,
  onOpenCollectRx,
  onOpenCollectPayment,
  onOpenWeightRefund,
}: CounterBookingRowCardProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  const status = b.status || "Đã xác nhận";
  const paid = isBookingPaid(b);
  const paymentMeta = getBookingPaymentMeta(b);
  const price = b.adjustedPrice ?? b.estimatedPrice ?? b.price ?? 350000;
  const visual = getStatusVisual(status);

  const isWaitingCheckin =
    status === "Mới" || status === "Đã xác nhận";
  const isHoldingPayment = status === "Giữ chỗ";
  const isInClinic = status === "Đã đến" || status === "Đang làm";
  const isCompleted = status === "Hoàn thành";
  const isNoShow = status === "Không đến";
  const isClosedOrExpired =
    status === "Đã hủy" || status === "Hết hạn giữ chỗ";

  const hasRecordedWeight = hasActualWeightRecorded(b);
  const canAdjustWeight =
    !isClosedOrExpired &&
    !isNoShow &&
    status !== "Cần điều phối" &&
    !hasRecordedWeight;
  const canCollectPayment = !isClosedOrExpired && !isNoShow && !paid;

  const showMoreMenu = !hideMoreMenu && isWaitingCheckin;

  const runAndClose = (fn: () => void) => {
    setMoreOpen(false);
    fn();
  };

  return (
    <div
      className={`p-4 rounded-2xl border border-zinc-200/80 dark:border-border border-l-4 ${visual.borderClass} bg-white dark:bg-card hover:shadow-sm transition-all ${
        isClosedOrExpired ? "opacity-85" : ""
      }`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center">
        {/* CỘT 1: Giờ hẹn, Mã đơn & Trạng thái */}
        <div className="lg:col-span-3 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono font-extrabold text-xs text-[#6B1F2E] dark:text-[#FF7F6B]">
              {b.code || b.id}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${visual.badgeClass}`}
            >
              {status}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-base font-extrabold font-mono text-zinc-900 dark:text-foreground">
              {b.timeSlot || "09:00"}
            </span>
            <span className="text-xs text-zinc-500">
              {formatDateDdMmYyyy(b.date)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isClosedOrExpired && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${paymentMeta.badgeClass}`}
              >
                {paymentMeta.badgeLabel}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-500 dark:text-muted-foreground">
              {b.bookingChannel === "counter" ? "Tại quầy" : "Online"}
            </span>
          </div>
        </div>

        {/* CỘT 2: Khách hàng, Thú cưng & Dịch vụ */}
        <div className="lg:col-span-5 space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
            <span className="font-extrabold text-zinc-900 dark:text-foreground">
              {b.fullName}
            </span>
            <span className="text-zinc-500 inline-flex items-center gap-1 font-mono text-[11px]">
              <Phone className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              {b.phone}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-zinc-800 dark:text-zinc-200">
              <PawPrint className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
              {b.petName || "Bé cưng"} ({b.petType})
            </span>
            <span className="text-[11px] text-zinc-500">
              • Khai: <strong>{declaredKg}kg</strong> (
              {getWeightRangeLabel(b.weightRange, "vi")})
              {vetKg && (
                <span className="ml-1 text-amber-600 dark:text-amber-400 font-bold">
                  → Thực tế: {vetKg}kg
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="font-semibold text-zinc-800 dark:text-foreground">
              {b.service}
            </span>
            <span className="font-mono font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
              {price.toLocaleString("vi-VN")}đ
            </span>
            {(!b.items || b.items.length <= 1) && (
              <span className="text-[11px] text-zinc-400">
                • {b.doctorName || b.staffName || "Chưa phân công"}
              </span>
            )}
          </div>

          {/* Chi tiết lộ trình nối tiếp khi đơn có 2+ dịch vụ */}
          {b.items && b.items.length > 1 && (
            <div className="mt-1 space-y-1 p-2 rounded-xl bg-zinc-50/90 dark:bg-muted/40 border border-zinc-200/70 dark:border-border/70">
              {b.items.map((item, idx) => {
                const isCancelledLine = item.status === "cancelled";
                return (
                  <div
                    key={item.id || `${idx}-${item.serviceSlug}`}
                    className={`flex flex-wrap items-center justify-between gap-1.5 text-[11px] ${
                      isCancelledLine
                        ? "line-through text-zinc-400"
                        : "text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="px-1 py-0.2 rounded bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] text-[10px] font-extrabold shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                        {item.startTime}–{item.endTime}
                      </span>
                      <span className="font-bold truncate">
                        {item.serviceName}
                      </span>
                      {item.staffName && (
                        <span className="text-zinc-400 truncate">
                          • {item.staffName}
                        </span>
                      )}
                    </span>
                    <span className="font-mono font-bold shrink-0">
                      {isCancelledLine
                        ? "Đã hủy riêng (0đ)"
                        : `${(item.finalPrice || item.basePrice || 0).toLocaleString("vi-VN")}đ`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Cảnh báo quan trọng (chỉ hiện khi thực sự cần chú ý) */}
          {(paymentMeta.hasWeightTopupDue ||
            paymentMeta.hasWeightRefundDue ||
            b.isPreferredStaff ||
            graceState.state === "grace" ||
            overdue15m ||
            bookingPrescriptions.length > 0 ||
            violationInfo.violationCount > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {paymentMeta.hasWeightTopupDue && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-white">
                  Cần thu bù cân +{paymentMeta.balanceDue.toLocaleString("vi-VN")}đ trước khi hoàn thành
                </span>
              )}
              {paymentMeta.hasWeightRefundDue && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-600 text-white">
                  Cân giảm: cần hoàn lại -{paymentMeta.refundDue.toLocaleString("vi-VN")}đ
                </span>
              )}
              {graceState.state === "grace" && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-white">
                  Ân hạn còn {graceState.graceRemainingMinutes}p
                </span>
              )}
              {overdue15m && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                  Quá 15p chưa Check-in
                </span>
              )}
              {b.isPreferredStaff && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300">
                  Đích danh +10%
                </span>
              )}
              {bookingPrescriptions.length > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                    unpaidRx
                      ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
                      : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  <Pill className="w-3 h-3" />
                  {unpaidRx
                    ? `Đơn thuốc chờ thu (${unpaidRx.lines.length} món • ${unpaidRx.totalAmount.toLocaleString("vi-VN")}đ)`
                    : "Đơn thuốc đã thu tại quầy"}
                </span>
              )}
              {violationInfo.violationCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {violationInfo.violationCount} vi phạm
                </span>
              )}
            </div>
          )}

          {b.internalNote && (
            <div className="text-[11px] text-zinc-500 dark:text-muted-foreground bg-zinc-50 dark:bg-muted/40 px-2.5 py-1 rounded-lg border border-zinc-100 dark:border-border/70">
              Ghi chú: {b.internalNote}
            </div>
          )}
        </div>

        {/* CỘT 3: 1–2 nút hành động chính + Menu Khác gọn gàng */}
        <div className="lg:col-span-4 flex flex-wrap items-center lg:justify-end gap-2 pt-2.5 lg:pt-0 border-t lg:border-t-0 border-zinc-100 dark:border-border">
          {/* Primary CTA theo trạng thái */}
          {isWaitingCheckin && (
            <button
              type="button"
              onClick={() => (canAdjustWeight ? onOpenWeightModal(b) : onCheckIn(b))}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{canAdjustWeight ? "Check-in & Cân thực tế" : "Check-in"}</span>
            </button>
          )}

          {isHoldingPayment && (
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 italic px-2">
              Đang giữ chỗ 10p • Chờ thanh toán
            </span>
          )}

          {isNoShow && (
            <span className="text-[11px] font-semibold text-rose-500/90 dark:text-rose-400 italic px-2">
              Không đến • Đã nhả slot
            </span>
          )}

          {unpaidRx && showCashierActions && !isClosedOrExpired && !isNoShow && (
            <button
              type="button"
              onClick={() => onOpenCollectRx(b, unpaidRx)}
              className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Pill className="w-3.5 h-3.5" />
              <span>
                {paid
                  ? `Thu tiền thuốc (${unpaidRx.totalAmount.toLocaleString("vi-VN")}đ)`
                  : `Thu riêng thuốc (${unpaidRx.totalAmount.toLocaleString("vi-VN")}đ)`}
              </span>
            </button>
          )}

          {canCollectPayment &&
            !isWaitingCheckin &&
            (showCashierActions || paymentMeta.hasWeightTopupDue) && (
            <button
              type="button"
              onClick={() => onOpenCollectPayment(b)}
              className="px-3.5 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#581825] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {unpaidRx
                  ? `Thu ${paymentMeta.hasWeightTopupDue ? "bù + Thuốc" : "DV + Thuốc"} (${((paymentMeta.hasWeightTopupDue ? paymentMeta.balanceDue : price) + unpaidRx.totalAmount).toLocaleString("vi-VN")}đ)`
                  : paymentMeta.hasWeightTopupDue
                    ? `Thu bù cân (+${paymentMeta.balanceDue.toLocaleString("vi-VN")}đ)`
                    : "Đã thu & Xuất HĐ"}
              </span>
            </button>
          )}

          {isClosedOrExpired && (
            <span className="text-[11px] font-semibold text-zinc-400 italic px-2">
              Đã đóng • Đã nhả slot
            </span>
          )}

          {paymentMeta.hasWeightRefundDue && showCashierActions && !isClosedOrExpired && !isNoShow && (
            <button
              type="button"
              onClick={() => onOpenWeightRefund(b)}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Hoàn chênh lệch ({paymentMeta.refundDue.toLocaleString("vi-VN")}đ)</span>
            </button>
          )}

          {isCompleted && paid && !unpaidRx && !paymentMeta.hasWeightRefundDue && (
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 px-2 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Đã hoàn tất &amp; thu đủ
            </span>
          )}

          {/* Menu thao tác phụ gọn gàng (ẩn ở Chờ thu tiền, Hoàn thành và Không đến) */}
          {showMoreMenu && (
            <Popover open={moreOpen} onOpenChange={setMoreOpen}>
            <PopoverTrigger
              type="button"
              aria-label="Thao tác khác"
              className="px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-muted/60 hover:bg-zinc-100 dark:hover:bg-muted text-zinc-700 dark:text-zinc-200 font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
              <span>Khác</span>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-56 p-1.5 rounded-2xl shadow-lg text-xs"
            >
              <div className="space-y-0.5">
                {isWaitingCheckin && (
                  <>
                    <button
                      type="button"
                      onClick={() => runAndClose(() => onDelay30m(b))}
                      className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-muted text-left font-semibold text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-sky-600" />
                      <span>Dời lịch +30 phút</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runAndClose(() => onOpenReschedule(b))}
                      className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-muted text-left font-semibold text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Đổi ngày / giờ hẹn</span>
                    </button>
                  </>
                )}

                {canCollectPayment && isWaitingCheckin && (
                  <button
                    type="button"
                    onClick={() => runAndClose(() => onOpenCollectPayment(b))}
                    className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-muted text-left font-semibold text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                    <span>Thu tiền trước &amp; Xuất HĐ</span>
                  </button>
                )}

                {isWaitingCheckin && (
                  <>
                    <div className="my-1 border-t border-zinc-100 dark:border-border" />
                    <button
                      type="button"
                      onClick={() => runAndClose(() => onOpenCancel(b))}
                      className="w-full px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Hủy lịch tại quầy</span>
                    </button>
                    {b.bookingMode !== "walk_in_now" && (
                      <button
                        type="button"
                        onClick={() => runAndClose(() => onMarkNoShow(b))}
                        className="w-full px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Đánh dấu Không đến (&gt;15p)</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </PopoverContent>
            </Popover>
          )}
        </div>
      </div>
    </div>
  );
}
