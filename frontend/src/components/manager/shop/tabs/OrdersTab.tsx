"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  Clock,
  Package,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { resolveOrderDeliveryEstimate } from "@/policies/orderDeliveryEstimate";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  ExtendedProduct,
  ShopOrder,
} from "@/components/manager/shop/shopTypesAndData";
import {
  evaluateOrderPackingEligibility,
  inferOrderFulfillmentMethod,
  isOrderAwaitingPrepayment,
} from "@/policies/shopInventoryPolicy";

type OrderStatusFilter = "all" | ShopOrder["status"];
type FulfillmentFilter = "all" | "delivery" | "pickup";

const STATUS_LABELS: Record<OrderStatusFilter, string> = {
  all: "Mọi trạng thái",
  pending: "Chờ xác nhận",
  packing: "Đang đóng gói",
  shipping: "Đang giao hàng",
  delivered: "Đã giao",
  received: "Khách đã nhận",
  returned: "Đã đổi trả",
  cancelled: "Đã hủy trước giao",
};

const FULFILLMENT_LABELS: Record<FulfillmentFilter, string> = {
  all: "Mọi hình thức nhận",
  delivery: "Giao hàng tận nơi",
  pickup: "Nhận tại quầy",
};

function getPaymentMethodLabel(
  method: ShopOrder["paymentMethod"],
  detailed = false
): string {
  if (method === "COD") {
    return detailed ? "Trả sau (COD)" : "Trả sau";
  }
  return detailed ? "Trả trước (PayOS / CK)" : "Trả trước";
}

function getPaymentStatusBadge(order: ShopOrder): {
  label: string;
  className: string;
} {
  if (order.paymentStatus === "PAID") {
    return {
      label: order.paymentMethod === "COD" ? "Đã thu COD" : "Đã thanh toán",
      className: "text-emerald-600 dark:text-emerald-400",
    };
  }
  if (order.paymentStatus === "REFUNDED") {
    return {
      label: "Đã hoàn tiền",
      className: "text-rose-600 dark:text-rose-400",
    };
  }
  return order.paymentMethod === "COD"
    ? {
        label: "COD · Thu khi giao",
        className: "text-zinc-400 dark:text-muted-foreground",
      }
    : {
        label: "Chờ chuyển khoản",
        className: "text-amber-600 dark:text-amber-400",
      };
}

interface OrdersTabProps {
  readOnly?: boolean;
  orders: ShopOrder[];
  products: ExtendedProduct[];
  externalStatusFilter?: string | null;
  onClearExternalStatusFilter?: () => void;
  initialOrderCode?: string | null;
  onClearInitialOrderCode?: () => void;
  onConfirmPackOrder: (order: ShopOrder) => void;
  onUpdateOrderStatus: (orderId: string, nextStatus: ShopOrder["status"]) => void;
  onCancelOrder: (order: ShopOrder, cancelReason: string) => void;
  onCreatePOForProduct?: (productId: string) => void;
}

