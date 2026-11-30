import type {
  CustomerOrder,
  ReturnRefundRequest,
  ShopOrderStatus,
} from '@/types/order.type';
import type { UserAccount } from '@/types/animora.type';
import { cleanBookingPhoneDigits } from '@/data/serviceBookingData';
import { initialProducts } from '@/data/mockData';
import { safeGetStorage, safeSetStorage } from './cartLogic';
import { revertVoucherUsageInStorage } from './voucherSync';
import { appendStockMovementsBatch } from './stockLedger';

export const ORDERS_STORAGE_KEY = 'animora_shop_orders_v2';
export const RETURNS_STORAGE_KEY = 'animora_shop_returns_v2';
export const ORDERS_SYNC_EVENT = 'animora_orders_sync';
const SHOP_PRODUCTS_STORAGE_KEY = 'animora_shop_products_v2';
const MEDICINE_BOX_SYNC_EVENT_NAME = 'animora_medicine_box_sync';

export const SAMPLE_SHOP_ORDERS: CustomerOrder[] = [
  {
    id: 'ord-1',
    orderCode: 'ORD-94821',
    userId: 'user-demo-owner',
    customerName: 'Phan Thị Đinh Thùy',
    phone: '0337203332',
    email: 'phanthidinhthuy6@gmail.com',
    shippingAddress: 'Toà S2.05 Vinhome Grand Park, TP. Thủ Đức',
    items: [
      {
        productId: 'prod-1',
        productName: 'Hạt Royal Canin Mini Adult (2kg)',
        quantity: 1,
        price: 340000,
      },
      {
        productId: 'prod-2',
        productName: 'Pate Monge Cá Hồi & Lê (100g)',
        quantity: 4,
        price: 35000,
      },
    ],
    totalAmount: 480000,
    paymentMethod: 'COD',
    fulfillmentMethod: 'delivery',
    stockDeducted: true,
    status: 'shipping',
    createdAt: '2026-11-03 10:24',
    packingAt: '2026-11-03 11:05',
    shippingAt: '2026-11-03 14:20',
  },
  {
    id: 'ord-2',
    orderCode: 'ORD-94822',
    customerName: 'Nguyễn Minh Anh',
    phone: '0901234567',
    email: 'minhanh@animora.vn',
    shippingAddress: 'Nhận tại quầy phòng khám Animora — 128 Nguyễn Trãi, Q.1',
    items: [
      {
        productId: 'prod-1',
        productName: 'Hạt NutriPet hữu cơ đa loài (2kg)',
        quantity: 2,
        price: 320000,
      },
      {
        productId: 'prod-6',
        productName: 'Sữa tắm thảo mộc yến mạch và oải hương Botanica Spa (500ml)',
        quantity: 1,
        price: 250000,
      },
    ],
    totalAmount: 890000,
    paymentMethod: 'Banking',
    fulfillmentMethod: 'pickup',
    stockDeducted: false,
    status: 'pending',
    createdAt: '2026-11-23 11:40',
  },
  {
    id: 'ord-3',
    orderCode: 'ORD-94819',
    userId: 'user-demo-owner',
    customerName: 'Phan Thị Đinh Thùy',
    phone: '0337203332',
    email: 'phanthidinhthuy6@gmail.com',
    shippingAddress: '128 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP.HCM',
    items: [
      {
        productId: 'prod-3',
        productName: 'Pate tươi gà và bí đỏ Animora Fresh (400g)',
        quantity: 2,
        price: 85000,
      },
      {
        productId: 'prod-6',
        productName: 'Sữa tắm thảo mộc yến mạch và oải hương Botanica Spa (500ml)',
        quantity: 1,
        price: 230000,
      },
    ],
    totalAmount: 400000,
    paymentMethod: 'COD',
    fulfillmentMethod: 'delivery',
    stockDeducted: true,
    status: 'delivered',
    createdAt: '2026-11-21 15:10',
    packingAt: '2026-11-21 16:00',
    shippingAt: '2026-11-22 08:30',
    deliveredAt: '2026-11-22 15:45',
  },
];

