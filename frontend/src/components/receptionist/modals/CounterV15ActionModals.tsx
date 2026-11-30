"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Pill,
  X,
  XCircle,
} from "lucide-react";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { CounterBookingPrescriptionSummary } from "@/data/receptionistOpsData";
import { assessBookingCancellationPolicy } from "@/utils/bookingPolicy";
import { getTodayLocalIso } from "@/data/serviceBookingData";
import { INVOICE_QUICK_NOTE_OPTIONS } from "./CounterActionModals";

const RESCHEDULE_SLOTS = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
];

interface CounterV15ActionModalsProps {
  // 1. Thu tiền đơn thuốc BS theo ca khám
  rxTarget: {
    booking: ExtendedBooking;
    summary: CounterBookingPrescriptionSummary;
  } | null;
  rxPaymentMethod: "cash" | "bank_transfer";
  rxNote: string;
  onChangeRxPaymentMethod: (m: "cash" | "bank_transfer") => void;
  onChangeRxNote: (v: string) => void;
  onCloseRx: () => void;
  onConfirmCollectRx: () => void;

  // 2. Đổi lịch hẹn tại quầy (Miễn phạt)
  rescheduleTarget: ExtendedBooking | null;
  rescheduleDate: string;
  rescheduleTime: string;
  rescheduleReason: string;
  onChangeRescheduleDate: (v: string) => void;
  onChangeRescheduleTime: (v: string) => void;
  onChangeRescheduleReason: (v: string) => void;
  onCloseReschedule: () => void;
  onConfirmReschedule: () => void;

  // 3. Hủy lịch hẹn tại quầy
  cancelTarget: ExtendedBooking | null;
  cancelReason: string;
  cancelWaivePenalty: boolean;
  onChangeCancelReason: (v: string) => void;
  onChangeCancelWaivePenalty: (v: boolean) => void;
  onCloseCancel: () => void;
  onConfirmCancel: () => void;
}

