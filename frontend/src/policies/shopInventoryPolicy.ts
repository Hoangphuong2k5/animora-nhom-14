import type { CustomerOrder, ReturnRefundRequest, ReturnStockDisposition } from "@/types/order.type";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import type { PurchaseOrder, PurchaseOrderLine, PurchaseOrderStatus } from "@/data/managerOpsData";
import type { StockMovementRecord } from "@/sync/stockLedger";
import type {
  ManagerReorderDraftPoRef,
  ManagerReorderItemRow,
  ManagerReorderProposalRef,
  ReorderPriorityStatus,
} from "@/services/animora/managerApi";

const OPEN_PO_STATUSES_FOR_IN_TRANSIT = new Set<PurchaseOrderStatus>([
  "sent",
  "supplier_adjusted",
  "supplier_confirmed",
  "delivering",
  "received_at_dock",
  "received_partial",
]);

/**
 * Tính số lượng hàng đang đặt trên các đơn PO đang mở chưa nhập kho xong (EC-SHP-08).
 * - Không tính `draft`, `supplier_rejected`, `received`, `closed_short`.
 * - Với `received_partial`, chỉ tính phần còn thiếu đang chờ giao bù.
 */
export function computeInTransitPoQuantity(
  productId: string,
  purchaseOrders: PurchaseOrder[]
): number {
  let total = 0;
  for (const po of purchaseOrders) {
    if (!OPEN_PO_STATUSES_FOR_IN_TRANSIT.has(po.status)) continue;
    for (const line of po.lines) {
      if (line.productId !== productId) continue;
      const expected = line.confirmedQuantity ?? line.quantity;
      const alreadyHandled =
        (line.receivedQuantity ?? 0) + (line.receivedDefectiveQuantity ?? 0);
      total += Math.max(0, expected - alreadyHandled);
    }
  }
  return total;
}

export interface ProductReorderSuggestion {
  productId: string;
  productName: string;
  supplierName: string;
  defaultSupplierId?: number | null;
  periodDays: number;
  inStockDays: number;
  outOfStockDays?: number;
  soldQty: number;
  usedQty: number;
  totalConsumedQty: number;
  dailyVelocity: number;
  leadTimeDays: number;
  reserveDays: number;
  minStockThreshold?: number;
  velocityTargetStock?: number;
  currentStock: number;
  inTransitQty: number;
  targetStock: number;
  formulaSuggestedQty?: number;
  approvedProposalQty?: number;
  approvedProposals?: ManagerReorderProposalRef[];
  suggestedQty: number;
  reorderStatus?: ReorderPriorityStatus;
  isBelowSafetyFloor: boolean;
  needsReorder: boolean;
  supplierIsActive?: boolean;
  supplierAvailableStock?: number;
  supplierUnitCost?: number;
  supplyStatus?: "AVAILABLE" | "LOW_STOCK" | "DISCONTINUED" | "UNASSIGNED" | string;
  supplierCanFulfill?: boolean;
  maxOrderableQty?: number;
  supplierShortfall?: boolean;
  openDraftPos?: ManagerReorderDraftPoRef[];
}

export function mapBackendReorderItemToSuggestion(
  row: ManagerReorderItemRow
): ProductReorderSuggestion {
  return {
    productId: String(row.product_id),
    productName: row.product_name,
    supplierName: row.supplier_name || "Chưa gắn NCC",
    defaultSupplierId: row.default_supplier_id ?? null,
    periodDays: row.period_days,
    inStockDays: row.in_stock_days,
    outOfStockDays: row.out_of_stock_days,
    soldQty: row.sold_qty,
    usedQty: row.used_qty,
    totalConsumedQty: row.total_consumed_qty,
    dailyVelocity: row.daily_velocity,
    leadTimeDays: row.lead_time_days,
    reserveDays: row.safety_stock_days,
    minStockThreshold: row.min_stock_threshold,
    velocityTargetStock: row.velocity_target_stock,
    currentStock: row.stock_quantity,
    inTransitQty: row.in_transit_qty,
    targetStock: row.target_stock,
    formulaSuggestedQty: row.formula_suggested_qty,
    approvedProposalQty: row.approved_proposal_qty,
    approvedProposals: row.approved_proposals || [],
    suggestedQty: row.suggested_reorder_qty,
    reorderStatus: row.reorder_status,
    isBelowSafetyFloor: row.is_below_min_floor,
    needsReorder: row.needs_reorder,
    supplierIsActive: row.supplier_is_active,
    supplierAvailableStock: row.supplier_available_stock,
    supplierUnitCost: row.supplier_unit_cost,
    supplyStatus: row.supply_status,
    supplierCanFulfill: row.supplier_can_fulfill,
    maxOrderableQty: row.max_orderable_qty,
    supplierShortfall: row.supplier_shortfall,
    openDraftPos: row.open_draft_pos || [],
  };
}

