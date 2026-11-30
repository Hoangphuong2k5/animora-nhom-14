import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

/**
 * 6 loại giao dịch Sổ cái kho (`stock_movements`) chuẩn Animora v1.5 (Module 6.2):
 * - import: Nhập kho từ PO (+, chỉ SL đạt chuẩn)
 * - sale: Bán từ đơn Shop chuyển `packing` hoặc LT thu đơn thuốc theo ca (−)
 * - usage: Bác sĩ xuất dùng thuốc tại phòng khám (−, kèm Mã BS + Mã lịch hẹn)
 * - sale_return: Hoàn bán (+) cho đơn hủy trước giao đã trừ kho hoặc hàng trả nguyên vẹn
 * - defective_return: Trả hàng lỗi (0 vào tồn bán — sổ riêng cho khách trả hàng lỗi hoặc hàng lỗi lúc nhập PO)
 * - adjustment: Điều chỉnh tồn kho (± hao hụt / hết hạn / kiểm kê / xuất hủy — bắt buộc lý do)
 */
export type StockMovementType =
  | "import"
  | "sale"
  | "usage"
  | "sale_return"
  | "defective_return"
  | "adjustment";

export interface StockMovementRecord {
  id: string;
  type: StockMovementType;
  productId: string;
  productName: string;
  category?: string;
  unit?: string;
  /** Tác động thực tế lên tồn bán (+N, -N, hoặc 0 với defective_return) */
  quantityDelta: number;
  /** Số lượng tuyệt đối của chứng từ (hữu ích với defective_return khi quantityDelta = 0) */
  rawQuantity: number;
  beforeStock: number;
  afterStock: number;
  referenceCode?: string;
  referenceType?:
    | "po"
    | "shop_order"
    | "return_request"
    | "booking_rx"
    | "clinical_usage"
    | "manual_adjust"
    | "vet_dispose";
  actorName: string;
  actorRole: "manager" | "vet" | "receptionist" | "system";
  expertId?: string;
  expertName?: string;
  bookingCode?: string;
  reason?: string;
  createdAt: string;
}

export const STOCK_LEDGER_STORAGE_KEY = "animora_stock_movements_v1";
export const STOCK_LEDGER_SYNC_EVENT = "animora_stock_ledger_sync";

export const STOCK_MOVEMENT_META: Record<
  StockMovementType,
  {
    label: string;
    signLabel: string;
    badgeClass: string;
    deltaClass: string;
  }
> = {
  import: {
    label: "Nhập từ NCC",
    signLabel: "+",
    badgeClass:
      "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    deltaClass: "text-emerald-600 dark:text-emerald-400",
  },
  sale: {
    label: "Bán hàng",
    signLabel: "−",
    badgeClass:
      "bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/25",
    deltaClass: "text-rose-600 dark:text-rose-400",
  },
  usage: {
    label: "Xuất dùng (BS)",
    signLabel: "−",
    badgeClass:
      "bg-violet-500/12 text-violet-700 dark:text-violet-400 border-violet-500/25",
    deltaClass: "text-rose-600 dark:text-rose-400",
  },
  sale_return: {
    label: "Hoàn bán",
    signLabel: "+",
    badgeClass:
      "bg-teal-500/12 text-teal-700 dark:text-teal-400 border-teal-500/25",
    deltaClass: "text-emerald-600 dark:text-emerald-400",
  },
  defective_return: {
    label: "Hàng lỗi (không cộng kho)",
    signLabel: "0",
    badgeClass:
      "bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/30",
    deltaClass: "text-amber-600 dark:text-amber-400",
  },
  adjustment: {
    label: "Điều chỉnh",
    signLabel: "±",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30",
    deltaClass: "text-amber-600 dark:text-amber-400",
  },
};

function daysAgoIso(daysAgo: number, hour = 10): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

