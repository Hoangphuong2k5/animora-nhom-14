"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PackageCheck,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Textarea } from "@/components/ui/textarea";
import { TabsContent } from "@/components/ui/tabs";
import { TablePagination } from "@/components/ui/table-pagination";
import type {
  CustomerOrder,
  ReturnStockDisposition,
} from "@/types/order.type";
import type {
  ExtendedProduct,
  ReturnRequestItem,
  ShopOrder,
} from "@/components/manager/shop/shopTypesAndData";
import { evaluateOrderReturnEligibility } from "@/policies/orderReturnPolicy";
import { evaluateReturnStockPreview } from "@/policies/shopInventoryPolicy";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

type ReturnStatusFilter = "all" | "pending" | "approved" | "rejected";

const STATUS_LABELS: Record<ReturnStatusFilter, string> = {
  all: "Mọi trạng thái",
  pending: "Chờ duyệt",
  approved: "Đã hoàn tiền",
  rejected: "Từ chối",
};

interface ReturnsTabProps {
  readOnly?: boolean;
  returns: ReturnRequestItem[];
  orders: ShopOrder[];
  products: ExtendedProduct[];
  onProcessReturn: (
    returnId: string,
    nextStatus: "approved" | "rejected",
    options?: {
      stockDisposition?: ReturnStockDisposition;
      adminNote?: string;
      exceptionReason?: string;
    }
  ) => void;
}

