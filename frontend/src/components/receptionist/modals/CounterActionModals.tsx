"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  PawPrint,
  Pill,
  Printer,
  QrCode,
  Scale,
  Undo2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { getWeightRangeLabel } from "@/data/serviceBookingData";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type {
  CounterBookingPrescriptionSummary,
  PetWeightValidationResult,
  ServiceInvoiceRecord,
  WeightPriceAdjustmentQuote,
} from "@/data/receptionistOpsData";
import { printServiceInvoiceReceipt } from "../audit/auditHelpers";

export interface CounterActionModalsProps {
  // 1. Hoàn tác Không đến
  undoNoShowTarget: ExtendedBooking | null;
  undoNoShowReason: string;
  onChangeUndoReason: (val: string) => void;
  onCloseUndoNoShow: () => void;
  onConfirmUndoNoShow: () => void;

  // 2. Điều chỉnh giá theo cân nặng thực tế
  weightModalTarget: ExtendedBooking | null;
  actualWeightInput: string;
  weightSource: "vet_measured" | "counter_measured";
  weightDecisionReason: string;
  currentWeightQuote: WeightPriceAdjustmentQuote | null;
  weightInputValidation?: PetWeightValidationResult | null;
  onChangeActualWeight: (val: string) => void;
  onChangeWeightSource: (val: "vet_measured" | "counter_measured") => void;
  onChangeWeightReason: (val: string) => void;
  onCloseWeightModal: () => void;
  onApplyWeightDecision: (customerAccepted: boolean) => void;

  // 3. Thu tiền ("Đã thu") & Xuất hóa đơn (Trả sau: thu dịch vụ + tùy chọn gộp đơn thuốc BS)
  collectTarget: ExtendedBooking | null;
  collectServiceDue?: number;
  collectUnpaidRx?: CounterBookingPrescriptionSummary | null;
  collectIncludeRx?: boolean;
  onChangeCollectIncludeRx?: (val: boolean) => void;
  collectMethod: "cash" | "bank_transfer" | "payos_qr";
  onChangeCollectMethod: (val: "cash" | "bank_transfer" | "payos_qr") => void;
  onCloseCollect: () => void;
  onConfirmCollect: () => void;

  // 4. Hoàn tiền chênh lệch cân nặng tại quầy
  manualLedgerTarget: ExtendedBooking | null;
  manualAmount: string;
  manualMethod: "cash" | "bank_transfer";
  manualTxRef?: string;
  manualReason: string;
  isSubmittingManualLedger?: boolean;
  onChangeManualAmount: (val: string) => void;
  onChangeManualMethod: (val: "cash" | "bank_transfer") => void;
  onChangeManualTxRef?: (val: string) => void;
  onChangeManualReason: (val: string) => void;
  onCloseManualLedger: () => void;
  onConfirmManualLedger: () => void;

  // 5. Xem / In Hóa đơn
  previewInvoice: ServiceInvoiceRecord | null;
  onCloseInvoice: () => void;
}