export function OrdersTab({
  readOnly = false,
  orders,
  products,
  externalStatusFilter,
  onClearExternalStatusFilter,
  initialOrderCode,
  onClearInitialOrderCode,
  onConfirmPackOrder,
  onUpdateOrderStatus,
  onCancelOrder,
  onCreatePOForProduct,
}: OrdersTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>("all");
  const [fulfillmentFilter, setFulfillmentFilter] =
    useState<FulfillmentFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 5;

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [packPreviewOrder, setPackPreviewOrder] = useState<ShopOrder | null>(null);
  const [cancelTargetOrder, setCancelTargetOrder] = useState<ShopOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  useEffect(() => {
    if (!externalStatusFilter) return;
    queueMicrotask(() => {
      if (externalStatusFilter in STATUS_LABELS) {
        setStatusFilter(externalStatusFilter as OrderStatusFilter);
        setCurrentPage(1);
      }
      onClearExternalStatusFilter?.();
    });
  }, [externalStatusFilter, onClearExternalStatusFilter]);

  useEffect(() => {
    if (!initialOrderCode || orders.length === 0) return;
    const match = orders.find(
      (o) =>
        o.orderCode.toLowerCase() === initialOrderCode.toLowerCase() ||
        o.id === initialOrderCode
    );
    if (match) {
      queueMicrotask(() => {
        setSelectedOrderId(match.id);
        onClearInitialOrderCode?.();
      });
    }
  }, [initialOrderCode, orders, onClearInitialOrderCode]);

  const selectedOrder = selectedOrderId
    ? orders.find((o) => o.id === selectedOrderId) ?? null
    : null;

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      const method = inferOrderFulfillmentMethod(o);
      if (fulfillmentFilter !== "all" && method !== fulfillmentFilter) {
        return false;
      }
      if (q) {
        const hay = [
          o.orderCode,
          o.customerName,
          o.phone,
          o.shippingAddress,
          ...o.items.map((i) => i.productName),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, searchQuery, statusFilter, fulfillmentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, safePage]);

  const packEligibility = useMemo(() => {
    if (!packPreviewOrder) return null;
    return evaluateOrderPackingEligibility(packPreviewOrder, products);
  }, [packPreviewOrder, products]);

  const [cancelReasonError, setCancelReasonError] = useState(false);
  const cancelReasonRef = useRef<HTMLTextAreaElement>(null);

  const handleConfirmCancel = () => {
    if (!cancelTargetOrder) return;
    if (cancelReason.trim().length < 4) {
      setCancelReasonError(true);
      cancelReasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      cancelReasonRef.current?.focus();
      toast.error("Vui lòng nhập rõ lý do hủy đơn (tối thiểu 4 ký tự).");
      return;
    }
    setCancelReasonError(false);
    onCancelOrder(cancelTargetOrder, cancelReason.trim());
    setCancelTargetOrder(null);
    setCancelReason("");
  };

  return (
    <>
      <TabsContent value="orders" className="space-y-4">
        {/* Polished 2-row Filter Bar */}
        <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm mã đơn, tên khách hàng, SĐT, tên sản phẩm..."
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

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  if (val) {
                    setStatusFilter(val as OrderStatusFilter);
                    setCurrentPage(1);
                  }
                }}
              >
                <SelectTrigger className="w-44 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue>{STATUS_LABELS[statusFilter]}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[210px] rounded-2xl"
                >
                  {(Object.keys(STATUS_LABELS) as OrderStatusFilter[]).map(
                    (key) => (
                      <SelectItem key={key} value={key}>
                        {STATUS_LABELS[key]}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>

              <Select
                value={fulfillmentFilter}
                onValueChange={(val) => {
                  if (val) {
                    setFulfillmentFilter(val as FulfillmentFilter);
                    setCurrentPage(1);
                  }
                }}
              >
                <SelectTrigger className="w-44 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue>
                    {FULFILLMENT_LABELS[fulfillmentFilter]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[210px] rounded-2xl"
                >
                  <SelectItem value="all">Mọi hình thức nhận</SelectItem>
                  <SelectItem value="delivery">Giao hàng tận nơi</SelectItem>
                  <SelectItem value="pickup">Nhận tại quầy</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-[11px] text-zinc-500 whitespace-nowrap self-center lg:ml-1">
                Hiển thị{" "}
                <strong className="text-zinc-800 dark:text-foreground">
                  {filteredOrders.length}
                </strong>{" "}
                / {orders.length} đơn
              </span>
            </div>
          </div>
        </div>

        {/* Orders Table */}
        <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Mã đơn &amp; Giao nhận
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Khách hàng
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Sản phẩm
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Tổng tiền
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Thanh toán
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Trạng thái
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
              {paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-zinc-400">
                    Không có đơn hàng nào phù hợp bộ lọc.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((o) => {
                  const method = inferOrderFulfillmentMethod(o);
                  return (
                    <TableRow
                      key={o.id}
                      className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors"
                    >
                      <TableCell className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-zinc-900 dark:text-foreground">
                          {o.orderCode}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              method === "pickup"
                                ? "bg-violet-500/12 text-violet-700 dark:text-violet-300"
                                : "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300"
                            }`}
                          >
                            {method === "pickup" ? (
                              <>
                                <Store className="w-2.5 h-2.5" />
                                Tại quầy
                              </>
                            ) : (
                              <>
                                <Truck className="w-2.5 h-2.5" />
                                Giao hàng
                              </>
                            )}
                          </span>
                          {o.stockDeducted && (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              · Đã trừ kho
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 px-3">
                        <div className="font-bold text-zinc-900 dark:text-foreground">
                          {o.customerName}
                        </div>
                        <div className="text-[11px] text-zinc-400">{o.phone}</div>
                      </TableCell>
                      <TableCell className="py-3.5 px-3 max-w-[230px] whitespace-normal text-zinc-600 dark:text-muted-foreground">
                        {o.items
                          .map((it) => `${it.productName} (x${it.quantity})`)
                          .join(", ")}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-right font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                        {o.totalAmount.toLocaleString("vi-VN")}₫
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        {(() => {
                          const payBadge = getPaymentStatusBadge(o);
                          return (
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  o.paymentMethod === "Banking"
                                    ? "bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                    : "bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-300"
                                }`}
                              >
                                {getPaymentMethodLabel(o.paymentMethod)}
                              </span>
                              <span className={`text-[10px] font-semibold ${payBadge.className}`}>
                                {payBadge.label}
                              </span>
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            o.status === "received"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              : o.status === "delivered"
                              ? "bg-teal-500/10 text-teal-600 dark:text-teal-400"
                              : o.status === "shipping"
                              ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                              : o.status === "packing"
                              ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                              : o.status === "returned"
                              ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                              : o.status === "cancelled"
                              ? "bg-zinc-500/15 text-zinc-600 dark:text-zinc-400"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {STATUS_LABELS[o.status]}
                        </span>
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!readOnly &&
                            o.status === "pending" &&
                            (isOrderAwaitingPrepayment(o) ? (
                              <span
                                title="Đơn trả trước (PayOS / chuyển khoản) phải được khách thanh toán xong mới có thể đóng gói"
                                className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 font-bold text-[11px]"
                              >
                                Chờ thanh toán
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPackPreviewOrder(o)}
                                className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer transition-colors"
                              >
                                Đóng gói
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() => setSelectedOrderId(o.id)}
                            className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 font-bold text-zinc-700 dark:text-foreground/80 transition-colors cursor-pointer"
                          >
                            Chi tiết
                          </button>
                        </div>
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

      {/* Slide-over Drawer Chi Tiết Đơn Hàng */}
      <Sheet
        open={Boolean(selectedOrder)}
        onOpenChange={(open) => {
          if (!open) setSelectedOrderId(null);
        }}
      >
        <SheetContent
          side="right"
          showCloseButton={true}
          className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
        >
          {selectedOrder && (
            <>
              <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#FF7F6B]">
                    {selectedOrder.orderCode}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-muted text-[10px] font-bold text-muted-foreground">
                    {inferOrderFulfillmentMethod(selectedOrder) === "pickup"
                      ? "Nhận tại quầy"
                      : "Giao hàng tận nơi"}
                  </span>
                </div>
                <SheetTitle className="text-base font-bold text-zinc-900 dark:text-foreground">
                  Chi Tiết Đơn Hàng Cửa Hàng
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  Thông tin giao nhận, trạng thái xuất kho và danh sách sản phẩm
                </SheetDescription>
              </SheetHeader>

              <ScrollArea className="flex-1 min-h-0 overflow-hidden">
                <div className="p-6 space-y-5 text-xs">
                  {/* Tiến Trình Đơn Hàng */}
                  <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-zinc-900 dark:text-foreground inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#FF7F6B]" />
                        <span>Tiến Trình Đơn Hàng</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-muted text-foreground border border-border">
                        {STATUS_LABELS[selectedOrder.status]}
                      </span>
                    </div>

                    {(() => {
                      type TimelineTone =
                        | "emerald"
                        | "sky"
                        | "amber"
                        | "rose"
                        | "pending";
                      type OrderStep = {
                        key: string;
                        title: string;
                        time?: string;
                        subtitle: string;
                        tone: TimelineTone;
                        icon: React.ReactNode;
                      };

                      const orderFlow = [
                        "pending",
                        "packing",
                        "shipping",
                        "received",
                      ] as const;
                      const isReturned = selectedOrder.status === "returned";
                      const isCancelled = selectedOrder.status === "cancelled";
                      const normalizedStatus =
                        selectedOrder.status === "delivered"
                          ? "shipping"
                          : selectedOrder.status;
                      const currentIdx = orderFlow.indexOf(
                        normalizedStatus as (typeof orderFlow)[number]
                      );
                      const isPickup =
                        inferOrderFulfillmentMethod(selectedOrder) === "pickup";

                      const steps: OrderStep[] = [
                        {
                          key: "pending",
                          title: "Đặt hàng thành công",
                          time: formatDateTimeDdMmYyyy(selectedOrder.createdAt),
                          subtitle: `Người nhận: ${selectedOrder.customerName} · ${getPaymentMethodLabel(selectedOrder.paymentMethod, true)} (Chưa trừ kho)`,
                          tone: "emerald",
                          icon: <ShoppingBag className="w-3.5 h-3.5" />,
                        },
                      ];

                      if (isCancelled) {
                        steps.push({
                          key: "cancelled",
                          title: "Đơn hàng đã hủy trước khi giao",
                          time: formatDateTimeDdMmYyyy(
                            selectedOrder.cancelledAt || selectedOrder.createdAt
                          ),
                          subtitle: `${
                            selectedOrder.cancelReason
                              ? `Lý do: ${selectedOrder.cancelReason}. `
                              : ""
                          }${
                            selectedOrder.stockDeducted
                              ? "Đã ghi Hoàn bán (+) cộng lại vào kho & hoàn voucher."
                              : "Đơn hủy khi chưa đóng gói (chưa trừ kho) — đã hoàn lượt voucher nếu có."
                          }`,
                          tone: "rose",
                          icon: <Ban className="w-3.5 h-3.5" />,
                        });
                      } else if (isReturned) {
                        steps.push({
                          key: "returned",
                          title: "Đã xử lý Đổi trả / Hoàn tiền",
                          time: formatDateTimeDdMmYyyy(
                            selectedOrder.returnedAt || selectedOrder.createdAt
                          ),
                          subtitle:
                            "Đơn hàng đã được duyệt hoàn trả qua mục Hoàn trả / Hoàn tiền",
                          tone: "rose",
                          icon: <RotateCcw className="w-3.5 h-3.5" />,
                        });
                      } else {
                        steps.push(
                          {
                            key: "packing",
                            title:
                              currentIdx >= 1
                                ? "Đã xác nhận & Đóng gói"
                                : "Chờ xác nhận & Đóng gói",
                            time:
                              currentIdx >= 1
                                ? formatDateTimeDdMmYyyy(
                                    selectedOrder.packingAt ||
                                      selectedOrder.createdAt
                                  )
                                : undefined,
                            subtitle:
                              currentIdx >= 1
                                ? "Đã kiểm tra kho & ghi nhận giao dịch Bán (−) vào Lịch sử kho"
                                : "Số lượng trong kho sẽ được kiểm tra và trừ ngay khi QL bấm Đóng gói",
                            tone: currentIdx >= 1 ? "sky" : "pending",
                            icon: <Package className="w-3.5 h-3.5" />,
                          },
                          {
                            key: "shipping",
                            title: isPickup
                              ? currentIdx >= 2
                                ? "Sẵn sàng nhận tại quầy"
                                : "Chờ đưa ra quầy nhận"
                              : currentIdx >= 2
                              ? "Đang giao hàng"
                              : "Bàn giao vận chuyển",
                            time:
                              currentIdx >= 2
                                ? formatDateTimeDdMmYyyy(
                                    selectedOrder.shippingAt ||
                                      selectedOrder.packingAt ||
                                      selectedOrder.createdAt
                                  )
                                : undefined,
                            subtitle:
                              currentIdx >= 2
                                ? isPickup
                                  ? "Đơn đã sẵn sàng tại quầy Lễ tân phòng khám Animora"
                                  : `Đã bàn giao đơn vị vận chuyển tới ${selectedOrder.shippingAddress}`
                                : "Chưa chuyển bước giao nhận",
                            tone: currentIdx >= 2 ? "sky" : "pending",
                            icon: isPickup ? (
                              <Store className="w-3.5 h-3.5" />
                            ) : (
                              <Truck className="w-3.5 h-3.5" />
                            ),
                          },
                          {
                            key: "received",
                            title:
                              currentIdx >= 3
                                ? "Khách đã xác nhận nhận hàng"
                                : "Chờ khách xác nhận Đã nhận",
                            time:
                              currentIdx >= 3
                                ? formatDateTimeDdMmYyyy(
                                    selectedOrder.receivedAt ||
                                      selectedOrder.deliveredAt ||
                                      selectedOrder.createdAt
                                  )
                                : undefined,
                            subtitle:
                              currentIdx >= 3
                                ? "Hoàn tất vòng đời đơn hàng"
                                : currentIdx === 2
                                ? "Đang chờ khách hàng xác nhận Đã nhận (hỗ trợ đổi trả trong 7 ngày)"
                                : "Chưa thực hiện",
                            tone: currentIdx >= 3 ? "emerald" : "pending",
                            icon: <PackageCheck className="w-3.5 h-3.5" />,
                          }
                        );
                      }

                      const toneClasses: Record<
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

                      return (
                        <ol className="space-y-0">
                          {steps.map((step, index) => {
                            const isLast = index === steps.length - 1;
                            const style = toneClasses[step.tone];
                            return (
                              <li
                                key={step.key}
                                className="relative flex items-stretch gap-3"
                              >
                                <div className="flex flex-col items-center shrink-0">
                                  <span
                                    className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${style.dot}`}
                                  >
                                    {step.icon}
                                  </span>
                                  {!isLast && (
                                    <span
                                      className={`w-0.5 flex-1 min-h-5 ${style.line}`}
                                    />
                                  )}
                                </div>
                                <div
                                  className={`flex-1 min-w-0 pt-0.5 ${
                                    isLast ? "pb-0" : "pb-5"
                                  }`}
                                >
                                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <span
                                      className={`font-bold text-xs ${style.title}`}
                                    >
                                      {step.title}
                                    </span>
                                    {step.time && (
                                      <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                                        {step.time}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                                    {step.subtitle}
                                  </p>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      );
                    })()}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-100 dark:border-border space-y-1">
                    <div className="font-bold text-zinc-900 dark:text-foreground">
                      Người nhận: {selectedOrder.customerName}
                    </div>
                    <div className="text-zinc-500">
                      SĐT: {selectedOrder.phone}
                    </div>
                    <div className="text-zinc-500">
                      Địa chỉ: {selectedOrder.shippingAddress}
                    </div>
                    {(() => {
                      const est = resolveOrderDeliveryEstimate(
                        {
                          ...selectedOrder,
                          fulfillmentMethod:
                            inferOrderFulfillmentMethod(selectedOrder),
                        },
                        "vi"
                      );
                      if (!est) return null;
                      return (
                        <div className="text-teal-700 dark:text-teal-300 font-semibold flex items-center gap-1.5 pt-0.5">
                          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                          <span>{est.headline}</span>
                        </div>
                      );
                    })()}
                    {selectedOrder.couponCode && (
                      <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Voucher: {selectedOrder.couponCode} (Giảm{" "}
                        {(selectedOrder.discountAmount || 0).toLocaleString("vi-VN")}
                        ₫)
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2">
                      Danh Sách Món Đã Đặt
                    </h4>
                    <div className="space-y-2">
                      {selectedOrder.items.map((it, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-zinc-900 dark:text-foreground">
                              {it.productName}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Số lượng: x{it.quantity}
                              {it.prescriptionCode
                                ? ` · Đơn thuốc: ${it.prescriptionCode}`
                                : ""}
                            </div>
                          </div>
                          <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0">
                            {(it.price * it.quantity).toLocaleString("vi-VN")}₫
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-100 dark:border-border flex items-center justify-between gap-2 font-bold">
                    <div className="flex flex-col">
                      <span>
                        Tổng thanh toán ({getPaymentMethodLabel(selectedOrder.paymentMethod, true)}):
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${getPaymentStatusBadge(selectedOrder).className}`}
                      >
                        {getPaymentStatusBadge(selectedOrder).label}
                      </span>
                    </div>
                    <span className="text-lg text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {selectedOrder.totalAmount.toLocaleString("vi-VN")}₫
                    </span>
                  </div>
                </div>
              </ScrollArea>

              <div className="px-6 py-4 border-t border-border shrink-0 flex flex-wrap gap-2">
                {readOnly ? (
                  <div className="w-full flex items-center justify-between text-xs">
                    <span className="text-muted-foreground italic">
                      Chế độ chỉ xem (Admin)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(null)}
                      className="px-4 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                ) : (
                  <>
                    {selectedOrder.status === "pending" &&
                      (isOrderAwaitingPrepayment(selectedOrder) ? (
                        <button
                          type="button"
                          disabled
                          title="Đơn trả trước (PayOS / chuyển khoản) phải được khách thanh toán xong mới có thể đóng gói"
                          className="flex-1 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-bold text-xs cursor-not-allowed flex items-center justify-center gap-1.5"
                        >
                          <Package className="w-4 h-4" />
                          <span>Chờ khách thanh toán xong</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPackPreviewOrder(selectedOrder)}
                          className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Package className="w-4 h-4" />
                          <span>Kiểm tra kho &amp; Đóng gói</span>
                        </button>
                      ))}
                    {selectedOrder.status === "packing" && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateOrderStatus(selectedOrder.id, "shipping")
                        }
                        className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Truck className="w-4 h-4" />
                        <span>
                          {inferOrderFulfillmentMethod(selectedOrder) === "pickup"
                            ? "Sẵn sàng tại quầy"
                            : "Bàn giao Vận chuyển"}
                        </span>
                      </button>
                    )}
                    {selectedOrder.status === "shipping" && (
                      <div className="w-full text-center text-xs font-semibold text-sky-700 dark:text-sky-300 py-1">
                        {inferOrderFulfillmentMethod(selectedOrder) === "pickup"
                          ? "Đơn đã sẵn sàng tại quầy — chờ khách hàng xác nhận Đã nhận."
                          : "Đơn đang giao hàng — chờ khách hàng xác nhận Đã nhận."}
                      </div>
                    )}
                    {(selectedOrder.status === "pending" ||
                      selectedOrder.status === "packing") && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelTargetOrder(selectedOrder);
                          setCancelReason("");
                        }}
                        className="py-2.5 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-400 font-bold text-xs cursor-pointer"
                      >
                        Hủy đơn
                      </button>
                    )}
                    {selectedOrder.status === "delivered" && (
                      <div className="w-full text-center text-xs font-semibold text-teal-600 dark:text-teal-400 py-1">
                        Đã giao hàng — nếu khách yêu cầu đổi trả, xử lý tại tab Hoàn trả / Hoàn tiền.
                      </div>
                    )}
                    {selectedOrder.status === "received" && (
                      <div className="w-full text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 py-1">
                        Khách hàng đã xác nhận nhận hàng thành công.
                      </div>
                    )}
                    {selectedOrder.status === "cancelled" && (
                      <div className="w-full text-center text-xs font-semibold text-rose-600 dark:text-rose-400 py-1">
                        Đơn hàng đã hủy trước khi giao.
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Modal Kiểm Tra Tồn Kho Trước Khi Đóng Gói (BR-SHP-02 / EC-SHP-01) */}
      <Dialog
        open={Boolean(packPreviewOrder)}
        onOpenChange={(open) => {
          if (!open) setPackPreviewOrder(null);
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          {packPreviewOrder && packEligibility && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-600" />
                  Xác Nhận Đóng Gói &amp; Trừ Kho — {packPreviewOrder.orderCode}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Chuyển đơn sang &quot;Đang đóng gói&quot; sẽ trừ hàng trong kho và ghi nhận giao dịch Bán (−) vào Lịch sử kho.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2.5 text-xs my-2">
                {packEligibility.previewLines.map((line) => (
                  <div
                    key={line.productId}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                      line.insufficient
                        ? "bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
                        : "bg-muted/40 border-border"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-foreground">
                        {line.productName}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Trong kho:{" "}
                        <strong className="text-foreground">
                          {line.currentStock}
                        </strong>{" "}
                        · Cần xuất:{" "}
                        <strong className="text-rose-600 dark:text-rose-400">
                          −{line.requiredQty}
                        </strong>
                        {!line.insufficient && (
                          <>
                            {" "}
                            → Còn:{" "}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              {line.afterStock}
                            </strong>
                          </>
                        )}
                      </div>
                    </div>

                    {line.insufficient ? (
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                          {line.shortageReason === "not_in_warehouse"
                            ? "Không có trong kho"
                            : line.shortageReason === "hidden"
                            ? "Ngừng kinh doanh"
                            : `Thiếu ${Math.max(1, line.requiredQty - line.currentStock)}`}
                        </span>
                        {onCreatePOForProduct && line.matchedInCatalog && (
                          <button
                            type="button"
                            onClick={() => {
                              setPackPreviewOrder(null);
                              setSelectedOrderId(null);
                              onCreatePOForProduct(line.productId);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Tạo đơn nhập
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 shrink-0">
                        Đủ hàng
                      </span>
                    )}
                  </div>
                ))}

                {packEligibility.awaitingPrepayment && (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-start gap-2 text-[11px]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Đơn hàng trả trước (PayOS / chuyển khoản) chưa hoàn tất thanh toán nên chưa thể đóng gói và trừ kho.
                    </span>
                  </div>
                )}

                {packEligibility.shortages.length > 0 && (
                  <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2 text-[11px]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Không đủ hàng trong kho để đóng gói. Vui lòng tạo đơn nhập hàng bổ sung hoặc liên hệ khách hàng hủy đơn.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setPackPreviewOrder(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={!packEligibility.canPack}
                  onClick={() => {
                    onConfirmPackOrder(packPreviewOrder);
                    setPackPreviewOrder(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                >
                  Xác nhận Đóng gói &amp; Trừ kho
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Hủy Đơn Trước Khi Giao (BR-SHP-03 / EC-SHP-02) */}
      <Dialog
        open={Boolean(cancelTargetOrder)}
        onOpenChange={(open) => {
          if (!open) setCancelTargetOrder(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          {cancelTargetOrder && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-rose-600 dark:text-rose-400">
                  Hủy Đơn Hàng Trước Khi Giao — {cancelTargetOrder.orderCode}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {cancelTargetOrder.stockDeducted
                    ? "Đơn đã trừ kho ở bước Đóng gói — hủy đơn sẽ tự động ghi Hoàn bán (+) trả lại hàng vào kho & hoàn lượt voucher."
                    : "Đơn đang ở trạng thái Chờ xác nhận (chưa trừ kho) — hủy đơn không làm thay đổi số lượng kho và sẽ hoàn lượt voucher nếu có."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 text-xs my-2">
                <label className="font-bold text-foreground block">
                  Lý do hủy đơn <span className="text-rose-500">*</span>
                </label>
                <Textarea
                  ref={cancelReasonRef}
                  value={cancelReason}
                  onChange={(e) => {
                    setCancelReason(e.target.value);
                    if (cancelReasonError) setCancelReasonError(false);
                  }}
                  rows={3}
                  placeholder="Ví dụ: Khách yêu cầu đổi địa chỉ/hủy đơn, hết hàng không thể giao..."
                  className={`rounded-xl text-xs ${
                    cancelReasonError
                      ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/30"
                      : ""
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelTargetOrder(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCancel}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Xác nhận Hủy đơn
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
