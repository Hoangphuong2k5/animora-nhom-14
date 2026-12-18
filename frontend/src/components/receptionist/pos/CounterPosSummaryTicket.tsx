"use client";

import React from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  PawPrint,
  Receipt,
  UserCheck,
  Zap,
} from "lucide-react";
import type { ServiceEntity } from "@/data/servicesData";
import type { DoctorDirectoryItem } from "@/data/doctorsDirectory";
import type {
  CustomerViolationAssessment,
  PosSequentialServiceLinePreview,
  WalkInCustomerRecord,
  WalkInPetRecord,
} from "@/data/receptionistOpsData";
import {
  calculateServiceEndTime,
  estimateServicePrice,
} from "@/data/serviceBookingData";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import type { BookingWeightRangeId } from "@/types";
import { ShopVoucherPicker } from "@/components/shop/shared/ShopVoucherPicker";

export type CounterPaymentOption =
  | "postpaid_cash"
  | "postpaid_bank"
  | "prepaid_cash"
  | "prepaid_bank";

interface CounterPosSummaryTicketProps {
  selectedCustomer: WalkInCustomerRecord | null;
  selectedPet: WalkInPetRecord | null;
  weightRange: BookingWeightRangeId;
  petType?: string;
  petSpecies?: string;
  petWeightKg?: number;
  selectedServices: ServiceEntity[];
  sequentialLines?: PosSequentialServiceLinePreview[];
  sequentialError?: string | null;
  totalDurationMinutes: number;
  basePrice?: number;
  preferredStaffSurcharge?: number;
  totalPrice: number;
  appliedVoucherCode?: string;
  voucherDiscountAmount?: number;
  finalTotalPrice?: number;
  bookingMode: "walk_in_now" | "scheduled";
  date: string;
  timeSlot: string;
  assignedStaff: DoctorDirectoryItem | null;
  isAutoAssigned: boolean;
  violationAssessment: CustomerViolationAssessment | null;
  paymentOption: CounterPaymentOption;
  note: string;
  canSubmit: boolean;
  isSubmitting?: boolean;
  onApplyVoucher?: (code: string) => void;
  onRemoveVoucher?: () => void;
  onChangePaymentOption: (opt: CounterPaymentOption) => void;
  onChangeNote: (val: string) => void;
  onSubmit: () => void;
}

