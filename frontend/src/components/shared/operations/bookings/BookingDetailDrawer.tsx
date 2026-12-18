"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Dog,
  ExternalLink,
  Pill,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  Star,
  Ticket,
  Timer,
  User,
  XCircle,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateDdMmYyyy, formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { getWeightRangeLabel } from "@/data/serviceBookingData";
import { evaluateCustomerViolationStatus } from "@/data/receptionist/violationOps";
import type { SubordinateStaffRow } from "@/services/animora/managerApi";
import {
  computePa1PriceBreakdown,
  evaluateCheckinGraceState,
  evaluateEmergencyDeadline24h,
  evaluateOnlineHoldCountdown,
  generateEmergencyVoucherCode,
  normalizePa1BookingPricing,
} from "@/policies/bookingPolicy";
import { getIsoDateLocal } from "@/components/admin/schedule/scheduleData";
import {
  type ExtendedBooking,
  getBookingPaymentMeta,
  getBookingStatusBadgeClass,
  getDisplayBookingStatus,
  isBookingFinalized,
  RESCHEDULE_SLOTS,
} from "./bookingsTypesAndData";

export interface EmergencyResolvePayload {
  id: string;
  resolution: "pa1_reassigned" | "pa2_rescheduled" | "cancelled_refund";
  replacementStaffId?: string;
  pa2Date?: string;
  pa2Slot?: string;
  isAutoDefault24h?: boolean;
}

interface BookingDetailDrawerProps {
  readOnly?: boolean;
  canCoordinateEmergency?: boolean;
  now?: Date | null;
  allBookings?: ExtendedBooking[];
  liveStaffRows?: SubordinateStaffRow[];
  selectedBooking: ExtendedBooking | null;
  onClose: () => void;
  onEmergencyResolve?: (payload: EmergencyResolvePayload) => void;
}

function getNextWorkingDayIso(baseDateIso?: string): string {
  const base = baseDateIso
    ? new Date(`${baseDateIso}T00:00:00`)
    : new Date();
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
  if (next.getDay() === 0) next.setDate(next.getDate() + 1);
  return getIsoDateLocal(next);
}

