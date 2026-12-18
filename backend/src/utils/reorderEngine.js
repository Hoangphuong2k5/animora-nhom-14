// Author: Animora Team (Group 14)
// Pure SSOT Engine cho Module Gợi ý Nhập hàng (BR-RST-01 .. BR-RST-12 / EC-RST-01 .. EC-RST-14)

const UTC7_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const OPEN_PO_IN_TRANSIT_STATUSES = new Set([
  'SENT',
  'SUPPLIER_CONFIRMED',
  'SUPPLIER_ADJUSTED',
  'SHIPPING',
  'DELIVERING',
  'RECEIVED',
  'PARTIALLY_STOCKED',
]);

export const DEFAULT_REORDER_SETTINGS = Object.freeze({
  defaultPeriodDays: 14,
  defaultReserveDays: 7,
  defaultMinStockRx: 5,
  defaultMinStockRetail: 3,
});

/**
 * Chuyển timestamp bất kỳ về ngày địa phương YYYY-MM-DD (UTC+7 / Asia/Ho_Chi_Minh).
 * Tránh lệch ngày lúc 00:00-07:00 sáng giờ VN (EC-RST-14).
 */
export function toUtc7DateKey(input) {
  if (!input) return '';
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  const shifted = new Date(date.getTime() + UTC7_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Tạo mảng P ngày liên tiếp kết thúc tại ngày hôm nay (UTC+7): [T - P + 1, ..., T].
 */
export function buildUtc7PeriodDateKeys(periodDays, now = new Date()) {
  const safePeriod = Math.max(1, Math.trunc(Number(periodDays) || 14));
  const todayKey = toUtc7DateKey(now);
  const [y, m, d] = todayKey.split('-').map(Number);
  const todayUtcMidnight = Date.UTC(y, m - 1, d);
  const keys = [];
  for (let i = safePeriod - 1; i >= 0; i -= 1) {
    const dt = new Date(todayUtcMidnight - i * DAY_MS);
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    keys.push(`${yy}-${mm}-${dd}`);
  }
  return keys;
}

/**
 * BR-RST-01 & BR-RST-02 / EC-RST-02 & EC-RST-03:
 * Tái tạo tồn cuối mỗi ngày trong kỳ P ngày bằng cách đi ngược từ currentStock
 * dựa trên toàn bộ biến động stock_movements theo UTC+7.
 * Một ngày d được tính là "ngày còn hàng" nếu EndOfDayStock(d) > 0 HOẶC có SALE/USAGE trong ngày d.
 */
export function reconstructPeriodConsumption({
  currentStock = 0,
  movements = [],
  periodDays = 14,
  now = new Date(),
}) {
  const safeCurrentStock = Math.max(0, Math.trunc(Number(currentStock) || 0));
  const dateKeys = buildUtc7PeriodDateKeys(periodDays, now);
  const dateKeySet = new Set(dateKeys);
  const lastDateKey = dateKeys[dateKeys.length - 1];

  const netDeltaByDate = new Map();
  const soldByDate = new Map();
  const usedByDate = new Map();
  let futureDeltaAfterWindow = 0;

  for (const m of movements) {
    const key = toUtc7DateKey(m.created_at ?? m.createdAt);
    if (!key) continue;
    const delta = Number(m.quantity_delta ?? m.quantityDelta ?? 0);
    const mType = String(m.movement_type ?? m.type ?? '').toUpperCase();

    if (key > lastDateKey) {
      futureDeltaAfterWindow += delta;
      continue;
    }
    if (!dateKeySet.has(key)) continue;

    netDeltaByDate.set(key, (netDeltaByDate.get(key) || 0) + delta);
    if (mType === 'SALE') {
      soldByDate.set(key, (soldByDate.get(key) || 0) + Math.abs(delta));
    } else if (mType === 'USAGE') {
      usedByDate.set(key, (usedByDate.get(key) || 0) + Math.abs(delta));
    }
  }

  let runningEndOfDayStock = safeCurrentStock - futureDeltaAfterWindow;
  let inStockDayCount = 0;
  let soldQty = 0;
  let usedQty = 0;

  // Đi ngược từ ngày cuối kỳ (hôm nay) về ngày đầu kỳ
  for (let i = dateKeys.length - 1; i >= 0; i -= 1) {
    const dayKey = dateKeys[i];
    const daySold = soldByDate.get(dayKey) || 0;
    const dayUsed = usedByDate.get(dayKey) || 0;
    const dayDelta = netDeltaByDate.get(dayKey) || 0;

    soldQty += daySold;
    usedQty += dayUsed;

    if (runningEndOfDayStock > 0 || daySold + dayUsed > 0) {
      inStockDayCount += 1;
    }

    // Tồn cuối ngày trước = tồn cuối ngày hiện tại - biến động ròng trong ngày hiện tại
    runningEndOfDayStock -= dayDelta;
  }

  const outOfStockDays = Math.max(0, dateKeys.length - inStockDayCount);
  const inStockDays = Math.max(1, inStockDayCount);
  const totalConsumedQty = soldQty + usedQty;

  return {
    periodDays: dateKeys.length,
    inStockDays,
    outOfStockDays,
    soldQty,
    usedQty,
    totalConsumedQty,
  };
}

/**
 * Chuẩn hóa 4 tham số mặc định từ dbo.system_settings.
 */
export function parseReorderSettings(settingsRows = []) {
  const map = new Map();
  for (const row of settingsRows) {
    if (row?.setting_key) {
      map.set(String(row.setting_key), String(row.setting_value ?? ''));
    }
  }

  const rawPeriod = Number(map.get('inventory.reorder_default_period_days'));
  const defaultPeriodDays = [7, 14, 30].includes(rawPeriod)
    ? rawPeriod
    : DEFAULT_REORDER_SETTINGS.defaultPeriodDays;

  const rawReserve = Number(map.get('inventory.reorder_default_reserve_days'));
  const defaultReserveDays =
    Number.isFinite(rawReserve) && rawReserve >= 1 && rawReserve <= 60
      ? Math.trunc(rawReserve)
      : DEFAULT_REORDER_SETTINGS.defaultReserveDays;

  const rawMinRx = Number(map.get('inventory.default_min_stock_rx'));
  const defaultMinStockRx =
    Number.isFinite(rawMinRx) && rawMinRx >= 0 && rawMinRx <= 500
      ? Math.trunc(rawMinRx)
      : DEFAULT_REORDER_SETTINGS.defaultMinStockRx;

  const rawMinRetail = Number(map.get('inventory.default_min_stock_retail'));
  const defaultMinStockRetail =
    Number.isFinite(rawMinRetail) && rawMinRetail >= 0 && rawMinRetail <= 500
      ? Math.trunc(rawMinRetail)
      : DEFAULT_REORDER_SETTINGS.defaultMinStockRetail;

  return {
    defaultPeriodDays,
    defaultReserveDays,
    defaultMinStockRx,
    defaultMinStockRetail,
  };
}

const STATUS_SORT_PRIORITY = {
  CRITICAL: 0,
  REORDER: 1,
  IN_TRANSIT: 2,
  SUFFICIENT: 3,
  HIDDEN: 4,
};

/**
 * Tính toán toàn bộ danh sách Gợi ý nhập hàng SSOT + thống kê tổng hợp.
 */
export function computeInventoryReorderReport({
  products = [],
  movements = [],
  openPoItems = [],
  openDraftPoItems = [],
  approvedProposals = [],
  settingsRows = [],
  periodDaysOverride = null,
  reserveDaysOverride = null,
  includeHidden = false,
  now = new Date(),
}) {
  const defaults = parseReorderSettings(settingsRows);
  const periodDays =
    periodDaysOverride && [7, 14, 30].includes(Number(periodDaysOverride))
      ? Number(periodDaysOverride)
      : defaults.defaultPeriodDays;

  const hasReserveOverride =
    reserveDaysOverride !== null &&
    reserveDaysOverride !== undefined &&
    Number.isFinite(Number(reserveDaysOverride)) &&
    Number(reserveDaysOverride) >= 1;
  const globalReserveDays = hasReserveOverride
    ? Math.trunc(Number(reserveDaysOverride))
    : defaults.defaultReserveDays;

  // Group movements by product_id
  const movementsByProduct = new Map();
  for (const m of movements) {
    const pid = Number(m.product_id);
    if (!movementsByProduct.has(pid)) movementsByProduct.set(pid, []);
    movementsByProduct.get(pid).push(m);
  }

  // Compute in-transit PO quantity by product_id (EC-RST-04, EC-RST-05, EC-RST-06)
  const inTransitByProduct = new Map();
  for (const poi of openPoItems) {
    const status = String(poi.po_status || '').toUpperCase();
    if (!OPEN_PO_IN_TRANSIT_STATUSES.has(status)) continue;
    const pid = Number(poi.product_id);
    const expected =
      poi.supplier_confirmed_quantity !== null &&
      poi.supplier_confirmed_quantity !== undefined
        ? Number(poi.supplier_confirmed_quantity)
        : Number(poi.ordered_quantity || 0);
    const handled =
      Number(poi.received_good_quantity || 0) +
      Number(poi.received_defective_quantity || 0);
    const remaining = Math.max(0, expected - handled);
    if (remaining > 0) {
      inTransitByProduct.set(pid, (inTransitByProduct.get(pid) || 0) + remaining);
    }
  }

  // Group open DRAFT POs by product_id (BR-RST-09 / EC-RST-12)
  const draftsByProduct = new Map();
  for (const d of openDraftPoItems) {
    const pid = Number(d.product_id);
    if (!draftsByProduct.has(pid)) draftsByProduct.set(pid, []);
    draftsByProduct.get(pid).push({
      po_id: Number(d.po_id),
      po_code: String(d.po_code || `PO-${d.po_id}`),
      supplier_id: Number(d.supplier_id),
      ordered_quantity: Number(d.ordered_quantity || 0),
    });
  }

  // Group APPROVED RESTOCK proposals (linked_po_id IS NULL) by product_id (BR-RST-07 / EC-RST-08..09)
  const proposalsByProduct = new Map();
  for (const prop of approvedProposals) {
    if (
      String(prop.proposal_type || '').toUpperCase() !== 'RESTOCK' ||
      String(prop.proposal_status || '').toUpperCase() !== 'APPROVED' ||
      prop.linked_po_id
    ) {
      continue;
    }
    const pid = Number(prop.product_id);
    if (!pid) continue;
    if (!proposalsByProduct.has(pid)) proposalsByProduct.set(pid, []);
    proposalsByProduct.get(pid).push({
      proposal_id: Number(prop.proposal_id),
      proposal_code: String(prop.proposal_code || `PRP-${prop.proposal_id}`),
      doctor_name: prop.doctor_name || 'Bác sĩ',
      proposed_quantity: Math.max(0, Number(prop.proposed_quantity || 0)),
      reason: prop.reason || '',
    });
  }

  const items = [];
  let totalActiveProducts = 0;
  let criticalCount = 0;
  let reorderCount = 0;
  let inTransitCount = 0;
  let sufficientCount = 0;
  let lowStockCount = 0;
  let approvedProposalSkuCount = 0;
  let supplierBlockedCount = 0;

  for (const p of products) {
    const productId = Number(p.product_id);
    const isHidden = Boolean(p.is_hidden);
    if (isHidden && !includeHidden) continue;
    if (!isHidden) totalActiveProducts += 1;

    const currentStock = Math.max(0, Math.trunc(Number(p.stock_quantity || 0)));
    const defectiveQuantity = Math.max(0, Math.trunc(Number(p.defective_quantity || 0)));
    const pType = String(p.product_type || 'RETAIL').toUpperCase();
    const isRxOrVac =
      Boolean(p.requires_prescription) || pType === 'MEDICINE' || pType === 'VACCINE';

    const minStockThreshold =
      p.min_stock_threshold !== null && p.min_stock_threshold !== undefined
        ? Math.max(0, Math.trunc(Number(p.min_stock_threshold)))
        : isRxOrVac
          ? defaults.defaultMinStockRx
          : defaults.defaultMinStockRetail;

    const leadTimeDays = Math.max(
      1,
      Math.trunc(
        Number(p.catalog_lead_time_days ?? p.lead_time_days ?? 3)
      )
    );
    const reserveDays = hasReserveOverride
      ? globalReserveDays
      : Math.max(
          1,
          Math.trunc(Number(p.safety_stock_days ?? defaults.defaultReserveDays))
        );

    const periodStats = reconstructPeriodConsumption({
      currentStock,
      movements: movementsByProduct.get(productId) || [],
      periodDays,
      now,
    });

    const exactVelocity = periodStats.totalConsumedQty / periodStats.inStockDays;
    const dailyVelocity = Number(exactVelocity.toFixed(2));
    const velocityTargetStock = Math.ceil(exactVelocity * (leadTimeDays + reserveDays));
    const targetStock = Math.max(velocityTargetStock, minStockThreshold);
    const inTransitQty = inTransitByProduct.get(productId) || 0;

    const formulaSuggestedQty = isHidden
      ? 0
      : Math.max(0, targetStock - currentStock - inTransitQty);

    const productProposals = proposalsByProduct.get(productId) || [];
    const approvedProposalQty = productProposals.reduce(
      (sum, pr) => sum + pr.proposed_quantity,
      0
    );

    const suggestedQty = isHidden
      ? 0
      : Math.max(formulaSuggestedQty, approvedProposalQty);

    let reorderStatus = 'SUFFICIENT';
    if (isHidden) {
      reorderStatus = 'HIDDEN';
    } else if (suggestedQty > 0 && (currentStock === 0 || currentStock < minStockThreshold)) {
      reorderStatus = 'CRITICAL';
    } else if (suggestedQty > 0) {
      reorderStatus = 'REORDER';
    } else if (
      inTransitQty > 0 &&
      (currentStock < targetStock || currentStock < minStockThreshold)
    ) {
      reorderStatus = 'IN_TRANSIT';
    }

    const defaultSupplierId = p.default_supplier_id ? Number(p.default_supplier_id) : null;
    const supplierName = p.supplier_name || (defaultSupplierId ? `NCC #${defaultSupplierId}` : 'Chưa gắn NCC');
    const supplierIsActive = Boolean(defaultSupplierId) && Boolean(p.supplier_is_active ?? true);
    const supplyStatus = defaultSupplierId
      ? String(p.supply_status || 'AVAILABLE').toUpperCase()
      : 'UNASSIGNED';
    const supplierAvailableStock = defaultSupplierId
      ? Math.max(0, Math.trunc(Number(p.supplier_available_stock ?? 0)))
      : 0;
    const unitPrice = Number(p.unit_price || 0);
    const supplierUnitCost = Number(
      p.supplier_unit_cost ?? p.cost_price ?? Math.round(unitPrice * 0.65)
    );
    const supplierCanFulfill =
      supplierIsActive &&
      supplyStatus !== 'DISCONTINUED' &&
      supplyStatus !== 'UNASSIGNED' &&
      supplierAvailableStock > 0;
    const maxOrderableQty = supplierCanFulfill ? supplierAvailableStock : 0;
    const supplierShortfall = suggestedQty > 0 && suggestedQty > maxOrderableQty;

    const openDraftPos = draftsByProduct.get(productId) || [];

    if (!isHidden) {
      if (currentStock < minStockThreshold) lowStockCount += 1;
      if (reorderStatus === 'CRITICAL') criticalCount += 1;
      else if (reorderStatus === 'REORDER') reorderCount += 1;
      else if (reorderStatus === 'IN_TRANSIT') inTransitCount += 1;
      else sufficientCount += 1;
      if (approvedProposalQty > 0) approvedProposalSkuCount += 1;
      if (suggestedQty > 0 && (!supplierCanFulfill || supplierShortfall)) {
        supplierBlockedCount += 1;
      }
    }

    items.push({
      product_id: productId,
      sku: p.sku,
      product_code: p.product_code,
      product_name: p.product_name,
      category_name: p.category_name || '',
      product_type: pType,
      unit_name: p.unit_name || 'Đơn vị',
      unit_price: unitPrice,
      cost_price: Number(p.cost_price ?? supplierUnitCost),
      requires_prescription: Boolean(p.requires_prescription),
      is_hidden: isHidden,
      stock_quantity: currentStock,
      defective_quantity: defectiveQuantity,
      min_stock_threshold: minStockThreshold,
      lead_time_days: leadTimeDays,
      safety_stock_days: reserveDays,
      period_days: periodStats.periodDays,
      in_stock_days: periodStats.inStockDays,
      out_of_stock_days: periodStats.outOfStockDays,
      sold_qty: periodStats.soldQty,
      used_qty: periodStats.usedQty,
      total_consumed_qty: periodStats.totalConsumedQty,
      daily_velocity: dailyVelocity,
      velocity_target_stock: velocityTargetStock,
      target_stock: targetStock,
      in_transit_qty: inTransitQty,
      formula_suggested_qty: formulaSuggestedQty,
      approved_proposal_qty: approvedProposalQty,
      approved_proposals: productProposals,
      suggested_reorder_qty: suggestedQty,
      // Keep alias for backward-compatibility with existing API consumers/tests
      suggested_reorder_quantity: suggestedQty,
      reorder_status: reorderStatus,
      needs_reorder: !isHidden && suggestedQty > 0,
      is_below_min_floor: !isHidden && currentStock < minStockThreshold,
      default_supplier_id: defaultSupplierId,
      supplier_name: supplierName,
      supplier_is_active: supplierIsActive,
      supplier_available_stock: supplierAvailableStock,
      supplier_unit_cost: supplierUnitCost,
      supply_status: supplyStatus,
      supplier_can_fulfill: supplierCanFulfill,
      max_orderable_qty: maxOrderableQty,
      supplier_shortfall: supplierShortfall,
      estimated_order_cost: suggestedQty * supplierUnitCost,
      open_draft_pos: openDraftPos,
    });
  }

  items.sort((a, b) => {
    const pDiff =
      (STATUS_SORT_PRIORITY[a.reorder_status] ?? 9) -
      (STATUS_SORT_PRIORITY[b.reorder_status] ?? 9);
    if (pDiff !== 0) return pDiff;
    if (b.suggested_reorder_qty !== a.suggested_reorder_qty) {
      return b.suggested_reorder_qty - a.suggested_reorder_qty;
    }
    if (a.stock_quantity !== b.stock_quantity) {
      return a.stock_quantity - b.stock_quantity;
    }
    return a.product_id - b.product_id;
  });

  return {
    items,
    summary: {
      total_active_products: totalActiveProducts,
      critical_count: criticalCount,
      reorder_count: reorderCount,
      total_needs_reorder_count: criticalCount + reorderCount,
      in_transit_count: inTransitCount,
      sufficient_count: sufficientCount,
      low_stock_count: lowStockCount,
      approved_proposal_sku_count: approvedProposalSkuCount,
      supplier_blocked_count: supplierBlockedCount,
      effective_period_days: periodDays,
      effective_reserve_days: globalReserveDays,
      defaults,
    },
  };
}