/**
 * BR-SHP-07 / EC-SHP-07 / EC-SHP-08 — Công thức Gợi ý nhập chuẩn Animora v1.5 Module 6.4:
 *   Tốc độ/ngày = (Bán + Xuất dùng) / Số ngày còn hàng của kỳ
 *   Gợi ý nhập = max(0, ceil(Tốc độ × (Ngày giao + Ngày dự trữ) − Tồn hiện tại − Đang đặt PO chưa nhận))
 */
export function computeProductReorderSuggestion(params: {
  product: Pick<ExtendedProduct, "id" | "name" | "stock" | "isHidden">;
  movements: StockMovementRecord[];
  purchaseOrders: PurchaseOrder[];
  supplierName: string;
  leadTimeDays: number;
  periodDays?: number;
  reserveDays?: number;
  now?: Date;
}): ProductReorderSuggestion {
  const periodDays = Math.max(1, Math.trunc(params.periodDays ?? 14));
  const reserveDays = Math.max(1, Math.trunc(params.reserveDays ?? 7));
  const leadTimeDays = Math.max(1, Math.trunc(params.leadTimeDays || 3));
  const now = params.now || new Date();
  const windowStartMs = now.getTime() - periodDays * 24 * 60 * 60 * 1000;

  const currentStock = Math.max(0, params.product.stock ?? 0);
  const inTransitQty = computeInTransitPoQuantity(
    params.product.id,
    params.purchaseOrders
  );

  let soldQty = 0;
  let usedQty = 0;
  const zeroStockDateSet = new Set<string>();

  for (const m of params.movements) {
    if (m.productId !== params.product.id) continue;
    const ts = new Date(m.createdAt).getTime();
    if (Number.isNaN(ts) || ts < windowStartMs || ts > now.getTime() + 60_000) {
      continue;
    }
    if (m.type === "sale") {
      soldQty += Math.abs(m.rawQuantity || m.quantityDelta);
    } else if (m.type === "usage") {
      usedQty += Math.abs(m.rawQuantity || m.quantityDelta);
    }
    if (m.afterStock <= 0) {
      zeroStockDateSet.add(m.createdAt.slice(0, 10));
    }
  }

  // EC-SHP-07: Nếu hiện đang hết hàng (stock = 0) thì tính thêm ngày hôm nay vào ngày hết hàng
  if (currentStock === 0) {
    zeroStockDateSet.add(now.toISOString().slice(0, 10));
  }

  const outOfStockDays = Math.min(periodDays - 1, zeroStockDateSet.size);
  const inStockDays = Math.max(1, periodDays - outOfStockDays);
  const totalConsumedQty = soldQty + usedQty;
  const dailyVelocity = totalConsumedQty / inStockDays;
  const targetStock = Math.ceil(dailyVelocity * (leadTimeDays + reserveDays));

  const suggestedQty = params.product.isHidden
    ? 0
    : Math.max(0, targetStock - currentStock - inTransitQty);

  const isBelowSafetyFloor = !params.product.isHidden && currentStock < 5;

  return {
    productId: params.product.id,
    productName: params.product.name,
    supplierName: params.supplierName,
    periodDays,
    inStockDays,
    soldQty,
    usedQty,
    totalConsumedQty,
    dailyVelocity,
    leadTimeDays,
    reserveDays,
    currentStock,
    inTransitQty,
    targetStock,
    suggestedQty,
    isBelowSafetyFloor,
    needsReorder: !params.product.isHidden && suggestedQty > 0,
  };
}

export interface GroupedSupplierReorderBatch {
  supplierName: string;
  items: Array<{
    product: ExtendedProduct;
    suggestion: ProductReorderSuggestion;
    recommendedOrderQty: number;
  }>;
  estimatedTotalCost: number;
}

/**
 * Gom toàn bộ sản phẩm cần nhập (`suggestedQty > 0`) theo đúng NCC mặc định để tạo PO multi-line 1 chạm.
 */
