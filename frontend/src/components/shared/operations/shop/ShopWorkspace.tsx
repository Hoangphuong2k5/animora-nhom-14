"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Eye, Loader2, RefreshCw, ShieldCheck, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import type { ReturnStockDisposition } from "@/types/order.type";
import {
  type PurchaseOrder,
  type PurchaseOrderLogEntry,
  type PurchaseOrderLogEventType,
  type PurchaseOrderStatus,
} from "@/data/managerOpsData";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  type ExtendedProduct,
  type ReturnRequestItem,
  type ShopOrder,
  type ShopTabId,
  type SupplierItem,
} from "@/components/manager/shop/shopTypesAndData";
import { ShopKpiStrip, type ShopKpiStats } from "@/components/manager/shop/ShopKpiStrip";
import {
  ProductsTab,
  type ProductStatusFilter,
} from "@/components/manager/shop/tabs/ProductsTab";
import { OrdersTab } from "@/components/manager/shop/tabs/OrdersTab";
import { SuppliersTab } from "@/components/manager/shop/tabs/SuppliersTab";
import { ReturnsTab } from "@/components/manager/shop/tabs/ReturnsTab";
import { MedicineBoxRequestsTab } from "@/components/manager/shop/tabs/MedicineBoxRequestsTab";
import { StockLedgerTab } from "@/components/manager/shop/tabs/StockLedgerTab";
import type { MedicineBoxItem, MedicineBoxRequest } from "@/types/expert.type";
import type { DoctorShelfOverviewRow } from "@/sync/medicineBoxSync";
import type {
  SupplierCatalogMeta,
  SupplierProfile,
} from "@/data/supplierPortalData";
import type {
  StockMovementRecord,
  StockMovementType,
} from "@/sync/stockLedger";
import {
  type GroupedSupplierReorderBatch,
  type PoLineReceiveInput,
  type ProductReorderSuggestion,
  computeProductReorderSuggestion,
  mapBackendReorderItemToSuggestion,
} from "@/policies/shopInventoryPolicy";
import { mapBackendProductToFrontend } from "@/services/animora/productApi";
import {
  acceptManagerPoAdjustmentApi,
  adjustManagerStockApi,
  adoptSupplierProductApi,
  cancelManagerPoApi,
  createBatchPurchaseOrdersApi,
  createManagerPurchaseOrderApi,
  deleteManagerDraftPoApi,
  fetchManagerInventoryReorderApi,
  fetchManagerOrdersApi,
  fetchManagerProductsApi,
  fetchManagerProposalsApi,
  fetchManagerPurchaseOrderDetailApi,
  fetchManagerPurchaseOrdersApi,
  fetchManagerReturnsApi,
  fetchManagerStockMovementsApi,
  fetchManagerSupplierOfferingsApi,
  fetchManagerSuppliersApi,
  fetchManagerWarehouseUsageByDoctorApi,
  packManagerOrderApi,
  receiveManagerPurchaseOrderApi,
  reviewManagerReturnApi,
  sendManagerPurchaseOrderApi,
  stockManagerPurchaseOrderApi,
  updateManagerOrderStatusApi,
  updateManagerProductApi,
  type AdoptSupplierProductPayload,
  type ManagerPurchaseOrderDetailRow,
  type ManagerReorderItemRow,
  type ManagerReorderSummary,
  type ManagerStockMovementRow,
  type ManagerSupplierOfferingRow,
  type ManagerSupplierRow,
} from "@/services/animora/managerApi";

export type { ExtendedProduct, ShopOrder, ReturnRequestItem, SupplierItem };

export interface ShopWorkspaceProps {
  mode?: "manager" | "readonly";
}

function normalizeShopTab(raw: string | null): ShopTabId {
  if (raw === "inventory") return "products";
  if (
    raw === "products" ||
    raw === "orders" ||
    raw === "returns" ||
    raw === "suppliers" ||
    raw === "medicine-box" ||
    raw === "ledger"
  ) {
    return raw;
  }
  return "orders";
}

function normalizeLedgerType(raw: string | null): "all" | StockMovementType {
  if (
    raw === "import" ||
    raw === "sale" ||
    raw === "usage" ||
    raw === "sale_return" ||
    raw === "defective_return" ||
    raw === "adjustment"
  ) {
    return raw;
  }
  return "all";
}

function mapSqlPoStatus(
  sqlStatus: string,
  qlAcceptedAdjustmentAt?: string | null
): PurchaseOrderStatus {
  switch (String(sqlStatus || "").toUpperCase()) {
    case "DRAFT":
      return "draft";
    case "SENT":
      return "sent";
    case "SUPPLIER_CONFIRMED":
      return "supplier_confirmed";
    case "SUPPLIER_ADJUSTED":
      return qlAcceptedAdjustmentAt ? "supplier_confirmed" : "supplier_adjusted";
    case "SUPPLIER_REJECTED":
    case "CANCELLED":
      return "supplier_rejected";
    case "SHIPPING":
    case "DELIVERING":
      return "delivering";
    case "RECEIVED":
      return "received_at_dock";
    case "PARTIALLY_STOCKED":
      return "received_partial";
    case "STOCKED":
      return "received";
    case "CLOSED_SHORT":
      return "closed_short";
    default:
      return "draft";
  }
}

function mapSqlOrderStatus(sqlStatus: string): ShopOrder["status"] {
  switch (String(sqlStatus || "").toUpperCase()) {
    case "PACKING":
      return "packing";
    case "SHIPPING":
      return "shipping";
    case "DELIVERED":
    case "COMPLETED":
      return "delivered";
    case "RECEIVED":
      return "received";
    case "CANCELLED":
      return "cancelled";
    case "RETURN_REQUESTED":
    case "RETURNED":
      return "returned";
    default:
      return "pending";
  }
}

function mapUiOrderStatusToSql(status: ShopOrder["status"]): string {
  switch (status) {
    case "packing":
      return "PACKING";
    case "shipping":
      return "SHIPPING";
    case "delivered":
      return "DELIVERED";
    case "received":
      return "RECEIVED";
    case "cancelled":
      return "CANCELLED";
    default:
      return "PENDING";
  }
}