export const SAMPLE_RETURN_REQUESTS: ReturnRefundRequest[] = [
  {
    id: 'ret-1',
    requestCode: 'RET-2026-001',
    orderCode: 'ORD-94815',
    customerName: 'Vũ Hải Đăng',
    phone: '0944112233',
    productName: 'Bao Hạt Purina Pro Plan Vị Cá Hồi 2.5kg',
    reason:
      'Bao bì bị rách góc trong quá trình đơn vị vận chuyển giao tới, hạt bị đổ ra ngoài.',
    refundAmount: 420000,
    status: 'pending',
    createdAt: '2026-11-03 09:15',
  },
  {
    id: 'ret-2',
    requestCode: 'RET-2026-002',
    orderCode: 'ORD-94808',
    customerName: 'Đinh Thúy Hà',
    phone: '0918889900',
    productName: 'Áo Len Mùa Đông Thú Cưng Size L',
    reason:
      'Nhầm size bé cưng (bé nặng 8kg mặc chật), muốn đổi sang size XL hoặc hoàn tiền.',
    refundAmount: 180000,
    status: 'pending',
    createdAt: '2026-11-02 16:30',
  },
];

function dispatchOrdersSync(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ORDERS_SYNC_EVENT));
  }
}

function migrateLegacySampleOrders(orders: CustomerOrder[]): {
  migrated: CustomerOrder[];
  changed: boolean;
} {
  const sampleByCode = new Map(
    SAMPLE_SHOP_ORDERS.map((o) => [o.orderCode.toUpperCase(), o])
  );
  let changed = false;
  const migrated = orders.map((ord) => {
    const sample = sampleByCode.get((ord.orderCode || '').toUpperCase());
    if (!sample) return ord;
    const hasLegacyItems =
      !Array.isArray(ord.items) ||
      ord.items.length === 0 ||
      ord.items.some((it) => !it.productId);
    if (!hasLegacyItems) return ord;
    changed = true;
    return {
      ...ord,
      items: sample.items,
      totalAmount: sample.totalAmount,
      fulfillmentMethod: ord.fulfillmentMethod ?? sample.fulfillmentMethod,
      stockDeducted: ord.stockDeducted ?? sample.stockDeducted,
    };
  });
  return { migrated, changed };
}

export function readOrdersFromStorage(): CustomerOrder[] {
  const saved = safeGetStorage<CustomerOrder[]>(ORDERS_STORAGE_KEY, []);
  if (Array.isArray(saved) && saved.length > 0) {
    const { migrated, changed } = migrateLegacySampleOrders(saved);
    if (changed) {
      safeSetStorage(ORDERS_STORAGE_KEY, migrated);
    }
    return migrated;
  }
  safeSetStorage(ORDERS_STORAGE_KEY, SAMPLE_SHOP_ORDERS);
  return SAMPLE_SHOP_ORDERS;
}

export function writeOrdersToStorage(orders: CustomerOrder[]): void {
  safeSetStorage(ORDERS_STORAGE_KEY, orders);
  dispatchOrdersSync();
}

/**
 * Điều chỉnh tồn kho thật trong `animora_shop_products_v2` và tùy chọn ghi thẳng Sổ cái kho (`stock_movements`).
 */
