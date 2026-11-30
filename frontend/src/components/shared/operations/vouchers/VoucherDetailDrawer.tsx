"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  Calendar,
  Copy,
  CopyPlus,
  ExternalLink,
  Pencil,
  ShieldAlert,
  Ticket,
  UserCheck,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
  formatDateDdMmYyyy,
  formatDateTimeDdMmYyyy,
} from "@/utils/dateFormat";
import {
  VOUCHER_SCOPE_LABELS,
  getEffectiveVoucherStatus,
  type ShopVoucher,
  type VoucherUsageRecord,
} from "./voucherTypesAndData";

interface VoucherDetailDrawerProps {
  voucher: ShopVoucher | null;
  onClose: () => void;
  usageHistory: VoucherUsageRecord[];
  todayIso: string;
  isReadOnly: boolean;
  onCopyCode: (code: string) => void;
  onEdit: (voucher: ShopVoucher) => void;
  onDuplicate: (voucher: ShopVoucher) => void;
}

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

/**
 * Drawer Chi tiết Voucher 360°:
 * - Xem thông số, phạm vi, nguồn PA2 (kèm SĐT đích danh & deep-link lịch hẹn gốc)
 * - Xem toàn bộ lượt đã sử dụng / đã hoàn lượt riêng của mã đó (5 dòng/trang) kèm deep-link ORD-/DL-.
 */
