"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  Eye,
  FileText,
  Loader2,
  Package,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { usePagination } from "@/components/ui/table-pagination";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  ManualRefundCompensationEntry,
  ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";
import type { PurchaseOrder, PurchaseOrderStatus } from "@/data/managerOpsData";
import type { StockMovementRecord, StockMovementType } from "@/sync/stockLedger";
import type { Booking, BookingStatus } from "@/types/animora.type";
import type { CustomerOrder } from "@/types/order.type";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import {
  buildUnifiedFinanceSnapshot,
  filterFinanceTransactions,
  type FinanceFilterState,
  type FinancePeriodKey,
  type FinanceStaffMember,
  type FinanceWorkspaceMode,
} from "@/policies/financePolicy";
import {
  downloadFinanceTransactionsCsv,
  exportFinanceReportPrintPdf,
} from "@/utils/financeReportExport";
import {
  fetchManagerBookingsApi,
  fetchManagerInventoryReorderApi,
  fetchManagerInvoicesApi,
  fetchManagerManualLedgersApi,
  fetchManagerOrdersApi,
  fetchManagerProductsApi,
  fetchManagerPurchaseOrdersApi,
  fetchManagerStaffApi,
  fetchManagerStockMovementsApi,
  type ManagerBookingRow,
  type ManagerInvoiceRow,
  type ManagerManualLedgerRow,
  type ManagerPurchaseOrderRow,
  type ManagerReorderItemRow,
  type ManagerStockMovementRow,
} from "@/services/animora/managerApi";
import { mapBackendProductToFrontend } from "@/services/animora/productApi";
import type { TopProductSalesRow } from "./financeTypesAndData";
import { FinanceSummaryAndChart } from "./FinanceSummaryAndChart";
import { FinanceLedgerTable } from "./FinanceLedgerTable";
import { FinanceCounterBillingTab } from "./FinanceCounterBillingTab";
import { FinanceDoctorPerformanceTab } from "./FinanceDoctorPerformanceTab";
import { FinanceTopProductsTab } from "./FinanceTopProductsTab";

export interface FinanceWorkspaceProps {
  mode?: FinanceWorkspaceMode;
}

type FinanceTabId = "overview" | "counter" | "performance" | "products";

const INITIAL_FILTER: FinanceFilterState = {
  searchQuery: "",
  typeFilter: "all",
  channelFilter: "all",
  paymentMethodFilter: "all",
};

const PERIOD_OPTIONS: ReadonlyArray<{ id: FinancePeriodKey; label: string }> = [
  { id: "7d", label: "7 ngày" },
  { id: "30d", label: "30 ngày" },
  { id: "month", label: "Tháng này" },
  { id: "all", label: "Toàn bộ" },
];

function mapSqlBookingStatus(st: string): BookingStatus {
  switch (String(st || "").toUpperCase()) {
    case "HOLDING":
    case "PENDING_PAYMENT":
      return "Giữ chỗ";
    case "NEEDS_REASSIGNMENT":
      return "Cần điều phối";
    case "CONFIRMED":
      return "Đã xác nhận";
    case "CHECKED_IN":
      return "Đã đến";
    case "IN_PROGRESS":
      return "Đang làm";
    case "COMPLETED":
      return "Hoàn thành";
    case "CANCELLED":
    case "EXPIRED":
    case "HOLD_EXPIRED":
      return "Đã hủy";
    case "NO_SHOW":
      return "Không đến";
    default:
      return "Mới";
  }
}