export function adjustShopProductsStockInStorage(
  items: Array<{ productId?: string; productName: string; quantity: number }>,
  direction: 'deduct' | 'restock',
  ledgerMeta?: {
    type: 'sale' | 'sale_return';
    referenceCode: string;
    referenceType: 'shop_order' | 'return_request' | 'booking_rx';
    actorName: string;
    actorRole: 'manager' | 'receptionist' | 'system';
    reason: string;
  }
): { ok: boolean; shortageNames: string[] } {
  if (typeof window === 'undefined' || items.length === 0) {
    return { ok: true, shortageNames: [] };
  }
  type StoredProd = {
    id: string;
    name: string;
    category?: string;
    spec?: string;
    stock?: number;
    isHidden?: boolean;
    badges?: string[];
    [k: string]: unknown;
  };
  const stored = safeGetStorage<StoredProd[]>(SHOP_PRODUCTS_STORAGE_KEY, []);
  const baseList: StoredProd[] =
    Array.isArray(stored) && stored.length > 0
      ? stored
      : initialProducts.map((p) => ({ ...p, stock: p.stock ?? 25 }));

  // Nếu trừ kho (`deduct`), kiểm tra mọi mặt hàng trong đơn đều tồn tại, đang bán & đủ số lượng trong kho
  if (direction === 'deduct') {
    const shortageNames: string[] = [];
    const groupedDemand = new Map<
      string,
      { prod?: StoredProd; fallbackName: string; totalQty: number }
    >();

    for (const it of items) {
      const qty = Math.max(0, Math.trunc(it.quantity || 0));
      if (qty <= 0) continue;
      const prod = baseList.find(
        (p) =>
          (it.productId && p.id === it.productId) ||
          p.name.trim().toLowerCase() === it.productName.trim().toLowerCase()
      );
      const key =
        prod?.id ||
        it.productId ||
        `unmatched:${it.productName.trim().toLowerCase()}`;
      const prev = groupedDemand.get(key);
      if (prev) {
        prev.totalQty += qty;
      } else {
        groupedDemand.set(key, {
          prod,
          fallbackName: it.productName,
          totalQty: qty,
        });
      }
    }

    for (const { prod, fallbackName, totalQty } of groupedDemand.values()) {
      if (!prod) {
        shortageNames.push(`${fallbackName} (không có trong kho)`);
        continue;
      }
      if (prod.isHidden) {
        shortageNames.push(`${prod.name} (đã ngừng kinh doanh)`);
        continue;
      }
      const currentStock = typeof prod.stock === 'number' ? Math.max(0, prod.stock) : 0;
      if (totalQty > currentStock) {
        shortageNames.push(`${prod.name} (cần ${totalQty}, còn ${currentStock})`);
      }
    }
    if (shortageNames.length > 0) {
      return { ok: false, shortageNames };
    }
  }

  let changed = false;
  const ledgerEntries: Parameters<typeof appendStockMovementsBatch>[0] = [];
  const nextProducts = baseList.map((prod) => {
    const matchedItems = items.filter(
      (it) =>
        (it.productId && it.productId === prod.id) ||
        it.productName.trim().toLowerCase() === prod.name.trim().toLowerCase()
    );
    if (matchedItems.length === 0) return prod;
    const totalQty = matchedItems.reduce((sum, it) => sum + Math.max(0, it.quantity), 0);
    if (totalQty <= 0) return prod;
    changed = true;
    const currentStock = typeof prod.stock === 'number' ? prod.stock : 25;
    const nextStock =
      direction === 'deduct'
        ? Math.max(0, currentStock - totalQty)
        : currentStock + totalQty;
    if (ledgerMeta) {
      ledgerEntries.push({
        type: ledgerMeta.type,
        productId: prod.id,
        productName: prod.name,
        category: prod.category,
        unit: prod.spec || 'đơn vị',
        quantityDelta: direction === 'deduct' ? -totalQty : totalQty,
        rawQuantity: totalQty,
        beforeStock: currentStock,
        afterStock: nextStock,
        referenceCode: ledgerMeta.referenceCode,
        referenceType: ledgerMeta.referenceType,
        actorName: ledgerMeta.actorName,
        actorRole: ledgerMeta.actorRole,
        reason: ledgerMeta.reason,
      });
    }
    const cleanedBadges = Array.isArray(prod.badges)
      ? prod.badges.filter((b) => b !== 'out_of_stock')
      : [];
    const nextBadges =
      nextStock <= 0 ? [...cleanedBadges, 'out_of_stock'] : cleanedBadges;
    return { ...prod, stock: nextStock, badges: nextBadges };
  });

  if (changed) {
    safeSetStorage(SHOP_PRODUCTS_STORAGE_KEY, nextProducts);
    window.dispatchEvent(new Event(MEDICINE_BOX_SYNC_EVENT_NAME));
    if (ledgerEntries.length > 0) {
      appendStockMovementsBatch(ledgerEntries);
    }
  }
  return { ok: true, shortageNames: [] };
}

/**
 * BR-SHP-02 (Module 6.2 & 6.3):
 * Tạo đơn Shop mới ở trạng thái `pending` — CHƯA trừ kho (`stockDeducted = false`);
 * tồn bán chỉ trừ khi Quản lý bấm "Xác nhận & Đóng gói" (`packing`).
 */
export function createCustomerOrderInStorage(order: CustomerOrder): CustomerOrder[] {
  const existing = readOrdersFromStorage();
  const normalizedOrder: CustomerOrder = {
    ...order,
    stockDeducted: order.stockDeducted ?? false,
  };
  const next = [
    normalizedOrder,
    ...existing.filter((o) => o.orderCode !== normalizedOrder.orderCode),
  ];
  writeOrdersToStorage(next);
  return next;
}