export function groupReorderProductsBySupplier(
  products: ExtendedProduct[],
  suggestionsByProductId: Record<string, ProductReorderSuggestion>
): GroupedSupplierReorderBatch[] {
  const bySupplier = new Map<string, GroupedSupplierReorderBatch>();

  for (const prod of products) {
    const sug = suggestionsByProductId[prod.id];
    if (!sug || !sug.needsReorder || sug.suggestedQty <= 0) continue;
    const qty = sug.suggestedQty;
    const unitCost = prod.costPrice ?? Math.round((prod.price || 100000) * 0.65);

    const existing = bySupplier.get(sug.supplierName);
    if (existing) {
      existing.items.push({
        product: prod,
        suggestion: sug,
        recommendedOrderQty: qty,
      });
      existing.estimatedTotalCost += qty * unitCost;
    } else {
      bySupplier.set(sug.supplierName, {
        supplierName: sug.supplierName,
        items: [{ product: prod, suggestion: sug, recommendedOrderQty: qty }],
        estimatedTotalCost: qty * unitCost,
      });
    }
  }

  return Array.from(bySupplier.values()).sort(
    (a, b) => b.items.length - a.items.length
  );
}

export interface OrderSkuStockPreview {
  productId: string;
  productName: string;
  requiredQty: number;
  currentStock: number;
  afterStock: number;
  insufficient: boolean;
  matchedInCatalog: boolean;
  shortageReason?: "not_in_warehouse" | "hidden" | "insufficient_stock";
}

export interface OrderPackingEligibility {
  canPack: boolean;
  alreadyDeducted: boolean;
  awaitingPrepayment: boolean;
  shortages: OrderSkuStockPreview[];
  previewLines: OrderSkuStockPreview[];
}

export function isOrderAwaitingPrepayment(
  order: Partial<Pick<CustomerOrder, "paymentMethod" | "paymentStatus">> | null | undefined
): boolean {
  if (!order) return false;
  return (
    order.paymentMethod === "Banking" &&
    String(order.paymentStatus || "").toUpperCase() !== "PAID"
  );
}

/**
 * BR-SHP-02 / EC-SHP-01:
 * Kiểm tra thanh toán trả trước (nếu BankingOnline phải PAID) và số lượng từng SKU trong kho
 * trước khi chuyển đơn Shop sang `Đang đóng gói (packing)`.
 * Chặn tuyệt đối nếu: đơn trả trước chưa thanh toán, sản phẩm không tồn tại trong kho, đã ngừng kinh doanh (isHidden),
 * hoặc số lượng trong kho < tổng SL cần xuất.
 */
export function evaluateOrderPackingEligibility(
  order: Pick<CustomerOrder, "items" | "stockDeducted"> &
    Partial<Pick<CustomerOrder, "paymentMethod" | "paymentStatus">>,
  products: ExtendedProduct[]
): OrderPackingEligibility {
  const alreadyDeducted = Boolean(order.stockDeducted);
  const awaitingPrepayment = isOrderAwaitingPrepayment(order);

  // Gom tổng số lượng đặt theo từng SKU để tránh lọt khi đơn có 2 dòng cùng sản phẩm
  const aggregated = new Map<
    string,
    {
      matched: ExtendedProduct | undefined;
      productId: string;
      productName: string;
      requiredQty: number;
    }
  >();

  for (const item of order.items) {
    const matched = products.find(
      (p) =>
        (item.productId && p.id === item.productId) ||
        p.name.trim().toLowerCase() === item.productName.trim().toLowerCase()
    );
    const key =
      matched?.id ||
      item.productId ||
      `unmatched:${item.productName.trim().toLowerCase()}`;
    const qty = Math.max(1, Math.trunc(item.quantity || 1));
    const existing = aggregated.get(key);
    if (existing) {
      existing.requiredQty += qty;
    } else {
      aggregated.set(key, {
        matched,
        productId: matched?.id || item.productId || item.productName,
        productName: matched?.name || item.productName,
        requiredQty: qty,
      });
    }
  }

  const previewLines: OrderSkuStockPreview[] = Array.from(
    aggregated.values()
  ).map(({ matched, productId, productName, requiredQty }) => {
    const currentStock = matched ? Math.max(0, matched.stock ?? 0) : 0;
    const afterStock = alreadyDeducted
      ? currentStock
      : currentStock - requiredQty;

    let shortageReason: OrderSkuStockPreview["shortageReason"];
    if (!alreadyDeducted) {
      if (!matched) {
        shortageReason = "not_in_warehouse";
      } else if (matched.isHidden) {
        shortageReason = "hidden";
      } else if (currentStock < requiredQty) {
        shortageReason = "insufficient_stock";
      }
    }

    return {
      productId,
      productName,
      requiredQty,
      currentStock,
      afterStock: Math.max(0, afterStock),
      insufficient: Boolean(shortageReason),
      matchedInCatalog: Boolean(matched),
      shortageReason,
    };
  });

  const shortages = previewLines.filter((l) => l.insufficient);
  return {
    canPack: shortages.length === 0 && !awaitingPrepayment,
    alreadyDeducted,
    awaitingPrepayment,
    shortages,
    previewLines,
  };
}