export function VoucherDetailDrawer({
  voucher,
  onClose,
  usageHistory,
  todayIso,
  isReadOnly,
  onCopyCode,
  onEdit,
  onDuplicate,
}: VoucherDetailDrawerProps) {
  const routePrefix = isReadOnly ? "/admin" : "/manager";

  const voucherUsages = useMemo(() => {
    if (!voucher) return [];
    const upper = voucher.code.toUpperCase();
    return usageHistory.filter((u) => u.voucherCode.toUpperCase() === upper);
  }, [voucher, usageHistory]);

  const realizedBudget = useMemo(
    () =>
      voucherUsages
        .filter((u) => u.usageStatus === "Used")
        .reduce((s, u) => s + (u.discountAmount || 0), 0),
    [voucherUsages]
  );

  const page = usePagination(voucherUsages, 5);

  if (!voucher) return null;

  const effectiveStatus = getEffectiveVoucherStatus(voucher, todayIso);
  const progressPct = Math.min(
    100,
    Math.round((voucher.usedCount / Math.max(1, voucher.maxUsage)) * 100)
  );

  return (
    <Sheet open={Boolean(voucher)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl overflow-y-auto p-6 space-y-5"
      >
        <SheetHeader className="space-y-2 pr-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] font-mono font-extrabold text-sm border border-[#6B1F2E]/20">
              <Ticket className="w-4 h-4" />
              {voucher.code}
            </span>
            <button
              type="button"
              onClick={() => onCopyCode(voucher.code)}
              className="px-2.5 py-1 rounded-xl border border-zinc-200 dark:border-border text-[11px] font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Sao chép
            </button>
            {voucher.isEmergencyComp && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                Đền bù PA2 (15%)
              </span>
            )}
          </div>
          <SheetTitle className="text-base font-bold text-zinc-900 dark:text-foreground">
            {voucher.applicableTo}
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground flex flex-wrap items-center gap-2">
            <span>Phạm vi: {VOUCHER_SCOPE_LABELS[voucher.applicableScope]}</span>
            <span>·</span>
            <span>
              Trạng thái:{" "}
              <strong>
                {effectiveStatus === "active"
                  ? "Đang chạy"
                  : effectiveStatus === "paused"
                  ? "Tạm dừng"
                  : effectiveStatus === "upcoming"
                  ? "Sắp diễn ra"
                  : effectiveStatus === "exhausted"
                  ? "Đã hết lượt"
                  : "Hết hạn"}
              </strong>
            </span>
          </SheetDescription>
        </SheetHeader>

        {/* Thông tin khách đích danh cho Voucher PA2 */}
        {voucher.isEmergencyComp && (
          <div className="p-3.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs space-y-1.5">
            <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 shrink-0" />
              Khóa đích danh khách hàng bị ảnh hưởng Nghỉ đột xuất (PA2)
            </div>
            <div className="text-amber-900/90 dark:text-amber-100/90 flex flex-wrap items-center justify-between gap-2">
              <span>
                Khách:{" "}
                <strong>{voucher.targetCustomerName || "Khách hàng"}</strong>
                {voucher.targetCustomerPhone
                  ? ` · SĐT: ${voucher.targetCustomerPhone}`
                  : ""}
              </span>
              {voucher.sourceBookingCode && (
                <Link
                  href={`${routePrefix}/bookings?code=${encodeURIComponent(
                    voucher.sourceBookingCode
                  )}`}
                  className="inline-flex items-center gap-1 font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline"
                >
                  Lịch gốc {voucher.sourceBookingCode}
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Thông số chi tiết */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/40">
            <div className="text-[11px] text-zinc-500 font-semibold">
              Mức ưu đãi
            </div>
            <div className="mt-1 text-base font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
              {voucher.discountType === "percent"
                ? `Giảm ${voucher.discountValue}%`
                : `Giảm ${fmtVnd(voucher.discountValue)}`}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {voucher.discountType === "percent"
                ? voucher.maxDiscount
                  ? `Giảm tối đa: ${fmtVnd(voucher.maxDiscount)}`
                  : "Không giới hạn trần giảm"
                : "Trừ thẳng vào tổng đơn"}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/40">
            <div className="text-[11px] text-zinc-500 font-semibold">
              Đơn tối thiểu &amp; Ngân sách thực
            </div>
            <div className="mt-1 text-base font-extrabold text-zinc-900 dark:text-foreground">
              {voucher.minOrderValue > 0
                ? fmtVnd(voucher.minOrderValue)
                : "0₫ (Mọi đơn)"}
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
              Đã giảm thực tế: {fmtVnd(realizedBudget)}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/40">
            <div className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#FF7F6B]" />
              Thời hạn hiệu lực
            </div>
            <div className="mt-1 font-mono font-bold text-zinc-900 dark:text-foreground">
              {formatDateDdMmYyyy(voucher.startDate)} →{" "}
              {formatDateDdMmYyyy(voucher.endDate)}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/70 dark:bg-muted/40">
            <div className="text-[11px] text-zinc-500 font-semibold">
              Tiến độ lượt dùng
            </div>
            <div className="mt-1 font-bold text-zinc-900 dark:text-foreground">
              {voucher.usedCount} / {voucher.maxUsage} lượt ({progressPct}%)
            </div>
            <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-muted mt-1.5 overflow-hidden">
              <div
                className="h-full bg-[#FF7F6B] rounded-full"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Hành động nhanh cho Quản lý */}
        {!isReadOnly && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(voucher);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              {voucher.usedCount > 0 ? "Gia hạn / Nâng lượt" : "Chỉnh sửa mã"}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onDuplicate(voucher);
              }}
              className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-zinc-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5" />
              Nhân bản thành mã mới
            </button>
          </div>
        )}

        {/* Lịch sử áp dụng riêng của mã này */}
        <div className="space-y-3 pt-2 border-t border-zinc-200/80 dark:border-border">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-muted-foreground">
              Lịch sử áp dụng mã này ({voucherUsages.length})
            </h4>
          </div>

          {page.paginatedItems.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center text-xs text-zinc-500">
              Chưa ghi nhận giao dịch chi tiết nào áp dụng mã{" "}
              <strong className="font-mono">{voucher.code}</strong> trong bộ nhớ
              lịch sử gần đây.
            </div>
          ) : (
            <div className="space-y-2">
              {page.paginatedItems.map((row) => {
                const isBooking = row.referenceType === "booking";
                const href = isBooking
                  ? `${routePrefix}/bookings?code=${encodeURIComponent(
                      row.orderCode
                    )}`
                  : `${routePrefix}/shop?tab=orders&code=${encodeURIComponent(
                      row.orderCode
                    )}`;
                return (
                  <div
                    key={row.id}
                    className="p-3 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/30 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={href}
                          className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                        >
                          {row.orderCode}
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.usageStatus === "Used"
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                              : "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {row.usageStatus === "Used"
                            ? "Đã dùng"
                            : "Đã hoàn lượt"}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-600 dark:text-muted-foreground truncate">
                        {row.customerName || row.customerKey}
                        {row.customerPhone ? ` · ${row.customerPhone}` : ""}
                      </div>
                      {row.revertReason && (
                        <div className="text-[10.5px] text-amber-700 dark:text-amber-300">
                          Lý do hoàn: {row.revertReason}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-extrabold ${
                          row.usageStatus === "Used"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-zinc-400 line-through"
                        }`}
                      >
                        -{fmtVnd(row.discountAmount)}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500">
                        {formatDateTimeDdMmYyyy(row.usedAt)}
                      </div>
                    </div>
                  </div>
                );
              })}

              <TablePagination
                currentPage={page.currentPage}
                totalPages={page.totalPages}
                onPageChange={page.setCurrentPage}
                tone="manager"
              />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
