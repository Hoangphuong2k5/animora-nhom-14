"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileEdit,
  FileText,
  History,
  Package,
  PackageCheck,
  RotateCcw,
  Send,
  Trash2,
  Truck,
  XCircle,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  PO_STATUS_LABEL,
  type PurchaseOrder,
  type PurchaseOrderLogEntry,
  type PurchaseOrderLogEventType,
  formatVnd,
  poTotal,
} from "@/data/managerOpsData";
import {
  formatPoLogTimestamp,
  getEffectivePoLogs,
} from "@/sync/poLifecycleLog";
import type { SupplierItem } from "@/components/manager/shop/shopTypesAndData";

interface PurchaseOrderDetailDrawerProps {
  readOnly?: boolean;
  readOnlyLabel?: string;
  po: PurchaseOrder | null;
  supplierInfo?: SupplierItem | null;
  onClose: () => void;
  onEditDraft?: (po: PurchaseOrder) => void;
  onSendDraft?: (po: PurchaseOrder) => void;
  onDeleteDraft?: (po: PurchaseOrder) => void;
  onAcceptSupplierAdjustment?: (po: PurchaseOrder) => void;
  onRequestCancelPO?: (po: PurchaseOrder) => void;
  onMarkReceivedAtDock?: (po: PurchaseOrder) => void;
  onOpenReceiveModal?: (po: PurchaseOrder) => void;
}

type TimelineTone = "emerald" | "sky" | "amber" | "rose" | "pending";

const TONE_CLASSES: Record<
  TimelineTone,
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
    dot: "bg-zinc-100 dark:bg-muted text-zinc-400 dark:text-muted-foreground border-dashed border-zinc-300 dark:border-border",
    line: "bg-zinc-200 dark:bg-border",
    title: "text-zinc-400 dark:text-muted-foreground",
  },
};

function getStatusBadgeClass(status: PurchaseOrder["status"]): string {
  switch (status) {
    case "received":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "received_at_dock":
      return "bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30";
    case "received_partial":
    case "supplier_adjusted":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "delivering":
    case "supplier_confirmed":
      return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
    case "supplier_rejected":
    case "closed_short":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    case "draft":
    default:
      return "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground border-zinc-200 dark:border-border";
  }
}

interface MilestoneSummary {
  key: string;
  label: string;
  state: "done" | "active" | "warn" | "error" | "pending";
}

function buildMilestoneStepper(po: PurchaseOrder): MilestoneSummary[] {
  const s = po.status;
  const isRejected = s === "supplier_rejected";
  const isDraft = s === "draft";
  const isSent = s === "sent";
  const isAdjusted = s === "supplier_adjusted";
  const isConfirmed = s === "supplier_confirmed";
  const isDelivering = s === "delivering";
  const isDock = s === "received_at_dock";
  const isPartial = s === "received_partial";
  const isClosedShort = s === "closed_short";
  const isReceived = s === "received";

  const pastConfirm =
    isConfirmed || isDelivering || isDock || isPartial || isClosedShort || isReceived;
  const pastDelivering = isDock || isPartial || isClosedShort || isReceived;
  const pastDock = isPartial || isClosedShort || isReceived;

  return [
    {
      key: "send",
      label: "Gửi đơn",
      state: isDraft ? "warn" : "done",
    },
    {
      key: "confirm",
      label: "Xác nhận",
      state: isRejected
        ? "error"
        : isAdjusted
        ? "warn"
        : pastConfirm
        ? "done"
        : isSent
        ? "active"
        : "pending",
    },
    {
      key: "deliver",
      label: "Giao hàng",
      state: isDelivering
        ? "active"
        : pastDelivering
        ? "done"
        : isConfirmed
        ? "pending"
        : "pending",
    },
    {
      key: "dock",
      label: "Nhận kho",
      state: isDock ? "warn" : pastDock ? "done" : "pending",
    },
    {
      key: "complete",
      label: "Nhập kho",
      state: isReceived
        ? "done"
        : isPartial
        ? "warn"
        : isClosedShort
        ? "error"
        : "pending",
    },
  ];
}