export interface ReturnSkuStockPreview {
  productId: string;
  productName: string;
  returnQty: number;
  currentStock: number;
  deltaStock: number;
  afterStock: number;
}

/**
 * BR-SHP-03 / EC-SHP-03:
 * Xem trước chính xác biến động tồn từng SKU khi QL duyệt Đổi trả (`restock_sellable` vs `defective_writeoff`).
 */
export function evaluateReturnStockPreview(
  returnReq: Pick<ReturnRefundRequest, "productName" | "orderCode">,
  order: Pick<CustomerOrder, "items"> | undefined | null,
  products: ExtendedProduct[],
  disposition: ReturnStockDisposition
): ReturnSkuStockPreview[] {
  const isResellable = disposition === "restock_sellable";

  if (order && order.items.length > 0) {
    // Ưu tiên khớp dòng món cụ thể theo productName nếu có; nếu không thì áp trên toàn bộ món của đơn
    const reqNameLower = (returnReq.productName || "").trim().toLowerCase();
    const matchedOrderItems = order.items.filter((it) => {
      const n = it.productName.trim().toLowerCase();
      return reqNameLower.includes(n) || n.includes(reqNameLower);
    });
    const targetItems =
      matchedOrderItems.length > 0 ? matchedOrderItems : order.items;

    return targetItems.map((it) => {
      const prod = products.find(
        (p) =>
          (it.productId && p.id === it.productId) ||
          p.name.trim().toLowerCase() === it.productName.trim().toLowerCase()
      );
      const currentStock = prod ? Math.max(0, prod.stock ?? 0) : 0;
      const qty = Math.max(1, Math.trunc(it.quantity || 1));
      const deltaStock = isResellable ? qty : 0;
      return {
        productId: prod?.id || it.productId || it.productName,
        productName: prod?.name || it.productName,
        returnQty: qty,
        currentStock,
        deltaStock,
        afterStock: currentStock + deltaStock,
      };
    });
  }

  // Fallback nếu không tìm thấy đơn gốc (vd: đơn mẫu RET-2026-001)
  const prod = products.find(
    (p) =>
      p.name.trim().toLowerCase() ===
        returnReq.productName.trim().toLowerCase() ||
      returnReq.productName
        .trim()
        .toLowerCase()
        .includes(p.name.trim().toLowerCase())
  );
  const currentStock = prod ? Math.max(0, prod.stock ?? 0) : 0;
  const deltaStock = isResellable ? 1 : 0;
  return [
    {
      productId: prod?.id || returnReq.productName,
      productName: prod?.name || returnReq.productName,
      returnQty: 1,
      currentStock,
      deltaStock,
      afterStock: currentStock + deltaStock,
    },
  ];
}

/**
 * Xác định phương thức giao nhận đơn Shop (`delivery` vs `pickup`).
 */
export function inferOrderFulfillmentMethod(
  order: Pick<CustomerOrder, "fulfillmentMethod" | "shippingAddress">
): "delivery" | "pickup" {
  if (order.fulfillmentMethod === "pickup" || order.fulfillmentMethod === "delivery") {
    return order.fulfillmentMethod;
  }
  const addr = (order.shippingAddress || "").toLowerCase();
  if (
    addr.includes("tại quầy") ||
    addr.includes("tại phòng khám") ||
    addr.includes("quầy phòng khám") ||
    addr.includes("pickup")
  ) {
    return "pickup";
  }
  return "delivery";
}

/**
 * Kiểm soát số lượng đặt nhập ngay lúc Quản lý tạo/sửa đơn:
 * không cho đặt sản phẩm NCC đang tạm ngưng hoặc vượt số lượng sẵn có tại NCC.
 */