export function ReturnsTab({
  readOnly = false,
  returns,
  orders,
  products,
  onProcessReturn,
}: ReturnsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReturnStatusFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 5;

  const [approveTarget, setApproveTarget] = useState<ReturnRequestItem | null>(
    null
  );
  const [disposition, setDisposition] =
    useState<ReturnStockDisposition>("restock_sellable");
  const [exceptionReason, setExceptionReason] = useState("");
  const [approveAdminNote, setApproveAdminNote] = useState("");

  const [rejectTarget, setRejectTarget] = useState<ReturnRequestItem | null>(
    null
  );
  const [rejectReason, setRejectReason] = useState("");

  const ordersByCode = useMemo(() => {
    const map = new Map<string, ShopOrder>();
    for (const o of orders) {
      map.set(o.orderCode.toLowerCase(), o);
    }
    return map;
  }, [orders]);

  const getEligibilityForReturn = (ret: ReturnRequestItem) => {
    const matchedOrder = ordersByCode.get(ret.orderCode.toLowerCase());
    if (!matchedOrder) return { matchedOrder: null, eligibility: null };
    const orderForCheck: CustomerOrder = {
      ...(matchedOrder as unknown as CustomerOrder),
      receivedAt:
        matchedOrder.receivedAt ||
        matchedOrder.deliveredAt ||
        matchedOrder.createdAt,
    };
    return {
      matchedOrder,
      eligibility: evaluateOrderReturnEligibility(orderForCheck),
    };
  };

  const filteredReturns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return returns.filter((ret) => {
      if (statusFilter !== "all" && ret.status !== statusFilter) return false;
      if (q) {
        const hay = [
          ret.requestCode,
          ret.orderCode,
          ret.customerName,
          ret.phone,
          ret.productName,
          ret.reason,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [returns, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredReturns.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedReturns = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredReturns.slice(start, start + PAGE_SIZE);
  }, [filteredReturns, safePage]);

  const approveContext = useMemo(() => {
    if (!approveTarget) return null;
    const { matchedOrder, eligibility } = getEligibilityForReturn(approveTarget);
    const previewLines = evaluateReturnStockPreview(
      approveTarget,
      matchedOrder as unknown as CustomerOrder | null,
      products,
      disposition
    );
    const requiresException = Boolean(eligibility && !eligibility.eligible);
    return { matchedOrder, eligibility, previewLines, requiresException };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approveTarget, disposition, ordersByCode, products]);

  const openApproveModal = (ret: ReturnRequestItem) => {
    setApproveTarget(ret);
    const looksDefective =
      /rách|vỡ|nứt|lỗi|hỏng|móp|hở|biến chất/i.test(ret.reason || "");
    setDisposition(looksDefective ? "defective_writeoff" : "restock_sellable");
    setExceptionReason("");
    setApproveAdminNote("");
  };

  const [exceptionReasonError, setExceptionReasonError] = useState(false);
  const [rejectReasonError, setRejectReasonError] = useState(false);
  const exceptionReasonRef = useRef<HTMLTextAreaElement>(null);
  const rejectReasonRef = useRef<HTMLTextAreaElement>(null);

  const handleConfirmApprove = () => {
    if (!approveTarget || !approveContext) return;
    if (
      approveContext.requiresException &&
      exceptionReason.trim().length < 5
    ) {
      setExceptionReasonError(true);
      exceptionReasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      exceptionReasonRef.current?.focus();
      toast.error(
        "Đơn đã quá hạn 7 ngày (hoặc ngoài điều kiện chuẩn) — bắt buộc nhập lý do duyệt ngoại lệ (tối thiểu 5 ký tự)."
      );
      return;
    }
    setExceptionReasonError(false);

    onProcessReturn(approveTarget.id, "approved", {
      stockDisposition: disposition,
      adminNote: approveAdminNote.trim() || undefined,
      exceptionReason: approveContext.requiresException
        ? exceptionReason.trim()
        : undefined,
    });
    setApproveTarget(null);
  };

  const handleConfirmReject = () => {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 4) {
      setRejectReasonError(true);
      rejectReasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      rejectReasonRef.current?.focus();
      toast.error("Vui lòng nhập rõ lý do từ chối yêu cầu đổi trả.");
      return;
    }
    setRejectReasonError(false);
    onProcessReturn(rejectTarget.id, "rejected", {
      adminNote: rejectReason.trim(),
    });
    setRejectTarget(null);
    setRejectReason("");
  };

  return (
    <>
      <TabsContent value="returns" className="space-y-4">
        {/* Polished 2-row Filter Bar */}
        <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm mã yêu cầu, mã đơn, khách hàng, sản phẩm, lý do..."
                className="w-full h-10 pl-9 pr-9 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                if (val) {
                  setStatusFilter(val as ReturnStatusFilter);
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger className="w-48 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                <SelectValue>{STATUS_LABELS[statusFilter]}</SelectValue>
              </SelectTrigger>
              <SelectContent
                align="start"
                className="w-auto min-w-[205px] rounded-2xl"
              >
                {(Object.keys(STATUS_LABELS) as ReturnStatusFilter[]).map(
                  (key) => (
                    <SelectItem key={key} value={key}>
                      {STATUS_LABELS[key]}
                    </SelectItem>
                  )
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-border/60">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "pending", "approved", "rejected"] as ReturnStatusFilter[]).map(
                (st) => {
                  const count =
                    st === "all"
                      ? returns.length
                      : returns.filter((r) => r.status === st).length;
                  const active = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setStatusFilter(st);
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                        active
                          ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950"
                          : "bg-zinc-100 dark:bg-muted/60 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-muted dark:hover:text-foreground"
                      }`}
                    >
                      {st === "all" ? "Tất cả" : STATUS_LABELS[st]} ({count})
                    </button>
                  );
                }
              )}
            </div>
            <span className="text-[11px] text-zinc-500">
              Hiển thị{" "}
              <strong className="text-zinc-800 dark:text-foreground">
                {filteredReturns.length}
              </strong>{" "}
              / {returns.length} yêu cầu
            </span>
          </div>
        </div>

        {/* Returns Table */}
        <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-amber-500" />
              Yêu Cầu Đổi Trả &amp; Hoàn Tiền Sau Giao Hàng
            </h3>
          </div>

          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Mã YC
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Đơn &amp; Khách hàng
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Sản phẩm &amp; Lý do
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Hạn 7 ngày
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Hoàn tiền
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Trạng thái
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Xử lý
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
              {paginatedReturns.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-zinc-400">
                    Không có yêu cầu đổi trả nào phù hợp bộ lọc.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedReturns.map((ret) => {
                  const { eligibility } = getEligibilityForReturn(ret);
                  return (
                    <TableRow
                      key={ret.id}
                      className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors"
                    >
                      <TableCell className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-zinc-900 dark:text-foreground">
                          {ret.requestCode}
                        </div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">
                          {formatDateTimeDdMmYyyy(ret.createdAt)}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-bold text-zinc-900 dark:text-foreground">
                          {ret.customerName}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {ret.orderCode} · {ret.phone}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 px-3 max-w-[260px] whitespace-normal">
                        <div className="font-semibold text-zinc-900 dark:text-foreground">
                          {ret.productName}
                        </div>
                        <div className="text-[11px] text-zinc-500 italic mt-0.5">
                          &quot;{ret.reason}&quot;
                        </div>
                        {ret.exceptionReason && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-300 mt-1">
                            Ngoại lệ quá hạn: {ret.exceptionReason}
                          </div>
                        )}
                        {ret.adminNote && (
                          <div className="text-[10px] text-zinc-500 mt-0.5">
                            QL: {ret.adminNote}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        {eligibility ? (
                          eligibility.eligible ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                              <Clock className="w-3 h-3" />
                              Trong hạn (còn {eligibility.daysRemaining}N)
                            </span>
                          ) : (
                            <span
                              title={eligibility.reasonVi}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/25"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              {eligibility.daysSinceDelivered !== null
                                ? `Quá hạn (${eligibility.daysSinceDelivered}N)`
                                : "Ngoài điều kiện"}
                            </span>
                          )
                        ) : (
                          <span className="text-[10px] text-zinc-400">
                            Đối chiếu thủ công
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-right font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                        {ret.refundAmount.toLocaleString("vi-VN")}₫
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              ret.status === "approved"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : ret.status === "rejected"
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {STATUS_LABELS[ret.status]}
                          </span>
                          {ret.status === "approved" && ret.stockDisposition && (
                            <span className="text-[10px] font-semibold text-zinc-500">
                              {ret.stockDisposition === "restock_sellable"
                                ? "Nhập lại kho (+)"
                                : "Hàng lỗi (không cộng kho)"}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        {ret.status === "pending" ? (
                          readOnly ? (
                            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium italic">
                              Chờ QL duyệt
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openApproveModal(ret)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Xem &amp; Duyệt
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectTarget(ret);
                                  setRejectReason("");
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-950/60 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Từ chối
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="text-[11px] text-zinc-400 italic">
                            Đã xử lý
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <TablePagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      </TabsContent>

      {/* Modal Xem Trước Tác Động Tồn Kho & Duyệt Đổi Trả (BR-SHP-03 / EC-SHP-03 / EC-SHP-04) */}
      <Dialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          {approveTarget && approveContext && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-emerald-600" />
                  Duyệt Đổi Trả &amp; Phân Loại Hàng Trả — {approveTarget.requestCode}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Đơn {approveTarget.orderCode} · Khách {approveTarget.customerName} · Hoàn{" "}
                  {approveTarget.refundAmount.toLocaleString("vi-VN")}₫
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-xs my-2">
                {/* Disposition Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDisposition("restock_sellable")}
                    className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                      disposition === "restock_sellable"
                        ? "border-emerald-600 bg-emerald-500/10 ring-1 ring-emerald-500/30"
                        : "border-border bg-muted/30 hover:bg-muted/60"
                    }`}
                  >
                    <div className="font-bold text-emerald-700 dark:text-emerald-400">
                      Nhập lại kho bán (+)
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Hàng nguyên tem, chưa mở, đủ điều kiện bán lại → ghi{" "}
                      <strong>Hoàn bán (+)</strong>.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDisposition("defective_writeoff")}
                    className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                      disposition === "defective_writeoff"
                        ? "border-amber-600 bg-amber-500/10 ring-1 ring-amber-500/30"
                        : "border-border bg-muted/30 hover:bg-muted/60"
                    }`}
                  >
                    <div className="font-bold text-amber-700 dark:text-amber-300">
                      Hàng lỗi (không cộng kho)
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Hàng vỡ/rách/hư hỏng → ghi nhận <strong>Hàng lỗi</strong>, không cộng lại vào kho bán.
                    </p>
                  </button>
                </div>

                {/* Per-SKU Stock Impact Preview */}
                <div className="space-y-2">
                  <div className="font-bold text-foreground">
                    Xem trước biến động kho từng mặt hàng
                  </div>
                  {approveContext.previewLines.map((line) => (
                    <div
                      key={line.productId}
                      className="p-3 rounded-xl border border-border bg-muted/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">
                          {line.productName}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          SL đổi trả: x{line.returnQty} · Trong kho:{" "}
                          {line.currentStock}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono">
                        <div
                          className={`font-extrabold ${
                            line.deltaStock > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {line.deltaStock > 0
                            ? `+${line.deltaStock} vào kho`
                            : `Không cộng kho (${line.returnQty} lỗi)`}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Sau duyệt: {line.afterStock}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Overdue 7-day Exception Reason */}
                {approveContext.requiresException && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2">
                    <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>
                        Cảnh báo chính sách 7 ngày:{" "}
                        {approveContext.eligibility?.reasonVi}
                      </span>
                    </div>
                    <label className="block font-semibold text-amber-900 dark:text-amber-200">
                      Lý do duyệt ngoại lệ (bắt buộc lưu Audit){" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <Textarea
                      ref={exceptionReasonRef}
                      value={exceptionReason}
                      onChange={(e) => {
                        setExceptionReason(e.target.value);
                        if (exceptionReasonError) setExceptionReasonError(false);
                      }}
                      rows={2}
                      placeholder="VD: Khách thân thiết báo lỗi ngay khi mở bao, QL xác nhận ngoại lệ..."
                      className={`rounded-xl bg-white dark:bg-card text-xs ${
                        exceptionReasonError
                          ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/30"
                          : ""
                      }`}
                    />
                  </div>
                )}

                <div>
                  <label className="font-semibold text-muted-foreground block mb-1">
                    Ghi chú xử lý của Quản lý (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={approveAdminNote}
                    onChange={(e) => setApproveAdminNote(e.target.value)}
                    placeholder="VD: Đã hoàn tiền chuyển khoản / kiểm nhận hàng tại quầy..."
                    className="w-full h-10 px-3 rounded-xl border border-border bg-muted/40 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmApprove}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                    disposition === "restock_sellable"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {disposition === "restock_sellable"
                    ? "Xác nhận Duyệt & Nhập lại kho (+)"
                    : "Xác nhận Duyệt & Ghi nhận hàng lỗi"}
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Từ Chối Đổi Trả */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          {rejectTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-rose-600 dark:text-rose-400">
                  Từ Chối Yêu Cầu Đổi Trả — {rejectTarget.requestCode}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Nhập lý do từ chối để thông báo rõ cho khách hàng {rejectTarget.customerName}.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 text-xs my-2">
                <label className="font-bold text-foreground block">
                  Lý do từ chối <span className="text-rose-500">*</span>
                </label>
                <Textarea
                  ref={rejectReasonRef}
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    if (rejectReasonError) setRejectReasonError(false);
                  }}
                  rows={3}
                  placeholder="VD: Sản phẩm đã quá hạn 7 ngày đổi trả và đã mở bao sử dụng..."
                  className={`rounded-xl text-xs ${
                    rejectReasonError
                      ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/30"
                      : ""
                  }`}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Xác nhận Từ chối
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