export function buildSeedStockMovements(): StockMovementRecord[] {
  return [
    {
      id: "sm-seed-1",
      type: "import",
      productId: "prod-1",
      productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
      category: "food",
      unit: "túi",
      quantityDelta: 25,
      rawQuantity: 25,
      beforeStock: 10,
      afterStock: 35,
      referenceCode: "PO-202611-000",
      referenceType: "po",
      actorName: "Animora Manager",
      actorRole: "manager",
      reason: "Nhập kho đạt chuẩn từ Công ty TNHH Royal Canin Việt Nam",
      createdAt: daysAgoIso(9, 9),
    },
    {
      id: "sm-seed-2",
      type: "sale",
      productId: "prod-1",
      productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
      category: "food",
      unit: "túi",
      quantityDelta: -7,
      rawQuantity: 7,
      beforeStock: 35,
      afterStock: 28,
      referenceCode: "ORD-94821",
      referenceType: "shop_order",
      actorName: "Animora Manager",
      actorRole: "manager",
      reason: "Xác nhận & Đóng gói đơn Shop (packing)",
      createdAt: daysAgoIso(4, 11),
    },
    {
      id: "sm-seed-3",
      type: "sale",
      productId: "prod-11",
      productName: "Tháp trụ cào móng gỗ sồi và nhà nghỉ ấm áp cho mèo",
      category: "toys",
      unit: "bộ",
      quantityDelta: -6,
      rawQuantity: 6,
      beforeStock: 10,
      afterStock: 4,
      referenceCode: "ORD-94818",
      referenceType: "shop_order",
      actorName: "Animora Manager",
      actorRole: "manager",
      reason: "Xác nhận & Đóng gói đơn Shop (packing)",
      createdAt: daysAgoIso(3, 14),
    },
    {
      id: "sm-seed-4",
      type: "sale",
      productId: "prod-15",
      productName: "Bộ dây dắt và yếm ngực da mềm lót đệm thoáng khí Animora",
      category: "accessories",
      unit: "bộ",
      quantityDelta: -8,
      rawQuantity: 8,
      beforeStock: 11,
      afterStock: 3,
      referenceCode: "ORD-94816",
      referenceType: "shop_order",
      actorName: "Animora Manager",
      actorRole: "manager",
      reason: "Xác nhận & Đóng gói đơn Shop (packing)",
      createdAt: daysAgoIso(2, 15),
    },
    {
      id: "sm-seed-5",
      type: "usage",
      productId: "prod-rx-01",
      productName: "Amoxicillin Clavulanate (Synulox 250mg)",
      category: "medicine",
      unit: "viên",
      quantityDelta: -14,
      rawQuantity: 14,
      beforeStock: 464,
      afterStock: 450,
      referenceCode: "DL-2026-1008",
      referenceType: "clinical_usage",
      actorName: "BS. Lê Huy Hoàng",
      actorRole: "vet",
      expertId: "exp-vet-01",
      expertName: "BS. Lê Huy Hoàng",
      bookingCode: "DL-2026-1008",
      reason: "Xuất dùng trực tiếp tại phòng khám (trừ Kho thuốc chung)",
      createdAt: daysAgoIso(2, 10),
    },
    {
      id: "sm-seed-6",
      type: "usage",
      productId: "prod-rx-02",
      productName: "Meloxicam Oral Suspension 1.5mg/ml (Metacam)",
      category: "medicine",
      unit: "lọ",
      quantityDelta: -6,
      rawQuantity: 6,
      beforeStock: 91,
      afterStock: 85,
      referenceCode: "DL-2026-1004",
      referenceType: "clinical_usage",
      actorName: "BS. Ngô Phước Toàn",
      actorRole: "vet",
      expertId: "exp-vet-02",
      expertName: "BS. Ngô Phước Toàn",
      bookingCode: "DL-2026-1004",
      reason: "Xuất dùng kháng viêm sau tiểu phẫu (trừ Kho thuốc chung)",
      createdAt: daysAgoIso(1, 15),
    },
    {
      id: "sm-seed-7",
      type: "sale",
      productId: "prod-rx-02",
      productName: "Meloxicam Oral Suspension 1.5mg/ml (Metacam)",
      category: "medicine",
      unit: "lọ",
      quantityDelta: -2,
      rawQuantity: 2,
      beforeStock: 87,
      afterStock: 85,
      referenceCode: "DL-2026-1008",
      referenceType: "booking_rx",
      actorName: "LT. Trần Ngọc Bảo Trâm",
      actorRole: "receptionist",
      bookingCode: "DL-2026-1008",
      reason: "Thu tiền đơn thuốc kê gắn lịch hẹn tại quầy Lễ tân",
      createdAt: daysAgoIso(1, 11),
    },
    {
      id: "sm-seed-8",
      type: "sale_return",
      productId: "prod-3",
      productName: "Pate tươi gà và bí đỏ Animora Fresh (400g)",
      category: "food",
      unit: "hộp",
      quantityDelta: 2,
      rawQuantity: 2,
      beforeStock: 33,
      afterStock: 35,
      referenceCode: "ORD-94801",
      referenceType: "shop_order",
      actorName: "Animora Manager",
      actorRole: "manager",
      reason: "Khách hủy đơn trước khi bàn giao vận chuyển (Hoàn bán +)",
      createdAt: daysAgoIso(3, 9),
    },
    {
      id: "sm-seed-9",
      type: "defective_return",
      productId: "prod-2",
      productName: "Hạt cá hồi hữu cơ Animora Royal cho mèo (1.5kg)",
      category: "food",
      unit: "túi",
      quantityDelta: 0,
      rawQuantity: 1,
      beforeStock: 22,
      afterStock: 22,
      referenceCode: "RET-2026-000",
      referenceType: "return_request",
      actorName: "Animora Manager",
      actorRole: "manager",
      reason: "Bao bì rách góc trong quá trình vận chuyển — ghi nhận Hàng lỗi (không cộng kho)",
      createdAt: daysAgoIso(2, 16),
    },
    {
      id: "sm-seed-10",
      type: "adjustment",
      productId: "prod-6",
      productName: "Sữa tắm thảo mộc yến mạch và oải hương Botanica Spa (500ml)",
      category: "care",
      unit: "chai",
      quantityDelta: -1,
      rawQuantity: 1,
      beforeStock: 33,
      afterStock: 32,
      referenceCode: "ADJ-202611-01",
      referenceType: "manual_adjust",
      actorName: "Animora Manager",
      actorRole: "manager",
      reason: "Kiểm kê cuối tuần: phát hiện 1 chai vỡ vòi bơm khi sắp xếp kho",
      createdAt: daysAgoIso(1, 17),
    },
  ];
}

