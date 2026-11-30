"use client";

import React from "react";
import { AlertTriangle, Calendar, Lock, Shuffle, Ticket } from "lucide-react";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  VOUCHER_SCOPE_LABELS,
  type ShopVoucher,
  type VoucherScope,
} from "./voucherTypesAndData";

export interface VoucherFormState {
  code: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderValue: number;
  /** Chuỗi số VNĐ cho mức giảm tối đa (để trống = không giới hạn trần) */
  maxDiscountInput: string;
  applicableTo: string;
  applicableScope: VoucherScope;
  startDate: string;
  endDate: string;
  maxUsage: number;
}

interface VoucherFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  todayIso: string;
  editingVoucher?: ShopVoucher | null;
  form: VoucherFormState;
  setForm: React.Dispatch<React.SetStateAction<VoucherFormState>>;
  onSubmit: (e: React.FormEvent) => void;
}

const DISCOUNT_TYPE_LABELS: Record<"percent" | "fixed", string> = {
  percent: "Giảm theo %",
  fixed: "Giảm số tiền cố định (VNĐ)",
};

function generateRandomVoucherCode(scope: VoucherScope): string {
  const prefix =
    scope === "service"
      ? "ANIMORA_SVC"
      : scope === "all"
      ? "ANIMORA_ALL"
      : "ANIMORA_SHOP";
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}_${suffix}`;
}

/**
 * Modal Tạo mới & Sửa / Gia hạn Voucher chuẩn Animora v1.5:
 * - Bổ sung ô nhập `Giảm tối đa (VNĐ)` khi chọn `%` và chọn 3 Phạm vi (`shop` | `service` | `all`).
 * - Khóa an toàn các trường tài chính khi chỉnh sửa voucher đã phát sinh lượt dùng (`usedCount > 0`).
 */
export function VoucherFormDialog({
  open,
  onOpenChange,
  todayIso,
  editingVoucher = null,
  form,
  setForm,
  onSubmit,
}: VoucherFormDialogProps) {
  const isEditing = Boolean(editingVoucher);
  const isSafetyLocked = Boolean(editingVoucher && editingVoucher.usedCount > 0);
  const showFixedExceedsMinWarning =
    form.discountType === "fixed" &&
    form.minOrderValue > 0 &&
    form.discountValue > form.minOrderValue;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={true}
        className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="text-lg font-bold flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#FF7F6B]" />
            {isEditing
              ? isSafetyLocked
                ? `Gia Hạn & Cập Nhật Giới Hạn (${editingVoucher?.code})`
                : `Chỉnh Sửa Mã Voucher (${editingVoucher?.code})`
              : "Tạo Mã Voucher Khuyến Mãi Mới"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {isEditing
              ? "Mọi thay đổi sẽ được lưu vết đầy đủ Trước → Sau vào Nhật ký Voucher."
              : "Thiết lập mã giảm giá, phạm vi áp dụng (Shop / Dịch vụ / Toàn hệ thống) và thời hạn hiệu lực."}
          </DialogDescription>
        </DialogHeader>

        {isSafetyLocked && editingVoucher && (
          <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-[11.5px] flex items-start gap-2">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <strong>Khóa an toàn kế toán:</strong> Mã này đã có{" "}
              <strong>{editingVoucher.usedCount} lượt sử dụng</strong>. Hệ thống
              khóa cứng <em>Mã code, Loại/Mức giảm, Giảm tối đa và Phạm vi</em>;
              bạn vẫn có thể <strong>gia hạn ngày kết thúc</strong>,{" "}
              <strong>nâng tổng lượt (≥ {editingVoucher.usedCount})</strong> và
              cập nhật mô tả.
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          {/* Mã code + Tạo mã nhanh */}
          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Mã Code:
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                disabled={isSafetyLocked}
                value={form.code}
                onChange={(e) =>
                  setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                }
                placeholder="VD: ANIMORA_TET20..."
                className="flex-1 p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted font-mono font-bold uppercase disabled:opacity-55 disabled:cursor-not-allowed"
              />
              {!isEditing && (
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      code: generateRandomVoucherCode(f.applicableScope),
                    }))
                  }
                  className="px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted hover:bg-zinc-100 dark:hover:bg-muted/80 font-bold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  title="Sinh mã voucher ngẫu nhiên"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Tạo mã
                </button>
              )}
            </div>
          </div>

          {/* Phạm vi áp dụng (3 scope chuẩn DB v1.5) */}
          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Phạm vi áp dụng:
            </label>
            <Select
              disabled={isSafetyLocked}
              value={form.applicableScope}
              onValueChange={(val) => {
                if (val) {
                  const nextScope = val as VoucherScope;
                  setForm((f) => ({
                    ...f,
                    applicableScope: nextScope,
                    applicableTo:
                      !isEditing &&
                      (f.applicableTo === "Toàn bộ sản phẩm Shop Animora" ||
                        f.applicableTo === "Tất cả dịch vụ Khám & Spa Animora" ||
                        f.applicableTo ===
                          "Áp dụng toàn hệ thống (Cửa hàng & Dịch vụ)")
                        ? nextScope === "service"
                          ? "Tất cả dịch vụ Khám & Spa Animora"
                          : nextScope === "all"
                          ? "Áp dụng toàn hệ thống (Cửa hàng & Dịch vụ)"
                          : "Toàn bộ sản phẩm Shop Animora"
                        : f.applicableTo,
                  }));
                }
              }}
            >
              <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold px-3 disabled:opacity-55">
                <SelectValue>
                  {VOUCHER_SCOPE_LABELS[form.applicableScope]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="rounded-xl">
                <SelectItem value="shop">{VOUCHER_SCOPE_LABELS.shop}</SelectItem>
                <SelectItem value="service">
                  {VOUCHER_SCOPE_LABELS.service}
                </SelectItem>
                <SelectItem value="all">{VOUCHER_SCOPE_LABELS.all}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Loại giảm & Mức giảm */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Loại giảm:
              </label>
              <Select
                disabled={isSafetyLocked}
                value={form.discountType}
                onValueChange={(val) => {
                  if (val) {
                    setForm((f) => ({
                      ...f,
                      discountType: val as "percent" | "fixed",
                    }));
                  }
                }}
              >
                <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold px-3 disabled:opacity-55">
                  <SelectValue>
                    {DISCOUNT_TYPE_LABELS[form.discountType]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" className="rounded-xl">
                  <SelectItem value="percent">Giảm theo %</SelectItem>
                  <SelectItem value="fixed">
                    Giảm số tiền cố định (VNĐ)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Mức giảm ({form.discountType === "percent" ? "%" : "VNĐ"}):
              </label>
              <input
                type="number"
                min={1}
                max={form.discountType === "percent" ? 100 : undefined}
                disabled={isSafetyLocked}
                value={form.discountValue}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    discountValue: Number(e.target.value),
                  }))
                }
                className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted font-bold disabled:opacity-55"
              />
            </div>
          </div>

          {/* Vá lỗi thiếu ô Mức giảm tối đa khi chọn Giảm theo % (BR-VCH-05 / EC-VCH-07) */}
          {form.discountType === "percent" && (
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Mức giảm tối đa (VNĐ) —{" "}
                <span className="font-normal text-zinc-400">
                  để trống nếu không giới hạn trần
                </span>
              </label>
              <input
                type="number"
                min={0}
                step={5000}
                disabled={isSafetyLocked}
                value={form.maxDiscountInput}
                onChange={(e) =>
                  setForm((f) => ({ ...f, maxDiscountInput: e.target.value }))
                }
                placeholder="VD: 100000 (hoặc để trống)"
                className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted font-semibold disabled:opacity-55"
              />
            </div>
          )}

          {showFixedExceedsMinWarning && (
            <div className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-[11px] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
              <span>
                Lưu ý: Mức giảm cố định đang lớn hơn giá trị đơn tối thiểu (hệ
                thống vẫn tự chặn mức giảm tối đa bằng tổng đơn hàng).
              </span>
            </div>
          )}

          {/* Đơn tối thiểu & Tổng lượt dùng */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Đơn tối thiểu (VNĐ):
              </label>
              <input
                type="number"
                min={0}
                step={10000}
                disabled={isSafetyLocked}
                value={form.minOrderValue}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    minOrderValue: Number(e.target.value),
                  }))
                }
                className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted disabled:opacity-55"
              />
            </div>
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Tổng lượt dùng tối đa
                {isSafetyLocked && editingVoucher
                  ? ` (≥ ${editingVoucher.usedCount})`
                  : ""}
                :
              </label>
              <input
                type="number"
                min={
                  isSafetyLocked && editingVoucher
                    ? editingVoucher.usedCount
                    : 1
                }
                value={form.maxUsage}
                onChange={(e) =>
                  setForm((f) => ({ ...f, maxUsage: Number(e.target.value) }))
                }
                className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted font-bold"
              />
            </div>
          </div>

          {/* Mô tả điều kiện áp dụng */}
          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Mô tả điều kiện hiển thị cho khách:
            </label>
            <input
              type="text"
              required
              value={form.applicableTo}
              onChange={(e) =>
                setForm((f) => ({ ...f, applicableTo: e.target.value }))
              }
              placeholder="Toàn bộ sản phẩm Shop / Dịch vụ Spa..."
              className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
            />
          </div>

          {/* Hiệu lực từ ngày → đến ngày */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Từ ngày:
              </label>
              <div
                className={`relative flex items-center justify-between w-full p-2.5 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted transition-colors ${
                  isSafetyLocked
                    ? "opacity-55 cursor-not-allowed"
                    : "cursor-pointer hover:border-[#FF7F6B]/60"
                }`}
              >
                <span className="text-xs font-medium text-zinc-900 dark:text-foreground">
                  {form.startDate
                    ? formatDateDdMmYyyy(form.startDate)
                    : "Chọn ngày"}
                </span>
                <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="date"
                  disabled={isSafetyLocked}
                  min={!isEditing ? todayIso || undefined : undefined}
                  value={form.startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setForm((f) => ({
                      ...f,
                      startDate: nextStart,
                      endDate:
                        f.endDate && nextStart > f.endDate
                          ? nextStart
                          : f.endDate,
                    }));
                  }}
                  aria-label="Từ ngày"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Đến ngày (Gia hạn):
              </label>
              <div className="relative flex items-center justify-between w-full p-2.5 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted cursor-pointer hover:border-[#FF7F6B]/60 transition-colors">
                <span className="text-xs font-medium text-zinc-900 dark:text-foreground">
                  {form.endDate ? formatDateDdMmYyyy(form.endDate) : "Chọn ngày"}
                </span>
                <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="date"
                  min={
                    isSafetyLocked
                      ? todayIso || form.startDate || undefined
                      : form.startDate || undefined
                  }
                  value={form.endDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, endDate: e.target.value }))
                  }
                  aria-label="Đến ngày"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-3 py-1.5 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer"
            >
              {isEditing ? "Lưu cập nhật" : "Phát hành Voucher"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
