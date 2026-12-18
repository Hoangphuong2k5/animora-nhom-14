"use client";

import React, { useMemo, useState } from "react";
import { Eye, FileText, Pill, Printer, Scale } from "lucide-react";
import { toast } from "sonner";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import type { ServiceInvoiceRecord } from "@/data/receptionistOpsData";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
  formatPaymentMethodVi,
  isPrescriptionInvoice,
  printServiceInvoiceReceipt,
} from "./auditHelpers";

type InvoiceFilterKind = "all" | "service" | "rx" | "cash" | "digital";

interface InvoiceListPanelProps {
  invoices: ServiceInvoiceRecord[];
  hasGlobalFilter: boolean;
}

const FILTER_OPTIONS: { id: InvoiceFilterKind; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "service", label: "Dịch vụ" },
  { id: "rx", label: "Đơn thuốc BS" },
  { id: "cash", label: "Tiền mặt" },
  { id: "digital", label: "Chuyển khoản" },
];

export function InvoiceListPanel({
  invoices,
  hasGlobalFilter,
}: InvoiceListPanelProps) {
  const [filter, setFilter] = useState<InvoiceFilterKind>("all");
  const [selectedInvoice, setSelectedInvoice] =
    useState<ServiceInvoiceRecord | null>(null);

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (filter === "service") return !isPrescriptionInvoice(inv);
      if (filter === "rx") return isPrescriptionInvoice(inv);
      if (filter === "cash") return inv.paymentMethod === "cash";
      if (filter === "digital") return inv.paymentMethod !== "cash";
      return true;
    });
  }, [invoices, filter]);

  const { currentPage, setCurrentPage, totalPages, paginatedItems } =
    usePagination(filtered, 5);

  const totalFilteredAmount = useMemo(
    () => filtered.reduce((sum, inv) => sum + (inv.finalAmount || 0), 0),
    [filtered]
  );

  const handlePrint = (inv: ServiceInvoiceRecord) => {
    const opened = printServiceInvoiceReceipt(inv);
    if (!opened) {
      toast.error(
        "Trình duyệt đang chặn cửa sổ in. Vui lòng cho phép popup để in hóa đơn."
      );
      return;
    }
    toast.success(`Đã mở bản in hóa đơn ${inv.invoiceCode}.`);
  };

  return (
    <div className="space-y-4">
      {/* Sub-filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setFilter(opt.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                filter === opt.id
                  ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B]"
                  : "bg-zinc-50 dark:bg-muted/60 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-zinc-500 dark:text-muted-foreground">
          Hiển thị <strong className="text-zinc-800 dark:text-foreground">{filtered.length}</strong> hóa đơn • Tổng:{" "}
          <strong className="text-emerald-600 dark:text-emerald-400">
            {totalFilteredAmount.toLocaleString("vi-VN")}đ
          </strong>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center space-y-1.5">
          <FileText className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-bold text-zinc-600 dark:text-zinc-300">
            {hasGlobalFilter || filter !== "all"
              ? "Không tìm thấy hóa đơn phù hợp với bộ lọc."
              : "Chưa có hóa đơn nào được xuất."}
          </p>
          <p className="text-xs text-zinc-400">
            {hasGlobalFilter || filter !== "all"
              ? "Hãy thử đổi từ khóa tìm kiếm hoặc chọn lại bộ lọc."
              : 'Hóa đơn sẽ tự động xuất hiện sau khi bạn bấm "Đã thu & Xuất HĐ" hoặc thu đơn thuốc tại Quầy Tiếp Nhận.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 dark:border-border">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-zinc-50/90 dark:bg-muted/40 border-b border-zinc-200/80 dark:border-border text-[11px] uppercase tracking-wide text-zinc-500 dark:text-muted-foreground">
                <th className="py-3 px-4 font-bold">Mã HĐ &amp; Đơn</th>
                <th className="py-3 px-4 font-bold">Khách hàng &amp; Bé</th>
                <th className="py-3 px-4 font-bold">Nội dung</th>
                <th className="py-3 px-4 font-bold">Thanh toán</th>
                <th className="py-3 px-4 font-bold text-right">Tổng thu</th>
                <th className="py-3 px-4 font-bold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-border/70 bg-white dark:bg-card">
              {paginatedItems.map((inv) => {
                const isRx = isPrescriptionInvoice(inv);
                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-muted/30 transition-colors"
                  >
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-mono font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {inv.invoiceCode}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="font-mono text-[11px] text-zinc-500">
                          {inv.bookingCode}
                        </span>
                        {isRx ? (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300">
                            <Pill className="w-2.5 h-2.5" /> Đơn thuốc
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
                            Dịch vụ
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top">
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        {inv.customerName}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {inv.customerPhone} • Bé{" "}
                        <strong className="text-zinc-700 dark:text-zinc-300">
                          {inv.petName}
                        </strong>{" "}
                        ({inv.petSpecies})
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top max-w-[240px]">
                      <div className="font-semibold text-zinc-800 dark:text-foreground line-clamp-2">
                        {inv.serviceName}
                      </div>
                      {inv.weightDifferenceAmount !== 0 && (
                        <div className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-1.5 py-0.5 rounded-md">
                          <Scale className="w-2.5 h-2.5" />
                          Chênh lệch cân:{" "}
                          {inv.weightDifferenceAmount > 0 ? "+" : "-"}
                          {Math.abs(inv.weightDifferenceAmount).toLocaleString(
                            "vi-VN"
                          )}
                          đ
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        {formatPaymentMethodVi(inv.paymentMethod)}
                      </span>
                      <div className="text-[11px] text-zinc-400 mt-1">
                        {formatDateTimeDdMmYyyy(inv.issuedAt)}
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                        {inv.finalAmount.toLocaleString("vi-VN")}đ
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {inv.paymentTiming === "prepaid"
                          ? "Trả trước"
                          : "Trả sau"}
                      </div>
                    </td>

                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted text-zinc-700 dark:text-zinc-200 font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint(inv)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#6B1F2E]/10 hover:bg-[#6B1F2E]/15 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>In</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        tone="manager"
      />

      {/* Invoice Detail & Print Modal */}
      <Dialog
        open={Boolean(selectedInvoice)}
        onOpenChange={(open) => {
          if (!open) setSelectedInvoice(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          {selectedInvoice && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-extrabold">
                  <FileText className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                  <span>Hóa đơn {selectedInvoice.invoiceCode}</span>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Xuất lúc {formatDateTimeDdMmYyyy(selectedInvoice.issuedAt)} • Thu
                  ngân: {selectedInvoice.issuedBy}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/80 dark:border-border grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[10px] uppercase font-bold text-zinc-400">
                      Khách hàng
                    </div>
                    <div className="font-bold text-zinc-900 dark:text-foreground">
                      {selectedInvoice.customerName}
                    </div>
                    <div className="text-zinc-500">
                      {selectedInvoice.customerPhone}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-zinc-400">
                      Thú cưng &amp; Mã đơn
                    </div>
                    <div className="font-bold text-zinc-900 dark:text-foreground">
                      Bé {selectedInvoice.petName} ({selectedInvoice.petSpecies})
                    </div>
                    <div className="font-mono text-zinc-500">
                      {selectedInvoice.bookingCode} •{" "}
                      {selectedInvoice.bookingChannel === "counter"
                        ? "Tại quầy"
                        : "Online"}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-zinc-200/80 dark:border-border space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-zinc-600 dark:text-zinc-300 font-medium">
                      {selectedInvoice.serviceName}
                    </span>
                    <span className="font-mono font-bold whitespace-nowrap">
                      {selectedInvoice.originalPrice.toLocaleString("vi-VN")}đ
                    </span>
                  </div>

                  {(selectedInvoice.prescriptionTotal ?? 0) > 0 && (
                    <div className="flex items-center justify-between gap-2 text-sky-700 dark:text-sky-300">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Pill className="w-3 h-3" /> Tiền đơn thuốc bác sĩ
                      </span>
                      <span className="font-mono font-bold whitespace-nowrap">
                        {(selectedInvoice.prescriptionTotal ?? 0).toLocaleString("vi-VN")}đ
                      </span>
                    </div>
                  )}

                  {selectedInvoice.weightDifferenceAmount !== 0 && (
                    <div className="flex items-center justify-between gap-2 text-amber-700 dark:text-amber-300">
                      <span>
                        Điều chỉnh cân ({selectedInvoice.declaredWeightKg ?? "?"}
                        kg → {selectedInvoice.actualWeightKg ?? "?"}kg)
                      </span>
                      <span className="font-mono font-bold">
                        {selectedInvoice.weightDifferenceAmount > 0 ? "+" : "-"}
                        {Math.abs(
                          selectedInvoice.weightDifferenceAmount
                        ).toLocaleString("vi-VN")}
                        đ
                      </span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-zinc-200/80 dark:border-border flex items-center justify-between">
                    <span className="font-extrabold text-zinc-900 dark:text-foreground">
                      Tổng thanh toán (
                      {formatPaymentMethodVi(selectedInvoice.paymentMethod)})
                    </span>
                    <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                      {selectedInvoice.finalAmount.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                </div>

                {selectedInvoice.note && (
                  <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900 text-zinc-700 dark:text-zinc-300">
                    <span className="font-bold">Ghi chú: </span>
                    {selectedInvoice.note}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedInvoice(null)}
                    className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrint(selectedInvoice)}
                    className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#581825] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>In hóa đơn</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