/**
 * BR-SHP-02 / EC-SHP-01:
 * Quản lý xác nhận chuyển đơn Shop từ `pending` -> `packing`:
 * kiểm tra đủ tồn từng SKU, trừ tồn bán (`Bán -`), gắn `stockDeducted = true` và ghi `stock_movements`.
 */
export function confirmOrderPackingInStorage(
  orderIdOrCode: string,
  actorName = 'Animora Manager'
): { ok: boolean; orders: CustomerOrder[]; error?: string } {
  const existing = readOrdersFromStorage();
  const target = existing.find(
    (o) =>
      o.id === orderIdOrCode ||
      o.orderCode.toUpperCase() === orderIdOrCode.toUpperCase()
  );
  if (!target) {
    return { ok: false, orders: existing, error: 'Không tìm thấy đơn hàng.' };
  }

  if (!target.stockDeducted && target.items.length > 0) {
    const stockRes = adjustShopProductsStockInStorage(target.items, 'deduct', {
      type: 'sale',
      referenceCode: target.orderCode,
      referenceType: 'shop_order',
      actorName,
      actorRole: 'manager',
      reason: `Xác nhận & Đóng gói đơn Shop ${target.orderCode} (packing)`,
    });
    if (!stockRes.ok) {
      return {
        ok: false,
        orders: existing,
        error: `Không đủ tồn kho để đóng gói: ${stockRes.shortageNames.join('; ')}.`,
      };
    }
  }

  const nowStr = formatLocalDateTimeNow();
  const next = existing.map((o) =>
    o.id === target.id
      ? {
          ...o,
          status: 'packing' as const,
          packingAt: nowStr,
          stockDeducted: true,
        }
      : o
  );
  writeOrdersToStorage(next);
  return { ok: true, orders: next };
}

