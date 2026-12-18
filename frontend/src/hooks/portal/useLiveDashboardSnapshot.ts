"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { resolveStaffAvatarFallback } from "@/utils/mediaFallbacks";
import type { PurchaseOrder, PurchaseOrderStatus } from "@/data/managerOpsData";
import type {
  ManualRefundCompensationEntry,
  ReceptionistLeaveRequest,
  ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import type { CustomerOrder, ReturnRefundRequest } from "@/types/order.type";
import type { BookingStatus } from "@/types/animora.type";
import type { ShopVoucher, VoucherScope } from "@/sync/voucherSync";
import type { MedicineBoxRequest, ShiftRequest } from "@/types/expert.type";
import type { StockMovementRecord, StockMovementType } from "@/sync/stockLedger";
import {
  buildDashboardSnapshot,
  type DashboardAccountRecord,
  type DashboardPeriodKey,
  type DashboardSnapshot,
  type DashboardStaffMember,
  type WarehouseShopAuditEntry,
} from "@/policies/dashboardPolicy";
import {
  fetchManagerAllSalaryHistoryApi,
  fetchManagerAuditLogsApi,
  fetchManagerBookingsApi,
  fetchManagerCustomersApi,
  fetchManagerInventoryReorderApi,
  fetchManagerInvoicesApi,
  fetchManagerLeavesApi,
  fetchManagerManualLedgersApi,
  fetchManagerOrdersApi,
  fetchManagerPetsApi,
  fetchManagerProductsApi,
  fetchManagerProposalsApi,
  fetchManagerPurchaseOrdersApi,
  fetchManagerReturnsApi,
  fetchManagerStaffApi,
  fetchManagerStockMovementsApi,
  fetchVouchersApi,
  type ManagerBookingRow,
  type ManagerInvoiceRow,
  type ManagerLeaveRow,
  type ManagerManualLedgerRow,
  type ManagerPetRow,
  type ManagerPurchaseOrderRow,
  type ManagerReorderItemRow,
  type ManagerStockMovementRow,
  type ManagerVoucherRow,
  type SalaryAuditLogRow,
  type SubordinateStaffRow,
} from "@/services/animora/managerApi";
import {
  fetchAdminAuditLogsApi,
  fetchAdminUsersApi,
  type AdminAuditLogRow,
  type AdminUserRow,
} from "@/services/animora/adminApi";
import type { UserAccountAuditLogEntry, UserAuditCategory } from "@/policies/userAccountPolicy";
import type { SystemSettingsAuditEntry } from "@/policies/systemSettingsPolicy";
import type { UnifiedBookingAuditEntry } from "@/sync/servicePricingSync";
import type { CustomerAuditLogEntry } from "@/policies/customerPolicy";
import type {
  SalaryAuditLogEntry,
  StaffAuditLogEntry,
} from "@/sync/clinicalSync";
import type { PetDirectoryAuditEntry } from "@/policies/petDirectoryPolicy";
import type { VoucherAuditAction, VoucherAuditLogEntry } from "@/sync/voucherSync";
import { mapBackendProductToFrontend } from "@/services/animora/productApi";
import type { TopProductSalesRow } from "@/policies/financePolicy";
import {
  formatAuditActionLabel,
  formatAuditActorName,
  formatAuditDiffPair,
  formatAuditEntityLabel,
  safeParseAuditJson,
  type AuditEntityResolvers,
} from "@/utils/auditLogFormatter";
import { SERVICE_PRICING_SYNC_EVENT } from "@/sync/servicePricingSync";
import { VOUCHERS_SYNC_EVENT } from "@/sync/voucherSync";
import {
  API_MUTATION_SYNC_EVENT,
  AUTH_CACHE_CLEAR_EVENT,
} from "@/services/animora/apiClient";

export const DASHBOARD_SNAPSHOT_INVALIDATE_EVENT =
  "animora_dashboard_snapshot_invalidate";

export interface LiveDashboardEntities {
  bookings: ExtendedBooking[];
  orders: CustomerOrder[];
  purchaseOrders: PurchaseOrder[];
  vouchers: ShopVoucher[];
  customers: Array<{
    id: string;
    fullName: string;
    phone: string;
    displayPhone?: string;
    accountType?: string;
  }>;
  pets: Array<{
    id: string;
    name: string;
    species: string;
    breed?: string;
    ownerName?: string;
    ownerPhone?: string;
  }>;
  staff: Array<{
    id: string;
    fullName: string;
    roleLabel: string;
  }>;
}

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
      return "Đã hủy";
    case "EXPIRED":
    case "HOLD_EXPIRED":
      return "Hết hạn giữ chỗ";
    case "NO_SHOW":
      return "Không đến";
    default:
      return "Mới";
  }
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

function mapAdminRole(code: string): DashboardAccountRecord["role"] {
  switch (String(code || "").toUpperCase()) {
    case "AD":
      return "admin";
    case "QL":
      return "manager";
    case "BS":
      return "vet";
    case "NVCS":
      return "care_staff";
    case "LT":
      return "receptionist";
    case "SUP":
      return "supplier";
    default:
      return "user";
  }
}

