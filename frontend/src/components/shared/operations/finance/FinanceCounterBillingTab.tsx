"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  ReceiptText,
  Scale,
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
import type {
  ManualRefundCompensationEntry,
  ServiceInvoiceRecord,
} from "@/data/receptionist/types";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import {
  type FinanceWorkspaceMode,
  normalizePaymentMethodV15,
} from "@/policies/financePolicy";

interface FinanceCounterBillingTabProps {
  invoices: ServiceInvoiceRecord[];
  manualLedgers: ManualRefundCompensationEntry[];
  mode: FinanceWorkspaceMode;
  periodLabel: string;
}

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

/**
 * Tab 2: Hóa đơn dịch vụ & Sổ Hoàn / Bù tiền thủ công Quầy Lễ Tân.
 * Đọc đồng bộ trực tiếp từ dữ liệu Quầy LT và gắn deep-link tra cứu lịch hẹn.
 */
export function FinanceCounterBillingTab({
  invoices,
  manualLedgers,
  mode,
  periodLabel,
}: FinanceCounterBillingTabProps) {
  const routePrefix = mode === "readonly" ? "/admin" : "/manager";

  const summary = useMemo(() => {
    const invoiceTotal = invoices.reduce((s, i) => s + (i.finalAmount || 0), 0);
    const surchargeTotal = manualLedgers
      .filter((m) => m.kind === "surcharge")
      .reduce((s, m) => s + (m.amount || 0), 0);
    const refundTotal = manualLedgers
      .filter((m) => m.kind === "refund")
      .reduce((s, m) => s + (m.amount || 0), 0);
    return { invoiceTotal, surchargeTotal, refundTotal };
  }, [invoices, manualLedgers]);

  const invPage = usePagination(invoices, 5);
  const mlPage = usePagination(manualLedgers, 5);

  return (
    <div className="space-y-5">
      {/* 3 thẻ tóm tắt nhanh đối soát Quầy LT */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card flex items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Hóa đơn Quầy LT ({periodLabel})
            </span>
            <div className="mt-1 text-lg font-heading font-extrabold text-zinc-900 dark:text-foreground">
              {fmtVnd(summary.invoiceTotal)}
            </div>
            <span className="text-xs text-zinc-500">
              {invoices.length} hóa đơn đã xuất
            </span>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <ReceiptText className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card flex items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Thu bù chênh lệch / thủ công
            </span>
            <div className="mt-1 text-lg font-heading font-extrabold text-emerald-600 dark:text-emerald-400">
              +{fmtVnd(summary.surchargeTotal)}
            </div>
            <span className="text-xs text-zinc-500">
              {manualLedgers.filter((m) => m.kind === "surcharge").length} phiếu
              thu bù
            </span>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card flex items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
              Hoàn tiền thủ công tại quầy
            </span>
            <div className="mt-1 text-lg font-heading font-extrabold text-violet-600 dark:text-violet-400">
              -{fmtVnd(summary.refundTotal)}
            </div>
            <span className="text-xs text-zinc-500">
              {manualLedgers.filter((m) => m.kind === "refund").length} phiếu
              hoàn tiền
            </span>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-violet-500/12 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
            <ArrowDownLeft className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Bảng 1: Hóa đơn dịch vụ & đơn thuốc tại quầy LT */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <ReceiptText className="w-5 h-5 text-sky-500" />
              Hóa Đơn Dịch Vụ &amp; Đơn Thuốc Quầy Lễ Tân
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Bao gồm điều chỉnh giá theo cân thực tế tại quầy và đơn thuốc thu
              theo ca khám
            </p>
          </div>
          <span className="text-xs font-semibold text-zinc-500 dark:text-muted-foreground">
            {invoices.length} hóa đơn
          </span>
        </div>

        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Mã HĐ / Lịch hẹn
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Khách hàng &amp; Bé
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Dịch vụ &amp; Kênh
              </TableHead>
              <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Chênh lệch cân
              </TableHead>
              <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Thực thu
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Phương thức
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Người xuất &amp; Giờ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
            {invPage.paginatedItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-8 text-center text-zinc-500 dark:text-muted-foreground"
                >
                  Chưa có hóa đơn quầy Lễ tân nào trong kỳ {periodLabel}.
                </TableCell>
              </TableRow>
            ) : (
              invPage.paginatedItems.map((inv) => (
                <TableRow
                  key={inv.id}
                  className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60"
                >
                  <TableCell className="py-3.5 px-3">
                    <div className="font-mono font-bold text-zinc-900 dark:text-foreground">
                      {inv.invoiceCode}
                    </div>
                    <Link
                      href={`${routePrefix}/bookings?code=${encodeURIComponent(
                        inv.bookingCode
                      )}`}
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline mt-0.5"
                    >
                      {inv.bookingCode}
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </TableCell>
                  <TableCell className="py-3.5 px-3">
                    <div className="font-semibold text-zinc-900 dark:text-foreground">
                      {inv.customerName}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                      {inv.petName} ({inv.petSpecies}) · {inv.customerPhone}
                    </div>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 max-w-[260px] whitespace-normal">
                    <div className="font-medium text-zinc-800 dark:text-foreground/90">
                      {inv.serviceName}
                    </div>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        inv.bookingChannel === "counter"
                          ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                          : "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                      }`}
                    >
                      {inv.bookingChannel === "counter"
                        ? "Tại quầy LT"
                        : "Đặt Online"}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-right font-mono">
                    {inv.weightDifferenceAmount !== 0 ? (
                      <span
                        className={`font-bold ${
                          inv.weightDifferenceAmount > 0
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-sky-600 dark:text-sky-400"
                        }`}
                      >
                        {inv.weightDifferenceAmount > 0 ? "+" : ""}
                        {fmtVnd(inv.weightDifferenceAmount)}
                      </span>
                    ) : (
                      <span className="text-zinc-400">0₫</span>
                    )}
                    {inv.actualWeightKg ? (
                      <div className="text-[10px] text-zinc-500">
                        Cân: {inv.actualWeightKg}kg
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    +{fmtVnd(inv.finalAmount)}
                  </TableCell>
                  <TableCell className="py-3.5 px-3 text-center">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-300">
                      {normalizePaymentMethodV15(inv.paymentMethod)}
                    </span>
                  </TableCell>
                  <TableCell className="py-3.5 px-3 whitespace-nowrap">
                    <div className="font-medium text-zinc-800 dark:text-foreground/90">
                      {inv.issuedBy}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {formatDateTimeDdMmYyyy(inv.issuedAt)}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <TablePagination
          currentPage={invPage.currentPage}
          totalPages={invPage.totalPages}
          onPageChange={invPage.setCurrentPage}
        />
      </div>

      {/* Bảng 2: Sổ Hoàn / Bù tiền thủ công Quầy LT */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <Scale className="w-5 h-5 text-violet-500" />
              Lịch Sử Hoàn / Bù Tiền Thủ Công Tại Quầy
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Lưu đầy đủ số tiền, phương thức, người thao tác và lý do theo
              Chính sách thu ngân Animora
            </p>
          </div>
          <span className="text-xs font-semibold text-zinc-500 dark:text-muted-foreground">
            {manualLedgers.length} phiếu
          </span>
        </div>

        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Mã phiếu / Lịch hẹn
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Phân loại
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Khách hàng
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Lý do nghiệp vụ
              </TableHead>
              <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Số tiền
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Phương thức
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                Người xử lý &amp; Giờ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
            {mlPage.paginatedItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-8 text-center text-zinc-500 dark:text-muted-foreground"
                >
                  Chưa có phiếu hoàn/bù tiền thủ công nào trong kỳ {periodLabel}.
                </TableCell>
              </TableRow>
            ) : (
              mlPage.paginatedItems.map((ml) => {
                const isSurcharge = ml.kind === "surcharge";
                return (
                  <TableRow
                    key={ml.id}
                    className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60"
                  >
                    <TableCell className="py-3.5 px-3">
                      <div className="font-mono font-bold text-zinc-900 dark:text-foreground">
                        {ml.code}
                      </div>
                      {ml.bookingCode && (
                        <Link
                          href={`${routePrefix}/bookings?code=${encodeURIComponent(
                            ml.bookingCode
                          )}`}
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline mt-0.5"
                        >
                          {ml.bookingCode}
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </TableCell>
                    <TableCell className="py-3.5 px-3">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isSurcharge
                            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                            : "bg-violet-500/12 text-violet-700 dark:text-violet-300"
                        }`}
                      >
                        {isSurcharge ? "Thu bù (+)" : "Hoàn tiền (−)"}
                      </span>
                    </TableCell>
                    <TableCell className="py-3.5 px-3">
                      <div className="font-semibold text-zinc-900 dark:text-foreground">
                        {ml.customerName}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {ml.customerPhone}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 px-3 max-w-[280px] whitespace-normal text-zinc-700 dark:text-foreground/90">
                      {ml.reason}
                    </TableCell>
                    <TableCell
                      className={`py-3.5 px-3 text-right font-extrabold whitespace-nowrap ${
                        isSurcharge
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {isSurcharge ? "+" : "-"}
                      {fmtVnd(ml.amount)}
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-300">
                        {normalizePaymentMethodV15(ml.method)}
                      </span>
                    </TableCell>
                    <TableCell className="py-3.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-zinc-800 dark:text-foreground/90">
                        {ml.processedBy}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500">
                        {formatDateTimeDdMmYyyy(ml.createdAt)}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <TablePagination
          currentPage={mlPage.currentPage}
          totalPages={mlPage.totalPages}
          onPageChange={mlPage.setCurrentPage}
        />
      </div>
    </div>
  );
}
