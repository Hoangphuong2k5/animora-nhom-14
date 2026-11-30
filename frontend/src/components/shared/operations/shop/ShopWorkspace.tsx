"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Eye, ShieldCheck, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  appendPoLog,
  buildReceiveBatchLogEntry,
  createPoLogEntry,
  getNextPoBatchNumber,
} from "@/utils/poLifecycleLog";
import {
  ORDERS_SYNC_EVENT,
  cancelCustomerOrderInStorage,
  confirmOrderPackingInStorage,
  processReturnRefundRequestInStorage,
  readOrdersFromStorage,
  readReturnsFromStorage,
  updateOrderStatusInStorage,
} from "@/utils/orderSync";
import type { ReturnStockDisposition } from "@/types/order.type";
import { initialProducts } from "@/data/mockData";
import { stripUnsupportedCatalogProducts } from "@/data/shopData";
import {
  MANAGER_STORAGE_KEYS,
  type PurchaseOrder,
  SEED_PURCHASE_ORDERS,
  migrateLegacySeedPurchaseOrders,
  todayIso,
  useManagerStore,
} from "@/data/managerOpsData";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  type ExtendedProduct,
  type ReturnRequestItem,
  SAMPLE_RETURNS,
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
import {
  type DoctorShelfOverviewRow,
  MEDICINE_BOX_SYNC_EVENT,
  checkProductDeletionConstraints,
  emitMedicineBoxSync,
  isMedicineOrVaccineProduct,
  readAllDoctorsShelfOverview,
  readMedicineBoxItems,
  readMedicineBoxRequests,
  recordWarehousePoImport,
} from "@/utils/medicineBoxSync";
import {
  SEED_SUPPLIER_PROFILES,
  SUPPLIER_SYNC_EVENT,
  type SupplierCatalogMeta,
  type SupplierProfile,
  deductSupplierStockAfterImport,
  defaultSupplierForCategory,
  ensureSupplierCatalogMetaForProduct,
  loadSupplierCatalogMeta,
  loadSupplierProfiles,
  saveSupplierCatalogMeta,
} from "@/data/supplierPortalData";
import {
  STOCK_LEDGER_SYNC_EVENT,
  type StockMovementRecord,
  type StockMovementType,
  appendStockMovement,
  appendStockMovementsBatch,
  readStockMovements,
} from "@/utils/stockLedger";
import {
  type GroupedSupplierReorderBatch,
  type PoLineReceiveInput,
  type ProductReorderSuggestion,
  computePoMultiLineReceiveOutcome,
  computeProductReorderSuggestion,
} from "@/utils/shopInventoryPolicy";

export type { ExtendedProduct, ShopOrder, ReturnRequestItem, SupplierItem };

export interface ShopWorkspaceProps {
  mode?: "manager" | "readonly";
}