interface RawLiveDashboardState {
  bookings: ManagerBookingRow[];
  orders: Array<Record<string, unknown>>;
  returns: Array<Record<string, unknown>>;
  invoices: ManagerInvoiceRow[];
  manualLedgers: ManagerManualLedgerRow[];
  pos: ManagerPurchaseOrderRow[];
  products: ExtendedProduct[];
  supplierByProductId: Record<string, string>;
  ssotReorderRows: ManagerReorderItemRow[];
  movements: ManagerStockMovementRow[];
  leaves: ManagerLeaveRow[];
  proposals: Array<Record<string, unknown>>;
  vouchers: ManagerVoucherRow[];
  customers: Array<Record<string, unknown>>;
  pets: ManagerPetRow[];
  staffRows: SubordinateStaffRow[];
  salaryLogs: SalaryAuditLogRow[];
  accounts: AdminUserRow[];
  auditLogs: AdminAuditLogRow[];
  failedSources: string[];
}

const EMPTY_RAW: RawLiveDashboardState = {
  bookings: [],
  orders: [],
  returns: [],
  invoices: [],
  manualLedgers: [],
  pos: [],
  products: [],
  supplierByProductId: {},
  ssotReorderRows: [],
  movements: [],
  leaves: [],
  proposals: [],
  vouchers: [],
  customers: [],
  pets: [],
  staffRows: [],
  salaryLogs: [],
  accounts: [],
  auditLogs: [],
  failedSources: [],
};

// Module-level cache + inflight dedup (chống AdminHeader + AdminDashboardPage gọi đúp 28+ GET gây 429)
const SNAPSHOT_CACHE_TTL_MS = 15_000;
const snapshotCacheByPortal: Record<
  "admin" | "manager",
  { data: RawLiveDashboardState; fetchedAt: number } | null
> = { admin: null, manager: null };
const inflightSnapshotByPortal: Record<
  "admin" | "manager",
  Promise<RawLiveDashboardState> | null
> = { admin: null, manager: null };

let globalDashboardInvalidationBound = false;

function clearDashboardSnapshotCacheOnly(portal?: "admin" | "manager"): void {
  if (!portal || portal === "admin") {
    snapshotCacheByPortal.admin = null;
  }
  if (!portal || portal === "manager") {
    snapshotCacheByPortal.manager = null;
  }
}

export function invalidateDashboardSnapshotCache(
  portal?: "admin" | "manager"
): void {
  clearDashboardSnapshotCacheOnly(portal);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(DASHBOARD_SNAPSHOT_INVALIDATE_EVENT, {
        detail: { portal: portal ?? null },
      })
    );
  }
}

function bindGlobalDashboardCacheInvalidation(): void {
  if (typeof window === "undefined" || globalDashboardInvalidationBound) return;
  globalDashboardInvalidationBound = true;
  const clearAll = () => clearDashboardSnapshotCacheOnly();
  window.addEventListener(API_MUTATION_SYNC_EVENT, clearAll);
  window.addEventListener(AUTH_CACHE_CLEAR_EVENT, clearAll);
  window.addEventListener(SERVICE_PRICING_SYNC_EVENT, clearAll);
  window.addEventListener(VOUCHERS_SYNC_EVENT, clearAll);
  window.addEventListener("animora_user_sync", clearAll);
  window.addEventListener("animora_manager_ops_sync", clearAll);
}

bindGlobalDashboardCacheInvalidation();

function resolvePortalScope(explicitPortal?: "admin" | "manager"): "admin" | "manager" {
  if (explicitPortal) return explicitPortal;
  if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) {
    return "admin";
  }
  return "manager";
}