function formatLocalDateTimeNow(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function updateOrderStatusInStorage(
  orderIdOrCode: string,
  nextStatus: ShopOrderStatus
): CustomerOrder[] {
  const existing = readOrdersFromStorage();
  const nowStr = formatLocalDateTimeNow();
  const next = existing.map((o) => {
    if (
      o.id !== orderIdOrCode &&
      o.orderCode.toUpperCase() !== orderIdOrCode.toUpperCase()
    ) {
      return o;
    }
    const timestampPatch: Partial<CustomerOrder> = {};
    if (nextStatus === 'packing') timestampPatch.packingAt = nowStr;
    if (nextStatus === 'shipping') timestampPatch.shippingAt = nowStr;
    if (nextStatus === 'delivered') timestampPatch.deliveredAt = nowStr;
    if (nextStatus === 'received') timestampPatch.receivedAt = nowStr;
    if (nextStatus === 'returned') timestampPatch.returnedAt = nowStr;
    if (nextStatus === 'cancelled') timestampPatch.cancelledAt = nowStr;
    return { ...o, ...timestampPatch, status: nextStatus };
  });
  writeOrdersToStorage(next);
  return next;
}

export function cancelCustomerOrderInStorage(
  orderIdOrCode: string,
  reason: string,
  actorName = 'Animora Manager'
): { ok: boolean; orders: CustomerOrder[]; restocked: boolean; reason?: string } {
  const existing = readOrdersFromStorage();
  const target = existing.find(
    (o) =>
      o.id === orderIdOrCode ||
      o.orderCode.toUpperCase() === orderIdOrCode.toUpperCase()
  );
  if (!target) {
    return {
      ok: false,
      orders: existing,
      restocked: false,
      reason: 'Không tìm thấy đơn hàng.',
    };
  }
  if (target.status !== 'pending' && target.status !== 'packing') {
    return {
      ok: false,
      orders: existing,
      restocked: false,
      reason: 'Chỉ có thể hủy đơn khi đang Chờ xác nhận hoặc Đang đóng gói.',
    };
  }

  const nowStr = formatLocalDateTimeNow();
  const cleanReason = reason.trim() || 'Khách hàng chủ động hủy đơn';
  // EC-SHP-02: Chỉ cộng Hoàn bán (+) nếu đơn đã thực sự trừ kho (packing hoặc đơn cũ có stockDeducted = true)
  const shouldRestock =
    target.stockDeducted === true ||
    (target.stockDeducted === undefined && target.status === 'packing');

  const next = existing.map((o) =>
    o.id === target.id
      ? {
          ...o,
          status: 'cancelled' as const,
          cancelledAt: nowStr,
          cancelReason: cleanReason,
          stockDeducted: false,
        }
      : o
  );

  if (shouldRestock && target.items.length > 0) {
    adjustShopProductsStockInStorage(target.items, 'restock', {
      type: 'sale_return',
      referenceCode: target.orderCode,
      referenceType: 'shop_order',
      actorName,
      actorRole: 'manager',
      reason: `Hủy đơn trước giao (${cleanReason}) — Hoàn bán (+)`,
    });
  }
  if (target.couponCode) {
    revertVoucherUsageInStorage(
      target.orderCode,
      `Hủy đơn Shop trước giao (${cleanReason})`,
      actorName
    );
  }
  writeOrdersToStorage(next);
  return { ok: true, orders: next, restocked: shouldRestock };
}

export function readReturnsFromStorage(): ReturnRefundRequest[] {
  const saved = safeGetStorage<ReturnRefundRequest[]>(RETURNS_STORAGE_KEY, []);
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  safeSetStorage(RETURNS_STORAGE_KEY, SAMPLE_RETURN_REQUESTS);
  return SAMPLE_RETURN_REQUESTS;
}

export function writeReturnsToStorage(returns: ReturnRefundRequest[]): void {
  safeSetStorage(RETURNS_STORAGE_KEY, returns);
  dispatchOrdersSync();
}

export function createReturnRefundRequest(
  payload: Omit<ReturnRefundRequest, 'id' | 'requestCode' | 'status' | 'createdAt'>
): ReturnRefundRequest {
  const created: ReturnRefundRequest = {
    ...payload,
    id: `ret-${Date.now()}`,
    requestCode: `RET-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    status: 'pending',
    createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
  };
  const existing = readReturnsFromStorage();
  writeReturnsToStorage([created, ...existing]);
  return created;
}

export function processReturnRefundRequestInStorage(
  returnId: string,
  nextStatus: 'approved' | 'rejected',
  options?: {
    stockDisposition?: 'restock_sellable' | 'defective_writeoff';
    actorName?: string;
    adminNote?: string;
    exceptionReason?: string;
  }
): { returns: ReturnRefundRequest[]; orders: CustomerOrder[] } {
  const existingReturns = readReturnsFromStorage();
  let targetReturn: ReturnRefundRequest | null = null;
  let approvedDisposition: 'restock_sellable' | 'defective_writeoff' | null = null;
  const actorName = options?.actorName || 'Animora Manager';

  const updatedReturns = existingReturns.map((r) => {
    if (r.id === returnId) {
      targetReturn = r;
      const resolvedDisposition =
        options?.stockDisposition ??
        r.stockDisposition ??
        (r.requestType === 'cancel' ? 'restock_sellable' : 'defective_writeoff');
      if (nextStatus === 'approved') {
        approvedDisposition = resolvedDisposition;
      }
      return {
        ...r,
        status: nextStatus,
        stockDisposition:
          nextStatus === 'approved' ? resolvedDisposition : r.stockDisposition,
        adminNote: options?.adminNote?.trim() || r.adminNote,
        exceptionReason: options?.exceptionReason?.trim() || r.exceptionReason,
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
    }
    return r;
  });
  safeSetStorage(RETURNS_STORAGE_KEY, updatedReturns);

  let updatedOrders = readOrdersFromStorage();
  if (nextStatus === 'approved' && targetReturn) {
    const ret: ReturnRefundRequest = targetReturn;
    const targetOrder = updatedOrders.find(
      (o) => o.orderCode.toUpperCase() === ret.orderCode.toUpperCase()
    );
    const nowStr = formatLocalDateTimeNow();

    // Xác định đúng danh sách món hoàn trả (ưu tiên dòng khớp productName trong đơn gốc)
    const reqNameLower = (ret.productName || '').trim().toLowerCase();
    const matchedOrderItems = targetOrder
      ? targetOrder.items.filter((it) => {
          const n = it.productName.trim().toLowerCase();
          return reqNameLower.includes(n) || n.includes(reqNameLower);
        })
      : [];
    const affectedItems =
      matchedOrderItems.length > 0
        ? matchedOrderItems
        : targetOrder && targetOrder.items.length > 0
        ? targetOrder.items
        : [{ productName: ret.productName, quantity: 1 }];

    if (targetOrder && targetOrder.status !== 'returned') {
      updatedOrders = updatedOrders.map((o) =>
        o.id === targetOrder.id
          ? { ...o, status: 'returned', returnedAt: nowStr }
          : o
      );
      safeSetStorage(ORDERS_STORAGE_KEY, updatedOrders);
      revertVoucherUsageInStorage(
        ret.orderCode,
        'Duyệt đổi trả đơn hàng Shop',
        actorName
      );
    }

    // EC-SHP-03: Chỉ cộng kho đúng 1 nơi duy nhất theo đúng số lượng món trong đơn
    if (approvedDisposition === 'restock_sellable') {
      adjustShopProductsStockInStorage(affectedItems, 'restock', {
        type: 'sale_return',
        referenceCode: ret.requestCode,
        referenceType: 'return_request',
        actorName,
        actorRole: 'manager',
        reason: `Duyệt đổi trả hàng nguyên vẹn (${ret.orderCode})${
          options?.exceptionReason ? ` · Ngoại lệ quá hạn: ${options.exceptionReason}` : ''
        }`,
      });
    } else if (approvedDisposition === 'defective_writeoff') {
      type StoredProd = { id: string; name: string; category?: string; spec?: string; stock?: number };
      const catalog = safeGetStorage<StoredProd[]>(SHOP_PRODUCTS_STORAGE_KEY, []);
      const defectiveEntries = affectedItems.map((it) => {
        const matchedProd = catalog.find(
          (p) =>
            ('productId' in it && it.productId && p.id === it.productId) ||
            p.name.trim().toLowerCase() === it.productName.trim().toLowerCase() ||
            it.productName.trim().toLowerCase().includes(p.name.trim().toLowerCase())
        );
        const stockNow = matchedProd?.stock ?? 0;
        return {
          type: 'defective_return' as const,
          productId: matchedProd?.id || ('productId' in it && it.productId) || ret.requestCode,
          productName: matchedProd?.name || it.productName,
          category: matchedProd?.category,
          unit: matchedProd?.spec || 'đơn vị',
          quantityDelta: 0,
          rawQuantity: Math.max(1, it.quantity || 1),
          beforeStock: stockNow,
          afterStock: stockNow,
          referenceCode: ret.requestCode,
          referenceType: 'return_request' as const,
          actorName,
          actorRole: 'manager' as const,
          reason: `Hàng lỗi / hư hỏng từ ${ret.orderCode} (${ret.reason})${
            options?.exceptionReason ? ` · Ngoại lệ: ${options.exceptionReason}` : ''
          } — tác động tồn bán = 0`,
        };
      });
      appendStockMovementsBatch(defectiveEntries);
    }
  }

  dispatchOrdersSync();
  return { returns: updatedReturns, orders: updatedOrders };
}

export function doesOrderBelongToUser(
  order: CustomerOrder,
  user: UserAccount | null
): boolean {
  if (!user) return false;
  if (order.userId && order.userId === user.id) return true;
  const demoOwnerIds = new Set(['user-demo', 'user-demo-owner']);
  if (
    order.userId &&
    demoOwnerIds.has(order.userId) &&
    demoOwnerIds.has(user.id)
  ) {
    return true;
  }
  const ordPhone = cleanBookingPhoneDigits(order.phone || '');
  const userPhone = cleanBookingPhoneDigits(user.phone || '');
  if (ordPhone && userPhone && ordPhone === userPhone) return true;
  const ordEmail = (order.email || '').trim().toLowerCase();
  const userEmail = (user.email || '').trim().toLowerCase();
  if (ordEmail && userEmail && ordEmail === userEmail) return true;
  return false;
}

export function getOrderStatusLabel(
  status: ShopOrderStatus,
  lang: 'vi' | 'en'
): string {
  const map: Record<ShopOrderStatus, { vi: string; en: string }> = {
    pending: { vi: 'Chờ xác nhận', en: 'Pending confirmation' },
    packing: { vi: 'Đang đóng gói', en: 'Packing' },
    shipping: { vi: 'Đang giao hàng', en: 'Shipping' },
    delivered: { vi: 'Đã giao', en: 'Delivered' },
    received: { vi: 'Đã nhận hàng', en: 'Received' },
    returned: { vi: 'Đã đổi trả / Hoàn tiền', en: 'Returned / Refunded' },
    cancelled: { vi: 'Đã hủy', en: 'Cancelled' },
  };
  return map[status]?.[lang] ?? status;
}