function normalizeShopTab(raw: string | null): ShopTabId {
  if (!raw || raw === "inventory") return "products";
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
  return "products";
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

function resolveCurrentActorName(isReadOnly: boolean): string {
  if (typeof window !== "undefined") {
    const user = safeGetStorage<{ fullName?: string } | null>(
      "animora_current_user",
      null
    );
    if (user?.fullName) return user.fullName;
  }
  return isReadOnly ? "Admin Animora" : "Quản lý Animora";
}

function ShopWorkspaceContent({ mode = "manager" }: ShopWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const bookingRoutePrefix = isReadOnly
    ? "/admin/bookings"
    : "/manager/bookings";
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<ShopTabId>(() =>
    normalizeShopTab(searchParams.get("tab"))
  );

  const [products, setProducts] = useState<ExtendedProduct[]>([]);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>(
    SEED_SUPPLIER_PROFILES
  );
  const [catalogMeta, setCatalogMeta] = useState<
    Record<string, SupplierCatalogMeta>
  >({});
  const [returns, setReturns] = useState<ReturnRequestItem[]>(SAMPLE_RETURNS);
  const [medBoxRequests, setMedBoxRequests] = useState<MedicineBoxRequest[]>([]);
  const [medBoxItems, setMedBoxItems] = useState<MedicineBoxItem[]>([]);
  const [medBoxOverview, setMedBoxOverview] = useState<DoctorShelfOverviewRow[]>(
    []
  );
  const [movements, setMovements] = useState<StockMovementRecord[]>([]);

  // Shared reorder formula params across ProductsTab, KPI & MedicineBoxTab
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(14);
  const [reserveDays, setReserveDays] = useState<5 | 7 | 14>(7);

  // Deep-link & cross-tab preset filter states
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<
    "all" | StockMovementType
  >(() => normalizeLedgerType(searchParams.get("type")));
  const [productPresetFilter, setProductPresetFilter] =
    useState<ProductStatusFilter | null>(null);
  const [orderPresetFilter, setOrderPresetFilter] = useState<string | null>(
    null
  );
  const [supplierPresetFilter, setSupplierPresetFilter] = useState<
    string | null
  >(null);
  const [initialOrderCode, setInitialOrderCode] = useState<string | null>(
    () => searchParams.get("code") || null
  );
  const [initialPoCode, setInitialPoCode] = useState<string | null>(
    () => searchParams.get("po") || null
  );

  const [isCreatePOModalOpen, setIsCreatePOModalOpen] = useState(false);
  const [poPreselectedProductId, setPoPreselectedProductId] =
    useState<string>("");
  const [poPreselectedQty, setPoPreselectedQty] = useState<number>(10);

  const [purchaseOrders, setPurchaseOrders] = useManagerStore<PurchaseOrder[]>(
    MANAGER_STORAGE_KEYS.purchaseOrders,
    SEED_PURCHASE_ORDERS
  );

  // Auto-migrate legacy seed POs (`p-seed-1..3`) to real product IDs once
  useEffect(() => {
    const migrated = migrateLegacySeedPurchaseOrders(purchaseOrders);
    if (migrated.changed) {
      setPurchaseOrders(migrated.migrated);
    }
  }, [purchaseOrders, setPurchaseOrders]);

  // URL Deep-link handler (`?tab=`, `?code=`, `?po=`, `?type=`, `?createPO=1&productId=`)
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

  const reloadProductsAndMeta = () => {
    const latest = safeGetStorage<ExtendedProduct[]>(
      "animora_shop_products_v2",
      []
    );
    if (Array.isArray(latest) && latest.length > 0) {
      const cleaned = stripUnsupportedCatalogProducts(latest);
      if (cleaned.length !== latest.length) {
        safeSetStorage("animora_shop_products_v2", cleaned);
      }
      setProducts(cleaned);
      setCatalogMeta(loadSupplierCatalogMeta(cleaned));
      return cleaned;
    }
    return null;
  };

  const syncAll = () => {
    setOrders(readOrdersFromStorage() as unknown as ShopOrder[]);
    setReturns(readReturnsFromStorage() as unknown as ReturnRequestItem[]);
    setMedBoxRequests(readMedicineBoxRequests());
    setMedBoxItems(readMedicineBoxItems());
    setMedBoxOverview(readAllDoctorsShelfOverview());
    setSuppliers(loadSupplierProfiles());
    setMovements(readStockMovements());
    reloadProductsAndMeta();
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const loaded = reloadProductsAndMeta();
      if (!loaded) {
        const extended: ExtendedProduct[] = initialProducts.map((p, i) => ({
          ...p,
          requiresPrescription: Boolean(p.requiresPrescription),
          isHidden: false,
          stock: p.stock ?? (i === 1 ? 3 : i === 4 ? 2 : 25),
          costPrice: Math.round((p.price || 200000) * 0.65),
        }));
        setProducts(extended);
        safeSetStorage("animora_shop_products_v2", extended);
        setCatalogMeta(loadSupplierCatalogMeta(extended));
      }

      setOrders(readOrdersFromStorage() as unknown as ShopOrder[]);
      setReturns(readReturnsFromStorage() as unknown as ReturnRequestItem[]);
      setMedBoxRequests(readMedicineBoxRequests());
      setMedBoxItems(readMedicineBoxItems());
      setMedBoxOverview(readAllDoctorsShelfOverview());
      setSuppliers(loadSupplierProfiles());
      setMovements(readStockMovements());
    });

    window.addEventListener(ORDERS_SYNC_EVENT, syncAll);
    window.addEventListener(MEDICINE_BOX_SYNC_EVENT, syncAll);
    window.addEventListener(SUPPLIER_SYNC_EVENT, syncAll);
    window.addEventListener(STOCK_LEDGER_SYNC_EVENT, syncAll);
    window.addEventListener("storage", syncAll);
    return () => {
      cancelled = true;
      window.removeEventListener(ORDERS_SYNC_EVENT, syncAll);
      window.removeEventListener(MEDICINE_BOX_SYNC_EVENT, syncAll);
      window.removeEventListener(SUPPLIER_SYNC_EVENT, syncAll);
      window.removeEventListener(STOCK_LEDGER_SYNC_EVENT, syncAll);
      window.removeEventListener("storage", syncAll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveProducts = (updated: ExtendedProduct[]) => {
    if (isReadOnly) return;
    setProducts(updated);
    safeSetStorage("animora_shop_products_v2", updated);
    emitMedicineBoxSync(true);
  };

  // Shared reorder suggestions map (feeds KPI strip + MedicineBoxTab)
  const suggestionsByProductId = useMemo(() => {
    const leadMap: Record<string, number> = {};
    suppliers.forEach((s) => {
      leadMap[s.name] = s.leadTimeDays || 3;
    });
    const out: Record<string, ProductReorderSuggestion> = {};
    for (const p of products) {
      const supName =
        catalogMeta[p.id]?.supplierName ||
        defaultSupplierForCategory(p.category);
      out[p.id] = computeProductReorderSuggestion({
        product: p,
        movements,
        purchaseOrders,
        supplierName: supName,
        leadTimeDays: leadMap[supName] ?? 3,
        periodDays,
        reserveDays,
      });
    }
    return out;
  }, [
    products,
    suppliers,
    catalogMeta,
    movements,
    purchaseOrders,
    periodDays,
    reserveDays,
  ]);

  // --- Handlers: Products ---
  const handleAddProduct = (
    newProduct: ExtendedProduct,
    supplierName: string
  ) => {
    if (isReadOnly) return;
    const nextList = [newProduct, ...products];
    saveProducts(nextList);

    const nextMeta = {
      ...loadSupplierCatalogMeta(nextList),
      [newProduct.id]: {
        supplierName,
        supplierStock: 200,
        supplyStatus: "available" as const,
      },
    };
    saveSupplierCatalogMeta(nextMeta);
    setCatalogMeta(nextMeta);

    if ((newProduct.stock || 0) > 0) {
      appendStockMovement({
        type: "adjustment",
        productId: newProduct.id,
        productName: newProduct.name,
        category: newProduct.category,
        unit: newProduct.spec,
        quantityDelta: newProduct.stock || 0,
        rawQuantity: newProduct.stock || 0,
        beforeStock: 0,
        afterStock: newProduct.stock || 0,
        referenceCode: `INIT-${newProduct.id}`,
        referenceType: "manual_adjust",
        actorName: resolveCurrentActorName(isReadOnly),
        actorRole: "manager",
        reason: "Khởi tạo số lượng ban đầu khi thêm sản phẩm mới",
      });
      setMovements(readStockMovements());
    }

    toast.success(`Đã thêm sản phẩm mới: ${newProduct.name}!`);
  };

  const syncStockBadges = (
    badges: ExtendedProduct["badges"],
    nextStock: number
  ): ExtendedProduct["badges"] => {
    const cleaned = (badges || []).filter((b) => b !== "out_of_stock");
    return nextStock <= 0 ? [...cleaned, "out_of_stock"] : cleaned;
  };

  const handleUpdateProduct = (
    updatedProduct: ExtendedProduct,
    stockAdjustmentReason?: string,
    supplierName?: string
  ) => {
    if (isReadOnly) return;
    const prev = products.find((p) => p.id === updatedProduct.id);
    const normalizedStock = Math.max(0, updatedProduct.stock ?? 0);
    const normalizedProduct: ExtendedProduct = {
      ...updatedProduct,
      stock: normalizedStock,
      badges: syncStockBadges(updatedProduct.badges, normalizedStock),
    };
    const updated = products.map((p) =>
      p.id === updatedProduct.id ? normalizedProduct : p
    );
    saveProducts(updated);

    if (supplierName) {
      const currentMeta = loadSupplierCatalogMeta(updated);
      const nextMeta = {
        ...currentMeta,
        [updatedProduct.id]: {
          ...(currentMeta[updatedProduct.id] || {
            supplierStock: 200,
            supplyStatus: "available" as const,
          }),
          supplierName,
        },
      };
      saveSupplierCatalogMeta(nextMeta);
      setCatalogMeta(nextMeta);
    }

    if (prev && (prev.stock || 0) !== (updatedProduct.stock || 0)) {
      const oldStock = prev.stock || 0;
      const newStock = updatedProduct.stock || 0;
      const delta = newStock - oldStock;
      appendStockMovement({
        type: "adjustment",
        productId: updatedProduct.id,
        productName: updatedProduct.name,
        category: updatedProduct.category,
        unit: updatedProduct.spec,
        quantityDelta: delta,
        rawQuantity: Math.abs(delta),
        beforeStock: oldStock,
        afterStock: newStock,
        referenceCode: `ADJ-${Date.now().toString().slice(-6)}`,
        referenceType: "manual_adjust",
        actorName: resolveCurrentActorName(isReadOnly),
        actorRole: "manager",
        reason: stockAdjustmentReason || "Điều chỉnh số lượng kho thủ công",
      });
      setMovements(readStockMovements());
    }

    toast.success(`Đã cập nhật sản phẩm: ${updatedProduct.name}!`);
  };

  const handleDeleteProduct = (productId: string) => {
    if (isReadOnly) return;
    const constraints = checkProductDeletionConstraints(productId);
    if (!constraints.canHardDelete) {
      toast.error(
        `Không thể xóa vật lý do: ${constraints.reasons.join("; ")}. Vui lòng chuyển sang Ngừng kinh doanh (Ẩn).`
      );
      return;
    }
    const target = products.find((p) => p.id === productId);
    saveProducts(products.filter((p) => p.id !== productId));
    toast.success(`Đã xóa sản phẩm${target ? `: ${target.name}` : ""}!`);
  };

  // --- Handlers: Batch Reorder POs ---
  const handleCreateBatchPOsBySupplier = (
    batches: GroupedSupplierReorderBatch[],
    submitMode: "draft" | "sent"
  ) => {
    if (isReadOnly || batches.length === 0) return;
    const nowDate = todayIso();
    const baseNum = purchaseOrders.length + 1;
    const ym = `${new Date().getFullYear()}${String(
      new Date().getMonth() + 1
    ).padStart(2, "0")}`;

    const createdPOs: PurchaseOrder[] = [];
    let skippedCount = 0;

    batches.forEach((batch, idx) => {
      const supProfile = suppliers.find((s) => s.name === batch.supplierName);
      const exp = new Date();
      exp.setDate(exp.getDate() + (supProfile?.leadTimeDays || 3));
      const expIso = exp.toISOString().slice(0, 10);
      const batchNote = `Gom tự động từ công thức gợi ý nhập (Kỳ ${periodDays}N · Dự trữ ${reserveDays}N)`;

      const validLines = batch.items
        .map(({ product, recommendedOrderQty }) => {
          const meta = catalogMeta[product.id];
          if (meta?.supplyStatus === "discontinued") {
            skippedCount += 1;
            return null;
          }
          const supStock = meta?.supplierStock ?? 250;
          if (supStock <= 0) {
            skippedCount += 1;
            return null;
          }
          const cappedQty = Math.min(recommendedOrderQty, supStock);
          return {
            productId: product.id,
            productName: product.name,
            quantity: cappedQty,
            unitCost:
              product.costPrice ?? Math.round((product.price || 100000) * 0.65),
          };
        })
        .filter((l): l is NonNullable<typeof l> => Boolean(l));

      if (validLines.length === 0) return;

      createdPOs.push({
        id: `po-batch-${Date.now()}-${idx}`,
        code: `PO-${ym}-${String(baseNum + createdPOs.length).padStart(3, "0")}`,
        supplierName: batch.supplierName,
        lines: validLines,
        status: submitMode,
        createdAt: nowDate,
        sentAt: submitMode === "sent" ? nowDate : undefined,
        expectedDate: expIso,
        note: batchNote,
        lifecycleLogs: [
          createPoLogEntry({
            type: submitMode === "sent" ? "sent" : "created_draft",
            actor: resolveCurrentActorName(isReadOnly),
            actorRole: "manager",
            title:
              submitMode === "sent"
                ? "Gom tạo & gửi đơn đặt hàng tới NCC"
                : "Gom tạo đơn nháp nội bộ",
            summary: `${
              submitMode === "sent" ? "Gửi" : "Lưu nháp"
            } ${validLines.length} mặt hàng cho ${
              batch.supplierName
            } · Dự kiến giao ${formatDateDdMmYyyy(expIso)}`,
            note: batchNote,
          }),
        ],
      });
    });

    if (createdPOs.length === 0) {
      toast.error(
        "Không thể gom đơn vì các sản phẩm cần nhập hiện đang hết hàng hoặc tạm ngưng tại NCC."
      );
      return;
    }

    setPurchaseOrders((prev) => [...createdPOs, ...prev]);
    setActiveTab("suppliers");
    toast.success(
      `${
        submitMode === "draft"
          ? `Đã tạo ${createdPOs.length} đơn nháp theo từng Nhà cung cấp!`
          : `Đã tạo và gửi ${createdPOs.length} đơn nhập hàng tới các Nhà cung cấp!`
      }${
        skippedCount > 0
          ? ` (Đã bỏ qua ${skippedCount} SP hết hàng/tạm ngưng tại NCC)`
          : ""
      }`
    );
  };

  // --- Handlers: Orders ---
  const handleConfirmPackOrder = (order: ShopOrder) => {
    if (isReadOnly) return;
    const res = confirmOrderPackingInStorage(
      order.id,
      resolveCurrentActorName(isReadOnly)
    );
    if (!res.ok) {
      toast.error(res.error || "Không thể xác nhận đóng gói đơn hàng.");
      return;
    }
    setOrders(res.orders as unknown as ShopOrder[]);
    reloadProductsAndMeta();
    setMovements(readStockMovements());
    toast.success(
      `Đã đóng gói đơn ${order.orderCode} & ghi nhận giao dịch Bán (−) vào Lịch sử kho!`
    );
  };

  const handleUpdateOrderStatus = (
    orderId: string,
    nextStatus: ShopOrder["status"]
  ) => {
    if (isReadOnly) return;
    const updated = updateOrderStatusInStorage(orderId, nextStatus);
    setOrders(updated as unknown as ShopOrder[]);
    toast.success("Đã cập nhật trạng thái đơn hàng!");
  };

  const handleCancelOrder = (order: ShopOrder, cancelReason: string) => {
    if (isReadOnly) return;
    const res = cancelCustomerOrderInStorage(
      order.id,
      cancelReason,
      resolveCurrentActorName(isReadOnly)
    );
    if (!res.ok) {
      toast.error(res.reason || "Không thể hủy đơn hàng này.");
      return;
    }
    setOrders(res.orders as unknown as ShopOrder[]);
    reloadProductsAndMeta();
    setMovements(readStockMovements());
    toast.success(
      res.restocked
        ? `Đã hủy đơn ${order.orderCode}, nhập lại hàng vào kho (+) & hoàn lượt voucher!`
        : `Đã hủy đơn ${order.orderCode} (chưa trừ kho) & hoàn lượt voucher nếu có!`
    );
  };

  // --- Handlers: Returns (Single restock — zero double-add bug!) ---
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
    const disposition = options?.stockDisposition || "restock_sellable";
    const { returns: updatedReturns, orders: updatedOrders } =
      processReturnRefundRequestInStorage(returnId, nextStatus, {
        stockDisposition: disposition,
        actorName: resolveCurrentActorName(isReadOnly),
        adminNote: options?.adminNote,
        exceptionReason: options?.exceptionReason,
      });

    setReturns(updatedReturns as unknown as ReturnRequestItem[]);
    setOrders(updatedOrders as unknown as ShopOrder[]);
    reloadProductsAndMeta();
    setMovements(readStockMovements());

    if (nextStatus === "approved") {
      if (disposition === "restock_sellable") {
        toast.success(
          "Đã duyệt đổi trả & ghi nhận Hoàn bán (+) cộng đúng số lượng đơn vào kho bán!"
        );
      } else {
        toast.warning(
          "Đã duyệt đổi trả & ghi nhận Hàng lỗi (không cộng lại vào kho bán)!"
        );
      }
      return;
    }
    toast.info("Đã từ chối yêu cầu đổi trả.");
  };

  // --- Handlers: Purchase Orders (5-Step Lifecycle) ---
  const handleSavePO = (po: PurchaseOrder, isEdit: boolean) => {
    if (isReadOnly) return;
    setPurchaseOrders((prev) =>
      isEdit ? prev.map((item) => (item.id === po.id ? po : item)) : [po, ...prev]
    );
    toast.success(
      po.status === "draft"
        ? `Đã lưu đơn nháp ${po.code} (${po.lines.length} mặt hàng).`
        : `Đã gửi đơn nhập ${po.code} (${po.lines.length} mặt hàng) tới ${po.supplierName}!`
    );
  };

  const handleSendDraftPO = (po: PurchaseOrder) => {
    if (isReadOnly || po.status !== "draft") return;
    const actorName = resolveCurrentActorName(isReadOnly);
    setPurchaseOrders((prev) =>
      prev.map((item) =>
        item.id === po.id
          ? {
              ...item,
              status: "sent",
              sentAt: todayIso(),
              lifecycleLogs: appendPoLog(
                item,
                createPoLogEntry({
                  type: "sent",
                  actor: actorName,
                  actorRole: "manager",
                  title: "Gửi đơn đặt hàng tới NCC",
                  summary: `Chuyển từ đơn nháp sang Đã gửi tới ${item.supplierName} (${item.lines.length} mặt hàng)`,
                })
              ),
            }
          : item
      )
    );
    toast.success(`Đã gửi đơn nhập ${po.code} tới ${po.supplierName}!`);
  };

  const handleDeleteDraftPO = (po: PurchaseOrder) => {
    if (isReadOnly || po.status !== "draft") return;
    setPurchaseOrders((prev) => prev.filter((item) => item.id !== po.id));
    toast.info(`Đã xóa đơn nháp ${po.code}.`);
  };

  const handleCancelPO = (po: PurchaseOrder, reason: string) => {
    if (isReadOnly) return;
    const actorName = resolveCurrentActorName(isReadOnly);
    setPurchaseOrders((prev) =>
      prev.map((item) =>
        item.id === po.id
          ? {
              ...item,
              status: "supplier_rejected",
              note: `QL hủy đơn: ${reason}`,
              lifecycleLogs: appendPoLog(
                item,
                createPoLogEntry({
                  type: "manager_cancelled",
                  actor: actorName,
                  actorRole: "manager",
                  title: "Quản lý hủy đơn đặt hàng",
                  summary: "Không đồng ý phương án điều chỉnh — dừng xử lý đơn hàng",
                  note: reason,
                })
              ),
            }
          : item
      )
    );
    toast.warning(`Đã hủy đơn nhập ${po.code}.`);
  };

  const handleMarkReceivedAtDock = (po: PurchaseOrder) => {
    if (isReadOnly || po.status !== "delivering") return;
    const actorName = resolveCurrentActorName(isReadOnly);
    const batchNo = getNextPoBatchNumber(po);
    const isBackorder = batchNo > 1;
    setPurchaseOrders((prev) =>
      prev.map((item) =>
        item.id === po.id
          ? {
              ...item,
              status: "received_at_dock",
              receivedAtDockAt: todayIso(),
              lifecycleLogs: appendPoLog(
                item,
                createPoLogEntry({
                  type: "received_at_dock",
                  actor: actorName,
                  actorRole: "manager",
                  batchNo,
                  title: isBackorder
                    ? `Đã nhận hàng giao bù tại kho (Đợt ${batchNo})`
                    : "Đã nhận hàng tại kho (Đợt 1)",
                  summary: isBackorder
                    ? "Kiện hàng giao bù đã tới kho — sẵn sàng kiểm đếm & nhập bù"
                    : "Kiện hàng đã tập kết tại kho — sẵn sàng kiểm đếm Đạt chuẩn / Hàng lỗi",
                })
              ),
            }
          : item
      )
    );
    toast.success(
      `Đã xác nhận nhận kiện hàng ${po.code} tại kho — mời Quản lý tiến hành Kiểm đếm & Nhập kho!`
    );
  };

  const handleReceivePOMultiLine = (
    po: PurchaseOrder,
    inputs: PoLineReceiveInput[],
    shortageResolution: "wait_backorder" | "close_short",
    note: string
  ) => {
    if (isReadOnly) return;
    const outcome = computePoMultiLineReceiveOutcome(
      po,
      inputs,
      shortageResolution
    );
    if (!outcome.ok) {
      toast.error(outcome.error || "Không thể nhập kho đơn hàng này.");
      return;
    }

    const nowDate = todayIso();
    const actorName = resolveCurrentActorName(isReadOnly);
    const receiveLog = buildReceiveBatchLogEntry(
      po,
      inputs,
      outcome,
      actorName,
      note
    );

    setPurchaseOrders((prev) =>
      prev.map((item) =>
        item.id === po.id
          ? {
              ...item,
              status: outcome.nextStatus,
              receivedAtDockAt: item.receivedAtDockAt || nowDate,
              receivedAt: nowDate,
              closedAt:
                outcome.nextStatus === "closed_short" ? nowDate : item.closedAt,
              discrepancyNote:
                note ||
                (outcome.totalRemainingAfter > 0 ||
                outcome.totalBatchDefective > 0
                  ? `Còn thiếu ${outcome.totalRemainingAfter}, lỗi ${outcome.totalBatchDefective}`
                  : item.discrepancyNote),
              lines: outcome.updatedLines,
              lifecycleLogs: appendPoLog(item, receiveLog),
            }
          : item
      )
    );

    const updatedProducts = [...products];
    const newlyCreatedProducts: ExtendedProduct[] = [];
    const supplierDeductions: { productId: string; quantity: number }[] = [];
    const ledgerBatch: Parameters<typeof appendStockMovementsBatch>[0] = [];
    const pendingMedicineImports: Array<{
      shopProductId: string;
      medicineName: string;
      unit: string;
      receivedQty: number;
      beforeStock: number;
    }> = [];

    for (const line of po.lines) {
      const inp = inputs.find((i) => i.productId === line.productId);
      const batchGood = Math.max(0, Math.trunc(inp?.batchGoodQty ?? 0));
      const batchDef = Math.max(0, Math.trunc(inp?.batchDefectiveQty ?? 0));
      if (batchGood === 0 && batchDef === 0) continue;

      if (batchGood + batchDef > 0) {
        supplierDeductions.push({
          productId: line.productId,
          quantity: batchGood + batchDef,
        });
      }

      const existingIdx = updatedProducts.findIndex(
        (p) => p.id === line.productId || p.name === line.productName
      );

      let beforeStock = 0;
      let afterStock = 0;
      let category: string | undefined;
      let unit: string | undefined;

      if (existingIdx >= 0) {
        const existingProd = updatedProducts[existingIdx];
        beforeStock = existingProd.stock || 0;
        afterStock = beforeStock + batchGood;
        category = existingProd.category;
        unit = existingProd.spec || "đơn vị";

        if (batchGood > 0) {
          updatedProducts[existingIdx] = {
            ...existingProd,
            stock: afterStock,
            costPrice: line.unitCost,
          };
          if (isMedicineOrVaccineProduct(existingProd)) {
            pendingMedicineImports.push({
              shopProductId: existingProd.id,
              medicineName: existingProd.name,
              unit,
              receivedQty: batchGood,
              beforeStock,
            });
          }
        }
      } else if (line.newProductMeta && batchGood > 0) {
        const isMed = line.newProductMeta.category === "medicine";
        const medId = isMed ? `med-${Date.now().toString().slice(-4)}` : undefined;
        beforeStock = 0;
        afterStock = batchGood;
        category = line.newProductMeta.category;
        unit = "đơn vị";

        newlyCreatedProducts.push({
          id: line.productId,
          medicineId: medId,
          name: line.newProductMeta.name,
          price: line.newProductMeta.retailPrice,
          costPrice: line.unitCost,
          category: line.newProductMeta.category,
          stock: batchGood,
          requiresPrescription: isMed || line.newProductMeta.requiresPrescription,
          isHidden: false,
          image: "/assets/aistudio/cute_dog_transparent.png",
          images: ["/assets/aistudio/cute_dog_transparent.png"],
          description:
            "Sản phẩm chính hãng nhập từ nhà cung cấp tại hệ sinh thái Animora.",
          rating: 5.0,
          reviewCount: 0,
        });
        ensureSupplierCatalogMetaForProduct(
          line.productId,
          line.newProductMeta.category,
          po.supplierName
        );
        if (isMed) {
          pendingMedicineImports.push({
            shopProductId: line.productId,
            medicineName: line.newProductMeta.name,
            unit,
            receivedQty: batchGood,
            beforeStock: 0,
          });
        }
      }

      if (batchGood > 0) {
        ledgerBatch.push({
          type: "import",
          productId: line.productId,
          productName: line.productName,
          category,
          unit,
          quantityDelta: batchGood,
          rawQuantity: batchGood,
          beforeStock,
          afterStock,
          referenceCode: po.code,
          referenceType: "po",
          actorName,
          actorRole: "manager",
          reason: `Nhập kho đạt chuẩn từ ${po.supplierName}`,
        });
      }

      if (batchDef > 0) {
        ledgerBatch.push({
          type: "defective_return",
          productId: line.productId,
          productName: line.productName,
          category,
          unit,
          quantityDelta: 0,
          rawQuantity: batchDef,
          beforeStock: afterStock,
          afterStock,
          referenceCode: po.code,
          referenceType: "po",
          actorName,
          actorRole: "manager",
          reason:
            note ||
            `Hàng lỗi khi kiểm đếm đơn ${po.code} — ghi nhận Hàng lỗi (không cộng kho)`,
        });
      }
    }

    if (outcome.totalBatchGood > 0 || newlyCreatedProducts.length > 0) {
      saveProducts([...newlyCreatedProducts, ...updatedProducts]);
    }
    if (ledgerBatch.length > 0) {
      appendStockMovementsBatch(ledgerBatch);
      setMovements(readStockMovements());
    }
    for (const imp of pendingMedicineImports) {
      recordWarehousePoImport({
        shopProductId: imp.shopProductId,
        medicineName: imp.medicineName,
        unit: imp.unit,
        receivedQty: imp.receivedQty,
        poCode: po.code,
        actorLabel: actorName,
        stockAlreadyUpdated: true,
        beforeWarehouseStockOverride: imp.beforeStock,
        skipStockLedger: true,
      });
    }
    if (supplierDeductions.length > 0) {
      deductSupplierStockAfterImport(supplierDeductions);
    }

    if (outcome.nextStatus === "closed_short") {
      toast.warning(
        `Đã kiểm đếm & đóng đơn ${po.code} theo thực nhận (+${outcome.totalBatchGood} đạt chuẩn, ${outcome.totalBatchDefective} lỗi).`
      );
    } else if (outcome.nextStatus === "received_partial") {
      toast.warning(
        `Đã nhập đợt này (+${outcome.totalBatchGood} đạt, ${outcome.totalBatchDefective} lỗi) — đơn ${po.code} mở chờ NCC giao bù ${outcome.totalRemainingAfter} đơn vị còn lại.`
      );
    } else {
      toast.success(
        `Đã nhập kho hoàn tất đơn ${po.code} (+${outcome.totalBatchGood} đạt chuẩn${
          outcome.totalBatchDefective > 0
            ? `, ${outcome.totalBatchDefective} hàng lỗi không nhập kho`
            : ""
        })!`
      );
    }
  };

  // --- KPI Stats ---
  const kpiStats: ShopKpiStats = useMemo(() => {
    const activeProductsCount = products.filter((p) => !p.isHidden).length;
    const hiddenProductsCount = products.filter((p) => p.isHidden).length;
    const lowStockCount = products.filter(
      (p) => !p.isHidden && (p.stock || 0) < 5
    ).length;
    const reorderNeededCount = Object.values(suggestionsByProductId).filter(
      (s) => s.needsReorder
    ).length;

    const pendingOrdersCount = orders.filter((o) => o.status === "pending").length;
    const packingOrdersCount = orders.filter((o) => o.status === "packing").length;
    const shippingOrdersCount = orders.filter(
      (o) => o.status === "shipping"
    ).length;

    const pendingReturnsCount = returns.filter(
      (r) => r.status === "pending"
    ).length;
    const pendingMedRequestsCount = medBoxRequests.filter(
      (r) => r.status === "pending"
    ).length;

    const openPoCount = purchaseOrders.filter(
      (p) =>
        p.status !== "received" &&
        p.status !== "closed_short" &&
        p.status !== "supplier_rejected"
    ).length;
    const sentPendingPoCount = purchaseOrders.filter(
      (p) => p.status === "sent"
    ).length;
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
  }, [products, suggestionsByProductId, orders, returns, medBoxRequests, purchaseOrders]);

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
    { id: "products", label: "Kho hàng", badge: products.length },
    {
      id: "orders",
      label: "Đơn hàng",
      badge: kpiStats.pendingOrdersCount + kpiStats.packingOrdersCount,
    },
    {
      id: "returns",
      label: "Đổi trả",
      badge: kpiStats.pendingReturnsCount,
    },
    {
      id: "suppliers",
      label: "NCC & Nhập hàng",
      badge: kpiStats.openPoCount,
    },
    {
      id: "medicine-box",
      label: "Kho thuốc BS",
      badge: kpiStats.pendingMedRequestsCount,
    },
    {
      id: "ledger",
      label: "Lịch sử kho",
      badge: movements.length,
    },
  ];

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val) setActiveTab(val as ShopTabId);
        }}
        className="gap-5"
      >
        <div className="flex flex-col gap-4">
          {/* Header with Role Badge */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
                <ShoppingBag className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                {isReadOnly
                  ? "Tra Cứu Cửa Hàng, Kho & Nhà Cung Cấp"
                  : "Cửa Hàng, Kho & Nhà Cung Cấp"}
              </h1>
              <p className="text-xs text-zinc-500 mt-1">
                {isReadOnly
                  ? "Tra cứu kho hàng, công thức gợi ý nhập, vận đơn Shop, đơn nhập hàng 5 mốc và Lịch sử kho"
                  : "Quản trị danh mục, gợi ý nhập kho, đơn hàng Shop, đổi trả, đơn nhập hàng 5 mốc và Lịch sử kho"}
              </p>
            </div>

            <span
              className={`self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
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

          {/* 4 Interactive KPI Cards */}
          <ShopKpiStrip
            stats={kpiStats}
            activeTab={activeTab}
            onSelectTab={handleKpiSelectTab}
          />

          {/* 6 Compact Single-Row Tabs */}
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

        {/* Tab 1: Kho hàng & Gợi ý nhập */}
        <ProductsTab
          readOnly={isReadOnly}
          products={products}
          movements={movements}
          purchaseOrders={purchaseOrders}
          suppliers={suppliers}
          catalogMeta={catalogMeta}
          periodDays={periodDays}
          reserveDays={reserveDays}
          onChangePeriodDays={setPeriodDays}
          onChangeReserveDays={setReserveDays}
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
          onAddProduct={handleAddProduct}
          onUpdateProduct={handleUpdateProduct}
          onDeleteProduct={handleDeleteProduct}
          onOpenPOByCode={(poCode) => {
            setInitialPoCode(poCode);
            setActiveTab("suppliers");
          }}
          onOpenOrderByCode={(orderCode) => {
            setInitialOrderCode(orderCode);
            setActiveTab("orders");
          }}
        />

        {/* Tab 2: Đơn hàng Shop */}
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

        {/* Tab 3: Đổi trả / Hoàn tiền */}
        <ReturnsTab
          readOnly={isReadOnly}
          returns={returns}
          orders={orders}
          products={products}
          onProcessReturn={handleProcessReturn}
        />

        {/* Tab 4: NCC & PO 5 mốc */}
        <SuppliersTab
          readOnly={isReadOnly}
          products={products}
          suppliers={suppliers}
          purchaseOrders={purchaseOrders}
          catalogMeta={catalogMeta}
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
          onMarkReceivedAtDock={handleMarkReceivedAtDock}
          onReceivePOMultiLine={handleReceivePOMultiLine}
        />

        {/* Tab 5: Kho thuốc chung & Đề xuất BS */}
        <MedicineBoxRequestsTab
          requests={medBoxRequests}
          items={medBoxItems}
          overviewRows={medBoxOverview}
          movements={movements}
          suggestionsByProductId={suggestionsByProductId}
          bookingRoutePrefix={bookingRoutePrefix}
          onRefresh={syncAll}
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

        {/* Tab 6: Sổ cái kho */}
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

/** Shared Shop, Inventory & Suppliers workspace for Manager and Admin (read-only). */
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
