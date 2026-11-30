"use client";

import React from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  PawPrint,
  Printer,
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
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { getWeightRangeLabel } from "@/data/serviceBookingData";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type {
  PetWeightValidationResult,
  ServiceInvoiceRecord,
  WeightPriceAdjustmentQuote,
} from "@/data/receptionistOpsData";
import { printServiceInvoiceReceipt } from "../audit/auditHelpers";

export const INVOICE_QUICK_NOTE_OPTIONS = [
  { value: "Thu tại quầy", label: "Thu tại quầy" },
  { value: "Thu sau (sau khi hoàn thành dịch vụ)", label: "Thu sau" },
] as const;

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

  // 3. Thu tiền ("Đã thu") & Xuất hóa đơn
  collectTarget: ExtendedBooking | null;
  collectMethod: "cash" | "bank_transfer";
  collectNote: string;
  onChangeCollectMethod: (val: "cash" | "bank_transfer") => void;
  onChangeCollectNote: (val: string) => void;
  onCloseCollect: () => void;
  onConfirmCollect: () => void;

  // 4. Hoàn / Bù tiền thủ công
  manualLedgerTarget: ExtendedBooking | null;
  manualKind: "refund" | "surcharge";
  manualAmount: string;
  manualMethod: "cash" | "vnpay" | "payos";
  manualReason: string;
  onChangeManualKind: (val: "refund" | "surcharge") => void;
  onChangeManualAmount: (val: string) => void;
  onChangeManualMethod: (val: "cash" | "vnpay" | "payos") => void;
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
      <Dialog
        open={Boolean(props.undoNoShowTarget)}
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

      {/* Modal 2: Điều chỉnh giá theo cân nặng thực tế */}
      <Dialog
        open={Boolean(props.weightModalTarget)}
        onOpenChange={(open) => {
          if (!open) props.onCloseWeightModal();
        }}
      >
        <DialogContent className="sm:max-w-[520px] p-0 overflow-hidden rounded-2xl gap-0">
          <div className="p-5 pb-4 border-b border-zinc-100 dark:border-border">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-base font-extrabold flex items-center gap-2 text-zinc-900 dark:text-foreground">
                <span className="w-8 h-8 rounded-xl bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] inline-flex items-center justify-center shrink-0">
                  <Scale className="w-4 h-4" />
                </span>
                <span>Cân Thực Tế &amp; Tính Lại Giá</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-500">
                Giá mới được hệ thống tự tính theo bảng giá hạng cân — không nhập giá tay.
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
                        {getWeightRangeLabel(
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
                        {getWeightRangeLabel(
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
            <button
              type="button"
              disabled={Boolean(
                props.weightInputValidation &&
                  !props.weightInputValidation.valid
              )}
              onClick={() => props.onApplyWeightDecision(true)}
              className="h-10 px-4 rounded-xl! bg-[#6B1F2E] hover:bg-[#581825] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shadow-xs transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {props.currentWeightQuote
                  ? `Đồng ý • ${props.currentWeightQuote.newPrice.toLocaleString("vi-VN")}đ`
                  : "Xác nhận giá mới"}
              </span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal 3: Thu tiền ("Đã thu") & Xuất hóa đơn */}
      <Dialog
        open={Boolean(props.collectTarget)}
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

          {props.collectTarget && (
            <div className="p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/80 dark:border-border flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-extrabold text-sm text-zinc-900 dark:text-foreground truncate">
                    {props.collectTarget.fullName} • {props.collectTarget.phone}
                  </div>
                  <div className="text-zinc-500 truncate">
                    {props.collectTarget.service} • Bé{" "}
                    <strong>{props.collectTarget.petName || "cưng"}</strong>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] uppercase font-bold text-zinc-400">
                    Số tiền thu
                  </div>
                  <div className="text-lg font-extrabold font-mono text-[#6B1F2E] dark:text-[#FF7F6B]">
                    {(
                      props.collectTarget.adjustedPrice ??
                      props.collectTarget.estimatedPrice ??
                      props.collectTarget.price ??
                      350000
                    ).toLocaleString("vi-VN")}
                    đ
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 block">
                  Hình thức thu tại quầy
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "cash" as const, label: "Tiền mặt tại quầy" },
                    { id: "bank_transfer" as const, label: "Chuyển khoản / QR" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => props.onChangeCollectMethod(m.id)}
                      className={`py-2.5 px-3 rounded-xl! border font-bold text-xs cursor-pointer transition-all ${
                        props.collectMethod === m.id
                          ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B] shadow-xs"
                          : "bg-white dark:bg-card text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-border hover:bg-zinc-50"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 block">
                  Ghi chú hóa đơn (chọn nhanh)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {INVOICE_QUICK_NOTE_OPTIONS.map((opt) => {
                    const isSelected = props.collectNote === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => props.onChangeCollectNote(opt.value)}
                        className={`py-2.5 px-3 rounded-xl! border font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          isSelected
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-white dark:bg-card text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-border hover:bg-zinc-50"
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
          )}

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

      {/* Modal 4: Ghi nhận Hoàn / Bù tiền thủ công */}
      <Dialog
        open={Boolean(props.manualLedgerTarget)}
        onOpenChange={(open) => {
          if (!open) props.onCloseManualLedger();
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-[#FF7F6B]" />
              <span>Ghi Nhận Hoàn / Bù Tiền Thủ Công</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ghi nhận số tiền hoàn trả hoặc thu bù thủ công (Tiền mặt, VNPay, PayOS) kèm người làm
              và lý do vào Audit Log.
            </DialogDescription>
          </DialogHeader>

          {props.manualLedgerTarget && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => props.onChangeManualKind("refund")}
                  className={`py-2 px-3 rounded-xl border font-bold cursor-pointer ${
                    props.manualKind === "refund"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-zinc-50 dark:bg-muted"
                  }`}
                >
                  Hoàn tiền cho khách
                </button>
                <button
                  type="button"
                  onClick={() => props.onChangeManualKind("surcharge")}
                  className={`py-2 px-3 rounded-xl border font-bold cursor-pointer ${
                    props.manualKind === "surcharge"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-zinc-50 dark:bg-muted"
                  }`}
                >
                  Thu bù phần chênh
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold block mb-1">Số tiền (VNĐ *):</label>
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
                  <label className="font-bold block mb-1">Kênh thực hiện:</label>
                  <select
                    value={props.manualMethod}
                    onChange={(e) =>
                      props.onChangeManualMethod(
                        e.target.value as "cash" | "vnpay" | "payos"
                      )
                    }
                    className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted font-semibold"
                  >
                    <option value="cash">Tiền mặt tại quầy</option>
                    <option value="vnpay">VNPay</option>
                    <option value="payos">PayOS</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">Lý do hoàn / bù tiền (Bắt buộc *):</label>
                <textarea
                  rows={2}
                  value={props.manualReason}
                  onChange={(e) => props.onChangeManualReason(e.target.value)}
                  placeholder="Ví dụ: Hoàn chênh lệch do cân nặng thực tế thấp hơn lúc đặt trả trước..."
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={props.onCloseManualLedger}
              className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={props.onConfirmManualLedger}
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold cursor-pointer"
            >
              Lưu phiếu &amp; Ghi Audit Log
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal 5: Xem & In Hóa đơn dịch vụ */}
      <Dialog
        open={Boolean(props.previewInvoice)}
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
                <span className="text-zinc-500">Lễ tân thu ngân:</span>
                <span className="font-bold">{props.previewInvoice.issuedBy}</span>
              </div>
              <div className="flex justify-between pt-2 border-t font-extrabold text-sm text-[#6B1F2E] dark:text-[#FF7F6B]">
                <span>TỔNG ĐÃ THU:</span>
                <span>{props.previewInvoice.finalAmount.toLocaleString("vi-VN")}đ</span>
              </div>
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
    </>
  );
}