async function fetchRawDashboardState(
  portal: "admin" | "manager",
  forceRefresh = false
): Promise<RawLiveDashboardState> {
  const cached = snapshotCacheByPortal[portal];
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < SNAPSHOT_CACHE_TTL_MS) {
    return cached.data;
  }
  if (!forceRefresh && inflightSnapshotByPortal[portal]) {
    return inflightSnapshotByPortal[portal]!;
  }

  const promise = (async (): Promise<RawLiveDashboardState> => {
    const failedSources: string[] = [];
    const safeFetch = async <T,>(
      label: string,
      fn: () => Promise<T>,
      fallback: T
    ): Promise<T> => {
      try {
        return await fn();
      } catch {
        failedSources.push(label);
        return fallback;
      }
    };

    const [
      bookings,
      orders,
      returns,
      invoices,
      manualLedgers,
      pos,
      prodList,
      movements,
      leaves,
      proposals,
      vouchers,
      cusRes,
      pets,
      staffRows,
      salaryLogs,
      adminUsersRes,
      auditLogsRes,
      reorderRes,
    ] = await Promise.all([
      safeFetch("Lịch hẹn", fetchManagerBookingsApi, []),
      safeFetch("Đơn Shop", fetchManagerOrdersApi, []),
      safeFetch("Đổi trả", fetchManagerReturnsApi, []),
      safeFetch("Hóa đơn quầy", fetchManagerInvoicesApi, []),
      safeFetch("Sổ bù/hoàn", () => fetchManagerManualLedgersApi(200), []),
      safeFetch("Đơn nhập NCC", fetchManagerPurchaseOrdersApi, []),
      safeFetch("Sản phẩm", fetchManagerProductsApi, []),
      safeFetch("Sổ cái kho", fetchManagerStockMovementsApi, []),
      safeFetch("Nghỉ phép", fetchManagerLeavesApi, []),
      safeFetch("Đề xuất thuốc", fetchManagerProposalsApi, []),
      safeFetch("Voucher", () => fetchVouchersApi({ limit: 100 }), []),
      safeFetch("Khách hàng", () => fetchManagerCustomersApi({ limit: 100 }), {
        items: [],
      }),
      safeFetch("Thú cưng", fetchManagerPetsApi, []),
      safeFetch("Nhân sự", fetchManagerStaffApi, []),
      safeFetch("Lịch sử lương", fetchManagerAllSalaryHistoryApi, []),
      portal === "admin"
        ? safeFetch("Tài khoản Admin", () => fetchAdminUsersApi({ limit: 200 }), {
            total: 0,
            users: [] as AdminUserRow[],
            limit: 200,
            offset: 0,
          })
        : Promise.resolve({
            total: 0,
            users: [] as AdminUserRow[],
            limit: 200,
            offset: 0,
          }),
      portal === "admin"
        ? safeFetch("Audit Log Admin", () => fetchAdminAuditLogsApi({ limit: 150 }), {
            total: 0,
            logs: [] as AdminAuditLogRow[],
            limit: 150,
            offset: 0,
          })
        : safeFetch(
            "Audit Log Quản lý",
            () =>
              fetchManagerAuditLogsApi({ limit: 150 }).then((rows) => ({
                total: rows.length,
                logs: rows as unknown as AdminAuditLogRow[],
                limit: 150,
                offset: 0,
              })),
            {
              total: 0,
              logs: [] as AdminAuditLogRow[],
              limit: 150,
              offset: 0,
            }
          ),
      safeFetch("Gợi ý nhập kho", fetchManagerInventoryReorderApi, {
        items: [],
        summary: null as never,
      }),
    ]);

    const cusEnvelope = cusRes as { items?: unknown[]; customers?: unknown[] } | unknown[];
    const rawCustomers: Array<Record<string, unknown>> = Array.isArray(cusEnvelope)
      ? (cusEnvelope as Array<Record<string, unknown>>)
      : Array.isArray(cusEnvelope?.items)
        ? (cusEnvelope.items as Array<Record<string, unknown>>)
        : Array.isArray(cusEnvelope?.customers)
          ? (cusEnvelope.customers as Array<Record<string, unknown>>)
          : [];

    const supMap: Record<string, string> = {};
    const mappedProducts: ExtendedProduct[] = prodList.map((row) => {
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
      if (row.supplier_name) supMap[base.id] = row.supplier_name;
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
    });

    const result: RawLiveDashboardState = {
      bookings,
      orders: orders as Array<Record<string, unknown>>,
      returns: returns as Array<Record<string, unknown>>,
      invoices,
      manualLedgers,
      pos,
      products: mappedProducts,
      supplierByProductId: supMap,
      ssotReorderRows: Array.isArray(reorderRes?.items) ? reorderRes.items : [],
      movements,
      leaves,
      proposals: proposals as Array<Record<string, unknown>>,
      vouchers,
      customers: rawCustomers,
      pets,
      staffRows,
      salaryLogs,
      accounts: adminUsersRes.users || [],
      auditLogs: auditLogsRes.logs || [],
      failedSources,
    };
    snapshotCacheByPortal[portal] = { data: result, fetchedAt: Date.now() };
    return result;
  })().finally(() => {
    inflightSnapshotByPortal[portal] = null;
  });

  inflightSnapshotByPortal[portal] = promise;
  return promise;
}