function mapSqlHistoryStatusToEventType(
  newStatus: string,
  oldStatus?: string | null
): { type: PurchaseOrderLogEventType; title: string } {
  const next = String(newStatus || "").toUpperCase();
  const prev = String(oldStatus || "").toUpperCase();
  switch (next) {
    case "DRAFT":
      return { type: prev ? "updated_draft" : "created_draft", title: "Tạo đơn nháp nội bộ" };
    case "SENT":
      return { type: "sent", title: "Gửi đơn đặt hàng tới NCC" };
    case "SUPPLIER_CONFIRMED":
      return { type: "supplier_confirmed", title: "NCC xác nhận đơn hàng" };
    case "SUPPLIER_ADJUSTED":
      return prev === "SUPPLIER_ADJUSTED"
        ? { type: "supplier_confirmed", title: "Quản lý chấp nhận điều chỉnh của NCC" }
        : { type: "supplier_confirmed", title: "NCC đề xuất điều chỉnh SL / ngày giao" };
    case "SUPPLIER_REJECTED":
      return { type: "supplier_rejected", title: "NCC từ chối đơn hàng" };
    case "CANCELLED":
      return { type: "manager_cancelled", title: "Quản lý hủy đơn nhập hàng" };
    case "SHIPPING":
    case "DELIVERING":
      return prev === "PARTIALLY_STOCKED"
        ? { type: "backorder_delivering", title: "NCC xuất giao bù phần còn lại" }
        : { type: "delivering", title: "NCC xuất kho giao hàng" };
    case "RECEIVED":
      return { type: "received_at_dock", title: "Kho Animora xác nhận đã nhận hàng" };
    case "PARTIALLY_STOCKED":
      return { type: "counted_short", title: "Kiểm đếm nhập thiếu (Chờ giao bù)" };
    case "CLOSED_SHORT":
      return { type: "closed_short", title: "Đóng đơn chốt theo thực nhận" };
    case "STOCKED":
      return prev === "RECEIVED"
        ? { type: "counted_full", title: "Kiểm đếm & nhập kho đủ 100%" }
        : { type: "counted_full", title: "Hoàn tất nhập kho" };
    default:
      return { type: "sent", title: `Cập nhật trạng thái ${next}` };
  }
}

function mapPoRowToUi(row: ManagerPurchaseOrderDetailRow): PurchaseOrder {
  const upperPoStatus = String(row.po_status || "").toUpperCase();
  const isPostCountStatus =
    upperPoStatus === "STOCKED" ||
    upperPoStatus === "PARTIALLY_STOCKED" ||
    upperPoStatus === "CLOSED_SHORT";

  const lifecycleLogs: PurchaseOrderLogEntry[] | undefined =
    Array.isArray(row.history) && row.history.length > 0
      ? row.history.map((h, idx) => {
          const ev = mapSqlHistoryStatusToEventType(h.new_status, h.old_status);
          const roleUpper = String(h.changed_by_role || "").toUpperCase();
          return {
            id: `sql-po-log-${h.history_id ?? `${row.po_id}-${idx}`}`,
            at: h.changed_at || row.created_at,
            type: ev.type,
            actor: h.changed_by_name || (roleUpper === "SUP" ? row.supplier_name : "Quản lý kho"),
            actorRole: roleUpper === "SUP" ? "supplier" : "manager",
            title: ev.title,
            summary: h.change_note || ev.title,
            note: h.change_note || undefined,
          };
        })
      : undefined;

  return {
    id: String(row.po_id),
    code: row.po_code,
    supplierName: row.supplier_name || "Nhà cung cấp",
    createdAt: (row.created_at || "").slice(0, 10),
    expectedDate: (row.expected_delivery_date || row.created_at || "").slice(0, 10),
    sentAt: row.sent_at?.slice(0, 10),
    receivedAt: (row.stocked_at || row.received_at)?.slice(0, 10),
    status: mapSqlPoStatus(row.po_status, row.ql_accepted_adjustment_at),
    note: row.supplier_note || row.notes || undefined,
    lifecycleLogs,
    lines: (row.items || []).map((i) => {
      const good = Number(i.received_good_quantity ?? 0);
      const def = Number(i.received_defective_quantity ?? 0);
      const hasCounted = good > 0 || def > 0 || isPostCountStatus;
      return {
        productId: String(i.product_id),
        productName: i.product_name,
        quantity: Number(i.ordered_quantity ?? 0),
        unitCost: Number(i.unit_cost ?? 0),
        confirmedQuantity:
          i.supplier_confirmed_quantity !== null &&
          i.supplier_confirmed_quantity !== undefined
            ? Number(i.supplier_confirmed_quantity)
            : undefined,
        receivedQuantity: hasCounted ? good : undefined,
        receivedDefectiveQuantity: def > 0 ? def : undefined,
      };
    }),
  };
}

function mapShopMovementReferenceType(
  raw?: string | null
): StockMovementRecord["referenceType"] {
  const upper = String(raw || "").trim().toUpperCase();
  if (upper.includes("PURCHASE_ORDER") || upper === "PO") return "po";
  if (upper.includes("SHOP_ORDER") || upper === "ORDER") return "shop_order";
  if (upper.includes("RETURN")) return "return_request";
  if (upper.includes("PRESCRIPTION") || upper.includes("RX")) return "booking_rx";
  if (upper.includes("APPOINTMENT") || upper.includes("CLINICAL")) return "clinical_usage";
  return "manual_adjust";
}

function mapShopMovementActorRole(
  movementType?: string | null,
  referenceType?: string | null
): StockMovementRecord["actorRole"] {
  const mt = String(movementType || "").toUpperCase();
  const rt = String(referenceType || "").toUpperCase();
  if (mt === "USAGE" || rt.includes("APPOINTMENT") || rt.includes("CLINICAL")) return "vet";
  if (rt.includes("PRESCRIPTION") || rt.includes("COUNTER")) return "receptionist";
  return "manager";
}

function mapMovementRow(row: ManagerStockMovementRow): StockMovementRecord {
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
    referenceType: mapShopMovementReferenceType(row.reference_type),
    actorName: row.created_by_name || "Quản lý kho",
    actorRole: mapShopMovementActorRole(row.movement_type, row.reference_type),
    reason: row.reason || row.reference_type,
  };
}

function mapSupplierRow(row: ManagerSupplierRow): SupplierProfile {
  return {
    id: String(row.supplier_id),
    name: row.supplier_name,
    contactPerson: row.contact_person || "Phụ trách kinh doanh",
    phone: row.phone_number || "",
    email: row.email || "",
    address: row.address || "",
    taxCode: row.tax_code || "",
    bankAccount: "",
    leadTimeDays: Number(row.avg_lead_time_days ?? 3),
    specialty: row.is_default_pharma ? "Thuốc thú y & Vắc-xin" : "Thức ăn & Phụ kiện",
    importSlipsCount: Number(row.total_pos ?? 0),
    totalImportValue: 0,
  };
}