/** 360-degree Booking Detail Drawer: RBAC-compliant v1.5 oversight, Multi-Service items, Violation, Weight & Full PA1/PA2/24h Coordination. */
export function BookingDetailDrawer({
  canCoordinateEmergency = false,
  now = null,
  allBookings = [],
  liveStaffRows = [],
  selectedBooking,
  onClose,
  onEmergencyResolve,
}: BookingDetailDrawerProps) {
  const [replacementStaffId, setReplacementStaffId] = useState<string>("");
  const [pa2Date, setPa2Date] = useState<string>("");
  const [pa2Slot, setPa2Slot] = useState<string>(RESCHEDULE_SLOTS[0]);

  const effectiveNow = useMemo(() => now ?? new Date(), [now]);

  // Xác định danh sách đồng nghiệp CÙNG VAI TRÒ đang rảnh từ SQL Server cho PA1 (BR-BKG-04 & BR-BKG-06)
  const pa1Allocation = useMemo(() => {
    if (!selectedBooking) return null;
    const isVetBooking =
      selectedBooking.staffRole === "BS" ||
      selectedBooking.doctorId?.startsWith("exp-vet-") ||
      (selectedBooking.service || "").toLowerCase().includes("khám") ||
      (selectedBooking.service || "").toLowerCase().includes("tiêm") ||
      (selectedBooking.service || "").toLowerCase().includes("nha khoa");
    const startRaw = (selectedBooking.startTime || selectedBooking.timeSlot || "09:00")
      .split(" - ")[0]
      .trim()
      .slice(0, 5);
    const endRaw = (selectedBooking.endTime || "10:00").slice(0, 5);

    if (liveStaffRows.length > 0) {
      const targetRole = isVetBooking ? "BS" : "NVCS";
      const sameRolePeers = liveStaffRows.filter(
        (s) =>
          s.staff_role === targetRole &&
          Boolean(s.is_active) &&
          String(s.user_id) !== String(selectedBooking.doctorId || "")
      );
      const dayActiveBookings = allBookings.filter(
        (b) =>
          b.id !== selectedBooking.id &&
          b.date === selectedBooking.date &&
          b.status !== "Đã hủy" &&
          b.status !== "Không đến" &&
          b.status !== "Hết hạn giữ chỗ"
      );

      const availablePool = sameRolePeers
        .filter((peer) => {
          const peerIdStr = String(peer.user_id);
          const hasOverlap = dayActiveBookings.some((b) => {
            if (String(b.doctorId || "") !== peerIdStr) return false;
            const bStart = (b.startTime || b.timeSlot || "09:00").split(" - ")[0].trim().slice(0, 5);
            const bEnd = (b.endTime || "10:00").slice(0, 5);
            return bStart < endRaw && bEnd > startRaw;
          });
          return !hasOverlap;
        })
        .map((peer) => {
          const peerIdStr = String(peer.user_id);
          const dailyCount = dayActiveBookings.filter(
            (b) => String(b.doctorId || "") === peerIdStr
          ).length;
          return {
            expertId: peerIdStr,
            name: peer.full_name,
            dailyCount,
          };
        })
        .sort((a, b) => a.dailyCount - b.dailyCount);

      return { availablePool };
    }

    return { availablePool: [] };
  }, [allBookings, liveStaffRows, selectedBooking]);

  const resolvedReplacementId =
    replacementStaffId &&
    pa1Allocation?.availablePool.some((c) => c.expertId === replacementStaffId)
      ? replacementStaffId
      : pa1Allocation?.availablePool[0]?.expertId || "";

  const resolvedPa2Date = pa2Date || getNextWorkingDayIso(selectedBooking?.date);

  const violationAssessment = useMemo(() => {
    if (!selectedBooking) return null;
    return evaluateCustomerViolationStatus(
      selectedBooking.phone,
      allBookings,
      effectiveNow
    );
  }, [allBookings, effectiveNow, selectedBooking]);

  const medicalWeightKg = selectedBooking?.medicalWeightKg ?? null;

  if (!selectedBooking) {
    return (
      <Sheet open={false} onOpenChange={() => onClose()}>
        <SheetContent side="right" />
      </Sheet>
    );
  }

  const booking = normalizePa1BookingPricing(selectedBooking);
  const displayStatus = getDisplayBookingStatus(booking);
  const paymentMeta = getBookingPaymentMeta(booking);
  const holdCountdown = evaluateOnlineHoldCountdown(booking, effectiveNow);
  const graceState = evaluateCheckinGraceState(booking, effectiveNow);
  const deadline24h = evaluateEmergencyDeadline24h(booking, effectiveNow);
  const pa1Preview = computePa1PriceBreakdown({
    totalPrice: booking.price || booking.estimatedPrice || 350000,
    isPreferredStaff: booking.isPreferredStaff,
    preferredStaffSurcharge: booking.preferredStaffSurcharge,
  });
  const previewVoucherCode = generateEmergencyVoucherCode(booking.code);

  const showEmergencyBox = Boolean(
    canCoordinateEmergency &&
      onEmergencyResolve &&
      displayStatus === "Cần điều phối" &&
      !booking.emergencyResolution &&
      !isBookingFinalized(booking)
  );

  const isPa1Applied = booking.emergencyResolution === "pa1_reassigned";
  const totalPrice = booking.price || booking.estimatedPrice || 350000;
  const voucherDiscount = Number(booking.voucherDiscountAmount ?? 0);
  const preferredSurcharge = isPa1Applied
    ? 0
    : booking.preferredStaffSurcharge ||
      (booking.isPreferredStaff ? Math.round(totalPrice - totalPrice / 1.1) : 0);
  const pa1RefundedPreferred = isPa1Applied
    ? booking.pa1RefundedPreferredSurcharge ?? 0
    : 0;
  const pa1Discount15 = isPa1Applied
    ? booking.pa1CompensationDiscount15 ?? 0
    : 0;
  const baseServicePrice =
    isPa1Applied && typeof booking.pa1OriginalBasePrice === "number"
      ? booking.pa1OriginalBasePrice
      : typeof booking.subtotalBeforeVoucher === "number" &&
          booking.subtotalBeforeVoucher > 0
        ? booking.subtotalBeforeVoucher
        : Math.max(
            0,
            totalPrice +
              voucherDiscount -
              preferredSurcharge -
              (booking.surcharge || 0)
          );

  return (
    <Sheet
      open={Boolean(selectedBooking)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-xl p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
              {selectedBooking.code || `BK-${selectedBooking.id?.slice(0, 5)}`}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getBookingStatusBadgeClass(
                displayStatus
              )}`}
            >
              {displayStatus}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${paymentMeta.badgeClass}`}
            >
              {paymentMeta.badgeLabel}
            </span>
          </div>
          <SheetTitle className="text-base font-bold text-zinc-900 dark:text-foreground mt-1">
            Hồ Sơ Lịch Hẹn &amp; Dịch Vụ
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Kênh:{" "}
            <strong>
              {paymentMeta.isOnline
                ? "Online (Khách tự đặt)"
                : `Tại quầy (${selectedBooking.createdByName || "Lễ tân"})`}
            </strong>{" "}
            · Chế độ:{" "}
            <strong>
              {selectedBooking.bookingMode === "walk_in_now"
                ? "Làm ngay tại quầy"
                : "Hẹn giờ"}
            </strong>
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-4 text-xs">
            {/* Cảnh báo Live: Đếm ngược 10p Giữ chỗ hoặc Quá 15p chưa Check-in */}
            {holdCountdown.isHold && !holdCountdown.isExpired && (
              <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  <Timer className="w-4 h-4 shrink-0" />
                  <span>Đơn Online trả trước đang giữ chỗ (tối đa 10 phút)</span>
                </div>
                <span className="font-mono text-sm font-extrabold">
                  {holdCountdown.formattedMmSs}
                </span>
              </div>
            )}

            {graceState.state === "grace" && (
              <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    Đang trong ân hạn Check-in (còn {graceState.graceRemainingMinutes} phút / 15 phút)
                  </div>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    Lễ tân có thể <strong>Check-in</strong> hoặc <strong>Dời 30 phút</strong> (tối đa 1 lần/đơn). Quá 15 phút hệ thống sẽ tự động chuyển <strong>Không đến</strong> và nhả slot.
                  </p>
                </div>
              </div>
            )}

            {displayStatus === "Không đến" && (
              <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    Khách không đến (Quá 15 phút ân hạn · Đã nhả slot)
                  </div>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    Nếu khách đến muộn có lý do chính đáng, Lễ tân tại <code>/receptionist</code> có thể bấm <strong>Hoàn tác Không đến</strong> (bắt buộc nhập lý do + ghi Audit Log).
                  </p>
                </div>
              </div>
            )}

            {/* Cảnh báo Violation & Khóa trả sau realtime (Module 3.3) */}
            {violationAssessment &&
              (violationAssessment.hasWarning ||
                violationAssessment.isPostpaidLocked) && (
                <div
                  className={`p-3.5 rounded-2xl border space-y-1 ${
                    violationAssessment.isPostpaidLocked
                      ? "bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                      : "bg-amber-50 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      {violationAssessment.isPostpaidLocked
                        ? `Khách đang bị KHÓA quyền Trả sau (${violationAssessment.violationCount}/2 vi phạm / 90 ngày)`
                        : `Cảnh báo lịch sử vi phạm (${violationAssessment.violationCount}/2 trong 90 ngày)`}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {violationAssessment.lockReasonMessage ||
                      violationAssessment.warningMessage}
                  </p>
                </div>
              )}

            {/* Thông tin Khách hàng, Thú cưng & Đối chiếu Cân nặng (Y tế BS vs Khai báo vs Quầy LT) */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-foreground text-sm">
                  <User className="w-4 h-4 text-[#FF7F6B]" />
                  <span>{selectedBooking.fullName}</span>
                </div>
                <span className="font-mono text-zinc-500">
                  {selectedBooking.phone || "Chưa cập nhật SĐT"}
                </span>
              </div>

              <div className="pt-2 border-t border-zinc-200/60 dark:border-border/60 space-y-2">
                <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-foreground">
                  <Dog className="w-4 h-4 text-[#FF7F6B]" />
                  <span>
                    Bé {selectedBooking.petName || "cưng"} ({selectedBooking.petType}
                    {selectedBooking.petBreed ? ` · ${selectedBooking.petBreed}` : ""})
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border">
                    <span className="text-zinc-400 block">Cân khai báo</span>
                    <span className="font-bold text-foreground">
                      {selectedBooking.declaredWeightKg
                        ? `${selectedBooking.declaredWeightKg} kg`
                        : selectedBooking.petWeight ||
                          getWeightRangeLabel(selectedBooking.weightRange, "vi")}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border">
                    <span className="text-zinc-400 block">Cân y tế (BS khóa)</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {medicalWeightKg
                        ? `${medicalWeightKg} kg 🔒`
                        : "Chưa có hồ sơ BS"}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border">
                    <span className="text-zinc-400 block">Cân thực tế (Quầy LT)</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {selectedBooking.actualWeightKg
                        ? `${selectedBooking.actualWeightKg} kg`
                        : "Chưa cân lại"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Khối Multi-Service Line Items nối tiếp (Module 2.1 & 2.3) */}
            {Array.isArray(booking.items) && booking.items.length > 0 && (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-2.5">
                <div className="font-bold text-zinc-900 dark:text-foreground flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#FF7F6B]" />
                    <span>Chi tiết dòng dịch vụ nối tiếp ({booking.items.length})</span>
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {formatDateDdMmYyyy(booking.date)}
                  </span>
                </div>

                <div className="space-y-2">
                  {booking.items.map((line, i) => (
                    <div
                      key={line.id || i}
                      className="p-3 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-zinc-900 dark:text-foreground">
                          {i + 1}. {line.serviceName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            line.status === "done"
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                              : line.status === "in_progress"
                              ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                              : line.status === "cancelled"
                              ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                              : "bg-zinc-200/80 dark:bg-muted text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          {line.status === "done"
                            ? "Xong"
                            : line.status === "in_progress"
                            ? "Đang làm"
                            : line.status === "cancelled"
                            ? "Đã hủy dòng"
                            : "Chờ"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span className="font-mono">
                          {line.startTime} – {line.endTime} · {line.staffName}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          {isPa1Applied && line.basePrice > line.finalPrice && (
                            <span className="line-through text-zinc-400 text-[10px]">
                              {line.basePrice.toLocaleString("vi-VN")}₫
                            </span>
                          )}
                          <span className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                            {line.finalPrice.toLocaleString("vi-VN")}₫
                          </span>
                        </span>
                      </div>
                      {!isPa1Applied &&
                        line.isPreferredStaff &&
                        line.preferredStaffSurcharge > 0 && (
                          <div className="text-[10px] text-[#6B1F2E] dark:text-[#FF7F6B] font-semibold inline-flex items-center gap-1">
                            <Star className="w-3 h-3 fill-current" />
                            Chọn đích danh (+10%: +{line.preferredStaffSurcharge.toLocaleString("vi-VN")}₫)
                          </div>
                        )}
                      {isPa1Applied && (line.pa1DiscountAmount ?? 0) > 0 && (
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          PA1 Nghỉ đột xuất · Giảm 15% (-{(line.pa1DiscountAmount ?? 0).toLocaleString("vi-VN")}₫)
                          {pa1RefundedPreferred > 0 ? " · Đã hủy phụ phí +10% đích danh" : ""}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bảng phân tách Giá & Thanh toán (có +10% Đích danh, PA1 -15% & Voucher 15%) */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-2">
              <div className="flex justify-between">
                <span className="text-zinc-400">Chuyên viên chính:</span>
                <span className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                  {booking.staffName || booking.doctorName || "BS. Nguyễn Văn Tuấn Anh"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Thời gian hẹn:</span>
                <span className="font-semibold text-zinc-800 dark:text-foreground">
                  {formatDateDdMmYyyy(booking.date)} ·{" "}
                  {booking.timeSlot || booking.startTime || "09:00"}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-200/60 dark:border-border/60">
                <span className="text-zinc-400">Giá dịch vụ gốc:</span>
                <span className="font-semibold">
                  {baseServicePrice.toLocaleString("vi-VN")}₫
                </span>
              </div>
              {preferredSurcharge > 0 && (
                <div className="flex justify-between text-[#6B1F2E] dark:text-[#FF7F6B]">
                  <span>Phụ phí chọn đích danh (+10%):</span>
                  <span className="font-bold">
                    +{preferredSurcharge.toLocaleString("vi-VN")}₫
                  </span>
                </div>
              )}
              {isPa1Applied && pa1RefundedPreferred > 0 && (
                <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                  <span>Phụ phí chọn đích danh (+10%):</span>
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    <span className="line-through text-zinc-400">
                      +{pa1RefundedPreferred.toLocaleString("vi-VN")}₫
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      0₫ (Đã hủy PA1)
                    </span>
                  </span>
                </div>
              )}
              {isPa1Applied && pa1Discount15 > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Giảm bù Nghỉ đột xuất (PA1 -15%):</span>
                  <span className="font-bold">
                    -{pa1Discount15.toLocaleString("vi-VN")}₫
                  </span>
                </div>
              )}
              {voucherDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>
                    Giảm giá Voucher
                    {booking.voucherCode ? ` (${booking.voucherCode})` : ""}:
                  </span>
                  <span className="font-bold">
                    -{voucherDiscount.toLocaleString("vi-VN")}₫
                  </span>
                </div>
              )}
              {typeof booking.surcharge === "number" &&
                booking.surcharge !== 0 && (
                  <div className="flex justify-between text-amber-700 dark:text-amber-300">
                    <span>Chênh lệch cân thực tế tại quầy:</span>
                    <span className="font-bold">
                      {booking.surcharge > 0 ? "+" : ""}
                      {booking.surcharge.toLocaleString("vi-VN")}₫
                    </span>
                  </div>
                )}
              {typeof booking.cancellationFee === "number" &&
                booking.cancellationFee > 0 && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400">
                    <span>Phí giữ lại (Hủy &lt; 3h 30% / No-show):</span>
                    <span className="font-bold">
                      {booking.cancellationFee.toLocaleString("vi-VN")}₫
                    </span>
                  </div>
                )}
              <div className="flex justify-between pt-2 border-t border-zinc-200/60 dark:border-border/60">
                <span className="font-bold text-zinc-700 dark:text-foreground">
                  {isPa1Applied ? "Tổng giá trị đơn (sau PA1):" : "Tổng giá trị đơn:"}
                </span>
                <span className="font-extrabold text-sm text-[#6B1F2E] dark:text-[#FF7F6B]">
                  {totalPrice.toLocaleString("vi-VN")}₫
                </span>
              </div>
              {typeof booking.refundAmount === "number" &&
                booking.refundAmount > 0 && (
                  <div className="mt-2 p-2.5 rounded-xl bg-sky-500/12 border border-sky-500/25 text-sky-700 dark:text-sky-300 space-y-0.5">
                    <div className="flex items-center justify-between font-bold">
                      <span>
                        {isPa1Applied
                          ? "Số tiền cần hoàn lại khách (PA1):"
                          : "Số tiền hoàn lại khách:"}
                      </span>
                      <span className="font-extrabold">
                        {booking.refundAmount.toLocaleString("vi-VN")}₫
                      </span>
                    </div>
                    {isPa1Applied && (
                      <div className="text-[10px] opacity-90">
                        Đơn trả trước đã thanh toán:{" "}
                        {pa1RefundedPreferred > 0
                          ? `hoàn +10% đích danh (${pa1RefundedPreferred.toLocaleString("vi-VN")}₫) + `
                          : ""}
                        giảm bù 15% ({pa1Discount15.toLocaleString("vi-VN")}₫).
                      </div>
                    )}
                  </div>
                )}
              {booking.voucherCode && (booking.voucherDiscountAmount ?? 0) > 0 && (
                <div className="mt-2 p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-700 dark:text-sky-300 flex items-center justify-between font-bold text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <Ticket className="w-3.5 h-3.5" />
                    Đã áp Voucher ({booking.voucherCode})
                  </span>
                  <Link
                    href={`${canCoordinateEmergency ? "/manager" : "/admin"}/vouchers?code=${encodeURIComponent(
                      booking.voucherCode
                    )}`}
                    className="inline-flex items-center gap-1 font-mono hover:underline"
                  >
                    -{(booking.voucherDiscountAmount ?? 0).toLocaleString("vi-VN")}₫
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              )}
              {booking.voucherCodeIssued && (
                <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-between font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <Ticket className="w-3.5 h-3.5" />
                    Voucher 15% đã cấp cho khách
                  </span>
                  <Link
                    href={`${canCoordinateEmergency ? "/manager" : "/admin"}/vouchers?code=${encodeURIComponent(
                      booking.voucherCodeIssued
                    )}`}
                    className="inline-flex items-center gap-1 font-mono hover:underline"
                    title="Mở chi tiết Voucher đền bù PA2"
                  >
                    {booking.voucherCodeIssued}
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>

            {/* Khối Điều phối Nghỉ đột xuất nâng cao (PA1 / PA2 / Hủy miễn phí + Hạn 24h) */}
            {showEmergencyBox && (
              <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800/70 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-rose-900 dark:text-rose-200 text-xs">
                        Điều Phối Nghỉ Đột Xuất
                      </div>
                      <p className="text-[11px] text-rose-800/90 dark:text-rose-300/90 mt-0.5">
                        {selectedBooking.emergencyNote ||
                          "Nhân sự phụ trách báo nghỉ đột xuất. Chọn phương án sau khi liên hệ khách:"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Đếm ngược mốc 24h & Nút Áp mặc định */}
                {deadline24h.hasDeadline && (
                  <div
                    className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                      deadline24h.isOverdue
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-400/50"
                    }`}
                  >
                    <span className="font-bold inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {deadline24h.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (resolvedReplacementId) {
                          onEmergencyResolve?.({
                            id: selectedBooking.id,
                            resolution: "pa1_reassigned",
                            replacementStaffId: resolvedReplacementId,
                            isAutoDefault24h: true,
                          });
                        } else {
                          onEmergencyResolve?.({
                            id: selectedBooking.id,
                            resolution: "cancelled_refund",
                            isAutoDefault24h: true,
                          });
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/95 text-rose-700 hover:bg-white font-bold text-[10px] cursor-pointer"
                    >
                      Áp mặc định 24h ({resolvedReplacementId ? "PA1" : "Hủy & Hoàn 100%"})
                    </button>
                  </div>
                )}

                {/* PA1: Chỉ liệt kê đồng nghiệp cùng vai trò còn rảnh (ít ca nhất lên đầu) */}
                <div className="p-3 rounded-xl bg-white/90 dark:bg-card/80 border border-zinc-200/80 dark:border-border space-y-2">
                  <div className="font-bold text-emerald-700 dark:text-emerald-400">
                    PA1: Đổi sang đồng nghiệp cùng vai trò còn rảnh, giữ nguyên giờ
                  </div>
                  {pa1Allocation && pa1Allocation.availablePool.length > 0 ? (
                    <>
                      <Select
                        value={resolvedReplacementId}
                        onValueChange={(val) => {
                          if (val) setReplacementStaffId(val);
                        }}
                      >
                        <SelectTrigger className="w-full h-9 rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold">
                          <SelectValue>
                            {(() => {
                              const st = pa1Allocation.availablePool.find(
                                (c) => c.expertId === resolvedReplacementId
                              );
                              return st
                                ? `${st.name} (${st.dailyCount} ca trong ngày)`
                                : "Chọn nhân sự thay thế";
                            })()}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {pa1Allocation.availablePool.map((c) => (
                            <SelectItem key={c.expertId} value={c.expertId} className="text-xs">
                              {c.name} · {c.dailyCount} ca hôm nay (rảnh)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="text-[11px] text-zinc-600 dark:text-muted-foreground space-y-0.5">
                        {pa1Preview.refundedPreferredSurcharge > 0 && (
                          <div>
                            • Hoàn/hủy phụ phí chọn đích danh (+10%):{" "}
                            <strong className="text-rose-600 dark:text-rose-400">
                              -{pa1Preview.refundedPreferredSurcharge.toLocaleString("vi-VN")}₫
                            </strong>
                          </div>
                        )}
                        <div>
                          • Giảm thêm 15% bồi thường:{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            -{pa1Preview.compensationDiscount15.toLocaleString("vi-VN")}₫
                          </strong>{" "}
                          → Giá mới:{" "}
                          <strong className="text-foreground">
                            {pa1Preview.finalPrice.toLocaleString("vi-VN")}₫
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onEmergencyResolve?.({
                            id: selectedBooking.id,
                            resolution: "pa1_reassigned",
                            replacementStaffId: resolvedReplacementId,
                          })
                        }
                        className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Xác nhận PA1 &amp; Chuyển ca sang chuyên viên mới
                      </button>
                    </>
                  ) : (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400 italic">
                      Hết đồng nghiệp cùng vai trò còn rảnh ở khung giờ này — vui lòng chọn PA2
                      hoặc Hủy miễn phí.
                    </div>
                  )}
                </div>

                {/* PA2: Chọn ngày/giờ thực mới + Voucher 15% */}
                <div className="p-3 rounded-xl bg-white/90 dark:bg-card/80 border border-zinc-200/80 dark:border-border space-y-2">
                  <div className="font-bold text-sky-700 dark:text-sky-400">
                    PA2: Dời sang ngày nhân sự quay lại + Cấp Voucher 15% ({previewVoucherCode})
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative flex items-center">
                      <div className="w-full h-9 rounded-xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border px-2.5 flex items-center justify-between text-[11px] font-semibold pointer-events-none">
                        <span>{formatDateDdMmYyyy(resolvedPa2Date)}</span>
                        <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      </div>
                      <input
                        type="date"
                        min={getIsoDateLocal(effectiveNow)}
                        value={resolvedPa2Date}
                        onChange={(e) => setPa2Date(e.target.value)}
                        aria-label="Ngày dời lịch PA2"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>

                    <Select
                      value={pa2Slot}
                      onValueChange={(v) => {
                        if (v) setPa2Slot(v);
                      }}
                    >
                      <SelectTrigger className="w-full h-9 rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-[11px] font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {RESCHEDULE_SLOTS.map((s) => (
                          <SelectItem key={s} value={s} className="text-xs">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onEmergencyResolve?.({
                        id: selectedBooking.id,
                        resolution: "pa2_rescheduled",
                        pa2Date: resolvedPa2Date,
                        pa2Slot,
                      })
                    }
                    className="w-full py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px] cursor-pointer"
                  >
                    Xác nhận PA2 (Dời sang {formatDateDdMmYyyy(resolvedPa2Date)} · {pa2Slot})
                  </button>
                </div>

                {/* Hủy miễn phí */}
                <button
                  type="button"
                  onClick={() =>
                    onEmergencyResolve?.({
                      id: selectedBooking.id,
                      resolution: "cancelled_refund",
                    })
                  }
                  className="w-full py-2 px-3 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-bold text-[11px] cursor-pointer"
                >
                  Hủy lịch miễn phí — Hoàn đủ 100% (refunded), 0đ phí, 0 violation
                </button>
              </div>
            )}

            {/* Đơn thuốc điện tử gắn lịch hẹn */}
            {selectedBooking.prescription && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5" />
                    <span>Đơn thuốc điện tử gắn ca</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      selectedBooking.prescriptionPaidAtCounter
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                    }`}
                  >
                    {selectedBooking.prescriptionPaidAtCounter
                      ? "Đã thu tại quầy LT"
                      : "Chưa thu đơn thuốc"}
                  </span>
                </div>
                <p className="text-zinc-700 dark:text-foreground/80 text-[11px]">
                  {selectedBooking.prescription}
                </p>
              </div>
            )}

            {/* Thanh tiến trình 5 bước + Nhật ký biến động lịch hẹn */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-4">
              {(() => {
                const PROGRESS_STAGES = [
                  { id: "created", label: "Khởi tạo" },
                  { id: "confirmed", label: "Xác nhận" },
                  { id: "checked_in", label: "Check-in" },
                  { id: "in_progress", label: "Đang làm" },
                  { id: "completed", label: "Hoàn thành" },
                ] as const;

                const isTerminalAbnormal =
                  displayStatus === "Đã hủy" ||
                  displayStatus === "Không đến" ||
                  displayStatus === "Hết hạn giữ chỗ";

                const activeStageIdx =
                  displayStatus === "Hoàn thành"
                    ? 4
                    : displayStatus === "Đang làm"
                      ? 3
                      : displayStatus === "Đã đến"
                        ? 2
                        : displayStatus === "Đã xác nhận" ||
                            displayStatus === "Cần điều phối"
                          ? 1
                          : displayStatus === "Giữ chỗ"
                            ? 0
                            : selectedBooking.startedAt
                              ? 3
                              : selectedBooking.checkedInAt
                                ? 2
                                : displayStatus === "Hết hạn giữ chỗ"
                                  ? 0
                                  : 1;

                const progressPercent =
                  displayStatus === "Hoàn thành"
                    ? 100
                    : isTerminalAbnormal
                      ? Math.round((activeStageIdx / 4) * 100)
                      : Math.round(((activeStageIdx + 0.5) / 5) * 100);

                type TimelineStep = {
                  key: string;
                  title: string;
                  time?: string;
                  subtitle?: string;
                  detail?: React.ReactNode;
                  tone: "emerald" | "sky" | "amber" | "rose" | "pending";
                  icon: React.ReactNode;
                };

                const staffDisplayName =
                  selectedBooking.staffName ||
                  selectedBooking.doctorName ||
                  "Chuyên viên Animora";

                const steps: TimelineStep[] = [
                  {
                    key: "created",
                    title: "Khởi tạo lịch hẹn",
                    time: formatDateTimeDdMmYyyy(selectedBooking.createdAt),
                    subtitle: `${selectedBooking.fullName} · ${
                      paymentMeta.isOnline ? "Kênh Online" : "Quầy Lễ tân"
                    }`,
                    tone: "emerald",
                    icon: <Calendar className="w-3.5 h-3.5" />,
                  },
                ];

                if (displayStatus === "Giữ chỗ") {
                  steps.push({
                    key: "holding",
                    title: "Đang giữ chỗ chờ thanh toán Online",
                    time: selectedBooking.holdExpiresAt
                      ? `Hạn ${formatDateTimeDdMmYyyy(selectedBooking.holdExpiresAt)}`
                      : undefined,
                    subtitle:
                      holdCountdown?.isHold && !holdCountdown.isExpired
                        ? `Còn lại ${holdCountdown.formattedMmSs} để hoàn tất thanh toán PayOS / Chuyển khoản`
                        : "Chờ khách hoàn tất thanh toán để xác nhận chính thức",
                    tone: "amber",
                    icon: <Timer className="w-3.5 h-3.5" />,
                  });
                }

                const reachedConfirmed =
                  displayStatus === "Đã xác nhận" ||
                  displayStatus === "Cần điều phối" ||
                  displayStatus === "Đã đến" ||
                  displayStatus === "Đang làm" ||
                  displayStatus === "Hoàn thành" ||
                  Boolean(selectedBooking.checkedInAt) ||
                  Boolean(selectedBooking.startedAt) ||
                  (isTerminalAbnormal &&
                    displayStatus !== "Hết hạn giữ chỗ" &&
                    (selectedBooking.paymentStatus === "paid" ||
                      selectedBooking.paymentTiming === "postpaid"));

                if (reachedConfirmed) {
                  steps.push({
                    key: "confirmed",
                    title: "Đã xác nhận lịch hẹn",
                    subtitle: `Phụ trách: ${staffDisplayName} · ${paymentMeta.badgeLabel}`,
                    tone: "emerald",
                    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                  });
                }

                if (displayStatus === "Cần điều phối") {
                  steps.push({
                    key: "needs-reassign",
                    title: "Cần điều phối nghỉ đột xuất",
                    time: selectedBooking.emergencyDeadlineAt
                      ? `Hạn phản hồi ${formatDateTimeDdMmYyyy(selectedBooking.emergencyDeadlineAt)}`
                      : undefined,
                    subtitle: `Chuyên viên ${staffDisplayName} báo nghỉ đột xuất · Đang chờ Quản lý xử lý PA1 / PA2 hoặc hoàn 100%`,
                    tone: "rose",
                    icon: <AlertTriangle className="w-3.5 h-3.5" />,
                  });
                } else if (selectedBooking.emergencyResolution) {
                  const resLabel =
                    selectedBooking.emergencyResolution === "pa1_reassigned"
                      ? "Đã điều phối đổi chuyên viên thay thế (PA1 -15%)"
                      : selectedBooking.emergencyResolution === "pa2_rescheduled"
                        ? `Đã dời lịch & tặng Voucher đền bù (PA2${
                            selectedBooking.voucherCodeIssued
                              ? ` · ${selectedBooking.voucherCodeIssued}`
                              : ""
                          })`
                        : "Đã hủy miễn phí & hoàn tiền 100% do nghỉ đột xuất";
                  steps.push({
                    key: "emergency-resolved",
                    title: resLabel,
                    subtitle: `Chuyên viên hiện tại: ${staffDisplayName}`,
                    tone: "amber",
                    icon: <RefreshCw className="w-3.5 h-3.5" />,
                  });
                }

                if (
                  selectedBooking.counterWeighedAt ||
                  (selectedBooking.actualWeightKg &&
                    !selectedBooking.weightPriceAdjustments?.length)
                ) {
                  const delta = Number(selectedBooking.weightAdjustmentDelta ?? 0);
                  steps.push({
                    key: "counter-weight",
                    title: "Cân thực tế tại quầy Lễ tân",
                    time: selectedBooking.counterWeighedAt
                      ? formatDateTimeDdMmYyyy(selectedBooking.counterWeighedAt)
                      : undefined,
                    subtitle: `Cân thực tế: ${selectedBooking.actualWeightKg} kg${
                      delta !== 0
                        ? ` · Chênh lệch giá ${delta > 0 ? "+" : ""}${delta.toLocaleString("vi-VN")}₫`
                        : " · Không phát sinh chênh lệch giá"
                    }`,
                    tone: "amber",
                    icon: <Scale className="w-3.5 h-3.5" />,
                  });
                }

                if ((selectedBooking.delayed30mCount ?? 0) > 0) {
                  steps.push({
                    key: "delayed-30m",
                    title: "Dời trễ 30 phút tại quầy Lễ tân",
                    time: selectedBooking.delayed30mAt
                      ? formatDateTimeDdMmYyyy(selectedBooking.delayed30mAt)
                      : undefined,
                    subtitle: `Giờ hẹn mới: ${selectedBooking.timeSlot || selectedBooking.startTime || ""}`,
                    tone: "amber",
                    icon: <CalendarClock className="w-3.5 h-3.5" />,
                  });
                }

                selectedBooking.serviceChanges?.forEach((change, idx) => {
                  steps.push({
                    key: `svc-${idx}`,
                    title:
                      change.action === "cancelled"
                        ? "Hủy dịch vụ lẻ"
                        : "Điều chỉnh dịch vụ / Điều phối",
                    time: formatDateTimeDdMmYyyy(change.updatedAt),
                    subtitle: `${change.fromService}${
                      change.toService ? ` → ${change.toService}` : ""
                    } · Bởi: ${change.updatedBy}`,
                    detail: change.note ? (
                      <div className="mt-1 p-2 rounded-xl bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300">
                        {change.note}
                      </div>
                    ) : undefined,
                    tone: "amber",
                    icon: <RefreshCw className="w-3.5 h-3.5" />,
                  });
                });

                selectedBooking.weightPriceAdjustments?.forEach((adj, idx) => {
                  steps.push({
                    key: `wt-${idx}`,
                    title: "Cập nhật giá theo cân thực tế (Quầy Lễ tân)",
                    time: formatDateTimeDdMmYyyy(adj.updatedAt),
                    subtitle: `${adj.oldWeight} → ${adj.actualWeight} · ${adj.oldPrice.toLocaleString(
                      "vi-VN"
                    )}₫ → ${adj.newPrice.toLocaleString("vi-VN")}₫`,
                    tone: "amber",
                    icon: <Scale className="w-3.5 h-3.5" />,
                  });
                });

                selectedBooking.rescheduledFrom?.forEach((entry, idx) => {
                  steps.push({
                    key: `rs-${idx}`,
                    title: "Đổi / Dời giờ hẹn",
                    time: formatDateTimeDdMmYyyy(entry.changedAt),
                    subtitle: `${formatDateDdMmYyyy(entry.fromDate)} (${
                      entry.fromTimeSlot || ""
                    }) → ${formatDateDdMmYyyy(entry.toDate)} (${
                      entry.toTimeSlot || ""
                    })`,
                    tone: "amber",
                    icon: <CalendarClock className="w-3.5 h-3.5" />,
                  });
                });

                const hasCareLog = Boolean(selectedBooking.careProgressLog?.length);
                selectedBooking.careProgressLog?.forEach((log, idx) => {
                  const mapLabel: Record<string, string> = {
                    checked_in: "Đã Check-in tại quầy Lễ tân",
                    performing: "Đang thực hiện dịch vụ",
                    finishing: "Hoàn thiện chăm sóc",
                    ready_handover: "Sẵn sàng bàn giao thú cưng",
                  };
                  steps.push({
                    key: `care-${idx}`,
                    title: mapLabel[log.stage] || log.stage,
                    time: formatDateTimeDdMmYyyy(log.updatedAt),
                    subtitle: `${log.updatedBy}${log.note ? ` · ${log.note}` : ""}`,
                    tone: "sky",
                    icon: <Sparkles className="w-3.5 h-3.5" />,
                  });
                });

                if (
                  !hasCareLog &&
                  (selectedBooking.checkedInAt ||
                    displayStatus === "Đã đến" ||
                    displayStatus === "Đang làm" ||
                    displayStatus === "Hoàn thành")
                ) {
                  steps.push({
                    key: "sql-checked-in",
                    title: "Đã Check-in tại quầy Lễ tân",
                    time: selectedBooking.checkedInAt
                      ? formatDateTimeDdMmYyyy(selectedBooking.checkedInAt)
                      : undefined,
                    subtitle: `Tiếp nhận bé ${selectedBooking.petName} vào hàng đợi phục vụ`,
                    tone: "sky",
                    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                  });
                }

                if (
                  !hasCareLog &&
                  (selectedBooking.startedAt ||
                    displayStatus === "Đang làm" ||
                    displayStatus === "Hoàn thành")
                ) {
                  steps.push({
                    key: "sql-in-progress",
                    title: "Đang thực hiện dịch vụ",
                    time: selectedBooking.startedAt
                      ? formatDateTimeDdMmYyyy(selectedBooking.startedAt)
                      : undefined,
                    subtitle: `${selectedBooking.service} · ${staffDisplayName}`,
                    tone: "sky",
                    icon: <Sparkles className="w-3.5 h-3.5" />,
                  });
                }

                if (selectedBooking.noShowRevertedAt) {
                  steps.push({
                    key: "noshow-reverted",
                    title: "Lễ tân đã hoàn tác đánh dấu Không đến",
                    time: formatDateTimeDdMmYyyy(selectedBooking.noShowRevertedAt),
                    subtitle: selectedBooking.noShowRevertReason,
                    tone: "amber",
                    icon: <RefreshCw className="w-3.5 h-3.5" />,
                  });
                }

                if (displayStatus === "Hoàn thành") {
                  steps.push({
                    key: "done",
                    title: "Hoàn thành & Bàn giao thú cưng",
                    time:
                      selectedBooking.completedAt || selectedBooking.updatedAt
                        ? formatDateTimeDdMmYyyy(
                            selectedBooking.completedAt || selectedBooking.updatedAt
                          )
                        : undefined,
                    subtitle: `Đã hoàn tất dịch vụ ${selectedBooking.service}`,
                    tone: "emerald",
                    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                  });
                } else if (displayStatus === "Đã hủy") {
                  steps.push({
                    key: "cancelled",
                    title: "Đã hủy lịch hẹn",
                    time: selectedBooking.cancelledAt
                      ? formatDateTimeDdMmYyyy(selectedBooking.cancelledAt)
                      : undefined,
                    subtitle: selectedBooking.cancelReason || "Lịch hẹn đã được hủy",
                    tone: "rose",
                    icon: <XCircle className="w-3.5 h-3.5" />,
                  });
                } else if (displayStatus === "Không đến") {
                  steps.push({
                    key: "noshow",
                    title: "Không đến (Quá 15 phút ân hạn)",
                    time: selectedBooking.noShowMarkedAt
                      ? formatDateTimeDdMmYyyy(selectedBooking.noShowMarkedAt)
                      : undefined,
                    subtitle: selectedBooking.cancelReason,
                    tone: "rose",
                    icon: <AlertTriangle className="w-3.5 h-3.5" />,
                  });
                } else if (displayStatus === "Hết hạn giữ chỗ") {
                  steps.push({
                    key: "expired",
                    title: "Hết hạn giữ chỗ 10 phút",
                    time: selectedBooking.holdExpiresAt
                      ? formatDateTimeDdMmYyyy(selectedBooking.holdExpiresAt)
                      : undefined,
                    subtitle: "Slot đã tự động nhả, không tính vi phạm.",
                    tone: "rose",
                    icon: <Timer className="w-3.5 h-3.5" />,
                  });
                } else {
                  // Hiển thị rõ bước tiếp theo dự kiến cho các lịch đang chạy
                  const nextStepMap: Record<
                    string,
                    { title: string; subtitle: string }
                  > = {
                    "Giữ chỗ": {
                      title: "Bước tiếp theo: Xác nhận lịch hẹn",
                      subtitle: "Tự động chuyển Đã xác nhận ngay sau khi thanh toán thành công",
                    },
                    "Đã xác nhận": {
                      title: "Bước tiếp theo: Check-in tại quầy Lễ tân",
                      subtitle: `Khách đưa bé ${selectedBooking.petName} đến trước giờ hẹn ${selectedBooking.timeSlot || ""}`,
                    },
                    "Cần điều phối": {
                      title: "Bước tiếp theo: Chốt phương án điều phối",
                      subtitle: "Quản lý chọn PA1 đổi chuyên viên, PA2 dời lịch + Voucher 15% hoặc hủy hoàn 100%",
                    },
                    "Đã đến": {
                      title: "Bước tiếp theo: Bắt đầu thực hiện dịch vụ",
                      subtitle: `${staffDisplayName} tiếp nhận bé ${selectedBooking.petName}`,
                    },
                    "Đang làm": {
                      title: "Bước tiếp theo: Hoàn thành & Bàn giao",
                      subtitle: "Cập nhật kết quả chăm sóc / bệnh án và bàn giao cho khách hàng",
                    },
                  };
                  const upcoming = nextStepMap[displayStatus];
                  if (upcoming) {
                    steps.push({
                      key: "upcoming-next",
                      title: upcoming.title,
                      subtitle: upcoming.subtitle,
                      tone: "pending",
                      icon: <Clock className="w-3.5 h-3.5" />,
                    });
                  }
                }

                const toneClasses: Record<
                  TimelineStep["tone"],
                  { dot: string; line: string; title: string }
                > = {
                  emerald: {
                    dot: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40",
                    line: "bg-emerald-500/35",
                    title: "text-zinc-900 dark:text-foreground",
                  },
                  sky: {
                    dot: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/40",
                    line: "bg-sky-500/35",
                    title: "text-zinc-900 dark:text-foreground",
                  },
                  amber: {
                    dot: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40",
                    line: "bg-amber-500/35",
                    title: "text-zinc-900 dark:text-foreground",
                  },
                  rose: {
                    dot: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40",
                    line: "bg-rose-500/35",
                    title: "text-rose-600 dark:text-rose-400",
                  },
                  pending: {
                    dot: "bg-zinc-100 dark:bg-muted text-zinc-400 border-dashed border-zinc-300 dark:border-zinc-600",
                    line: "bg-zinc-200 dark:bg-border",
                    title: "text-zinc-500 dark:text-muted-foreground",
                  },
                };

                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-zinc-900 dark:text-foreground inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#FF7F6B]" />
                        <span>Tiến Trình &amp; Biến Động Lịch Hẹn</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isTerminalAbnormal
                            ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                            : displayStatus === "Hoàn thành"
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                              : displayStatus === "Giữ chỗ"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                        }`}
                      >
                        {displayStatus === "Hoàn thành"
                          ? "Hoàn tất 5/5"
                          : isTerminalAbnormal
                            ? displayStatus
                            : `Bước ${activeStageIdx + 1}/5 · ${displayStatus}`}
                      </span>
                    </div>

                    {/* Thanh tiến trình ngang 5 bước */}
                    <div className="p-3 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/80 space-y-2.5">
                      <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isTerminalAbnormal
                              ? "bg-rose-500"
                              : displayStatus === "Giữ chỗ"
                                ? "bg-amber-500"
                                : displayStatus === "Hoàn thành"
                                  ? "bg-emerald-500"
                                  : "bg-[#6B1F2E] dark:bg-[#FF7F6B]"
                          }`}
                          style={{ width: `${Math.max(10, progressPercent)}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-5 gap-1">
                        {PROGRESS_STAGES.map((stage, idx) => {
                          const isDone =
                            displayStatus === "Hoàn thành" ||
                            idx < activeStageIdx ||
                            (idx === activeStageIdx &&
                              !isTerminalAbnormal &&
                              displayStatus !== "Giữ chỗ" &&
                              displayStatus !== "Cần điều phối");
                          const isCurrent =
                            !isTerminalAbnormal &&
                            displayStatus !== "Hoàn thành" &&
                            ((displayStatus === "Giữ chỗ" && idx === 0) ||
                              (displayStatus === "Cần điều phối" && idx === 1) ||
                              (displayStatus !== "Giữ chỗ" &&
                                displayStatus !== "Cần điều phối" &&
                                idx === activeStageIdx));
                          const isStoppedHere =
                            isTerminalAbnormal && idx === activeStageIdx;

                          return (
                            <div
                              key={stage.id}
                              className="flex flex-col items-center text-center gap-1"
                            >
                              <span
                                className={`w-5 h-5 rounded-full text-[10px] font-extrabold inline-flex items-center justify-center border transition-colors ${
                                  isStoppedHere
                                    ? "bg-rose-500 text-white border-rose-500"
                                    : isCurrent &&
                                        (displayStatus === "Giữ chỗ" ||
                                          displayStatus === "Cần điều phối")
                                      ? displayStatus === "Cần điều phối"
                                        ? "bg-rose-500 text-white border-rose-500"
                                        : "bg-amber-500 text-white border-amber-500"
                                      : isDone
                                        ? "bg-emerald-500 text-white border-emerald-500"
                                        : "bg-zinc-100 dark:bg-muted text-zinc-400 border-zinc-200 dark:border-border"
                                }`}
                              >
                                {isStoppedHere ? "!" : isDone ? "✓" : idx + 1}
                              </span>
                              <span
                                className={`text-[10px] leading-tight font-semibold ${
                                  isStoppedHere
                                    ? "text-rose-600 dark:text-rose-400"
                                    : isCurrent
                                      ? "text-zinc-900 dark:text-foreground font-bold"
                                      : isDone
                                        ? "text-emerald-700 dark:text-emerald-400"
                                        : "text-zinc-400"
                                }`}
                              >
                                {stage.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Timeline chi tiết từng mốc */}
                    <ol className="space-y-0 pt-1">
                      {steps.map((step, index) => {
                        const isLast = index === steps.length - 1;
                        const style = toneClasses[step.tone];
                        return (
                          <li
                            key={step.key}
                            className="relative flex items-stretch gap-3"
                          >
                            <div className="flex flex-col items-center shrink-0">
                              <span
                                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${style.dot}`}
                              >
                                {step.icon}
                              </span>
                              {!isLast && (
                                <span
                                  className={`w-0.5 flex-1 min-h-5 ${style.line}`}
                                />
                              )}
                            </div>
                            <div
                              className={`flex-1 min-w-0 pt-0.5 ${
                                isLast ? "pb-0" : "pb-4"
                              }`}
                            >
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <span className={`font-bold text-xs ${style.title}`}>
                                  {step.title}
                                </span>
                                {step.time && (
                                  <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                                    {step.time}
                                  </span>
                                )}
                              </div>
                              {step.subtitle && (
                                <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                                  {step.subtitle}
                                </p>
                              )}
                              {step.detail}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </>
                );
              })()}
            </div>
          </div>
        </ScrollArea>

        {/* Footer tuân thủ ranh giới RBAC v1.5 (LT độc quyền quầy, QL giám sát & điều phối đột xuất) */}
        <div className="px-6 py-4 border-t border-border shrink-0 flex items-center justify-end gap-3 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