function getLogEventVisual(entry: PurchaseOrderLogEntry): {
  tone: TimelineTone;
  icon: React.ReactNode;
} {
  const map: Record<
    PurchaseOrderLogEventType,
    { tone: TimelineTone; icon: React.ReactNode }
  > = {
    created_draft: {
      tone: "amber",
      icon: <FileEdit className="w-3.5 h-3.5" />,
    },
    updated_draft: {
      tone: "amber",
      icon: <FileEdit className="w-3.5 h-3.5" />,
    },
    sent: {
      tone: "emerald",
      icon: <Send className="w-3.5 h-3.5" />,
    },
    supplier_confirmed: {
      tone: "sky",
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    supplier_rejected: {
      tone: "rose",
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    manager_cancelled: {
      tone: "rose",
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    delivering: {
      tone: "sky",
      icon: <Truck className="w-3.5 h-3.5" />,
    },
    backorder_delivering: {
      tone: "sky",
      icon: <RotateCcw className="w-3.5 h-3.5" />,
    },
    received_at_dock: {
      tone: "sky",
      icon: <ClipboardCheck className="w-3.5 h-3.5" />,
    },
    counted_short: {
      tone: "amber",
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    counted_backorder: {
      tone:
        entry.items?.some((i) => (i.remainingQty ?? 0) > 0)
          ? "amber"
          : "emerald",
      icon: <PackageCheck className="w-3.5 h-3.5" />,
    },
    counted_full: {
      tone: "emerald",
      icon: <PackageCheck className="w-3.5 h-3.5" />,
    },
    closed_short: {
      tone: "rose",
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
  };
  return map[entry.type] || { tone: "sky", icon: <FileText className="w-3.5 h-3.5" /> };
}

function getNextStepHint(po: PurchaseOrder): { title: string; subtitle: string } | null {
  const remainingTotal = po.lines.reduce((sum, l) => {
    const expected = l.confirmedQuantity ?? l.quantity;
    const handled =
      (l.receivedQuantity ?? 0) + (l.receivedDefectiveQuantity ?? 0);
    return sum + Math.max(0, expected - handled);
  }, 0);

  switch (po.status) {
    case "draft":
      return {
        title: "Bước tiếp theo: Gửi đơn cho Nhà cung cấp",
        subtitle: "Đơn đang ở trạng thái nháp — NCC chưa nhìn thấy trên Cổng NCC",
      };
    case "sent":
      return {
        title: "Bước tiếp theo: Chờ NCC xác nhận đơn hàng",
        subtitle: `Đang chờ ${po.supplierName} xác nhận lịch giao`,
      };
    case "supplier_adjusted":
      return {
        title: "Bước tiếp theo: Quản lý duyệt hoặc hủy đề xuất điều chỉnh của NCC",
        subtitle: "Kiểm tra số lượng NCC chốt và ngày giao dự kiến mới trước khi chấp nhận để NCC xuất kho",
      };
    case "supplier_confirmed":
      return {
        title: "Bước tiếp theo: Chờ NCC xuất kho giao hàng",
        subtitle: `Dự kiến giao ngày ${formatDateDdMmYyyy(po.expectedDate)}`,
      };
    case "delivering":
      return {
        title: "Bước tiếp theo: Xác nhận Đã nhận hàng tại kho",
        subtitle: "Hàng đang vận chuyển — bấm Đã nhận hàng khi kiện hàng tới kho Animora",
      };
    case "received_at_dock":
      return {
        title: "Bước tiếp theo: Kiểm đếm & Nhập kho",
        subtitle: "Tách rõ SL Đạt chuẩn (+ vào kho bán) và SL Hàng lỗi (không nhập kho)",
      };
    case "received_partial":
      return {
        title: `Bước tiếp theo: Chờ NCC xuất giao bù (${remainingTotal} đơn vị còn thiếu)`,
        subtitle: "Nút Nhập bù sẽ mở lại sau khi NCC xuất giao bù và kho xác nhận đã nhận kiện hàng",
      };
    default:
      return null;
  }
}

export function PurchaseOrderDetailDrawer({
  readOnly = false,
  readOnlyLabel = "Chế độ chỉ xem (Admin)",
  po,
  supplierInfo,
  onClose,
  onEditDraft,
  onSendDraft,
  onDeleteDraft,
  onAcceptSupplierAdjustment,
  onRequestCancelPO,
  onMarkReceivedAtDock,
  onOpenReceiveModal,
}: PurchaseOrderDetailDrawerProps) {
  return (
    <Sheet
      open={Boolean(po)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        {po && (
          <>
            <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-[#FF7F6B]">
                  {po.code}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeClass(
                    po.status
                  )}`}
                >
                  {PO_STATUS_LABEL[po.status] || po.status}
                </span>
              </div>
              <SheetTitle className="text-base font-bold text-zinc-900 dark:text-foreground">
                Chi Tiết Đơn Đặt Hàng Nhà Cung Cấp
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                Tiến trình 5 mốc giao nhận, kiểm đếm Đạt chuẩn / Hàng lỗi theo từng dòng
              </SheetDescription>
            </SheetHeader>

            <ScrollArea className="flex-1 min-h-0 overflow-hidden">
              <div className="p-6 space-y-5 text-xs">
                {/* Block 1: Supplier & Dates */}
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-3">
                  <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-foreground text-sm">
                    <Building2 className="w-4 h-4 text-[#FF7F6B] shrink-0" />
                    <span>{po.supplierName}</span>
                  </div>

                  {supplierInfo && (
                    <div className="grid grid-cols-2 gap-2 text-zinc-600 dark:text-muted-foreground">
                      <div>
                        <span className="text-[10px] uppercase text-zinc-400 block">
                          Người liên hệ
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-foreground">
                          {supplierInfo.contactPerson}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-zinc-400 block">
                          Hotline
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-foreground">
                          {supplierInfo.phone}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] uppercase text-zinc-400 block">
                          Email · Địa chỉ
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-foreground">
                          {supplierInfo.email} · {supplierInfo.address}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-zinc-200/70 dark:border-border/60 grid grid-cols-3 gap-2">
                    <div>
                      <span className="text-[10px] uppercase text-zinc-400 block">
                        Ngày tạo
                      </span>
                      <span className="font-mono font-bold text-zinc-800 dark:text-foreground inline-flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3 text-[#FF7F6B]" />
                        {formatDateDdMmYyyy(po.createdAt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-zinc-400 block">
                        Dự kiến giao
                      </span>
                      <span className="font-mono font-bold text-zinc-800 dark:text-foreground block mt-0.5">
                        {formatDateDdMmYyyy(po.expectedDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-zinc-400 block">
                        Ngày nhập kho
                      </span>
                      <span className="font-mono font-bold text-zinc-800 dark:text-foreground block mt-0.5">
                        {po.receivedAt ? formatDateDdMmYyyy(po.receivedAt) : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Block 2: Multi-line Breakdown */}
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-zinc-900 dark:text-foreground inline-flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-[#FF7F6B]" />
                      <span>Mặt Hàng &amp; Kiểm Đếm ({po.lines.length} dòng)</span>
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {po.lines.map((line, idx) => {
                      const expectedQty = line.confirmedQuantity ?? line.quantity;
                      const goodQty = line.receivedQuantity ?? 0;
                      const defQty = line.receivedDefectiveQuantity ?? 0;
                      const hasChecked =
                        line.receivedQuantity !== undefined ||
                        line.receivedDefectiveQuantity !== undefined;
                      const remainingQty = hasChecked
                        ? Math.max(0, expectedQty - goodQty - defQty)
                        : expectedQty;
                      const effectiveBillingQty = hasChecked ? goodQty : expectedQty;

                      return (
                        <div
                          key={`${po.id}-line-${idx}`}
                          className="p-3 rounded-xl bg-white dark:bg-card/80 border border-zinc-200/70 dark:border-border space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-bold text-zinc-900 dark:text-foreground leading-snug">
                              {line.productName}
                              {line.newProductMeta && (
                                <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                                  SP mới
                                </span>
                              )}
                            </div>
                            <span className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                              {formatVnd(effectiveBillingQty * line.unitCost)}
                            </span>
                          </div>

                          <div className="grid grid-cols-5 gap-1.5 pt-1.5 border-t border-zinc-100 dark:border-border/60 text-[11px]">
                            <div>
                              <span className="text-[10px] text-zinc-400 block">Đặt</span>
                              <span className="font-bold text-foreground">
                                x{line.quantity}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-zinc-400 block">
                                NCC chốt
                              </span>
                              <span
                                className={`font-bold ${
                                  line.confirmedQuantity !== undefined &&
                                  line.confirmedQuantity !== line.quantity
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-foreground"
                                }`}
                              >
                                x{expectedQty}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-zinc-400 block">
                                Đạt (+)
                              </span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {hasChecked ? `x${goodQty}` : "—"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-zinc-400 block">
                                Lỗi (0)
                              </span>
                              <span
                                className={`font-bold ${
                                  defQty > 0
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-zinc-400"
                                }`}
                              >
                                {hasChecked ? `x${defQty}` : "—"}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-zinc-400 block">
                                Còn thiếu
                              </span>
                              <span
                                className={`font-bold ${
                                  hasChecked && remainingQty > 0
                                    ? "text-rose-500"
                                    : "text-zinc-400"
                                }`}
                              >
                                {hasChecked ? `x${remainingQty}` : "—"}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2.5 border-t border-zinc-200/70 dark:border-border/60 flex items-center justify-between">
                    <span className="text-zinc-500 font-semibold">
                      Tổng giá trị đơn hàng:
                    </span>
                    <span className="text-sm font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {formatVnd(poTotal(po))}
                    </span>
                  </div>

                  {po.note && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300">
                      <span className="font-bold">Ghi chú đơn hàng / NCC: </span>
                      {po.note}
                    </div>
                  )}

                  {po.discrepancyNote &&
                    (po.status === "received_partial" ||
                      po.status === "closed_short") && (
                      <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-600 dark:text-rose-300">
                        <span className="font-bold">Ghi chú kiểm đếm mới nhất: </span>
                        {po.discrepancyNote}
                      </div>
                    )}
                </div>

                {/* Block 3: 5-Milestone Stepper + Detailed Chronological Lifecycle Log */}
                {(() => {
                  const milestones = buildMilestoneStepper(po);
                  const logs = getEffectivePoLogs(po);
                  const nextHint = getNextStepHint(po);

                  return (
                    <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-zinc-900 dark:text-foreground inline-flex items-center gap-1.5">
                          <History className="w-4 h-4 text-[#FF7F6B]" />
                          <span>Vòng Đời &amp; Nhật Ký Đơn Hàng</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200/70 dark:bg-background text-zinc-600 dark:text-muted-foreground border border-border/60">
                          {logs.length} sự kiện
                        </span>
                      </div>

                      {/* Compact 5-Milestone Progress Bar */}
                      <div className="grid grid-cols-5 gap-1.5 pb-3 border-b border-zinc-200/70 dark:border-border/60">
                        {milestones.map((m, idx) => {
                          const barClass =
                            m.state === "done"
                              ? "bg-emerald-500"
                              : m.state === "active"
                              ? "bg-sky-500"
                              : m.state === "warn"
                              ? "bg-amber-500"
                              : m.state === "error"
                              ? "bg-rose-500"
                              : "bg-zinc-200 dark:bg-border";
                          const textClass =
                            m.state === "done"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : m.state === "active"
                              ? "text-sky-600 dark:text-sky-400"
                              : m.state === "warn"
                              ? "text-amber-600 dark:text-amber-400"
                              : m.state === "error"
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-zinc-400 dark:text-muted-foreground";
                          return (
                            <div key={m.key} className="space-y-1 text-center">
                              <div className={`h-1.5 rounded-full ${barClass}`} />
                              <div
                                className={`text-[10px] font-bold leading-tight ${textClass}`}
                              >
                                {idx + 1}. {m.label}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Full Chronological Event Log */}
                      <ol className="space-y-0">
                        {logs.map((entry, index) => {
                          const isLast = index === logs.length - 1 && !nextHint;
                          const visual = getLogEventVisual(entry);
                          const style = TONE_CLASSES[visual.tone];
                          const formattedTime = formatPoLogTimestamp(entry.at);

                          return (
                            <li
                              key={entry.id}
                              className="relative flex items-stretch gap-3"
                            >
                              <div className="flex flex-col items-center shrink-0">
                                <span
                                  className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${style.dot}`}
                                >
                                  {visual.icon}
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
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    <span
                                      className={`font-bold text-xs ${style.title}`}
                                    >
                                      {entry.title}
                                    </span>
                                    {entry.batchNo && (
                                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-zinc-200/70 dark:bg-background text-zinc-700 dark:text-foreground border border-border/60">
                                        Đợt {entry.batchNo}
                                      </span>
                                    )}
                                  </div>
                                  {formattedTime && (
                                    <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                                      {formattedTime}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                                  <span
                                    className={`px-1.5 py-0.2 rounded font-semibold ${
                                      entry.actorRole === "supplier"
                                        ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                                        : "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]"
                                    }`}
                                  >
                                    {entry.actorRole === "supplier"
                                      ? "NCC"
                                      : "Quản lý"}
                                  </span>
                                  <span className="text-zinc-500 dark:text-muted-foreground truncate">
                                    {entry.actor}
                                  </span>
                                </div>

                                {entry.summary && (
                                  <p className="text-[11px] text-zinc-600 dark:text-muted-foreground mt-1 leading-relaxed">
                                    {entry.summary}
                                  </p>
                                )}

                                {/* Per-line quantity breakdown (adjustment / counting / backorder) */}
                                {entry.items && entry.items.length > 0 && (
                                  <div className="mt-1.5 space-y-1">
                                    {entry.items.map((item, itemIdx) => {
                                      const isAdjust =
                                        item.fromQty !== undefined &&
                                        item.toQty !== undefined;
                                      const isCount =
                                        item.goodQty !== undefined ||
                                        item.defectiveQty !== undefined;
                                      return (
                                        <div
                                          key={`${entry.id}-item-${itemIdx}`}
                                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70 flex flex-wrap items-center justify-between gap-1.5 text-[11px]"
                                        >
                                          <span className="font-semibold text-zinc-800 dark:text-foreground/90 truncate max-w-[200px]">
                                            {item.productName}
                                          </span>

                                          {isAdjust ? (
                                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold">
                                              <span className="text-zinc-400">
                                                x{item.fromQty}
                                              </span>
                                              <ArrowRight className="w-3 h-3 text-amber-500" />
                                              <span className="text-amber-600 dark:text-amber-400">
                                                x{item.toQty}
                                              </span>
                                            </span>
                                          ) : isCount ? (
                                            <span className="inline-flex flex-wrap items-center gap-1 text-[10px] font-bold">
                                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                                                Đạt +{item.goodQty ?? 0}
                                              </span>
                                              {(item.defectiveQty ?? 0) > 0 && (
                                                <span className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-600 dark:text-rose-400">
                                                  Lỗi {item.defectiveQty}
                                                </span>
                                              )}
                                              {(item.remainingQty ?? 0) > 0 && (
                                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                                  Thiếu {item.remainingQty}
                                                </span>
                                              )}
                                            </span>
                                          ) : (item.remainingQty ?? 0) > 0 ? (
                                            <span className="px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                                              Giao bù x{item.remainingQty}
                                            </span>
                                          ) : null}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {entry.note && (
                                  <div
                                    className={`mt-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] leading-snug ${
                                      visual.tone === "rose"
                                        ? "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-300"
                                        : visual.tone === "amber"
                                        ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300"
                                        : "bg-zinc-100/80 dark:bg-background/70 border-border/70 text-zinc-600 dark:text-muted-foreground"
                                    }`}
                                  >
                                    <span className="font-bold">Ghi chú: </span>
                                    {entry.note}
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}

                        {/* Next pending step hint */}
                        {nextHint && (
                          <li className="relative flex items-stretch gap-3">
                            <div className="flex flex-col items-center shrink-0">
                              <span
                                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${TONE_CLASSES.pending.dot}`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </span>
                            </div>
                            <div className="flex-1 min-w-0 pt-0.5">
                              <div className="font-bold text-xs text-zinc-500 dark:text-muted-foreground">
                                {nextHint.title}
                              </div>
                              <p className="text-[11px] text-zinc-400 dark:text-muted-foreground/80 mt-0.5">
                                {nextHint.subtitle}
                              </p>
                            </div>
                          </li>
                        )}
                      </ol>
                    </div>
                  );
                })()}
              </div>
            </ScrollArea>

            {/* Footer Action Bar */}
            <div className="px-6 py-4 border-t border-border shrink-0 flex flex-wrap items-center gap-2">
              {readOnly ? (
                <div className="w-full flex items-center justify-between text-xs">
                  <span className="text-muted-foreground italic">
                    {readOnlyLabel}
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              ) : po.status === "draft" ? (
                <>
                  {onSendDraft && (
                    <button
                      type="button"
                      onClick={() => onSendDraft(po)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Gửi ngay NCC
                    </button>
                  )}
                  {onEditDraft && (
                    <button
                      type="button"
                      onClick={() => onEditDraft(po)}
                      className="py-2.5 px-3.5 rounded-xl border border-border bg-muted hover:bg-muted/80 font-bold text-xs cursor-pointer"
                    >
                      Sửa nháp
                    </button>
                  )}
                  {onDeleteDraft && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteDraft(po);
                        onClose();
                      }}
                      className="py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-400 font-bold text-xs cursor-pointer inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Xóa
                    </button>
                  )}
                </>
              ) : po.status === "sent" ? (
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Đang chờ Nhà cung cấp xác nhận
                  </span>
                  <div className="flex items-center gap-2">
                    {onRequestCancelPO && (
                      <button
                        type="button"
                        onClick={() => onRequestCancelPO(po)}
                        className="py-2 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-400 font-bold text-xs cursor-pointer"
                      >
                        Hủy đơn
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="py-2 px-4 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              ) : po.status === "supplier_adjusted" ? (
                <div className="w-full flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    {onAcceptSupplierAdjustment && (
                      <button
                        type="button"
                        onClick={() => onAcceptSupplierAdjustment(po)}
                        className="flex-1 py-2.5 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Chấp nhận điều chỉnh NCC
                      </button>
                    )}
                    {onRequestCancelPO && (
                      <button
                        type="button"
                        onClick={() => onRequestCancelPO(po)}
                        className="py-2.5 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-400 font-bold text-xs cursor-pointer"
                      >
                        Hủy đơn
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2.5 px-4 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              ) : po.status === "delivering" ? (
                <>
                  {onMarkReceivedAtDock && (
                    <button
                      type="button"
                      onClick={() => onMarkReceivedAtDock(po)}
                      className="flex-1 py-2.5 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      Xác nhận Đã nhận hàng tại kho
                    </button>
                  )}
                  {onOpenReceiveModal && (
                    <button
                      type="button"
                      onClick={() => onOpenReceiveModal(po)}
                      className="py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Kiểm đếm luôn
                    </button>
                  )}
                </>
              ) : po.status === "received_at_dock" && onOpenReceiveModal ? (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenReceiveModal(po)}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {po.lines.some(
                        (l) =>
                          (l.receivedQuantity ?? 0) > 0 ||
                          (l.receivedDefectiveQuantity ?? 0) > 0
                      )
                        ? "Kiểm đếm & Nhập bù phần còn lại"
                        : "Kiểm đếm & Nhập kho"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2.5 px-4 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs cursor-pointer"
                  >
                    Đóng
                  </button>
                </>
              ) : po.status === "received_partial" ? (
                <div className="w-full flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Đang chờ Nhà cung cấp xuất giao bù phần còn lại
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2 px-4 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              ) : (
                <div className="w-full flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-muted-foreground">
                    {PO_STATUS_LABEL[po.status] || po.status}
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2 px-4 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold text-xs cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