function ShopWorkspaceContent({ mode = "manager" }: ShopWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const bookingRoutePrefix = isReadOnly ? "/admin/bookings" : "/manager/bookings";
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<ShopTabId>(() =>
    normalizeShopTab(searchParams.get("tab"))
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [products, setProducts] = useState<ExtendedProduct[]>([]);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>([]);
  const [rawSuppliers, setRawSuppliers] = useState<ManagerSupplierRow[]>([]);
  const [catalogMeta, setCatalogMeta] = useState<Record<string, SupplierCatalogMeta>>({});
  const [returns, setReturns] = useState<ReturnRequestItem[]>([]);
  const [medBoxRequests, setMedBoxRequests] = useState<MedicineBoxRequest[]>([]);
  const [medBoxItems, setMedBoxItems] = useState<MedicineBoxItem[]>([]);
  const [medBoxOverview, setMedBoxOverview] = useState<DoctorShelfOverviewRow[]>([]);
  const [movements, setMovements] = useState<StockMovementRecord[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [supplierOfferings, setSupplierOfferings] = useState<ManagerSupplierOfferingRow[]>([]);
  const [ssotReorderItems, setSsotReorderItems] = useState<ManagerReorderItemRow[]>([]);
  const [ssotReorderSummary, setSsotReorderSummary] = useState<ManagerReorderSummary | null>(null);

  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(14);
  const [reserveDays, setReserveDays] = useState<5 | 7 | 14>(7);
  const [hasUserChangedParams, setHasUserChangedParams] = useState(false);

  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<"all" | StockMovementType>(() =>
    normalizeLedgerType(searchParams.get("type"))
  );
  const [productPresetFilter, setProductPresetFilter] =
    useState<ProductStatusFilter | null>(() => {
      const st = searchParams.get("status") || searchParams.get("filter");
      if (st === "reorder" || st === "low_stock" || st === "rx" || st === "out_of_stock" || st === "hidden") {
        return st;
      }
      return null;
    });
  const [orderPresetFilter, setOrderPresetFilter] = useState<string | null>(null);
  const [supplierPresetFilter, setSupplierPresetFilter] = useState<string | null>(null);
  const [initialOrderCode, setInitialOrderCode] = useState<string | null>(
    () => searchParams.get("code") || null
  );
  const [initialPoCode, setInitialPoCode] = useState<string | null>(
    () => searchParams.get("po") || null
  );

  const [isCreatePOModalOpen, setIsCreatePOModalOpen] = useState(false);
  const [poPreselectedProductId, setPoPreselectedProductId] = useState<string>("");
  const [poPreselectedQty, setPoPreselectedQty] = useState<number>(10);

  const loadAll = useCallback(async () => {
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
        prodList,
        offeringList,
        orderList,
        returnList,
        supList,
        poList,
        propList,
        movList,
        doctorUsageRows,
        reorderRes,
      ] = await Promise.all([
        fetchManagerProductsApi(),
        safeFetch("Danh mục NCC", fetchManagerSupplierOfferingsApi, []),
        safeFetch("Đơn Shop", fetchManagerOrdersApi, []),
        safeFetch("Phiếu đổi trả", fetchManagerReturnsApi, []),
        safeFetch("Nhà cung cấp", fetchManagerSuppliersApi, []),
        safeFetch("Đơn nhập PO", fetchManagerPurchaseOrdersApi, []),
        safeFetch("Đề xuất thuốc BS", fetchManagerProposalsApi, []),
        safeFetch("Sổ cái kho", fetchManagerStockMovementsApi, []),
        safeFetch("Xuất dùng thuốc BS", () => fetchManagerWarehouseUsageByDoctorApi(100), []),
        safeFetch(
          "Gợi ý nhập kho",
          () =>
            fetchManagerInventoryReorderApi({
              ...(hasUserChangedParams ? { periodDays, reserveDays } : {}),
              includeHidden: true,
            }),
          { items: [], summary: null as unknown as ManagerReorderSummary }
        ),
      ]);
      setSupplierOfferings(offeringList);

      const detailedPos = await Promise.all(
        poList.map((po) => {
          const maybeDetail = po as ManagerPurchaseOrderDetailRow;
          if (Array.isArray(maybeDetail.items)) {
            return Promise.resolve(maybeDetail);
          }
          return fetchManagerPurchaseOrderDetailApi(po.po_id).catch(
            () => maybeDetail
          );
        })
      );

      const extendedProducts: ExtendedProduct[] = prodList.map((row) => {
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
          original_price: row.original_price,
          requires_prescription: Boolean(row.requires_prescription),
          target_species_codes: row.target_species_codes,
          stock_quantity: row.stock_quantity,
          is_hidden: Boolean(row.is_hidden),
        });
        const rawSupply = String(row.supply_status || "AVAILABLE").toUpperCase();
        const supplyStatus =
          rawSupply === "DISCONTINUED"
            ? "DISCONTINUED"
            : rawSupply === "LOW_STOCK"
              ? "LOW_STOCK"
              : row.default_supplier_id
                ? "AVAILABLE"
                : "UNASSIGNED";
        return {
          ...base,
          isHidden: Boolean(row.is_hidden),
          costPrice: Number(
            row.supplier_unit_cost ?? row.cost_price ?? Math.round((base.price || 100000) * 0.65)
          ),
          minStockThreshold: Number(row.min_stock_threshold ?? 3),
          leadTimeDays: Number(row.lead_time_days ?? 3),
          safetyStockDays: Number(row.safety_stock_days ?? 7),
          defaultSupplierId: row.default_supplier_id ?? null,
          supplierName: row.supplier_name || undefined,
          supplierAvailableStock: Number(row.supplier_available_stock ?? 0),
          supplyStatus,
          defectiveQuantity: Number(row.defective_quantity ?? 0),
        };
      });
      setProducts(extendedProducts);
      setRawSuppliers(supList);
      const mappedSuppliers = supList.map(mapSupplierRow);
      setSuppliers(mappedSuppliers);

      const meta: Record<string, SupplierCatalogMeta> = {};
      for (const p of extendedProducts) {
        const st =
          p.supplyStatus === "DISCONTINUED"
            ? "discontinued"
            : p.supplyStatus === "LOW_STOCK"
              ? "low_stock"
              : "available";
        meta[p.id] = {
          supplierName: p.supplierName || mappedSuppliers[0]?.name || "Chưa gắn NCC",
          supplierStock: Number(p.supplierAvailableStock ?? 0),
          supplyStatus: st,
        };
      }
      setCatalogMeta(meta);

      // Đồng bộ danh mục thuốc kho chung thật từ SQL cho tab Kho thuốc BS
      const syncedNowIso = new Date().toISOString();
      const clinicalProducts = extendedProducts.filter(
        (p) => p.category === "medicine" || p.requiresPrescription
      );
      setMedBoxItems(
        clinicalProducts.map((p) => ({
          id: p.id,
          shopProductId: p.id,
          name: p.name,
          activeIngredient: p.brand || "Thuốc thú y",
          form: p.spec || "Thuốc thú y",
          itemType: p.name.toLowerCase().includes("vắc-xin") ? "vaccine" : "medicine",
          unit: p.spec || "Đơn vị",
          speciesHint:
            Array.isArray(p.petTypes) && p.petTypes.length > 0
              ? p.petTypes.flatMap<"dog" | "cat" | "rabbit" | "hamster">((t) =>
                  t === "rabbit_rodent"
                    ? ["rabbit", "hamster"]
                    : t === "dog" || t === "cat"
                      ? [t]
                      : []
                )
              : ["dog", "cat"],
          shelfStock: p.stock || 0,
          warehouseStock: p.stock || 0,
          minShelfThreshold: p.minStockThreshold ?? 5,
          isHidden: Boolean(p.isHidden),
          lastUpdatedAt: syncedNowIso,
        }))
      );

      // Tổng hợp đối chiếu Kho thuốc chung & số lượng BS đã xuất dùng từ vw_warehouse_usage_by_doctor
      const overviewMap = new Map<string, DoctorShelfOverviewRow>();
      for (const p of clinicalProducts) {
        overviewMap.set(p.id, {
          shopProductId: p.id,
          medicineName: p.name,
          unit: p.spec || "Đơn vị",
          warehouseStock: Number(p.stock || 0),
          isHidden: Boolean(p.isHidden),
          totalAllocatedOnShelves: 0,
          byDoctor: [],
        });
      }
      for (const u of doctorUsageRows) {
        const pid = String(u.product_id);
        let entry = overviewMap.get(pid);
        if (!entry) {
          const matchedProd = extendedProducts.find((p) => p.id === pid);
          entry = {
            shopProductId: pid,
            medicineName: u.product_name || matchedProd?.name || `SKU ${u.sku || pid}`,
            unit: matchedProd?.spec || "Đơn vị",
            warehouseStock: Number(u.common_stock_quantity ?? matchedProd?.stock ?? 0),
            isHidden: Boolean(matchedProd?.isHidden),
            totalAllocatedOnShelves: 0,
            byDoctor: [],
          };
          overviewMap.set(pid, entry);
        }
        const usedQty = Math.max(0, Number(u.total_quantity_used ?? 0));
        if (usedQty > 0 && u.doctor_user_id) {
          entry.totalAllocatedOnShelves += usedQty;
          entry.byDoctor.push({
            expertId: String(u.doctor_user_id),
            expertName: u.doctor_name || u.doctor_code || `BS #${u.doctor_user_id}`,
            shelfStock: usedQty,
          });
        }
      }
      setMedBoxOverview(
        Array.from(overviewMap.values()).sort(
          (a, b) => b.totalAllocatedOnShelves - a.totalAllocatedOnShelves || a.warehouseStock - b.warehouseStock
        )
      );

      setSsotReorderItems(Array.isArray(reorderRes?.items) ? reorderRes.items : []);
      if (reorderRes?.summary) {
        setSsotReorderSummary(reorderRes.summary);
        if (!hasUserChangedParams) {
          const defP = reorderRes.summary.effective_period_days;
          if (defP === 7 || defP === 14 || defP === 30) {
            setPeriodDays(defP);
          }
          const defR = reorderRes.summary.effective_reserve_days;
          if (defR === 5 || defR === 7 || defR === 14) {
            setReserveDays(defR);
          }
        }
      }

      const mappedOrders: ShopOrder[] = (
        orderList as Array<Record<string, unknown>>
      ).map((o, idx) => {
        const rawStatus = String(o.order_status ?? o.status ?? "PENDING").toUpperCase();
        const rawDelivery = String(o.delivery_method ?? "").toUpperCase();
        const isPickup = rawDelivery === "COUNTER_PICKUP" || rawDelivery === "PICKUP";
        const stockDeducted = [
          "PACKING",
          "SHIPPING",
          "DELIVERED",
          "RECEIVED",
          "RETURN_REQUESTED",
          "RETURNED",
        ].includes(rawStatus);
        const rawPaymentStatus = String(o.payment_status ?? "UNPAID").toUpperCase();
        const paymentStatus: "UNPAID" | "PAID" | "REFUNDED" =
          rawPaymentStatus === "PAID"
            ? "PAID"
            : rawPaymentStatus === "REFUNDED"
            ? "REFUNDED"
            : "UNPAID";
        return {
          id: String(o.shop_order_id ?? o.order_id ?? o.id ?? idx + 1),
          orderCode: String(
            o.order_code ??
              o.orderCode ??
              `ORD-${o.shop_order_id ?? o.order_id ?? idx + 1}`
          ),
          createdAt: String(o.created_at ?? o.createdAt ?? new Date().toISOString()),
          status: mapSqlOrderStatus(rawStatus),
          stockDeducted,
          paymentMethod:
            String(o.payment_method ?? "").toUpperCase() === "COD" ? "COD" : "Banking",
          paymentStatus,
          fulfillmentMethod: isPickup ? "pickup" : "delivery",
          customerName: String(
            o.recipient_name ?? o.receiver_name ?? o.customer_name ?? "Khách hàng"
          ),
          phone: String(
            o.recipient_phone ?? o.receiver_phone ?? o.customer_phone ?? ""
          ),
          email: o.customer_email ? String(o.customer_email) : undefined,
          shippingAddress: String(
            o.shipping_address ??
              (isPickup ? "Nhận trực tiếp tại quầy phòng khám Animora" : "")
          ),
          items: Array.isArray(o.items)
            ? (o.items as Array<Record<string, unknown>>).map((it) => ({
                productId: String(it.product_id ?? it.productId ?? ""),
                shopOrderItemId: it.shop_order_item_id
                  ? Number(it.shop_order_item_id)
                  : undefined,
                productName: String(
                  it.product_name_snapshot ??
                    it.product_name ??
                    it.name ??
                    "Sản phẩm"
                ),
                selectedSpec: it.unit_name ? String(it.unit_name) : undefined,
                image: it.thumbnail_url ? String(it.thumbnail_url) : undefined,
                prescriptionCode: it.prescription_id
                  ? `RX-${it.prescription_id}`
                  : undefined,
                price: Number(it.unit_price ?? it.price ?? 0),
                quantity: Number(it.quantity ?? 1),
              }))
            : [],
          subtotal: Number(o.subtotal_amount ?? 0),
          discountAmount: Number(o.discount_amount ?? 0),
          couponCode: o.voucher_code ? String(o.voucher_code) : undefined,
          totalAmount: Number(o.final_total_amount ?? o.total_amount ?? 0),
          note: o.customer_note ? String(o.customer_note) : undefined,
          packingAt: o.packed_at ? String(o.packed_at) : undefined,
          shippingAt: o.shipped_at ? String(o.shipped_at) : undefined,
          deliveredAt: o.delivered_at ? String(o.delivered_at) : undefined,
          receivedAt: o.received_at ? String(o.received_at) : undefined,
          cancelledAt: o.cancelled_at ? String(o.cancelled_at) : undefined,
          cancelReason: o.cancel_reason ? String(o.cancel_reason) : undefined,
        };
      });
      setOrders(mappedOrders);

      const mappedReturns: ReturnRequestItem[] = (
        returnList as Array<Record<string, unknown>>
      ).map((r) => {
        const st = String(r.return_status ?? r.status ?? "PENDING").toUpperCase();
        const rid = String(r.return_request_id ?? r.return_id ?? r.id ?? "");
        const returnItems = Array.isArray(r.items)
          ? (r.items as Array<Record<string, unknown>>)
          : [];
        const derivedProductName = returnItems
          .map((it) => {
            const name = String(it.product_name_snapshot ?? it.product_name ?? "").trim();
            const qty = Number(it.return_quantity ?? 1);
            return name ? `${name} (x${qty})` : "";
          })
          .filter(Boolean)
          .join(", ");
        return {
          id: rid,
          requestCode: String(r.return_code ?? `RET-${rid}`),
          orderCode: String(
            r.order_code ?? `ORD-${r.shop_order_id ?? r.order_id ?? ""}`
          ),
          customerName: String(r.customer_name ?? "Khách hàng"),
          phone: String(r.customer_phone ?? r.recipient_phone ?? ""),
          productName: String(
            derivedProductName || r.product_name || "Sản phẩm đơn hàng"
          ),
          reason: String(r.reason_detail ?? r.reason ?? ""),
          refundAmount: Number(r.refund_amount ?? 0),
          status:
            st === "APPROVED" || st === "COMPLETED"
              ? "approved"
              : st === "REJECTED"
                ? "rejected"
                : "pending",
          createdAt: String(r.created_at ?? new Date().toISOString()),
          adminNote: r.review_note ? String(r.review_note) : undefined,
        };
      });
      setReturns(mappedReturns);

      setPurchaseOrders(detailedPos.map(mapPoRowToUi));
      setMovements(movList.map(mapMovementRow));

      const mappedProposals: MedicineBoxRequest[] = (
        propList as Array<Record<string, unknown>>
      ).map((p) => {
        const st = String(p.proposal_status ?? "PENDING").toUpperCase();
        const pType = String(p.proposal_type ?? "RESTOCK").toUpperCase();
        const isNew = pType === "NEW_DRUG";
        const linkedPoCode = p.linked_po_code ? String(p.linked_po_code) : "";
        const baseNote = p.review_note ? String(p.review_note) : "";
        const combinedNote = linkedPoCode
          ? baseNote
            ? `${baseNote} · Đã lên đơn ${linkedPoCode}`
            : `Đã lên đơn nhập ${linkedPoCode}`
          : baseNote || undefined;
        return {
          id: String(p.proposal_id ?? ""),
          expertId: String(p.proposed_by_doctor_id ?? p.doctor_user_id ?? ""),
          expertName: String(p.doctor_name ?? "Bác sĩ"),
          type: pType === "DISCONTINUE" ? "discontinue" : "add",
          medicineId: p.product_id ? String(p.product_id) : undefined,
          shopProductId: p.product_id ? String(p.product_id) : undefined,
          medicineName: String(
            p.product_name ?? p.proposed_product_name ?? "Đề xuất thuốc"
          ),
          quantity: Number(p.proposed_quantity ?? 10),
          isNewMedicineProposal: isNew,
          unit: String(p.unit_name ?? "Hộp"),
          reason: String(p.reason ?? ""),
          status:
            st === "APPROVED" ? "approved" : st === "REJECTED" ? "rejected" : "pending",
          createdAt: String(p.created_at ?? new Date().toISOString()),
          adminNote: combinedNote,
        };
      });
      setMedBoxRequests(mappedProposals);
      if (failedSources.length > 0) {
        setError(
          `Một số dữ liệu kho & cửa hàng tải chưa đầy đủ (${failedSources.join(", ")}). Vui lòng tải lại.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải dữ liệu cửa hàng & kho từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, [hasUserChangedParams, periodDays, reserveDays]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadAll();
    });
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    const codeParam = searchParams.get("code");
    const poParam = searchParams.get("po");
    const typeParam = searchParams.get("type");
    const shouldCreatePO = !isReadOnly && searchParams.get("createPO") === "1";
    const prodId = searchParams.get("productId") || "";

    if (!tabParam && !codeParam && !poParam && !typeParam && !shouldCreatePO) {
      return;
    }

    queueMicrotask(() => {
      if (tabParam) setActiveTab(normalizeShopTab(tabParam));
      if (codeParam) {
        setActiveTab("orders");
        setInitialOrderCode(codeParam);
      }
      if (poParam) {
        setActiveTab("suppliers");
        setInitialPoCode(poParam);
      }
      if (typeParam) {
        setLedgerTypeFilter(normalizeLedgerType(typeParam));
        if (!tabParam) setActiveTab("ledger");
      }
      if (shouldCreatePO) {
        if (prodId) setPoPreselectedProductId(prodId);
        setActiveTab("suppliers");
        setIsCreatePOModalOpen(true);
      }
    });
  }, [searchParams, isReadOnly]);

  const suggestionsByProductId = useMemo(() => {
    if (ssotReorderItems.length > 0) {
      const out: Record<string, ProductReorderSuggestion> = {};
      for (const row of ssotReorderItems) {
        out[String(row.product_id)] = mapBackendReorderItemToSuggestion(row);
      }
      return out;
    }
    const leadMap: Record<string, number> = {};
    suppliers.forEach((s) => {
      leadMap[s.name] = s.leadTimeDays || 3;
    });
    const out: Record<string, ProductReorderSuggestion> = {};
    for (const p of products) {
      const supName = p.supplierName || catalogMeta[p.id]?.supplierName || suppliers[0]?.name || "NCC";
      out[p.id] = computeProductReorderSuggestion({
        product: p,
        movements,
        purchaseOrders,
        supplierName: supName,
        leadTimeDays: p.leadTimeDays ?? leadMap[supName] ?? 3,
        periodDays,
        reserveDays,
      });
    }
    return out;
  }, [ssotReorderItems, products, suppliers, catalogMeta, movements, purchaseOrders, periodDays, reserveDays]);

  const resolveSupplierIdByName = (name: string): number => {
    const matched = rawSuppliers.find(
      (s) => s.supplier_name.toLowerCase() === name.toLowerCase()
    );
    return matched?.supplier_id ?? rawSuppliers[0]?.supplier_id ?? 1;
  };

  const handleTabChange = (nextTab: ShopTabId) => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      window.history.replaceState({}, "", `${url.pathname}${url.search}`);
    }
  };

  const handleAdoptSupplierProduct = async (
    payload: AdoptSupplierProductPayload,
    openPoAfter = false
  ): Promise<boolean> => {
    if (isReadOnly) return false;
    try {
      const adopted = await adoptSupplierProductApi(payload);
      toast.success(
        `Đã thêm "${adopted.product_name}" từ danh mục NCC vào kho Animora (tồn ban đầu 0 — sẵn sàng đặt PO)!`
      );
      await loadAll();
      if (openPoAfter && adopted?.product_id) {
        setPoPreselectedProductId(String(adopted.product_id));
        setPoPreselectedQty(Math.max(10, Number(payload.minStockThreshold ?? 5) * 2));
        handleTabChange("suppliers");
        setIsCreatePOModalOpen(true);
      }
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể thêm sản phẩm từ danh mục NCC vào kho."
      );
      return false;
    }
  };

  const handleUpdateProduct = (
    updatedProduct: ExtendedProduct,
    stockAdjustmentReason?: string,
    supplierName?: string
  ) => {
    if (isReadOnly) return;
    const prev = products.find((p) => p.id === updatedProduct.id);
    const oldStock = prev?.stock ?? 0;
    const newStock = Math.max(0, updatedProduct.stock ?? 0);
    const delta = newStock - oldStock;
    const resolvedSupId = supplierName
      ? resolveSupplierIdByName(supplierName)
      : updatedProduct.defaultSupplierId ?? prev?.defaultSupplierId ?? undefined;

    void (async () => {
      try {
        await updateManagerProductApi(updatedProduct.id, {
          productName: updatedProduct.name,
          unitPrice: updatedProduct.price,
          originalPrice:
            updatedProduct.oldPrice !== undefined &&
            updatedProduct.oldPrice > updatedProduct.price
              ? updatedProduct.oldPrice
              : null,
          costPrice: updatedProduct.costPrice,
          unitName: updatedProduct.spec,
          defaultSupplierId: resolvedSupId,
          safetyStockDays: updatedProduct.safetyStockDays,
          minStockThreshold: updatedProduct.minStockThreshold,
          requiresPrescription: updatedProduct.requiresPrescription,
          isHidden: updatedProduct.isHidden,
          reason: stockAdjustmentReason || "Quản lý cập nhật thông tin & định mức gợi ý nhập SKU",
        });
        if (delta !== 0) {
          await adjustManagerStockApi({
            productId: Number(updatedProduct.id),
            changeQty: delta,
            reason:
              stockAdjustmentReason && stockAdjustmentReason.trim().length >= 5
                ? stockAdjustmentReason.trim()
                : "Điều chỉnh kiểm kê tồn kho thủ công bởi Quản lý",
          });
        }
        toast.success(
          delta !== 0
            ? `Đã cập nhật SKU & điều chỉnh tồn kho ${updatedProduct.name} (${delta > 0 ? `+${delta}` : delta})!`
            : `Đã lưu cập nhật sản phẩm & định mức tồn sàn ${updatedProduct.name}!`
        );
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể cập nhật sản phẩm.");
      }
    })();
  };

  const handleCreateBatchPOsBySupplier = (
    batches: GroupedSupplierReorderBatch[],
    submitMode: "draft" | "sent",
    draftConflictMode: "MERGE_EXISTING_DRAFT" | "CREATE_NEW" = "MERGE_EXISTING_DRAFT"
  ) => {
    if (isReadOnly || batches.length === 0) return;
    void (async () => {
      try {
        const res = await createBatchPurchaseOrdersApi({
          submitMode: submitMode === "sent" ? "SENT" : "DRAFT",
          draftConflictMode,
          note: `Gom đơn tự động từ Gợi ý nhập SSOT (Kỳ ${periodDays}N / Dự trữ ${reserveDays}N)`,
          batches: batches.map((batch) => ({
            supplierId:
              batch.items[0]?.suggestion.defaultSupplierId ??
              resolveSupplierIdByName(batch.supplierName),
            items: batch.items.map(({ product, suggestion, recommendedOrderQty }) => ({
              productId: Number(product.id),
              orderedQuantity: Math.max(1, recommendedOrderQty),
              unitCost:
                suggestion.supplierUnitCost ??
                product.costPrice ??
                Math.round((product.price || 100000) * 0.65),
            })),
          })),
        });
        const mergedCount = res.filter((r) => r.action === "MERGED_DRAFT").length;
        const linkedProps = res.reduce((s, r) => s + (r.linkedProposalsCount || 0), 0);
        handleTabChange("suppliers");
        toast.success(
          `Đã xử lý ${res.length} đơn nhập PO theo NCC${
            mergedCount > 0 ? ` (gộp ${mergedCount} đơn nháp sẵn có)` : ""
          }${linkedProps > 0 ? ` · Khép vòng ${linkedProps} đề xuất BS` : ""}!`
        );
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể tạo đơn nhập hàng.");
      }
    })();
  };

  const handleConfirmPackOrder = (order: ShopOrder) => {
    if (isReadOnly) return;
    void (async () => {
      try {
        await packManagerOrderApi(order.id);
        toast.success(`Đã xác nhận đóng gói đơn ${order.orderCode} & trừ kho!`);
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể đóng gói đơn hàng.");
      }
    })();
  };

  const handleUpdateOrderStatus = (
    orderId: string,
    nextStatus: ShopOrder["status"],
    reason?: string
  ) => {
    if (isReadOnly) return;
    void (async () => {
      try {
        await updateManagerOrderStatusApi(orderId, {
          orderStatus: mapUiOrderStatusToSql(nextStatus),
          ...(reason ? { reason } : {}),
        });
        toast.success("Đã cập nhật trạng thái đơn hàng!");
        await loadAll();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể cập nhật trạng thái đơn hàng."
        );
      }
    })();
  };

  const handleCancelOrder = (order: ShopOrder, cancelReason: string) => {
    if (isReadOnly) return;
    handleUpdateOrderStatus(order.id, "cancelled", cancelReason.trim() || undefined);
  };

  const handleProcessReturn = (
    returnId: string,
    nextStatus: "approved" | "rejected",
    options?: {
      stockDisposition?: ReturnStockDisposition;
      adminNote?: string;
      exceptionReason?: string;
    }
  ) => {
    if (isReadOnly) return;
    void (async () => {
      try {
        await reviewManagerReturnApi(returnId, {
          returnStatus: nextStatus === "approved" ? "APPROVED" : "REJECTED",
          stockDisposition: options?.stockDisposition,
          reviewNote: options?.adminNote,
          exceptionReason: options?.exceptionReason,
        });
        toast.success(
          nextStatus === "approved"
            ? "Đã duyệt đổi trả & đồng bộ kho!"
            : "Đã từ chối yêu cầu đổi trả."
        );
        await loadAll();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể xử lý yêu cầu đổi trả."
        );
      }
    })();
  };

  const handleSavePO = (po: PurchaseOrder, _isEdit: boolean) => {
    void _isEdit;
    if (isReadOnly) return;
    void (async () => {
      try {
        const created = (await createManagerPurchaseOrderApi({
          supplierId: resolveSupplierIdByName(po.supplierName),
          expectedDeliveryDate: po.expectedDate || null,
          items: po.lines.map((l) => ({
            productId: Number(l.productId),
            orderedQuantity: Math.max(1, l.quantity),
            unitCost: Math.max(1000, l.unitCost),
          })),
          note: po.note || undefined,
          submitMode: "SENT",
        })) as { poId?: number; po_id?: number; poCode?: string; po_code?: string; poStatus?: string };
        const createdId = created?.poId ?? created?.po_id;
        if (createdId && String(created?.poStatus || "").toUpperCase() === "DRAFT") {
          await sendManagerPurchaseOrderApi(createdId);
        }
        const displayCode = created?.poCode ?? created?.po_code ?? po.code;
        toast.success(`Đã tạo & gửi đơn nhập ${displayCode} trực tiếp tới ${po.supplierName}!`);
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể tạo đơn nhập hàng.");
      }
    })();
  };

  const handleSendDraftPO = (po: PurchaseOrder) => {
    if (isReadOnly || po.status !== "draft") return;
    void (async () => {
      try {
        await sendManagerPurchaseOrderApi(po.id);
        toast.success(`Đã gửi đơn nhập ${po.code} tới ${po.supplierName}!`);
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể gửi đơn nhập.");
      }
    })();
  };

  const handleDeleteDraftPO = (po: PurchaseOrder) => {
    if (isReadOnly || po.status !== "draft") return;
    void (async () => {
      try {
        await deleteManagerDraftPoApi(po.id);
        toast.success(`Đã xóa đơn nháp ${po.code} khỏi hệ thống!`);
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể xóa đơn nháp.");
      }
    })();
  };

  const handleCancelPO = (po: PurchaseOrder, reason: string) => {
    if (isReadOnly) return;
    void (async () => {
      try {
        await cancelManagerPoApi(po.id, reason);
        toast.success(`Đã hủy đơn đặt hàng ${po.code}!`);
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể hủy đơn nhập hàng.");
      }
    })();
  };

  const handleAcceptSupplierAdjustment = (po: PurchaseOrder) => {
    if (isReadOnly || po.status !== "supplier_adjusted") return;
    void (async () => {
      try {
        await acceptManagerPoAdjustmentApi(po.id);
        toast.success(
          `Đã chấp nhận điều chỉnh từ ${po.supplierName} cho đơn ${po.code}. NCC có thể tiến hành xuất kho giao hàng!`
        );
        await loadAll();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể chấp nhận điều chỉnh đơn nhập hàng."
        );
      }
    })();
  };

  const handleMarkReceivedAtDock = (po: PurchaseOrder) => {
    if (isReadOnly) return;
    void (async () => {
      try {
        await receiveManagerPurchaseOrderApi(po.id);
        toast.success(`Đã xác nhận kiện hàng ${po.code} tới kho Animora!`);
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể xác nhận nhận hàng.");
      }
    })();
  };

  const handleReceivePOMultiLine = (
    po: PurchaseOrder,
    inputs: PoLineReceiveInput[],
    shortageResolution: "wait_backorder" | "close_short",
    note: string
  ) => {
    if (isReadOnly) return;
    void (async () => {
      try {
        const isShort = inputs.some((i) => {
          const line = po.lines.find((l) => l.productId === i.productId);
          const expected = line?.confirmedQuantity ?? line?.quantity ?? 0;
          const prevHandled =
            (line?.receivedQuantity ?? 0) + (line?.receivedDefectiveQuantity ?? 0);
          const nextHandled =
            prevHandled +
            Math.max(0, Math.trunc(i.batchGoodQty ?? 0)) +
            Math.max(0, Math.trunc(i.batchDefectiveQty ?? 0));
          return nextHandled < expected;
        });

        await stockManagerPurchaseOrderApi(po.id, {
          items: inputs.map((i) => ({
            productId: Number(i.productId),
            receivedGoodQuantity: Math.max(0, Math.trunc(i.batchGoodQty ?? 0)),
            receivedDefectiveQuantity: Math.max(
              0,
              Math.trunc(i.batchDefectiveQty ?? 0)
            ),
            itemNote: note || undefined,
          })),
          ...(isShort
            ? {
                shortDeliveryResolution:
                  shortageResolution === "close_short"
                    ? "CLOSED_SHORT"
                    : "WAIT_REMAINING",
              }
            : {}),
        });
        toast.success(`Đã kiểm đếm & nhập kho đơn ${po.code}!`);
        await loadAll();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể nhập kho đơn hàng.");
      }
    })();
  };

  const kpiStats: ShopKpiStats = useMemo(() => {
    const activeProductsCount = products.filter((p) => !p.isHidden).length;
    const hiddenProductsCount = products.filter((p) => p.isHidden).length;
    const lowStockCount =
      ssotReorderSummary?.low_stock_count ??
      products.filter((p) => !p.isHidden && (p.stock || 0) < (p.minStockThreshold ?? 5)).length;
    const reorderNeededCount =
      ssotReorderSummary?.total_needs_reorder_count ??
      Object.values(suggestionsByProductId).filter((s) => s.needsReorder).length;

    const pendingOrdersCount = orders.filter((o) => o.status === "pending").length;
    const packingOrdersCount = orders.filter((o) => o.status === "packing").length;
    const shippingOrdersCount = orders.filter((o) => o.status === "shipping").length;

    const pendingReturnsCount = returns.filter((r) => r.status === "pending").length;
    const pendingMedRequestsCount = medBoxRequests.filter(
      (r) => r.status === "pending"
    ).length;

    const openPoCount = purchaseOrders.filter(
      (p) =>
        p.status !== "received" &&
        p.status !== "closed_short" &&
        p.status !== "supplier_rejected"
    ).length;
    const sentPendingPoCount = purchaseOrders.filter((p) => p.status === "sent").length;
    const deliveringOrDockPoCount = purchaseOrders.filter(
      (p) => p.status === "delivering" || p.status === "received_at_dock"
    ).length;

    return {
      activeProductsCount,
      hiddenProductsCount,
      reorderNeededCount,
      lowStockCount,
      pendingOrdersCount,
      packingOrdersCount,
      shippingOrdersCount,
      pendingReturnsCount,
      pendingMedRequestsCount,
      openPoCount,
      sentPendingPoCount,
      deliveringOrDockPoCount,
    };
  }, [
    products,
    suggestionsByProductId,
    ssotReorderSummary,
    orders,
    returns,
    medBoxRequests,
    purchaseOrders,
  ]);

  const handleKpiSelectTab = (tab: ShopTabId, presetFilter?: string) => {
    setActiveTab(tab);
    if (tab === "products" && presetFilter) {
      setProductPresetFilter(presetFilter as ProductStatusFilter);
    } else if (tab === "orders" && presetFilter) {
      setOrderPresetFilter(presetFilter);
    } else if (tab === "suppliers" && presetFilter) {
      setSupplierPresetFilter(presetFilter);
    }
  };

  const tabsList: Array<{ id: ShopTabId; label: string; badge?: number }> = [
    {
      id: "orders",
      label: "Đơn hàng",
      badge: kpiStats.pendingOrdersCount + kpiStats.packingOrdersCount,
    },
    { id: "returns", label: "Đổi trả", badge: kpiStats.pendingReturnsCount },
    { id: "products", label: "Kho hàng", badge: products.length },
    { id: "suppliers", label: "NCC & Nhập hàng", badge: kpiStats.openPoCount },
    {
      id: "medicine-box",
      label: "Kho thuốc BS",
      badge: kpiStats.pendingMedRequestsCount,
    },
    { id: "ledger", label: "Lịch sử kho", badge: movements.length },
  ];

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val) handleTabChange(val as ShopTabId);
        }}
        className="gap-5"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
                <ShoppingBag className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                {isReadOnly
                  ? "Tra Cứu Đơn Hàng & Kho Hàng"
                  : "Đơn hàng & Kho hàng"}
              </h1>
              <p className="text-xs text-zinc-500 mt-1">
                Đồng bộ trực tiếp với SQL Server: danh mục hàng hóa, đơn hàng Shop, đổi trả, đơn nhập PO 5 mốc &amp; lịch sử kho.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <button
                type="button"
                onClick={() => void loadAll()}
                disabled={loading}
                className="p-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted cursor-pointer"
                title="Làm mới"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
                  isReadOnly
                    ? "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25"
                    : "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30"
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
                    Quản lý · Toàn quyền vận hành
                  </>
                )}
              </span>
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
                onClick={() => void loadAll()}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
              >
                Thử lại
              </button>
            </div>
          )}

          {loading && products.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
              <span>Đang tải dữ liệu Cửa hàng &amp; Kho từ SQL Server...</span>
            </div>
          ) : null}

          <ShopKpiStrip
            stats={kpiStats}
            activeTab={activeTab}
            onSelectTab={handleKpiSelectTab}
          />

          <TabsList className="h-auto! flex-wrap gap-1.5 bg-white dark:bg-card border border-zinc-200/80 dark:border-border p-1.5 rounded-2xl shadow-sm w-fit max-w-full">
            {tabsList.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="flex-none inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
              >
                <span>{tab.label}</span>
                {tab.badge ? (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      activeTab === tab.id
                        ? "bg-white/20 text-white dark:bg-black/15 dark:text-primary-foreground"
                        : "bg-[#FF7F6B]/20 text-[#6B1F2E] dark:text-[#FF7F6B]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <ProductsTab
          readOnly={isReadOnly}
          products={products}
          movements={movements}
          purchaseOrders={purchaseOrders}
          suppliers={suppliers}
          catalogMeta={catalogMeta}
          externalSuggestionsByProductId={suggestionsByProductId}
          periodDays={periodDays}
          reserveDays={reserveDays}
          onChangePeriodDays={(days) => {
            setHasUserChangedParams(true);
            setPeriodDays(days);
          }}
          onChangeReserveDays={(days) => {
            setHasUserChangedParams(true);
            setReserveDays(days);
          }}
          externalStatusFilter={productPresetFilter}
          onClearExternalStatusFilter={() => setProductPresetFilter(null)}
          onCreatePOForProduct={(product, suggestedQty) => {
            if (isReadOnly) return;
            setPoPreselectedProductId(product.id);
            setPoPreselectedQty(suggestedQty || 10);
            setActiveTab("suppliers");
            setIsCreatePOModalOpen(true);
          }}
          onCreateBatchPOsBySupplier={handleCreateBatchPOsBySupplier}
          supplierOfferings={supplierOfferings}
          onAdoptSupplierProduct={handleAdoptSupplierProduct}
          onUpdateProduct={handleUpdateProduct}
          onOpenPOByCode={(poCode) => {
            setInitialPoCode(poCode);
            setActiveTab("suppliers");
          }}
          onOpenOrderByCode={(orderCode) => {
            setInitialOrderCode(orderCode);
            setActiveTab("orders");
          }}
        />

        <OrdersTab
          readOnly={isReadOnly}
          orders={orders}
          products={products}
          externalStatusFilter={orderPresetFilter}
          onClearExternalStatusFilter={() => setOrderPresetFilter(null)}
          initialOrderCode={initialOrderCode}
          onClearInitialOrderCode={() => setInitialOrderCode(null)}
          onConfirmPackOrder={handleConfirmPackOrder}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onCancelOrder={handleCancelOrder}
          onCreatePOForProduct={
            isReadOnly
              ? undefined
              : (productId) => {
                  setPoPreselectedProductId(productId);
                  setPoPreselectedQty(10);
                  setActiveTab("suppliers");
                  setIsCreatePOModalOpen(true);
                }
          }
        />

        <ReturnsTab
          readOnly={isReadOnly}
          returns={returns}
          orders={orders}
          products={products}
          onProcessReturn={handleProcessReturn}
        />

        <SuppliersTab
          readOnly={isReadOnly}
          products={products}
          suppliers={suppliers}
          purchaseOrders={purchaseOrders}
          catalogMeta={catalogMeta}
          liveSupplierOfferings={supplierOfferings}
          externalStatusFilter={supplierPresetFilter}
          onClearExternalStatusFilter={() => setSupplierPresetFilter(null)}
          initialPoCode={initialPoCode}
          onClearInitialPoCode={() => setInitialPoCode(null)}
          isCreatePOModalOpen={isReadOnly ? false : isCreatePOModalOpen}
          setIsCreatePOModalOpen={setIsCreatePOModalOpen}
          preselectedProductId={poPreselectedProductId}
          preselectedQuantity={poPreselectedQty}
          onClearPreselectedProduct={() => setPoPreselectedProductId("")}
          onSavePO={handleSavePO}
          onSendDraftPO={handleSendDraftPO}
          onDeleteDraftPO={handleDeleteDraftPO}
          onCancelPO={handleCancelPO}
          onAcceptSupplierAdjustment={handleAcceptSupplierAdjustment}
          onMarkReceivedAtDock={handleMarkReceivedAtDock}
          onReceivePOMultiLine={handleReceivePOMultiLine}
        />

        <MedicineBoxRequestsTab
          requests={medBoxRequests}
          items={medBoxItems}
          overviewRows={medBoxOverview}
          movements={movements}
          orders={orders}
          purchaseOrders={purchaseOrders}
          suggestionsByProductId={suggestionsByProductId}
          bookingRoutePrefix={bookingRoutePrefix}
          onRefresh={() => void loadAll()}
          onJumpToUsageLedger={() => {
            setLedgerTypeFilter("usage");
            setActiveTab("ledger");
          }}
          readOnly={isReadOnly}
          onCreatePOForMedicine={
            isReadOnly
              ? undefined
              : (shopProductId, suggestedQty) => {
                  setPoPreselectedProductId(shopProductId);
                  setPoPreselectedQty(suggestedQty || 20);
                  setActiveTab("suppliers");
                  setIsCreatePOModalOpen(true);
                }
          }
        />

        <StockLedgerTab
          movements={movements}
          typeFilter={ledgerTypeFilter}
          onChangeTypeFilter={setLedgerTypeFilter}
          bookingRoutePrefix={bookingRoutePrefix}
        />
      </Tabs>
    </div>
  );
}

export function ShopWorkspace({ mode = "manager" }: ShopWorkspaceProps) {
  return (
    <React.Suspense
      fallback={
        <div className="py-20 text-center text-xs text-zinc-400 font-semibold animate-pulse">
          Đang tải dữ liệu cửa hàng, kho &amp; nhà cung cấp...
        </div>
      }
    >
      <ShopWorkspaceContent mode={mode} />
    </React.Suspense>
  );
}
