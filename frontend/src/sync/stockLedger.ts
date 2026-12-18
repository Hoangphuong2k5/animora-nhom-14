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