export function CounterV15ActionModals({
  rxTarget,
  rxPaymentMethod,
  rxNote,
  onChangeRxPaymentMethod,
  onChangeRxNote,
  onCloseRx,
  onConfirmCollectRx,
  rescheduleTarget,
  rescheduleDate,
  rescheduleTime,
  rescheduleReason,
  onChangeRescheduleDate,
  onChangeRescheduleTime,
  onChangeRescheduleReason,
  onCloseReschedule,
  onConfirmReschedule,
  cancelTarget,
  cancelReason,
  cancelWaivePenalty,
  onChangeCancelReason,
  onChangeCancelWaivePenalty,
  onCloseCancel,
  onConfirmCancel,
}: CounterV15ActionModalsProps) {
  const todayIso = useMemo(() => getTodayLocalIso(), []);

  const cancelPreview = useMemo(() => {
    if (!cancelTarget) return null;
    const startRaw = (cancelTarget.startTime || cancelTarget.timeSlot || "09:00")
      .split(" - ")[0]
      .trim()
      .slice(0, 5);
    const startDt = new Date(`${cancelTarget.date}T${startRaw}:00`);
    const price = Math.max(
      0,
      Math.round(
        cancelTarget.adjustedPrice ??
          cancelTarget.estimatedPrice ??
          cancelTarget.price ??
          0
      )
    );
    const isPaid =
      cancelTarget.paymentState === "paid" ||
      cancelTarget.paymentStatus === "paid";

    return assessBookingCancellationPolicy({
      startDateTime: Number.isNaN(startDt.getTime()) ? null : startDt,
      paymentTiming: cancelTarget.paymentTiming || "postpaid",
      isPaid,
      price,
      cancelWithoutPenalty: cancelWaivePenalty,
    });
  }, [cancelTarget, cancelWaivePenalty]);

  return (
    <>
      {/* MODAL 1: THU TIỀN ĐƠN THUỐC BS THEO CA KHÁM & TRỪ KHO CHUNG */}
      {rxTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-card border border-zinc-200 dark:border-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 dark:border-border flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-sm text-zinc-900 dark:text-foreground">
                <Pill className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>
                  Thu Tiền Đơn Thuốc {rxTarget.summary.prescription.code}
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseRx}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border space-y-1">
                <div>
                  Khách hàng: <strong>{rxTarget.booking.fullName}</strong> • Bé:{" "}
                  <strong>{rxTarget.booking.petName}</strong>
                </div>
                <div className="text-zinc-500">
                  Bác sĩ kê đơn: <strong>{rxTarget.summary.vetName}</strong> • Chẩn
                  đoán: {rxTarget.summary.prescription.diagnosis}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-zinc-700 dark:text-zinc-300">
                  Danh mục thuốc kê (chỉ đọc — tự trừ kho chung khi bấm thu):
                </div>
                {rxTarget.summary.lines.map((line) => (
                  <div
                    key={line.medicineId}
                    className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-border flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-zinc-900 dark:text-foreground truncate">
                        {line.name} ×{line.quantity}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {line.dosage} • {line.days} ngày
                      </div>
                      <div
                        className={`text-[10px] font-bold ${
                          line.hasEnoughStock
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        Tồn kho chung: {line.currentStock}
                        {!line.hasEnoughStock && " (Không đủ tồn kho)"}
                      </div>
                    </div>
                    <span className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0">
                      {line.lineTotal.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-border text-sm font-extrabold">
                <span>Tổng tiền đơn thuốc</span>
                <span className="text-[#6B1F2E] dark:text-[#FF7F6B] text-base">
                  {rxTarget.summary.totalAmount.toLocaleString("vi-VN")}đ
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeRxPaymentMethod("cash")}
                  className={`p-2.5 rounded-xl border font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    rxPaymentMethod === "cash"
                      ? "bg-[#6B1F2E] text-white border-[#6B1F2E]"
                      : "bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border"
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5" /> Tiền mặt
                </button>
                <button
                  type="button"
                  onClick={() => onChangeRxPaymentMethod("bank_transfer")}
                  className={`p-2.5 rounded-xl border font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    rxPaymentMethod === "bank_transfer"
                      ? "bg-[#6B1F2E] text-white border-[#6B1F2E]"
                      : "bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border"
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" /> Chuyển khoản
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 block">
                  Ghi chú hóa đơn (chọn nhanh)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {INVOICE_QUICK_NOTE_OPTIONS.map((opt) => {
                    const isSelected = rxNote === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeRxNote(opt.value)}
                        className={`p-2.5 rounded-xl! border font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          isSelected
                            ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                            : "bg-zinc-50 dark:bg-muted text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-border hover:bg-zinc-100"
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-zinc-50 dark:bg-muted/40 border-t border-zinc-100 dark:border-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCloseRx}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={!rxTarget.summary.allInStock}
                onClick={onConfirmCollectRx}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Xác nhận thu &amp; Trừ kho chung
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ĐỔI LỊCH HẸN TẠI QUẦY (MIỄN PHẠT CÓ AUDIT LOG) */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-card border border-zinc-200 dark:border-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 dark:border-border flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-sm text-zinc-900 dark:text-foreground">
                <CalendarClock className="w-4 h-4 text-sky-600" />
                <span>
                  Đổi Lịch Tại Quầy ({rescheduleTarget.code || rescheduleTarget.id})
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseReschedule}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-300">
                Đổi giờ qua Lễ tân tại quầy được <strong>miễn phạt</strong> (giữ
                giá cũ, tự kiểm tra nhân sự rảnh &amp; cấm Chủ Nhật / nghỉ trưa
                12:00–13:00).
              </div>

              <div className="space-y-1">
                <label className="font-bold block">Ngày mới (T2–T7):</label>
                <input
                  type="date"
                  value={rescheduleDate}
                  min={todayIso}
                  onChange={(e) => onChangeRescheduleDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold block">
                  Khung giờ mới (khóa 12:00–13:00):
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {RESCHEDULE_SLOTS.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => onChangeRescheduleTime(slot)}
                      className={`py-2 rounded-xl border font-bold cursor-pointer ${
                        rescheduleTime === slot
                          ? "bg-[#6B1F2E] text-white border-[#6B1F2E]"
                          : "bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border"
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold block">
                  Lý do đổi lịch (Bắt buộc *):
                </label>
                <textarea
                  rows={2}
                  value={rescheduleReason}
                  onChange={(e) => onChangeRescheduleReason(e.target.value)}
                  placeholder="Ví dụ: Khách báo kẹt xe xin chuyển sang buổi chiều..."
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-zinc-50 dark:bg-muted/40 border-t border-zinc-100 dark:border-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCloseReschedule}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={onConfirmReschedule}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Xác nhận đổi lịch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: HỦY LỊCH HẸN TẠI QUẦY */}
      {cancelTarget && cancelPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-card border border-zinc-200 dark:border-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 dark:border-border flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-sm text-rose-700 dark:text-rose-400">
                <XCircle className="w-4 h-4" />
                <span>
                  Hủy Lịch Tại Quầy ({cancelTarget.code || cancelTarget.id})
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseCancel}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div
                className={`p-3 rounded-xl border flex items-start gap-2 ${
                  cancelPreview.addsViolation || cancelPreview.feeAmount > 0
                    ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300"
                    : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300"
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Áp dụng chính sách hủy:</div>
                  <div>{cancelPreview.label}</div>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={cancelWaivePenalty}
                  onChange={(e) => onChangeCancelWaivePenalty(e.target.checked)}
                  className="rounded"
                />
                <span>
                  Miễn phạt ngoại lệ (0đ, 0 violation — hoàn 100% nếu trả trước)
                </span>
              </label>

              <div className="space-y-1">
                <label className="font-bold block">
                  Lý do hủy lịch (Bắt buộc *):
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => onChangeCancelReason(e.target.value)}
                  placeholder="Ví dụ: Khách báo bận đột xuất tại quầy, bé có biểu hiện mệt cần hoãn..."
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-zinc-50 dark:bg-muted/40 border-t border-zinc-100 dark:border-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCloseCancel}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={onConfirmCancel}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Xác nhận hủy lịch
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