export function CounterPosSummaryTicket({
  selectedCustomer,
  selectedPet,
  weightRange,
  petType = "Chó",
  petSpecies,
  petWeightKg,
  selectedServices,
  sequentialLines = [],
  sequentialError = null,
  totalDurationMinutes,
  basePrice,
  preferredStaffSurcharge = 0,
  totalPrice,
  appliedVoucherCode = "",
  voucherDiscountAmount = 0,
  finalTotalPrice,
  bookingMode,
  date,
  timeSlot,
  assignedStaff,
  isAutoAssigned,
  violationAssessment,
  paymentOption,
  note,
  canSubmit,
  isSubmitting = false,
  onApplyVoucher,
  onRemoveVoucher,
  onChangePaymentOption,
  onChangeNote,
  onSubmit,
}: CounterPosSummaryTicketProps) {
  const effectiveFinalPrice =
    typeof finalTotalPrice === "number"
      ? finalTotalPrice
      : Math.max(0, totalPrice - voucherDiscountAmount);
  const isPrepaidSelected = paymentOption.startsWith("prepaid_");
  const isBankSelected = paymentOption.endsWith("_bank");
  const isPostpaidLocked = Boolean(violationAssessment?.isPostpaidLocked);
  const endTime = timeSlot
    ? calculateServiceEndTime(timeSlot, totalDurationMinutes || 45)
    : "";
  const allAssignedStaffNames = Array.from(
    new Set(
      sequentialLines
        .map((line) => line.assignedStaff?.name)
        .filter((name): name is string => Boolean(name))
    )
  );
  const hasWeightBasedSelected = selectedServices.some(
    (s) => s.dependsOnWeight
  );
  const shouldWarnPrepaidDeclaredWeight =
    isPrepaidSelected &&
    hasWeightBasedSelected &&
    Boolean(selectedPet) &&
    !selectedPet?.lockedByVet;

  return (
    <aside className="rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden sticky top-20">
      {/* Ticket Header */}
      <div className="bg-linear-to-r from-[#6B1F2E] to-[#8C2B3E] px-5 py-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#FFD166]" />
            <span className="text-xs font-extrabold uppercase tracking-wider">
              Phiếu Đặt Tại Quầy
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              bookingMode === "walk_in_now"
                ? "bg-emerald-400 text-emerald-950"
                : "bg-white/20 text-white"
            }`}
          >
            {bookingMode === "walk_in_now"
              ? "Làm ngay • Đã đến"
              : "Hẹn giờ • Đã xác nhận"}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4 text-xs">
        {/* Customer & Pet Summary */}
        <div className="space-y-2 pb-3 border-b border-dashed border-zinc-200 dark:border-border">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" /> Khách hàng
            </span>
            <span className="font-bold text-zinc-900 dark:text-foreground text-right">
              {selectedCustomer
                ? `${selectedCustomer.fullName} (${
                    selectedCustomer.phone ||
                    selectedCustomer.email ||
                    "Chưa cập nhật SĐT"
                  })`
                : "Chưa chọn khách"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500 flex items-center gap-1.5">
              <PawPrint className="w-3.5 h-3.5" /> Thú cưng
            </span>
            <span className="font-bold text-zinc-900 dark:text-foreground text-right">
              {selectedPet
                ? `${selectedPet.name} • ${selectedPet.species} • ${selectedPet.weightKg}kg`
                : "Chưa chọn bé"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Thời gian
            </span>
            <span className="font-bold text-zinc-900 dark:text-foreground text-right">
              {date ? formatDateDdMmYyyy(date) : "—"}
              {timeSlot ? ` • ${timeSlot}–${endTime}` : " • Chưa chọn giờ"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500 shrink-0">Nhân sự</span>
            <span className="font-bold text-zinc-900 dark:text-foreground text-right">
              {allAssignedStaffNames.length >= 2
                ? allAssignedStaffNames.join(", ")
                : assignedStaff
                ? `${assignedStaff.name}${isAutoAssigned ? " (Tự gán)" : ""}`
                : "Hệ thống tự gán"}
            </span>
          </div>
        </div>

        {/* Selected Services List */}
        <div className="space-y-2 pb-3 border-b border-dashed border-zinc-200 dark:border-border">
          <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 uppercase">
            <span>Dịch vụ ({selectedServices.length})</span>
            <span>{totalDurationMinutes} phút</span>
          </div>

          {selectedServices.length === 0 ? (
            <p className="text-zinc-400 italic">
              Chọn ít nhất 1 dịch vụ ở cột bên trái.
            </p>
          ) : sequentialLines.length > 0 ? (
            <div className="space-y-2">
              {sequentialLines.map((line, idx) => (
                <div
                  key={line.serviceId}
                  className="p-2 rounded-xl bg-zinc-50 dark:bg-muted/40 border border-zinc-100 dark:border-border space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-zinc-800 dark:text-foreground truncate">
                      #{idx + 1} {line.serviceName}
                    </span>
                    <span className="font-extrabold font-mono text-zinc-900 dark:text-foreground shrink-0">
                      {line.finalPrice.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                    <span className="truncate">
                      {line.startTime && line.endTime
                        ? `${line.startTime}–${line.endTime} • `
                        : ""}
                      {line.assignedStaff?.name || "Chưa có nhân sự rảnh"}
                    </span>
                    {line.isPreferredStaff && (
                      <span className="text-amber-600 dark:text-amber-400 font-bold shrink-0">
                        Đích danh +10%
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {selectedServices.map((srv) => {
                const p = estimateServicePrice(
                  srv,
                  weightRange,
                  petSpecies || petType,
                  petWeightKg
                );
                return (
                  <div
                    key={srv.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-zinc-700 dark:text-zinc-300 truncate">
                      • {srv.name.vi}
                    </span>
                    <span className="font-bold text-zinc-900 dark:text-foreground shrink-0">
                      {p.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {preferredStaffSurcharge > 0 && (
            <div className="pt-1.5 space-y-1 border-t border-zinc-100 dark:border-border text-[11px]">
              <div className="flex items-center justify-between text-zinc-500">
                <span>Giá dịch vụ gốc</span>
                <span className="font-semibold">
                  {(basePrice ?? totalPrice - preferredStaffSurcharge).toLocaleString("vi-VN")}đ
                </span>
              </div>
              <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-bold">
                <span>Phụ phí chọn đích danh (+10%)</span>
                <span>+{preferredStaffSurcharge.toLocaleString("vi-VN")}đ</span>
              </div>
            </div>
          )}

          {onApplyVoucher && onRemoveVoucher && selectedServices.length > 0 && (
            <ShopVoucherPicker
              lang="vi"
              scope="service"
              subtotal={totalPrice}
              appliedCouponCode={appliedVoucherCode || null}
              discountAmount={voucherDiscountAmount}
              currentUser={null}
              customerPhone={selectedCustomer?.phone || null}
              onBehalfOfCustomer={true}
              errorTextColor="#E11D48"
              onApplyCoupon={onApplyVoucher}
              onRemoveCoupon={onRemoveVoucher}
            />
          )}

          {voucherDiscountAmount > 0 && (
            <div className="pt-1 flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <span>Giảm Voucher ({appliedVoucherCode})</span>
              <span>-{voucherDiscountAmount.toLocaleString("vi-VN")}đ</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between text-sm font-extrabold">
            <span className="text-zinc-900 dark:text-foreground">
              {voucherDiscountAmount > 0 ? "Tổng sau giảm" : "Tổng tạm tính"}
            </span>
            <span className="text-lg text-[#6B1F2E] dark:text-[#FF7F6B]">
              {effectiveFinalPrice.toLocaleString("vi-VN")}đ
            </span>
          </div>
        </div>

        {/* Counter Payment Options */}
        <div className="space-y-2.5">
          <div className="font-bold text-zinc-700 dark:text-zinc-300">
            Thanh toán tại quầy
          </div>

          {/* 1. Thời điểm thanh toán */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isPostpaidLocked}
              onClick={() =>
                onChangePaymentOption(
                  isBankSelected ? "postpaid_bank" : "postpaid_cash"
                )
              }
              className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-0.5 ${
                isPostpaidLocked
                  ? "bg-zinc-100 dark:bg-muted/40 border-zinc-200 dark:border-border text-zinc-400 cursor-not-allowed"
                  : !isPrepaidSelected
                  ? "border-[#6B1F2E] bg-[#6B1F2E]/5 dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/10 text-[#6B1F2E] dark:text-[#FF7F6B] font-bold cursor-pointer"
                  : "border-zinc-200 dark:border-border hover:border-[#6B1F2E]/40 cursor-pointer"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                {isPostpaidLocked ? (
                  <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
                <span>Trả sau khi làm</span>
              </span>
              <span className="text-[10px] font-medium text-zinc-500 dark:text-muted-foreground pl-5">
                {isPostpaidLocked
                  ? `Bị khóa (${violationAssessment?.prepaidCompletedSinceLock ?? 0}/2)`
                  : "Thu tại quầy sau ca"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChangePaymentOption(
                  isBankSelected ? "prepaid_bank" : "prepaid_cash"
                )
              }
              className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-0.5 cursor-pointer ${
                isPrepaidSelected
                  ? "border-[#6B1F2E] bg-[#6B1F2E]/5 dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/10 text-[#6B1F2E] dark:text-[#FF7F6B] font-bold"
                  : "border-zinc-200 dark:border-border hover:border-[#6B1F2E]/40"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                <Zap className="w-3.5 h-3.5 text-[#FF7F6B] shrink-0" />
                <span>Trả trước ngay</span>
              </span>
              <span className="text-[10px] font-medium text-zinc-500 dark:text-muted-foreground pl-5">
                Thu ngay khi tạo lịch
              </span>
            </button>
          </div>

          {isPostpaidLocked && (
            <p className="text-[10px] text-rose-600 dark:text-rose-400 px-1">
              Tiến độ mở khóa trả sau:{" "}
              <strong>
                {violationAssessment?.prepaidCompletedSinceLock ?? 0}/2 ca trả
                trước hoàn thành
              </strong>
              .
            </p>
          )}

          {/* 2. Phương thức thanh toán (áp dụng cho cả Trả sau và Trả trước) */}
          <div className="p-2.5 rounded-xl bg-zinc-50/80 dark:bg-muted/40 border border-zinc-200/80 dark:border-border space-y-1.5">
            <div className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
              Phương thức thanh toán
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangePaymentOption(
                    isPrepaidSelected ? "prepaid_cash" : "postpaid_cash"
                  )
                }
                className={`py-2 px-2 rounded-lg border text-[11px] whitespace-nowrap transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  !isBankSelected
                    ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B] font-bold shadow-2xs"
                    : "bg-white dark:bg-card text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-border hover:border-[#6B1F2E]/40 font-semibold"
                }`}
              >
                <Banknote className="w-3.5 h-3.5 shrink-0" />
                <span>Tiền mặt</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangePaymentOption(
                    isPrepaidSelected ? "prepaid_bank" : "postpaid_bank"
                  )
                }
                className={`py-2 px-2 rounded-lg border text-[11px] whitespace-nowrap transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  isBankSelected
                    ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B] font-bold shadow-2xs"
                    : "bg-white dark:bg-card text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-border hover:border-[#6B1F2E]/40 font-semibold"
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>Chuyển khoản</span>
              </button>
            </div>
          </div>

          {shouldWarnPrepaidDeclaredWeight && selectedPet && (
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Bé <strong>{selectedPet.name}</strong> đang dùng cân nặng do
                khách khai (<strong>{selectedPet.weightKg}kg</strong>) — nên
                cân thực tế tại quầy trước khi thu trả trước để tránh thu bù /
                hoàn tiền.
              </span>
            </div>
          )}
        </div>

        {/* Ghi chú nhanh */}
        <div className="space-y-1">
          <label className="font-bold text-zinc-700 dark:text-zinc-300 block">
            Ghi chú tại quầy (tùy chọn)
          </label>
          <textarea
            value={note}
            onChange={(e) => onChangeNote(e.target.value)}
            rows={2}
            placeholder="Ví dụ: Bé hơi nhát máy sấy, khách đợi lấy liền..."
            className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-xs resize-none"
          />
        </div>

        {sequentialError && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300 font-semibold flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{sequentialError}</span>
          </div>
        )}

        {/* 1-Click Submit Button */}
        <button
          type="button"
          disabled={!canSubmit}
          onClick={onSubmit}
          className={`w-full h-11 rounded-xl text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            bookingMode === "walk_in_now"
              ? "bg-emerald-600 hover:bg-emerald-700"
              : "bg-[#6B1F2E] hover:bg-[#581825]"
          }`}
        >
          {isSubmitting ? (
            <span>Đang tạo lịch hẹn...</span>
          ) : bookingMode === "walk_in_now" ? (
            <>
              <Zap className="w-4 h-4" />
              Tạo Lịch &amp; Check-in Ngay
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              Xác Nhận Hẹn Giờ Tại Quầy
            </>
          )}
        </button>
      </div>
    </aside>
  );
}