export function CounterActionModals(props: CounterActionModalsProps) {
  return (
    <>
      {/* Modal 1: Hoàn tác Không đến */}
      {props.undoNoShowTarget && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) props.onCloseUndoNoShow();
          }}
        >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Undo2 className="w-5 h-5 text-amber-500" />
              <span>Hoàn Tác Đánh Dấu &quot;Không Đến&quot;</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Lễ tân cần nhập lý do bắt buộc để sửa trường hợp đánh dấu oan. Hệ
              thống sẽ kiểm tra lại slot, trừ lại Violation cho khách và ghi Audit Log.
            </DialogDescription>
          </DialogHeader>

          {props.undoNoShowTarget && (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border">
                <div className="font-bold">
                  Đơn: {props.undoNoShowTarget.code} • Khách: {props.undoNoShowTarget.fullName} (
                  {props.undoNoShowTarget.phone})
                </div>
                <div className="text-zinc-500 mt-0.5">
                  Dịch vụ: {props.undoNoShowTarget.service} • Giờ hẹn:{" "}
                  {props.undoNoShowTarget.timeSlot}
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">
                  Lý do hoàn tác &quot;Không đến&quot; (Bắt buộc *):
                </label>
                <textarea
                  rows={3}
                  value={props.undoNoShowReason}
                  onChange={(e) => props.onChangeUndoReason(e.target.value)}
                  placeholder="Ví dụ: Khách đã đến đúng giờ nhưng ngồi chờ ở khu vực sảnh phụ..."
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={props.onCloseUndoNoShow}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={props.onConfirmUndoNoShow}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
            >
              Xác nhận hoàn tác &amp; Check-in
            </button>
          </DialogFooter>
        </DialogContent>
        </Dialog>
      )}

      {/* Modal 2: Check-in & Cân thực tế điều chỉnh giá */}
      {props.weightModalTarget && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) props.onCloseWeightModal();
          }}
        >
        {(() => {
          const targetSt = props.weightModalTarget?.status || "";
          const isCombinedCheckin =
            targetSt === "Mới" || targetSt === "Đã xác nhận" || targetSt === "Giữ chỗ";
          const isPriceChanged = Boolean(props.currentWeightQuote?.isPriceChanged);
          return (
        <DialogContent className="sm:max-w-[520px] p-0 overflow-hidden rounded-2xl gap-0">
          <div className="p-5 pb-4 border-b border-zinc-100 dark:border-border">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-base font-extrabold flex items-center gap-2 text-zinc-900 dark:text-foreground">
                <span className="w-8 h-8 rounded-xl bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] inline-flex items-center justify-center shrink-0">
                  <Scale className="w-4 h-4" />
                </span>
                <span>
                  {isCombinedCheckin
                    ? "Check-in & Cân Thực Tế Tại Quầy"
                    : "Cân Thực Tế & Tính Lại Giá"}
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-500">
                {isCombinedCheckin
                  ? "Xác nhận khách đã đến quầy, kiểm tra cân nặng thực tế và tự động cập nhật giá nếu đổi hạng cân."
                  : "Giá mới được hệ thống tự tính theo bảng giá hạng cân — không nhập giá tay."}
              </DialogDescription>
            </DialogHeader>
          </div>

          {props.weightModalTarget && (
            <div className="p-5 space-y-4 text-xs">
              {/* Thông tin bé & khách đang cân */}
              <div className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/80 dark:border-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PawPrint className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-extrabold text-zinc-900 dark:text-foreground truncate">
                      Bé {props.weightModalTarget.petName || "cưng"} ({props.weightModalTarget.petType})
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      Khách: {props.weightModalTarget.fullName} • {props.weightModalTarget.code || props.weightModalTarget.id}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-card border border-zinc-200/80 dark:border-border text-[11px] font-bold text-zinc-600 dark:text-zinc-300 shrink-0">
                  {props.weightModalTarget.paymentTiming === "prepaid"
                    ? "Trả trước"
                    : "Trả sau"}
                </span>
              </div>

              {/* Ô nhập cân thực tế gọn có đơn vị kg & ràng buộc theo loài */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
                    Cân nặng thực tế
                    {props.weightInputValidation && (
                      <span className="ml-1.5 normal-case font-semibold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        ({props.weightInputValidation.bounds.species}:{" "}
                        {props.weightInputValidation.bounds.minKg} –{" "}
                        {props.weightInputValidation.bounds.maxKg} kg)
                      </span>
                    )}
                  </label>
                  {props.currentWeightQuote && (
                    <span className="text-[11px] text-zinc-400">
                      Lúc đặt khai:{" "}
                      <strong className="text-zinc-600 dark:text-zinc-300">
                        {props.currentWeightQuote.oldWeightKg} kg
                      </strong>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    step={props.weightInputValidation?.bounds.stepKg ?? 0.1}
                    min={props.weightInputValidation?.bounds.minKg ?? 0.05}
                    max={props.weightInputValidation?.bounds.maxKg ?? 60}
                    value={props.actualWeightInput}
                    onChange={(e) => props.onChangeActualWeight(e.target.value)}
                    placeholder="Nhập cân nặng..."
                    className={`w-full h-11 pl-3.5 pr-12 rounded-xl! border bg-white dark:bg-background text-base font-extrabold font-mono text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 ${
                      props.weightInputValidation &&
                      !props.weightInputValidation.valid
                        ? "border-rose-500 focus:ring-rose-500/25 focus:border-rose-500"
                        : "border-zinc-300 dark:border-border focus:ring-[#6B1F2E]/25 focus:border-[#6B1F2E]"
                    }`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-zinc-400 pointer-events-none">
                    kg
                  </span>
                </div>
                {props.weightInputValidation &&
                  !props.weightInputValidation.valid &&
                  props.weightInputValidation.error && (
                    <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                      {props.weightInputValidation.error}
                    </p>
                  )}
              </div>

              {/* Thẻ đối chiếu Trước → Sau trực quan */}
              {props.currentWeightQuote && (
                <div className="p-3.5 rounded-2xl bg-zinc-50/90 dark:bg-muted/40 border border-zinc-200/90 dark:border-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-zinc-800 dark:text-foreground truncate">
                      {props.currentWeightQuote.serviceName}
                    </span>
                    {props.currentWeightQuote.isPriceChanged ? (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold font-mono shrink-0 ${
                          props.currentWeightQuote.differenceAmount > 0
                            ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {props.currentWeightQuote.differenceAmount > 0 ? "+" : "-"}
                        {Math.abs(
                          props.currentWeightQuote.differenceAmount
                        ).toLocaleString("vi-VN")}
                        đ
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-zinc-200/70 dark:bg-muted text-zinc-600 dark:text-zinc-300 shrink-0">
                        Không đổi giá
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border">
                      <div className="text-[10px] uppercase font-bold text-zinc-400">
                        Lúc đặt
                      </div>
                      <div className="text-sm font-extrabold font-mono text-zinc-700 dark:text-zinc-200 mt-0.5">
                        {props.currentWeightQuote.oldPrice.toLocaleString("vi-VN")}đ
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {props.currentWeightQuote.oldWeightKg}kg •{" "}
                        {props.currentWeightQuote.oldTierLabel ||
                          getWeightRangeLabel(
                            props.currentWeightQuote.oldWeightRange,
                            "vi"
                          )}
                      </div>
                    </div>

                    <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0" />

                    <div className="p-2.5 rounded-xl bg-[#6B1F2E]/5 dark:bg-[#FF7F6B]/10 border border-[#6B1F2E]/25 dark:border-[#FF7F6B]/30">
                      <div className="text-[10px] uppercase font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        Giá mới (Tự tính)
                      </div>
                      <div className="text-sm font-extrabold font-mono text-[#6B1F2E] dark:text-[#FF7F6B] mt-0.5">
                        {props.currentWeightQuote.newPrice.toLocaleString("vi-VN")}đ
                      </div>
                      <div className="text-[11px] text-zinc-700 dark:text-zinc-300 font-semibold mt-0.5">
                        {props.currentWeightQuote.newWeightKg}kg •{" "}
                        {props.currentWeightQuote.newTierLabel ||
                          getWeightRangeLabel(
                            props.currentWeightQuote.newWeightRange,
                            "vi"
                          )}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed pt-1 border-t border-zinc-200/70 dark:border-border">
                    {props.currentWeightQuote.financialSummary}
                  </p>
                </div>
              )}

              {/* Ghi chú tùy chọn */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 block">
                  Ghi chú xác nhận (tùy chọn)
                </label>
                <input
                  type="text"
                  value={props.weightDecisionReason}
                  onChange={(e) => props.onChangeWeightReason(e.target.value)}
                  placeholder="Ví dụ: Đã báo giá mới, khách đồng ý..."
                  className="w-full h-9 px-3 rounded-xl! border border-zinc-200 dark:border-border bg-white dark:bg-background text-xs focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/20 focus:border-[#6B1F2E]"
                />
              </div>
            </div>
          )}

          {/* Footer gọn 2 nút cân đối 1 hàng */}
          <div className="px-5 py-3.5 bg-zinc-50/80 dark:bg-muted/30 border-t border-zinc-100 dark:border-border grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {isPriceChanged ? (
              <button
                type="button"
                disabled={Boolean(
                  props.weightInputValidation &&
                    !props.weightInputValidation.valid
                )}
                onClick={() => props.onApplyWeightDecision(false)}
                title="Trả bé, hủy miễn phí 0đ và không tính vi phạm"
                className="h-10 px-3.5 rounded-xl! bg-white dark:bg-card hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <XCircle className="w-4 h-4 shrink-0" />
                <span>Khách từ chối (Hủy 0đ)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => props.onCloseWeightModal()}
                className="h-10 px-3.5 rounded-xl! bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-border font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <span>Hủy bỏ</span>
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(
                props.weightInputValidation &&
                  !props.weightInputValidation.valid
              )}
              onClick={() => props.onApplyWeightDecision(true)}
              className={`h-10 px-4 rounded-xl! ${
                isCombinedCheckin
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-[#6B1F2E] hover:bg-[#581825]"
              } text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shadow-xs transition-colors whitespace-nowrap`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {props.currentWeightQuote
                  ? isCombinedCheckin
                    ? isPriceChanged
                      ? `Check-in & Đồng ý • ${props.currentWeightQuote.newPrice.toLocaleString("vi-VN")}đ`
                      : `Check-in & Xác nhận cân • ${props.currentWeightQuote.newPrice.toLocaleString("vi-VN")}đ`
                    : `Đồng ý • ${props.currentWeightQuote.newPrice.toLocaleString("vi-VN")}đ`
                  : isCombinedCheckin
                    ? "Xác nhận Check-in & Cân"
                    : "Xác nhận giá mới"}
              </span>
            </button>
          </div>
        </DialogContent>
          );
        })()}
        </Dialog>
      )}

      {/* Modal 3: Thu tiền ("Đã thu") & Xuất hóa đơn */}
      {props.collectTarget && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) props.onCloseCollect();
          }}
        >
        <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden rounded-2xl gap-0">
          <div className="p-5 pb-4 border-b border-zinc-100 dark:border-border">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-base font-extrabold flex items-center gap-2 text-zinc-900 dark:text-foreground">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </span>
                <span>Xác Nhận &quot;Đã Thu&quot; &amp; Xuất Hóa Đơn</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-500">
                Chọn hình thức thu và ghi chú nhanh để xuất hóa đơn ngay.
              </DialogDescription>
            </DialogHeader>
          </div>

          {props.collectTarget && (() => {
            const serviceDue =
              props.collectServiceDue !== undefined
                ? props.collectServiceDue
                : props.collectTarget.adjustedPrice ??
                  props.collectTarget.estimatedPrice ??
                  props.collectTarget.price ??
                  0;
            const rxSummary = props.collectUnpaidRx || null;
            const includeRx = Boolean(rxSummary && props.collectIncludeRx && rxSummary.allInStock);
            const rxAmount = includeRx && rxSummary ? rxSummary.totalAmount : 0;
            const grandNow = serviceDue + rxAmount;

            return (
              <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
                <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/80 dark:border-border space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-extrabold text-sm text-zinc-900 dark:text-foreground truncate">
                        {props.collectTarget.fullName} • {props.collectTarget.phone}
                      </div>
                      <div className="text-zinc-500 truncate">
                        {props.collectTarget.service} • Bé{" "}
                        <strong>{props.collectTarget.petName || "cưng"}</strong>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200/70 dark:bg-muted text-zinc-700 dark:text-zinc-300 shrink-0">
                      {props.collectTarget.paymentTiming === "prepaid" ? "Trả trước" : "Trả sau"}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-zinc-200/70 dark:border-border space-y-1 text-[11px]">
                    {(props.collectTarget.paidAmount ?? 0) > 0 && serviceDue > 0 && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Tổng giá sau điều chỉnh:</span>
                          <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                            {(props.collectTarget.adjustedPrice ?? props.collectTarget.estimatedPrice ?? props.collectTarget.price ?? serviceDue).toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Khách đã thanh toán trước:</span>
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            −{(props.collectTarget.paidAmount ?? 0).toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between">
                      <span className="text-zinc-500">
                        {(props.collectTarget.paidAmount ?? 0) > 0 && serviceDue > 0
                          ? "Chênh lệch cân nặng cần thu bổ sung:"
                          : "Tiền dịch vụ cần thu kỳ này:"}
                      </span>
                      <span className="font-mono font-bold text-zinc-900 dark:text-foreground">
                        {serviceDue.toLocaleString("vi-VN")}đ
                      </span>
                    </div>
                    {rxSummary && (
                      <div className="flex justify-between">
                        <span className="text-zinc-500">
                          Đơn thuốc {rxSummary.prescription.code} ({includeRx ? "Gộp thu" : "Chưa gộp"}):
                        </span>
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                          {includeRx ? `+${rxSummary.totalAmount.toLocaleString("vi-VN")}đ` : "0đ"}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-1.5 border-t border-zinc-200/70 dark:border-border text-sm font-extrabold">
                      <span className="text-zinc-900 dark:text-foreground">TỔNG CẦN THU NGAY:</span>
                      <span className="font-mono text-base text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {grandNow.toLocaleString("vi-VN")}đ
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tùy chọn gộp đơn thuốc BS cho lịch Trả sau */}
                {rxSummary && props.onChangeCollectIncludeRx && (
                  <div className="p-3.5 rounded-2xl border border-teal-200/80 dark:border-teal-900/50 bg-teal-50/50 dark:bg-teal-950/20 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(props.collectIncludeRx)}
                        disabled={!rxSummary.allInStock}
                        onChange={(e) => props.onChangeCollectIncludeRx?.(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded accent-teal-600 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-extrabold text-teal-900 dark:text-teal-200 flex items-center gap-1.5 flex-wrap">
                          <Pill className="w-3.5 h-3.5 text-teal-600" />
                          <span>
                            Gộp thu đơn thuốc BS {rxSummary.prescription.code} (+
                            {rxSummary.totalAmount.toLocaleString("vi-VN")}đ)
                          </span>
                        </div>
                        <p className="text-[11px] text-teal-700/90 dark:text-teal-300/80 mt-0.5">
                          Bỏ chọn nếu khách chỉ thanh toán tiền dịch vụ và chưa lấy thuốc tại quầy (vẫn có thể thu thuốc riêng sau).
                        </p>
                      </div>
                    </label>

                    <div className="space-y-1 pl-6">
                      {rxSummary.lines.map((line) => (
                        <div
                          key={line.medicineId}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="truncate text-zinc-700 dark:text-zinc-300">
                            • {line.name} <strong>× {line.quantity}</strong>{" "}
                            <span
                              className={
                                line.hasEnoughStock
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 font-bold"
                              }
                            >
                              (Kho: {line.currentStock})
                            </span>
                          </span>
                          <span className="font-mono font-bold text-zinc-800 dark:text-foreground shrink-0">
                            {line.lineTotal.toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                      ))}
                    </div>

                    {!rxSummary.allInStock && (
                      <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-1.5 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Kho không đủ tồn cho một số loại thuốc trong đơn — hệ thống tự bỏ gộp để bạn vẫn thu được tiền dịch vụ.
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 block">
                    Hình thức thu tại quầy
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "cash" as const, label: "Tiền mặt" },
                      { id: "bank_transfer" as const, label: "Chuyển khoản" },
                      { id: "payos_qr" as const, label: "VietQR PayOS", isQr: true },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => props.onChangeCollectMethod(m.id)}
                        className={`py-2.5 px-2.5 rounded-xl! border font-bold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer transition-all ${
                          props.collectMethod === m.id
                            ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B] shadow-xs"
                            : "bg-white dark:bg-card text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-border hover:bg-zinc-50"
                        }`}
                      >
                        {m.isQr && <QrCode className="w-3.5 h-3.5 shrink-0" />}
                        <span>{m.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="px-5 py-3.5 bg-zinc-50/80 dark:bg-muted/30 border-t border-zinc-100 dark:border-border flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={props.onCloseCollect}
              className="h-10 px-4 rounded-xl! border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted text-xs font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={props.onConfirmCollect}
              className="h-10 px-4 rounded-xl! bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Xác nhận &amp; Xuất hóa đơn</span>
            </button>
          </div>
        </DialogContent>
        </Dialog>
      )}

      {/* Modal 4: Hoàn tiền chênh lệch cân nặng */}
      {props.manualLedgerTarget && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !props.isSubmittingManualLedger) props.onCloseManualLedger();
          }}
        >
        <DialogContent
          className="sm:max-w-md rounded-2xl"
          showCloseButton={!props.isSubmittingManualLedger}
        >
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-[#FF7F6B]" />
              <span>Hoàn Tiền Chênh Lệch Cân Nặng</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Khách đã trả trước cao hơn tổng mới sau khi cân thực tế nhẹ hơn. Xác nhận hoàn lại phần tiền thừa cho khách.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 space-y-1 text-sky-900 dark:text-sky-200">
                <div className="flex justify-between">
                  <span>Đơn lịch hẹn:</span>
                  <strong className="font-mono">{props.manualLedgerTarget.code || props.manualLedgerTarget.id}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Khách đã trả trước:</span>
                  <strong className="tabular-nums">
                    {Number(props.manualLedgerTarget.paidAmount || 0).toLocaleString("vi-VN")}đ
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Tổng mới sau cân lại:</span>
                  <strong className="tabular-nums">
                    {Number(props.manualLedgerTarget.price ?? props.manualLedgerTarget.estimatedPrice ?? 0).toLocaleString("vi-VN")}đ
                  </strong>
                </div>
                <div className="flex justify-between pt-1 border-t border-sky-200/70 dark:border-sky-800/60 text-sky-700 dark:text-sky-300">
                  <span className="font-bold">Cần hoàn cho khách:</span>
                  <strong className="tabular-nums">
                    {Number(props.manualLedgerTarget.serviceRefundDue || 0).toLocaleString("vi-VN")}đ
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold block mb-1">Số tiền hoàn (VNĐ *):</label>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    value={props.manualAmount}
                    onChange={(e) => props.onChangeManualAmount(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Kênh hoàn tiền:</label>
                  <Select
                    value={props.manualMethod}
                    items={[
                      { value: "cash", label: "Tiền mặt tại quầy" },
                      {
                        value: "bank_transfer",
                        label: "Chuyển khoản ngân hàng",
                      },
                    ]}
                    onValueChange={(val) => {
                      if (val) {
                        props.onChangeManualMethod(
                          val as "cash" | "bank_transfer"
                        );
                      }
                    }}
                  >
                    <SelectTrigger className="w-full h-9! px-3 rounded-xl border-zinc-200 dark:border-border bg-white dark:bg-muted text-xs font-semibold text-zinc-900 dark:text-foreground cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-70 rounded-xl">
                      <SelectItem value="cash" className="text-xs font-medium">
                        Tiền mặt tại quầy
                      </SelectItem>
                      <SelectItem
                        value="bank_transfer"
                        className="text-xs font-medium"
                      >
                        Chuyển khoản ngân hàng
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {props.manualMethod !== "cash" && props.onChangeManualTxRef && (
                <div>
                  <label className="font-bold block mb-1">
                    Mã giao dịch chuyển khoản (khuyến nghị):
                  </label>
                  <input
                    type="text"
                    value={props.manualTxRef || ""}
                    onChange={(e) => props.onChangeManualTxRef?.(e.target.value)}
                    placeholder="VD: FT26350... (mã tham chiếu chuyển khoản ngân hàng)"
                    className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted"
                  />
                </div>
              )}

              <div>
                <label className="font-bold block mb-1">Lý do hoàn tiền (Bắt buộc *):</label>
                <textarea
                  rows={2}
                  value={props.manualReason}
                  onChange={(e) => props.onChangeManualReason(e.target.value)}
                  placeholder="Ví dụ: Hoàn chênh lệch cân thực tế thấp hơn lúc đặt trả trước..."
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted"
                />
              </div>
          </div>

          <DialogFooter className="gap-2">
            <button
              type="button"
              disabled={Boolean(props.isSubmittingManualLedger)}
              onClick={props.onCloseManualLedger}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={Boolean(props.isSubmittingManualLedger)}
              onClick={props.onConfirmManualLedger}
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {props.isSubmittingManualLedger ? "Đang xử lý..." : "Xác nhận đã hoàn tiền"}
            </button>
          </DialogFooter>
        </DialogContent>
        </Dialog>
      )}

      {/* Modal 5: Xem & In Hóa đơn dịch vụ */}
      {props.previewInvoice && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) props.onCloseInvoice();
          }}
        >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#6B1F2E]" />
              <span>Hóa Đơn Dịch Vụ Animora</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Phiếu xác nhận đã thu tiền và hoàn tất thanh toán tại quầy Lễ tân.
            </DialogDescription>
          </DialogHeader>

          {props.previewInvoice && (
            <div className="p-4 rounded-2xl border border-dashed border-zinc-300 dark:border-border bg-zinc-50/70 dark:bg-muted/40 space-y-2.5 text-xs">
              <div className="flex justify-between border-b pb-2">
                <span className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                  {props.previewInvoice.invoiceCode}
                </span>
                <span className="text-zinc-500">
                  {formatDateTimeDdMmYyyy(props.previewInvoice.issuedAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Mã lịch hẹn:</span>
                <span className="font-bold">{props.previewInvoice.bookingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Khách hàng:</span>
                <span className="font-bold">
                  {props.previewInvoice.customerName} ({props.previewInvoice.customerPhone})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Thú cưng:</span>
                <span className="font-bold">
                  {props.previewInvoice.petName} ({props.previewInvoice.petSpecies})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Dịch vụ:</span>
                <span className="font-bold">{props.previewInvoice.serviceName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Tiền dịch vụ:</span>
                <span className="font-mono font-bold">
                  {props.previewInvoice.originalPrice.toLocaleString("vi-VN")}đ
                </span>
              </div>
              {typeof props.previewInvoice.prescriptionTotal === "number" &&
                props.previewInvoice.prescriptionTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Tiền đơn thuốc BS:</span>
                    <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                      {props.previewInvoice.prescriptionTotal.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                )}
              {typeof props.previewInvoice.alreadyPaidService === "number" &&
                props.previewInvoice.alreadyPaidService > 0 && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Đã trả trước (dịch vụ):</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      -{props.previewInvoice.alreadyPaidService.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                )}
              <div className="flex justify-between">
                <span className="text-zinc-500">Lễ tân thu ngân:</span>
                <span className="font-bold">{props.previewInvoice.issuedBy}</span>
              </div>
              <div className="flex justify-between pt-2 border-t font-extrabold text-sm text-[#6B1F2E] dark:text-[#FF7F6B]">
                <span>TỔNG HÓA ĐƠN:</span>
                <span className="font-mono">
                  {props.previewInvoice.finalAmount.toLocaleString("vi-VN")}đ
                </span>
              </div>
              {typeof props.previewInvoice.collectedNow === "number" &&
                props.previewInvoice.collectedNow > 0 &&
                props.previewInvoice.collectedNow !== props.previewInvoice.finalAmount && (
                  <div className="flex justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <span>Thực thu đợt này tại quầy:</span>
                    <span className="font-mono">
                      {props.previewInvoice.collectedNow.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={props.onCloseInvoice}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                if (props.previewInvoice) {
                  const opened = printServiceInvoiceReceipt(props.previewInvoice);
                  if (!opened) {
                    toast.error(
                      "Trình duyệt đang chặn cửa sổ in. Vui lòng bật popup để in hóa đơn."
                    );
                    return;
                  }
                  toast.success(
                    `Đã mở bản in hóa đơn ${props.previewInvoice.invoiceCode}!`
                  );
                }
                props.onCloseInvoice();
              }}
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In hóa đơn (PDF)</span>
            </button>
          </DialogFooter>
        </DialogContent>
        </Dialog>
      )}
    </>
  );
}