export function validatePoLineAgainstSupplierStock(
  requestedQty: number,
  supplierStock: number,
  supplyStatus?: "available" | "low_stock" | "discontinued"
): { ok: boolean; reason?: string; maxAllowed: number } {
  const safeStock = Math.max(0, Math.trunc(supplierStock));
  if (supplyStatus === "discontinued") {
    return {
      ok: false,
      maxAllowed: 0,
      reason: "Sản phẩm đang được NCC đánh dấu Tạm ngưng cung cấp.",
    };
  }
  if (safeStock <= 0) {
    return {
      ok: false,
      maxAllowed: 0,
      reason: "NCC hiện đã hết hàng cho sản phẩm này (0 sản phẩm sẵn có).",
    };
  }
  if (!Number.isInteger(requestedQty) || requestedQty <= 0) {
    return {
      ok: false,
      maxAllowed: safeStock,
      reason: "Số lượng đặt phải là số nguyên lớn hơn 0.",
    };
  }
  if (requestedQty > safeStock) {
    return {
      ok: false,
      maxAllowed: safeStock,
      reason: `NCC hiện chỉ còn ${safeStock} sản phẩm — không thể đặt vượt quá số lượng sẵn có tại NCC.`,
    };
  }
  return { ok: true, maxAllowed: safeStock };
}

/**
 * Guard Cổng Nhà cung cấp (`/supplier`):
 * Cho phép bấm giao hàng khi `supplier_confirmed` (đợt 1) hoặc `received_partial` (giao bù đợt sau).
 */
export function canSupplierStartDelivery(
  po: Pick<PurchaseOrder, "status">
): { allowed: boolean; reason?: string } {
  if (po.status === "supplier_confirmed" || po.status === "received_partial") {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: "Đơn hàng chưa ở trạng thái được phép xuất giao hàng.",
  };
}

export interface PoLineReceiveInput {
  productId: string;
  batchGoodQty: number;
  batchDefectiveQty: number;
}

export interface PoMultiLineReceiveResult {
  ok: boolean;
  error?: string;
  nextStatus: PurchaseOrderStatus;
  updatedLines: PurchaseOrderLine[];
  totalBatchGood: number;
  totalBatchDefective: number;
  totalRemainingAfter: number;
}

/**
 * BR-SHP-06 / EC-SHP-06:
 * Kiểm đếm Nhập kho PO đa dòng (hỗ trợ nhiều đợt backorder + tách SL Đạt chuẩn vs Hàng lỗi 0 tồn).
 */
export function computePoMultiLineReceiveOutcome(
  po: PurchaseOrder,
  inputs: PoLineReceiveInput[],
  shortageResolution: "wait_backorder" | "close_short"
): PoMultiLineReceiveResult {
  if (po.status !== "delivering" && po.status !== "received_at_dock" && po.status !== "received_partial") {
    return {
      ok: false,
      error: "Chỉ được kiểm đếm nhập kho khi đơn hàng đang giao, đã nhận tại kho hoặc đang chờ giao bù.",
      nextStatus: po.status,
      updatedLines: po.lines,
      totalBatchGood: 0,
      totalBatchDefective: 0,
      totalRemainingAfter: 0,
    };
  }

  let totalBatchGood = 0;
  let totalBatchDefective = 0;
  let totalRemainingAfter = 0;
  const updatedLines: PurchaseOrderLine[] = [];

  for (const line of po.lines) {
    const inp = inputs.find((i) => i.productId === line.productId);
    const expected = line.confirmedQuantity ?? line.quantity;
    const prevGood = line.receivedQuantity ?? 0;
    const prevDef = line.receivedDefectiveQuantity ?? 0;
    const remainingBefore = Math.max(0, expected - prevGood - prevDef);

    const batchGood = Math.max(0, Math.trunc(inp?.batchGoodQty ?? remainingBefore));
    const batchDef = Math.max(0, Math.trunc(inp?.batchDefectiveQty ?? 0));

    if (batchGood + batchDef > remainingBefore) {
      return {
        ok: false,
        error: `Mặt hàng "${line.productName}": Tổng SL đạt (${batchGood}) + SL lỗi (${batchDef}) vượt quá phần còn lại phải nhận (${remainingBefore}).`,
        nextStatus: po.status,
        updatedLines: po.lines,
        totalBatchGood: 0,
        totalBatchDefective: 0,
        totalRemainingAfter: 0,
      };
    }

    const nextGood = prevGood + batchGood;
    const nextDef = prevDef + batchDef;
    const remainingAfter = Math.max(0, expected - nextGood - nextDef);

    totalBatchGood += batchGood;
    totalBatchDefective += batchDef;
    totalRemainingAfter += remainingAfter;

    updatedLines.push({
      ...line,
      receivedQuantity: nextGood,
      receivedDefectiveQuantity: nextDef,
    });
  }

  let nextStatus: PurchaseOrderStatus = "received";
  if (totalRemainingAfter > 0) {
    nextStatus =
      shortageResolution === "close_short" ? "closed_short" : "received_partial";
  }

  return {
    ok: true,
    nextStatus,
    updatedLines,
    totalBatchGood,
    totalBatchDefective,
    totalRemainingAfter,
  };
}