export function dispatchStockLedgerSync(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(STOCK_LEDGER_SYNC_EVENT));
}

export function readStockMovements(): StockMovementRecord[] {
  const saved = safeGetStorage<StockMovementRecord[]>(
    STOCK_LEDGER_STORAGE_KEY,
    []
  );
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  const seeded = buildSeedStockMovements();
  if (typeof window !== "undefined") {
    safeSetStorage(STOCK_LEDGER_STORAGE_KEY, seeded);
  }
  return seeded;
}

export function appendStockMovement(
  input: Omit<StockMovementRecord, "id" | "createdAt"> & { createdAt?: string }
): StockMovementRecord {
  const entry: StockMovementRecord = {
    ...input,
    id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: input.createdAt || new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    const existing = readStockMovements();
    safeSetStorage(STOCK_LEDGER_STORAGE_KEY, [entry, ...existing]);
    dispatchStockLedgerSync();
  }
  return entry;
}

export function appendStockMovementsBatch(
  inputs: Array<
    Omit<StockMovementRecord, "id" | "createdAt"> & { createdAt?: string }
  >
): StockMovementRecord[] {
  if (inputs.length === 0) return [];
  const nowBase = Date.now();
  const entries: StockMovementRecord[] = inputs.map((input, idx) => ({
    ...input,
    id: `sm-${nowBase + idx}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: input.createdAt || new Date(nowBase + idx).toISOString(),
  }));
  if (typeof window !== "undefined") {
    const existing = readStockMovements();
    safeSetStorage(STOCK_LEDGER_STORAGE_KEY, [...entries, ...existing]);
    dispatchStockLedgerSync();
  }
  return entries;
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadStockMovementsCsv(
  movements: StockMovementRecord[],
  suffix = "tat-ca"
): void {
  if (typeof window === "undefined") return;
  const headers = [
    "Mã giao dịch",
    "Thời điểm",
    "Loại giao dịch",
    "Mã sản phẩm",
    "Tên sản phẩm",
    "Biến động kho",
    "SL giao dịch",
    "Kho trước",
    "Kho sau",
    "Mã đơn / Mã ca",
    "Người thực hiện",
    "Bác sĩ (nếu xuất dùng)",
    "Lý do / Ghi chú",
  ];
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...movements.map((m) =>
      [
        m.id,
        formatDateTimeDdMmYyyy(m.createdAt),
        STOCK_MOVEMENT_META[m.type].label,
        m.productId,
        m.productName,
        m.quantityDelta > 0 ? `+${m.quantityDelta}` : String(m.quantityDelta),
        m.rawQuantity,
        m.beforeStock,
        m.afterStock,
        m.bookingCode || m.referenceCode || "",
        m.actorName,
        m.expertName || "",
        m.reason || "",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `animora_lich_su_kho_${suffix}_${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface InventoryReorderCsvRow {
  productId: string;
  productName: string;
  categoryLabel: string;
  supplierName: string;
  costPrice: number;
  retailPrice: number;
  currentStock: number;
  inTransitQty: number;
  dailyVelocity: number;
  leadTimeDays: number;
  reserveDays: number;
  suggestedQty: number;
  requiresPrescription: boolean;
  isHidden: boolean;
}

export function downloadInventoryReorderCsv(
  rows: InventoryReorderCsvRow[],
  periodDays: number,
  reserveDays: number
): void {
  if (typeof window === "undefined") return;
  const headers = [
    "Mã SP",
    "Tên sản phẩm",
    "Danh mục",
    "NCC mặc định",
    "Giá vốn (VNĐ)",
    "Giá bán (VNĐ)",
    "Trong kho",
    "Đang đặt nhập",
    `Tốc độ/ngày (${periodDays}N)`,
    "Ngày giao NCC",
    "Ngày dự trữ",
    "Gợi ý nhập (Module 6.4)",
    "Cần đơn bác sĩ",
    "Trạng thái",
  ];
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.productId,
        r.productName,
        r.categoryLabel,
        r.supplierName,
        r.costPrice,
        r.retailPrice,
        r.currentStock,
        r.inTransitQty,
        r.dailyVelocity.toFixed(2),
        r.leadTimeDays,
        reserveDays,
        r.suggestedQty,
        r.requiresPrescription ? "Có" : "Không",
        r.isHidden ? "Ngừng KD (Ẩn)" : r.currentStock > 0 ? "Đang bán" : "Tạm hết",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `animora_ton_kho_goi_y_nhap_${periodDays}N_${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