function mapBookingRow(row: ManagerBookingRow): Booking {
  const payRaw = String(row.payment_status || "").toUpperCase();
  const paymentState: Booking["paymentState"] =
    payRaw === "PAID"
      ? "paid"
      : payRaw === "REFUNDED"
        ? "refunded"
        : payRaw === "PARTIAL_FEE"
          ? "partial_fee"
          : "unpaid";
  return {
    id: String(row.appointment_id),
    code: row.appointment_code || `DL-${row.appointment_id}`,
    fullName: row.customer_name || "Khách hàng",
    phone: row.customer_phone || "",
    email: row.customer_email || "",
    petName: row.pet_name || "Thú cưng",
    petType: row.species_name || "Chó",
    service: row.service_name || "Dịch vụ Animora",
    date: String(row.scheduled_date || "").slice(0, 10),
    timeSlot: `${String(row.start_time || "").slice(0, 5)} - ${String(row.end_time || "").slice(0, 5)}`,
    status: mapSqlBookingStatus(row.appointment_status),
    bookingChannel: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentTiming:
      String(row.payment_timing || "").toUpperCase() === "POSTPAID"
        ? "postpaid"
        : "prepaid",
    paymentState,
    estimatedPrice: Number(row.final_total_amount ?? 0),
    cancellationFee: Number(row.cancellation_fee ?? 0) || undefined,
    refundAmount: Number(row.refunded_amount ?? 0) || undefined,
    doctorId: row.staff_user_id ? String(row.staff_user_id) : undefined,
    doctorName: row.staff_name || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapSqlPaymentMethod(
  raw?: string | null
): "cash" | "bank_transfer" | "vnpay" | "payos" {
  switch (String(raw || "").trim().toUpperCase()) {
    case "BANK_TRANSFER":
      return "bank_transfer";
    case "PAYOS":
      return "payos";
    case "VNPAY":
      return "vnpay";
    default:
      return "cash";
  }
}

function mapInvoiceRow(row: ManagerInvoiceRow): ServiceInvoiceRecord {
  const origPrice = Number(row.service_total ?? 0) + Number(row.prescription_total ?? 0);
  const grandTotal = Number(row.grand_total ?? 0);
  const hasRx = Number(row.prescription_total ?? 0) > 0;
  return {
    id: String(row.invoice_id),
    invoiceCode: row.invoice_code,
    bookingId: String(row.appointment_id),
    bookingCode: row.appointment_code || `DL-${row.appointment_id}`,
    customerName: row.customer_name || "Khách hàng",
    customerPhone: row.customer_phone || "",
    petName: row.pet_name || "Thú cưng",
    petSpecies: row.species_name || "Chó",
    serviceName:
      row.service_name ||
      (hasRx ? "Dịch vụ & Đơn thuốc BS" : "Dịch vụ phòng khám"),
    bookingChannel:
      String(row.booking_channel || "").toUpperCase() === "ONLINE" ? "online" : "counter",
    paymentTiming:
      String(row.payment_timing || "").toUpperCase() === "PREPAID" ? "prepaid" : "postpaid",
    originalPrice: origPrice,
    weightDifferenceAmount: grandTotal - origPrice,
    finalAmount: grandTotal,
    paymentMethod: mapSqlPaymentMethod(row.payment_method),
    issuedAt: row.issued_at || new Date().toISOString(),
    issuedBy: row.issued_by_name || "Lễ tân",
    note: row.notes || undefined,
  };
}

function mapManualLedgerRow(row: ManagerManualLedgerRow): ManualRefundCompensationEntry {
  const isRefund = String(row.transaction_direction || "").toUpperCase() === "REFUND";
  return {
    id: String(row.payment_id),
    code: row.payment_code,
    bookingId: String(row.appointment_id),
    bookingCode: row.appointment_code || `DL-${row.appointment_id}`,
    customerName: row.customer_name || "Khách hàng",
    customerPhone: row.customer_phone || "",
    kind: isRefund ? "refund" : "surcharge",
    amount: Number(row.amount ?? 0),
    method: mapSqlPaymentMethod(row.payment_method),
    reason:
      row.reason ||
      (isRefund ? "Hoàn tiền dịch vụ tại quầy" : "Thu bù chênh lệch cân nặng tại quầy"),
    processedBy: row.operator_name || "Lễ tân",
    createdAt: row.paid_at || row.created_at || new Date().toISOString(),
  };
}

function mapSqlPoStatus(
  sqlStatus: string,
  qlAcceptedAdjustmentAt?: string | null
): PurchaseOrderStatus {
  switch (String(sqlStatus || "").toUpperCase()) {
    case "STOCKED":
      return "received";
    case "CLOSED_SHORT":
      return "closed_short";
    case "PARTIALLY_STOCKED":
      return "received_partial";
    case "SHIPPING":
    case "DELIVERING":
      return "delivering";
    case "RECEIVED":
      return "received_at_dock";
    case "SUPPLIER_REJECTED":
    case "CANCELLED":
      return "supplier_rejected";
    case "SUPPLIER_CONFIRMED":
      return "supplier_confirmed";
    case "SUPPLIER_ADJUSTED":
      return qlAcceptedAdjustmentAt ? "supplier_confirmed" : "supplier_adjusted";
    case "SENT":
      return "sent";
    default:
      return "draft";
  }
}

function mapPoDetail(row: ManagerPurchaseOrderRow): PurchaseOrder {
  const upperStatus = String(row.po_status || "").toUpperCase();
  const hasCounted =
    upperStatus === "STOCKED" ||
    upperStatus === "PARTIALLY_STOCKED" ||
    upperStatus === "CLOSED_SHORT";
  return {
    id: String(row.po_id),
    code: row.po_code,
    supplierName: row.supplier_name || "Nhà cung cấp",
    createdAt: (row.created_at || "").slice(0, 10),
    expectedDate: (row.expected_delivery_date || row.created_at || "").slice(0, 10),
    receivedAt: (row.stocked_at || row.received_at)?.slice(0, 10),
    status: mapSqlPoStatus(row.po_status, row.ql_accepted_adjustment_at),
    lines: (row.items || []).map((i) => ({
      productId: String(i.product_id),
      productName: i.product_name,
      quantity: Number(i.ordered_quantity ?? 0),
      unitCost: Number(i.unit_cost ?? 0),
      receivedQuantity: hasCounted ? Number(i.received_good_quantity ?? 0) : undefined,
      receivedDefectiveQuantity: hasCounted
        ? Number(i.received_defective_quantity ?? 0)
        : undefined,
    })),
  };
}

function mapSqlShopOrderStatus(raw?: unknown): CustomerOrder["status"] {
  switch (String(raw ?? "").toUpperCase()) {
    case "PACKING":
      return "packing";
    case "SHIPPING":
      return "shipping";
    case "DELIVERED":
      return "delivered";
    case "RECEIVED":
      return "received";
    case "RETURNED":
      return "returned";
    case "CANCELLED":
      return "cancelled";
    default:
      return "pending";
  }
}

function mapStockReferenceType(raw?: string | null): StockMovementRecord["referenceType"] {
  const upper = String(raw || "").trim().toUpperCase();
  if (upper.includes("PURCHASE_ORDER") || upper === "PO") return "po";
  if (upper.includes("SHOP_ORDER") || upper === "ORDER") return "shop_order";
  if (upper.includes("RETURN")) return "return_request";
  if (upper.includes("PRESCRIPTION") || upper.includes("RX")) return "booking_rx";
  if (upper.includes("APPOINTMENT") || upper.includes("CLINICAL")) return "clinical_usage";
  return "manual_adjust";
}

function mapStockActorRole(
  movementType?: string | null,
  referenceType?: string | null
): StockMovementRecord["actorRole"] {
  const mt = String(movementType || "").toUpperCase();
  const rt = String(referenceType || "").toUpperCase();
  if (mt === "USAGE" || rt.includes("APPOINTMENT") || rt.includes("CLINICAL")) return "vet";
  if (rt.includes("PRESCRIPTION") || rt.includes("COUNTER")) return "receptionist";
  return "manager";
}

function mapMovement(row: ManagerStockMovementRow): StockMovementRecord {
  const typeMap: Record<string, StockMovementType> = {
    IMPORT: "import",
    SALE: "sale",
    USAGE: "usage",
    SALE_RETURN: "sale_return",
    DEFECTIVE_RETURN: "defective_return",
    ADJUSTMENT: "adjustment",
  };
  return {
    id: String(row.movement_id),
    createdAt: row.created_at || new Date().toISOString(),
    type: typeMap[String(row.movement_type || "").toUpperCase()] || "adjustment",
    productId: String(row.product_id),
    productName: row.product_name || row.sku,
    quantityDelta: Number(row.quantity_delta ?? 0),
    rawQuantity: Math.abs(
      Number(row.quantity_delta ?? 0) || Number(row.defective_quantity_delta ?? 0)
    ),
    beforeStock: Number(row.stock_before ?? 0),
    afterStock: Number(row.stock_after ?? 0),
    referenceCode: `${row.reference_type}${row.reference_id ? `#${row.reference_id}` : ""}`,
    referenceType: mapStockReferenceType(row.reference_type),
    actorName: row.created_by_name || "Quản lý",
    actorRole: mapStockActorRole(row.movement_type, row.reference_type),
    reason: row.reason || row.reference_type,
  };
}

export function FinanceWorkspace({ mode = "manager" }: FinanceWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const [activeTab, setActiveTab] = useState<FinanceTabId>("overview");
  const [period, setPeriod] = useState<FinancePeriodKey>("30d");
  const [filter, setFilter] = useState<FinanceFilterState>(INITIAL_FILTER);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveBookings, setLiveBookings] = useState<Booking[]>([]);
  const [liveOrders, setLiveOrders] = useState<CustomerOrder[]>([]);
  const [liveInvoices, setLiveInvoices] = useState<ServiceInvoiceRecord[]>([]);
  const [liveManualLedgers, setLiveManualLedgers] = useState<ManualRefundCompensationEntry[]>([]);
  const [liveStaffList, setLiveStaffList] = useState<FinanceStaffMember[]>([]);
  const [livePurchaseOrders, setLivePurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [liveProducts, setLiveProducts] = useState<ExtendedProduct[]>([]);
  const [supplierByProductId, setSupplierByProductId] = useState<Record<string, string>>({});
  const [ssotReorderRows, setSsotReorderRows] = useState<ManagerReorderItemRow[]>([]);
  const [liveStockMovements, setLiveStockMovements] = useState<StockMovementRecord[]>([]);

  const loadFinanceData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const failedSources: string[] = [];
    const safeFetch = async <T,>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await fn();
      } catch {
        failedSources.push(label);
        return fallback;
      }
    };
    try {
      const [
        bRows,
        oRows,
        invRows,
        ledgerRows,
        staffRows,
        poRows,
        prodRows,
        movRows,
        reorderRes,
      ] = await Promise.all([
        fetchManagerBookingsApi(),
        safeFetch("Đơn Shop", fetchManagerOrdersApi, []),
        safeFetch("Hóa đơn quầy", fetchManagerInvoicesApi, []),
        safeFetch("Sổ bù/hoàn quầy", () => fetchManagerManualLedgersApi(200), []),
        safeFetch("Danh sách nhân sự", fetchManagerStaffApi, []),
        safeFetch("Đơn nhập NCC", fetchManagerPurchaseOrdersApi, []),
        safeFetch("Sản phẩm", fetchManagerProductsApi, []),
        safeFetch("Sổ kho", fetchManagerStockMovementsApi, []),
        safeFetch("Gợi ý nhập kho", fetchManagerInventoryReorderApi, {
          items: [],
          summary: null as never,
        }),
      ]);
      setLiveBookings(bRows.map(mapBookingRow));
      setLiveManualLedgers(ledgerRows.map(mapManualLedgerRow));
      setLiveStaffList(
        staffRows
          .filter(
            (s) =>
              (s.is_active === undefined || Boolean(s.is_active)) &&
              (s.staff_role === "BS" || s.staff_role === "NVCS")
          )
          .map((s) => ({
            staffId: String(s.user_id),
            staffName: s.full_name,
            roleLabel: s.staff_role === "BS" ? "Bác sĩ thú y" : "NV Chăm sóc",
            aliases: [String(s.user_id), s.staff_code, s.full_name.toLowerCase()].filter(Boolean),
          }))
      );
      setLiveOrders(
        (oRows as Array<Record<string, unknown>>).map((o, idx) => {
          const rawItems = Array.isArray(o.items)
            ? (o.items as Array<Record<string, unknown>>)
            : [];
          const payStatusRaw = String(o.payment_status ?? "").toUpperCase();
          return {
            id: String(o.shop_order_id ?? o.order_id ?? o.id ?? idx + 1),
            orderCode: String(
              o.order_code ?? `ORD-${o.shop_order_id ?? o.order_id ?? idx + 1}`
            ),
            createdAt: String(o.created_at ?? new Date().toISOString()),
            status: mapSqlShopOrderStatus(o.order_status),
            paymentMethod:
              String(o.payment_method ?? "").toUpperCase() === "COD"
                ? "COD"
                : "Banking",
            paymentStatus:
              payStatusRaw === "PAID"
                ? "paid"
                : payStatusRaw === "REFUNDED" || payStatusRaw === "PARTIALLY_REFUNDED"
                  ? "refunded"
                  : "unpaid",
            fulfillmentMethod: String(o.delivery_method ?? "")
              .toUpperCase()
              .includes("PICKUP")
              ? "pickup"
              : "delivery",
            customerName: String(o.receiver_name ?? o.customer_name ?? "Khách hàng"),
            customerPhone: String(o.receiver_phone ?? o.customer_phone ?? ""),
            shippingAddress: String(o.shipping_address ?? ""),
            items: rawItems.map((it) => ({
              shopOrderItemId: it.shop_order_item_id ? Number(it.shop_order_item_id) : undefined,
              productId: String(it.product_id ?? ""),
              productName: String(
                it.product_name ?? it.product_name_snapshot ?? it.name ?? "Sản phẩm"
              ),
              price: Number(it.unit_price ?? it.unit_price_snapshot ?? 0),
              quantity: Number(it.quantity ?? 1),
              image: String(it.thumbnail_url ?? ""),
            })),
            subtotal: Number(o.subtotal_amount ?? o.final_total_amount ?? 0),
            shippingFee: Number(o.shipping_fee ?? 0),
            discountAmount: Number(o.discount_amount ?? 0),
            totalAmount: Number(o.final_total_amount ?? o.total_amount ?? 0),
            cancelledAt: o.cancelled_at ? String(o.cancelled_at) : undefined,
            returnedAt: o.returned_at ? String(o.returned_at) : undefined,
          };
        }) as unknown as CustomerOrder[]
      );
      setLiveInvoices(invRows.map(mapInvoiceRow));
      setLivePurchaseOrders(poRows.map(mapPoDetail));
      const supMap: Record<string, string> = {};
      setLiveProducts(
        prodRows.map((row) => {
          const base = mapBackendProductToFrontend({
            product_id: row.product_id,
            sku: row.sku,
            product_code: row.product_code,
            product_category_id: row.product_category_id,
            category_name: row.category_name,
            product_name: row.product_name,
            brand: row.brand,
            unit_name: row.unit_name,
            product_type: row.product_type,
            description: row.description,
            thumbnail_url: row.thumbnail_url,
            unit_price: row.unit_price,
            requires_prescription: Boolean(row.requires_prescription),
            target_species_codes: row.target_species_codes,
            stock_quantity: row.stock_quantity,
            is_hidden: Boolean(row.is_hidden),
          });
          if (row.supplier_name) {
            supMap[base.id] = row.supplier_name;
          }
          return {
            ...base,
            isHidden: Boolean(row.is_hidden),
            costPrice: Number(row.supplier_unit_cost ?? row.cost_price ?? Math.round((base.price || 100000) * 0.65)),
            minStockThreshold: Number(row.min_stock_threshold ?? 3),
            leadTimeDays: Number(row.lead_time_days ?? 3),
            safetyStockDays: Number(row.safety_stock_days ?? 7),
            defaultSupplierId: row.default_supplier_id ?? null,
            supplierName: row.supplier_name || undefined,
          };
        })
      );
      setSupplierByProductId(supMap);
      setSsotReorderRows(Array.isArray(reorderRes?.items) ? reorderRes.items : []);
      setLiveStockMovements(movRows.map(mapMovement));
      if (failedSources.length > 0) {
        setError(
          `Một số nguồn dữ liệu tài chính tải chưa đầy đủ (${failedSources.join(", ")}). Bấm Làm mới để đồng bộ lại.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải dữ liệu tài chính từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadFinanceData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadFinanceData]);

  const snapshot = useMemo(
    () =>
      buildUnifiedFinanceSnapshot({
        bookings: liveBookings,
        shopOrders: liveOrders,
        serviceInvoices: liveInvoices,
        manualLedgers: liveManualLedgers,
        purchaseOrders: livePurchaseOrders,
        products: liveProducts,
        stockMovements: liveStockMovements,
        supplierByProductId,
        staffList: liveStaffList,
        period,
        include30DaySeed: false,
      }),
    [
      liveBookings,
      liveOrders,
      liveInvoices,
      liveManualLedgers,
      livePurchaseOrders,
      liveProducts,
      liveStockMovements,
      supplierByProductId,
      liveStaffList,
      period,
    ]
  );

  const filteredTransactions = useMemo(
    () => filterFinanceTransactions(snapshot.allPeriodTransactions, filter),
    [snapshot.allPeriodTransactions, filter]
  );

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedTransactions,
  } = usePagination(filteredTransactions, 5);

  const updateFilter = (patch: Partial<FinanceFilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }));
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setFilter(INITIAL_FILTER);
    setCurrentPage(1);
  };

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      toast.warning("Không có giao dịch nào để xuất CSV trong kỳ lọc hiện tại.");
      return;
    }
    const ok = downloadFinanceTransactionsCsv(filteredTransactions, period);
    if (ok) {
      toast.success(
        `Đã tải xuống file CSV (${filteredTransactions.length} giao dịch · ${snapshot.periodLabel}).`
      );
    }
  };

  const handleExportPdf = () => {
    const ok = exportFinanceReportPrintPdf({
      periodLabel: snapshot.periodLabel,
      kpis: snapshot.kpis,
      transactions: filteredTransactions,
    });
    if (!ok) {
      toast.error(
        "Trình duyệt đang chặn cửa sổ in PDF. Vui lòng bật cho phép pop-up rồi thử lại."
      );
      return;
    }
    toast.success(`Đã mở bản in PDF báo cáo tài chính (${snapshot.periodLabel}).`);
  };

  const ssotReorderProducts = useMemo<TopProductSalesRow[]>(() => {
    if (ssotReorderRows.length === 0) return snapshot.reorderProducts;
    return ssotReorderRows
      .filter((r) => r.needs_reorder && !r.is_hidden)
      .map((r) => {
        const matchedProd = liveProducts.find((p) => p.id === String(r.product_id));
        return {
          productId: String(r.product_id),
          productName: r.product_name,
          category: matchedProd?.category || r.category_name || "food",
          soldQty: r.sold_qty + r.used_qty,
          revenue: (r.sold_qty || 0) * (r.unit_price || 0),
          currentStock: r.stock_quantity,
          inTransitQty: r.in_transit_qty,
          dailyVelocity: r.daily_velocity,
          suggestedQty: r.suggested_reorder_qty,
          needsReorder: Boolean(r.needs_reorder),
          isHidden: Boolean(r.is_hidden),
          supplierName: r.supplier_name || "Chưa gắn NCC",
        };
      });
  }, [ssotReorderRows, liveProducts, snapshot.reorderProducts]);

  const counterDocsCount =
    snapshot.invoicesInPeriod.length + snapshot.manualLedgersInPeriod.length;

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
              <TrendingUp className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              {isReadOnly
                ? "Tra Cứu Doanh Thu & Thống Kê"
                : "Doanh Thu & Kế Toán Dòng Tiền"}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                isReadOnly
                  ? "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25"
                  : "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30"
              }`}
            >
              {isReadOnly ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Admin · Chỉ xem
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Quản lý · Thống kê &amp; Đối chiếu
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground">
            Tổng hợp 100% số liệu thực từ SQL Server (AnimoraDB): Dịch vụ Online/Quầy, Cửa hàng, Hóa đơn &amp; Nhập kho PO.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadFinanceData()}
            disabled={loading}
            className="p-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted cursor-pointer"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <div className="inline-flex items-center gap-1 bg-white dark:bg-card border border-zinc-200/80 dark:border-border p-1 rounded-2xl shadow-xs">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPeriod(opt.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  period === opt.id
                    ? "bg-[#6B1F2E] text-white dark:bg-primary dark:text-primary-foreground shadow-xs"
                    : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Xuất PDF</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadFinanceData()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && liveBookings.length === 0 ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
          <span>Đang tổng hợp báo cáo tài chính từ SQL Server...</span>
        </div>
      ) : null}

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val) setActiveTab(val as FinanceTabId);
        }}
        className="space-y-5"
      >
        <TabsList className="h-auto! flex-wrap gap-1.5 bg-white dark:bg-card border border-zinc-200/80 dark:border-border p-1.5 rounded-2xl shadow-xs w-fit">
          <TabsTrigger
            value="overview"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Doanh thu &amp; Dòng tiền</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {snapshot.allPeriodTransactions.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="counter"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>Hóa đơn &amp; Hoàn/Bù LT</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {counterDocsCount}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="performance"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Hiệu suất BS &amp; Lịch</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {snapshot.doctorPerformance.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="products"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <Package className="w-3.5 h-3.5" />
            <span>Bán chạy &amp; Gợi ý nhập</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                ssotReorderProducts.length > 0
                  ? "bg-amber-500/25 text-amber-800 dark:text-amber-200"
                  : "bg-black/10 dark:bg-white/15"
              }`}
            >
              {ssotReorderProducts.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5 mt-0">
          <FinanceSummaryAndChart
            kpis={snapshot.kpis}
            chartBuckets={snapshot.chartBuckets}
            periodLabel={snapshot.periodLabel}
            activeTypeFilter={filter.typeFilter}
            onSelectTypeFilter={(next) => updateFilter({ typeFilter: next })}
          />

          <FinanceLedgerTable
            mode={mode}
            filter={filter}
            onChangeFilter={updateFilter}
            onResetFilters={resetFilters}
            transactions={paginatedTransactions}
            totalMatchedCount={filteredTransactions.length}
            totalPeriodCount={snapshot.allPeriodTransactions.length}
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </TabsContent>

        <TabsContent value="counter" className="mt-0">
          <FinanceCounterBillingTab
            invoices={snapshot.invoicesInPeriod}
            manualLedgers={snapshot.manualLedgersInPeriod}
            mode={mode}
            periodLabel={snapshot.periodLabel}
          />
        </TabsContent>

        <TabsContent value="performance" className="mt-0">
          <FinanceDoctorPerformanceTab
            rows={snapshot.doctorPerformance}
            periodLabel={snapshot.periodLabel}
          />
        </TabsContent>

        <TabsContent value="products" className="mt-0">
          <FinanceTopProductsTab
            topProducts={snapshot.topProducts}
            reorderProducts={ssotReorderProducts}
            mode={mode}
            periodLabel={snapshot.periodLabel}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