export function useLiveDashboardSnapshot(
  period: DashboardPeriodKey = "30d",
  options?: { portal?: "admin" | "manager" }
): {
  snapshot: DashboardSnapshot | null;
  entities: LiveDashboardEntities;
  hydrated: boolean;
  error: string | null;
  reload: () => Promise<void>;
} {
  const portal = resolvePortalScope(options?.portal);
  const [raw, setRaw] = useState<RawLiveDashboardState>(
    () => snapshotCacheByPortal[portal]?.data ?? EMPTY_RAW
  );
  const [hydrated, setHydrated] = useState<boolean>(() => Boolean(snapshotCacheByPortal[portal]));
  const [error, setError] = useState<string | null>(null);

  const loadSnapshot = useCallback(
    async (forceRefresh = false) => {
      setError(null);
      try {
        const data = await fetchRawDashboardState(portal, forceRefresh);
        setRaw(data);
        if (data.failedSources.length > 0) {
          setError(
            `Một số nguồn dữ liệu thống kê chưa tải được (${data.failedSources.join(", ")}). Vui lòng kiểm tra kết nối máy chủ hoặc bấm Thử lại.`
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải bảng điều khiển tổng hợp từ máy chủ."
        );
      } finally {
        setHydrated(true);
      }
    },
    [portal]
  );

  useEffect(() => {
    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const triggerInitial = () => {
      if (!cancelled) void loadSnapshot(false);
    };
    const triggerRefresh = () => {
      if (cancelled) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!cancelled) void loadSnapshot(true);
      }, 200);
    };
    const handleExplicitInvalidate = (evt: Event) => {
      const targetPortal = (
        evt as CustomEvent<{ portal?: "admin" | "manager" | null }>
      ).detail?.portal;
      if (targetPortal && targetPortal !== portal) return;
      triggerRefresh();
    };
    queueMicrotask(triggerInitial);
    window.addEventListener("animora_user_sync", triggerRefresh);
    window.addEventListener("animora_manager_ops_sync", triggerRefresh);
    window.addEventListener(SERVICE_PRICING_SYNC_EVENT, triggerRefresh);
    window.addEventListener(VOUCHERS_SYNC_EVENT, triggerRefresh);
    window.addEventListener(API_MUTATION_SYNC_EVENT, triggerRefresh);
    window.addEventListener(
      DASHBOARD_SNAPSHOT_INVALIDATE_EVENT,
      handleExplicitInvalidate
    );
    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener("animora_user_sync", triggerRefresh);
      window.removeEventListener("animora_manager_ops_sync", triggerRefresh);
      window.removeEventListener(SERVICE_PRICING_SYNC_EVENT, triggerRefresh);
      window.removeEventListener(VOUCHERS_SYNC_EVENT, triggerRefresh);
      window.removeEventListener(API_MUTATION_SYNC_EVENT, triggerRefresh);
      window.removeEventListener(
        DASHBOARD_SNAPSHOT_INVALIDATE_EVENT,
        handleExplicitInvalidate
      );
    };
  }, [loadSnapshot, portal]);

  const computed = useMemo(() => {
    if (!hydrated) {
      return {
        snapshot: null,
        entities: {
          bookings: [],
          orders: [],
          purchaseOrders: [],
          vouchers: [],
          customers: [],
          pets: [],
          staff: [],
        } as LiveDashboardEntities,
      };
    }

    const liveBookings: ExtendedBooking[] = raw.bookings.map((b) => {
      const payRaw = String(b.payment_status || "").toUpperCase();
      const paymentState: ExtendedBooking["paymentState"] =
        payRaw === "PAID"
          ? "paid"
          : payRaw === "REFUNDED"
            ? "refunded"
            : payRaw === "PARTIAL_FEE"
              ? "partial_fee"
              : "unpaid";
      return {
        id: String(b.appointment_id),
        code: b.appointment_code || `DL-${b.appointment_id}`,
        fullName: b.customer_name || "Khách hàng",
        phone: b.customer_phone || "",
        email: b.customer_email || "",
        petName: b.pet_name || "Thú cưng",
        petType: b.species_name || "Chó",
        service: b.service_name || "Dịch vụ Animora",
        date: String(b.scheduled_date || "").slice(0, 10),
        timeSlot: `${String(b.start_time || "").slice(0, 5)} - ${String(b.end_time || "").slice(0, 5)}`,
        status: mapSqlBookingStatus(b.appointment_status),
        bookingChannel: b.booking_channel === "COUNTER" ? "counter" : "online",
        paymentTiming:
          String(b.payment_timing || "").toUpperCase() === "POSTPAID"
            ? "postpaid"
            : "prepaid",
        paymentStatus: paymentState,
        paymentState,
        estimatedPrice: Number(b.final_total_amount ?? 0),
        price: Number(b.final_total_amount ?? 0),
        cancellationFee: Number(b.cancellation_fee ?? 0) || undefined,
        refundAmount: Number(b.refunded_amount ?? 0) || undefined,
        doctorId: b.staff_user_id ? String(b.staff_user_id) : undefined,
        doctorName: b.staff_name || undefined,
        staffName: b.staff_name || undefined,
        createdAt: b.created_at || new Date().toISOString(),
      };
    });

    const liveOrders = raw.orders.map((o, idx) => {
      const oid = o.shop_order_id ?? o.order_id ?? o.id ?? idx + 1;
      const stRaw = String(o.order_status ?? "").toUpperCase();
      const status =
        stRaw === "PACKING"
          ? "packing"
          : stRaw === "SHIPPING"
            ? "shipping"
            : stRaw === "DELIVERED"
              ? "delivered"
              : stRaw === "RECEIVED"
                ? "received"
                : stRaw === "RETURNED"
                  ? "returned"
                  : stRaw === "CANCELLED"
                    ? "cancelled"
                    : "pending";
      const payStatusRaw = String(o.payment_status ?? "").toUpperCase();
      const rawItems = Array.isArray(o.items)
        ? (o.items as Array<Record<string, unknown>>)
        : [];
      return {
        id: String(oid),
        orderCode: String(o.order_code ?? o.orderCode ?? `ORD-${oid}`),
        createdAt: String(o.created_at ?? new Date().toISOString()),
        status,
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
    }) as unknown as CustomerOrder[];

    const liveReturns = raw.returns.map((r) => {
      const returnId = r.return_request_id ?? r.return_id ?? "";
      const orderId = r.shop_order_id ?? r.order_id ?? "";
      return {
        id: String(returnId),
        orderId: String(orderId),
        orderCode: String(r.order_code ?? r.return_code ?? `ORD-${orderId}`),
        customerName: String(r.customer_name ?? "Khách hàng"),
        reason: String(r.reason_detail ?? r.reason ?? ""),
        status:
          String(r.return_status ?? "").toUpperCase() === "APPROVED"
            ? "approved"
            : String(r.return_status ?? "").toUpperCase() === "REJECTED"
              ? "rejected"
              : "pending",
        createdAt: String(r.created_at ?? new Date().toISOString()),
      };
    }) as unknown as ReturnRefundRequest[];

    const mapSqlPayMethod = (
      rawMethod?: string | null
    ): "cash" | "bank_transfer" | "vnpay" | "payos" => {
      switch (String(rawMethod || "").trim().toUpperCase()) {
        case "BANK_TRANSFER":
          return "bank_transfer";
        case "PAYOS":
          return "payos";
        case "VNPAY":
          return "vnpay";
        default:
          return "cash";
      }
    };

    const liveInvoices: ServiceInvoiceRecord[] = raw.invoices.map((row) => {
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
        paymentMethod: mapSqlPayMethod(row.payment_method),
        issuedAt: row.issued_at || new Date().toISOString(),
        issuedBy: row.issued_by_name || "Lễ tân",
        note: row.notes || undefined,
      };
    });

    const liveManualLedgers: ManualRefundCompensationEntry[] = raw.manualLedgers.map((row) => {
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
        method: mapSqlPayMethod(row.payment_method),
        reason:
          row.reason ||
          (isRefund ? "Hoàn tiền dịch vụ tại quầy" : "Thu bù chênh lệch cân nặng"),
        processedBy: row.operator_name || "Lễ tân",
        createdAt: row.paid_at || row.created_at || new Date().toISOString(),
      };
    });

    const livePurchaseOrders: PurchaseOrder[] = raw.pos.map((p) => {
      const upperStatus = String(p.po_status || "").toUpperCase();
      const hasCounted =
        upperStatus === "STOCKED" ||
        upperStatus === "PARTIALLY_STOCKED" ||
        upperStatus === "CLOSED_SHORT";
      return {
        id: String(p.po_id),
        code: p.po_code,
        supplierName: p.supplier_name || "Nhà cung cấp",
        createdAt: (p.created_at || "").slice(0, 10),
        expectedDate: (p.expected_delivery_date || p.created_at || "").slice(0, 10),
        receivedAt: (p.stocked_at || p.received_at)?.slice(0, 10),
        status: mapSqlPoStatus(p.po_status, p.ql_accepted_adjustment_at),
        lines: (p.items || []).map((i) => ({
          productId: String(i.product_id),
          productName: i.product_name,
          quantity: Number(i.ordered_quantity ?? 0),
          unitCost: Number(i.unit_cost ?? 0),
          receivedQuantity: hasCounted
            ? Number(i.received_good_quantity ?? 0)
            : undefined,
          receivedDefectiveQuantity: hasCounted
            ? Number(i.received_defective_quantity ?? 0)
            : undefined,
        })),
      };
    });

    const liveStockMovements: StockMovementRecord[] = raw.movements.map((row) => {
      const typeMap: Record<string, StockMovementType> = {
        IMPORT: "import",
        SALE: "sale",
        USAGE: "usage",
        SALE_RETURN: "sale_return",
        DEFECTIVE_RETURN: "defective_return",
        ADJUSTMENT: "adjustment",
      };
      const refUpper = String(row.reference_type || "").trim().toUpperCase();
      const referenceType: StockMovementRecord["referenceType"] =
        refUpper.includes("PURCHASE_ORDER") || refUpper === "PO"
          ? "po"
          : refUpper.includes("SHOP_ORDER") || refUpper === "ORDER"
            ? "shop_order"
            : refUpper.includes("RETURN")
              ? "return_request"
              : refUpper.includes("PRESCRIPTION") || refUpper.includes("RX")
                ? "booking_rx"
                : refUpper.includes("APPOINTMENT") || refUpper.includes("CLINICAL")
                  ? "clinical_usage"
                  : "manual_adjust";
      const mtUpper = String(row.movement_type || "").toUpperCase();
      const actorRole: StockMovementRecord["actorRole"] =
        mtUpper === "USAGE" || refUpper.includes("APPOINTMENT") || refUpper.includes("CLINICAL")
          ? "vet"
          : refUpper.includes("PRESCRIPTION") || refUpper.includes("COUNTER")
            ? "receptionist"
            : "manager";
      return {
        id: String(row.movement_id),
        createdAt: row.created_at || new Date().toISOString(),
        type: typeMap[mtUpper] || "adjustment",
        productId: String(row.product_id),
        productName: row.product_name || row.sku,
        quantityDelta: Number(row.quantity_delta ?? 0),
        rawQuantity: Math.abs(
          Number(row.quantity_delta ?? 0) || Number(row.defective_quantity_delta ?? 0)
        ),
        beforeStock: Number(row.stock_before ?? 0),
        afterStock: Number(row.stock_after ?? 0),
        referenceCode: `${row.reference_type}${row.reference_id ? `#${row.reference_id}` : ""}`,
        referenceType,
        actorName: row.created_by_name || "Quản lý",
        actorRole,
        reason: row.reason || row.reference_type,
      };
    });

    const expertShiftRequests: Array<{ expertId: string; request: ShiftRequest }> =
      raw.leaves
        .filter((l) => l.staff_role !== "LT")
        .map((l) => ({
          expertId: String(l.staff_user_id),
          request: {
            id: String(l.leave_request_id),
            expertId: String(l.staff_user_id),
            kind: "leave",
            date: String(l.leave_date || "").slice(0, 10),
            reason: l.reason_detail || l.leave_reason_group,
            leaveType:
              String(l.leave_category || "").toUpperCase() === "EMERGENCY"
                ? "emergency"
                : "rotational",
            status:
              String(l.leave_status || "").toUpperCase() === "APPROVED"
                ? "approved"
                : String(l.leave_status || "").toUpperCase() === "REJECTED"
                  ? "rejected"
                  : "pending",
            createdAt: l.created_at || new Date().toISOString(),
          },
        }));

    const receptionistLeaveRequests: ReceptionistLeaveRequest[] = raw.leaves
      .filter((l) => l.staff_role === "LT")
      .map((l) => ({
        id: String(l.leave_request_id),
        staffId: String(l.staff_user_id),
        staffName: l.staff_name,
        staffEmail: l.staff_email || "",
        date: String(l.leave_date || "").slice(0, 10),
        reason: l.reason_detail || l.leave_reason_group,
        leaveType:
          String(l.leave_category || "").toUpperCase() === "EMERGENCY"
            ? "emergency"
            : "rotational",
        status:
          String(l.leave_status || "").toUpperCase() === "APPROVED"
            ? "approved"
            : String(l.leave_status || "").toUpperCase() === "REJECTED"
              ? "rejected"
              : "pending",
        createdAt: l.created_at || new Date().toISOString(),
      }));

    const medicineBoxRequests: MedicineBoxRequest[] = raw.proposals.map((p) => {
      const proposalType = String(p.proposal_type ?? "").toUpperCase();
      return {
        id: String(p.proposal_id ?? ""),
        expertId: String(p.proposed_by_doctor_id ?? p.doctor_user_id ?? ""),
        expertName: String(p.doctor_name ?? "Bác sĩ"),
        type: proposalType === "DISCONTINUE" ? "discontinue" : "add",
        medicineName: String(p.product_name ?? p.proposed_product_name ?? "Thuốc"),
        quantity: Number(p.proposed_quantity ?? 10),
        isNewMedicineProposal: proposalType === "NEW_DRUG",
        unit: String(p.unit_name ?? "Hộp"),
        reason: String(p.reason ?? ""),
        status:
          String(p.proposal_status ?? "").toUpperCase() === "APPROVED"
            ? "approved"
            : String(p.proposal_status ?? "").toUpperCase() === "REJECTED"
              ? "rejected"
              : "pending",
        createdAt: String(p.created_at ?? new Date().toISOString()),
      };
    });

    const liveVouchers: ShopVoucher[] = raw.vouchers.map((v) => {
      const scopeRaw = String(v.scope || "ALL").toUpperCase();
      const scope: VoucherScope =
        scopeRaw === "SHOP" ? "shop" : scopeRaw === "SERVICE" ? "service" : "all";
      return {
        id: String(v.id ?? v.voucher_id ?? ""),
        code: v.code,
        discountType: String(v.discountType || "").toLowerCase().includes("percent")
          ? "percent"
          : "fixed",
        discountValue: Number(v.discountValue ?? 0),
        minOrderValue: Number(v.minOrderValue ?? 0),
        maxDiscount: v.maxDiscount ? Number(v.maxDiscount) : undefined,
        applicableTo: v.name || v.code,
        applicableScope: scope,
        startDate: String(v.startAt || "").slice(0, 10),
        endDate: String(v.endAt || "").slice(0, 10),
        usedCount: Number(v.usedCount ?? 0),
        maxUsage: Number(v.usageLimit ?? 100),
        status: v.isActive ? "active" : "paused",
      };
    });

    const accounts: DashboardAccountRecord[] = raw.accounts.map((u) => ({
      id: String(u.user_id),
      fullName: u.full_name,
      email: u.email || "",
      role: mapAdminRole(u.role_code),
      status:
        String(u.account_status || "").toUpperCase() === "LOCKED"
          ? "locked"
          : "active",
      createdAt: u.created_at || new Date().toISOString(),
    }));

    const lockedPostpaidCustomerCount = raw.customers.filter((c) =>
      Boolean(c.is_postpaid_locked)
    ).length;

    const ssotReorderItems: TopProductSalesRow[] | undefined =
      raw.ssotReorderRows.length > 0
        ? raw.ssotReorderRows
            .filter((r) => r.needs_reorder && !r.is_hidden)
            .map((r) => {
              const matchedProd = raw.products.find((p) => p.id === String(r.product_id));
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
            })
        : undefined;

    // Phân loại bản ghi dbo.system_audit_logs live vào đúng từng phân hệ với bộ chuẩn hóa tiếng Việt SSOT
    const resolvers: AuditEntityResolvers = {
      userById: new Map(
        raw.accounts.map((u) => [
          String(u.user_id),
          {
            fullName: u.full_name || u.user_code,
            email: u.email || undefined,
            phone: u.phone_number || undefined,
          },
        ])
      ),
      customerById: new Map(
        raw.customers.map((c) => [
          String(c.customer_id ?? c.id ?? ""),
          {
            fullName: String(c.full_name ?? c.fullName ?? "Khách hàng"),
            phone: String(c.phone_number ?? c.phone ?? ""),
            email: String(c.email ?? ""),
          },
        ])
      ),
      customerByUserId: new Map(
        raw.customers
          .filter((c) => c.user_id !== null && c.user_id !== undefined)
          .map((c) => [
            String(c.user_id),
            {
              fullName: String(c.full_name ?? c.fullName ?? "Khách hàng"),
              phone: String(c.phone_number ?? c.phone ?? ""),
              email: String(c.email ?? ""),
            },
          ])
      ),
      petById: new Map(
        raw.pets.map((p) => [
          String(p.pet_id),
          {
            petName: p.pet_name,
            ownerName: p.customer_name || undefined,
            ownerPhone: p.customer_phone || undefined,
          },
        ])
      ),
      bookingCodeById: new Map(
        raw.bookings.map((b) => [
          String(b.appointment_id),
          b.appointment_code || `DL-${b.appointment_id}`,
        ])
      ),
      productNameById: new Map(raw.products.map((p) => [String(p.id), p.name])),
      voucherCodeById: new Map(
        raw.vouchers.map((v) => [String(v.id ?? v.voucher_id ?? ""), v.code])
      ),
    };

    const bookingAuditLogs: UnifiedBookingAuditEntry[] = [];
    const staffAuditLogs: StaffAuditLogEntry[] = [];
    const customerAuditLogs: CustomerAuditLogEntry[] = [];
    const petAuditLogs: PetDirectoryAuditEntry[] = [];
    const warehouseAuditLogs: WarehouseShopAuditEntry[] = [];
    const voucherAuditLogs: VoucherAuditLogEntry[] = [];
    const userAccountAuditLogs: UserAccountAuditLogEntry[] = [];
    const systemSettingsAuditLogs: SystemSettingsAuditEntry[] = [];

    for (const log of raw.auditLogs) {
      const grp = String(log.audit_group || "").toUpperCase();
      const ent = String(log.entity_name || "").toLowerCase();
      const act = String(log.action_type || "").toUpperCase();
      const eid = String(log.entity_id || "").trim();
      const actorName = formatAuditActorName(log.actor_name, log.actor_role);
      const createdAt = log.created_at || new Date().toISOString();
      const reason = log.reason || "";
      const oldObj = safeParseAuditJson(log.old_values);
      const newObj = safeParseAuditJson(log.new_values);
      const actionLabel = formatAuditActionLabel(log.action_type, oldObj, newObj);
      const entityLabel = formatAuditEntityLabel(
        log.entity_name,
        log.entity_id,
        oldObj,
        newObj,
        resolvers
      );
      const { before: beforeState, after: afterState } = formatAuditDiffPair(
        oldObj ?? log.old_values,
        newObj ?? log.new_values,
        { entityName: log.entity_name, entityId: log.entity_id, actionType: log.action_type }
      );

      if (ent.includes("voucher") || act.startsWith("VOUCHER")) {
        const voucherAction: VoucherAuditAction =
          act.includes("PA2") || act.includes("COMP")
            ? "ISSUE_PA2"
            : act.includes("CREATE")
              ? "CREATE"
              : act.includes("DELETE")
                ? "DELETE"
                : act.includes("PAUSE") || act.includes("DEACTIVATE")
                  ? "PAUSE"
                  : act.includes("ACTIVATE")
                    ? "ACTIVATE"
                    : act.includes("REVERT")
                      ? "REVERT"
                      : "UPDATE";
        const vCode =
          resolvers.voucherCodeById?.get(eid) ||
          String(
            newObj?.code ??
              newObj?.voucher_code ??
              oldObj?.code ??
              oldObj?.voucher_code ??
              entityLabel
          );
        voucherAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          actorLabel: actorName,
          action: voucherAction,
          voucherCode: vCode,
          detail:
            reason ||
            (beforeState !== "—" ? `${beforeState} → ${afterState}` : afterState),
          oldValues: oldObj,
          newValues: newObj,
          timestamp: createdAt,
        });
      } else if (grp === "BOOKING_POS" || ent.includes("service")) {
        bookingAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          source: ent.includes("service") ? "service_pricing" : "counter_pos",
          actionLabel,
          actorName,
          targetCode: entityLabel,
          beforeState,
          afterState,
          reason,
          createdAt,
        } as unknown as UnifiedBookingAuditEntry);
      } else if (grp === "CLINICAL_CARE" || ent.includes("pet")) {
        const petInfo = resolvers.petById?.get(eid);
        petAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          petId: eid,
          petName: petInfo?.petName || entityLabel,
          actionLabel,
          actorName,
          beforeState,
          afterState,
          reason,
          createdAt,
        } as unknown as PetDirectoryAuditEntry);
      } else if (grp === "PROFILE" || ent.includes("customer")) {
        const cusInfo =
          resolvers.customerById?.get(eid) || resolvers.customerByUserId?.get(eid);
        customerAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          customerPhone: cusInfo?.phone || "",
          customerName: cusInfo?.fullName || entityLabel,
          actionLabel,
          actorName,
          beforeState,
          afterState,
          reason,
          createdAt,
        } as unknown as CustomerAuditLogEntry);
      } else if (ent.includes("system_settings")) {
        const eidLower = eid.toLowerCase();
        const setGrp: SystemSettingsAuditEntry["group"] = eidLower.startsWith("payment.")
          ? "payment_payos"
          : eidLower.startsWith("clinic.name") ||
              eidLower.startsWith("clinic.hotline") ||
              eidLower.startsWith("clinic.contact") ||
              eidLower.startsWith("clinic.support") ||
              eidLower.startsWith("clinic.address")
            ? "clinic_contact"
            : "operational_policy";
        systemSettingsAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          group: setGrp,
          actionLabel,
          actorName,
          targetKey: entityLabel,
          beforeState,
          afterState,
          reason: reason || "Cập nhật tham số hệ thống",
          createdAt,
        });
      } else if (ent.includes("users")) {
        const category: UserAuditCategory = act.includes("CREATE")
          ? "create_account"
          : act.includes("ROLE")
            ? "role_change"
            : act.includes("PASSWORD")
              ? "reset_password"
              : act.includes("STATUS") || act.includes("LOCK")
                ? "account_lock"
                : "profile_sync";
        const matchedUser =
          resolvers.userById?.get(eid) || resolvers.customerByUserId?.get(eid);
        const extractedEmail = String(
          matchedUser?.email ?? newObj?.email ?? oldObj?.email ?? ""
        ).trim();
        userAccountAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          category,
          actionLabel,
          actorId: String(log.actor_user_id ?? "system"),
          actorName,
          targetUserId: eid,
          targetUserName: matchedUser?.fullName || entityLabel,
          targetEmail: extractedEmail,
          beforeState,
          afterState,
          reason: reason || undefined,
          createdAt,
        });
      } else if (grp === "WAREHOUSE_SHOP_PO") {
        const shopTab = ent.includes("return")
          ? "returns"
          : ent.includes("purchase_order") || act.startsWith("PO_")
            ? "suppliers"
            : ent.includes("proposal")
              ? "medicine-box"
              : ent.includes("stock_movement")
                ? "ledger"
                : ent.includes("order")
                  ? "orders"
                  : "products";
        warehouseAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          actionLabel,
          actorName,
          targetRef: entityLabel,
          beforeState,
          afterState,
          reason: reason || undefined,
          createdAt,
          hrefManager: `/manager/shop?tab=${shopTab}`,
          hrefAdmin: `/admin/shop?tab=${shopTab}`,
        });
      } else {
        staffAuditLogs.push({
          id: `sql-${log.audit_log_id}`,
          actionLabel,
          actorName,
          targetStaffName: entityLabel,
          targetRef: entityLabel,
          beforeState,
          afterState,
          reason,
          createdAt,
        } as unknown as StaffAuditLogEntry);
      }
    }

    const staffList: DashboardStaffMember[] = raw.staffRows
      .filter((s) => s.is_active === undefined || Boolean(s.is_active))
      .map((s) => {
        const roleCode: "vet" | "care_staff" | "receptionist" =
          s.staff_role === "BS"
            ? "vet"
            : s.staff_role === "LT"
              ? "receptionist"
              : "care_staff";
        const roleLabel: "Bác sĩ thú y" | "NV Chăm sóc" | "Lễ tân" =
          roleCode === "vet"
            ? "Bác sĩ thú y"
            : roleCode === "receptionist"
              ? "Lễ tân"
              : "NV Chăm sóc";
        return {
          staffId: String(s.user_id),
          staffName: s.full_name,
          roleCode,
          roleLabel,
          avatar:
            s.avatar_url?.trim() ||
            resolveStaffAvatarFallback({
              role: roleCode,
              staffCode: s.staff_code,
              staffId: s.staff_id,
              userId: s.user_id,
              fullName: s.full_name,
            }),
          aliases: [String(s.user_id), s.staff_code, s.full_name.toLowerCase()].filter(Boolean),
        };
      });

    const salaryAuditLogs: SalaryAuditLogEntry[] = raw.salaryLogs.map((row) => ({
      id: String(row.salary_log_id),
      targetUserId: String(row.target_user_id),
      targetName: row.target_name || `Nhân sự #${row.target_user_id}`,
      oldSalary: Number(row.old_salary ?? 0),
      newSalary: Number(row.new_salary ?? 0),
      reason: row.reason || "Điều chỉnh mức lương",
      changedBy: row.changed_by_name || "Quản lý",
      changedAt: row.created_at || new Date().toISOString(),
    }));

    const snapshot = buildDashboardSnapshot({
      period,
      now: new Date(),
      bookings: liveBookings,
      shopOrders: liveOrders,
      returnRequests: liveReturns,
      invoices: liveInvoices,
      manualLedgers: liveManualLedgers,
      purchaseOrders: livePurchaseOrders,
      products: raw.products,
      supplierByProductId: raw.supplierByProductId,
      ssotReorderItems,
      stockMovements: liveStockMovements,
      expertShiftRequests,
      receptionistLeaveRequests,
      medicineBoxRequests,
      accounts,
      staffList,
      lockedPostpaidCustomerCount,
      overdueVaccinePetCount: 0,
      bookingAuditLogs,
      staffAuditLogs,
      salaryAuditLogs,
      customerAuditLogs,
      petAuditLogs,
      warehouseAuditLogs,
      voucherAuditLogs,
      userAccountAuditLogs,
      systemSettingsAuditLogs,
    });

    const entities: LiveDashboardEntities = {
      bookings: liveBookings,
      orders: liveOrders,
      purchaseOrders: livePurchaseOrders,
      vouchers: liveVouchers,
      customers: raw.customers.map((c) => ({
        id: String(c.customer_id ?? c.id ?? ""),
        fullName: String(c.full_name ?? c.fullName ?? "Khách hàng"),
        phone: String(c.phone_number ?? c.phone ?? ""),
        displayPhone: String(c.phone_number ?? c.phone ?? ""),
        accountType: c.is_walk_in ? "walk_in" : "web",
      })),
      pets: raw.pets.map((p) => ({
        id: String(p.pet_id),
        name: p.pet_name,
        species: p.species_name,
        breed: p.breed_name || p.custom_breed_name || undefined,
        ownerName: p.customer_name,
        ownerPhone: p.customer_phone,
      })),
      staff: staffList.map((s) => ({
        id: s.staffId,
        fullName: s.staffName,
        roleLabel: s.roleLabel,
      })),
    };

    return { snapshot, entities };
  }, [hydrated, period, raw]);

  return {
    snapshot: computed.snapshot,
    entities: computed.entities,
    hydrated,
    error,
    reload: () => loadSnapshot(true),
  };
}
