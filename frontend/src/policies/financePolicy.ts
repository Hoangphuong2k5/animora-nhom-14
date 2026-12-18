import type { Booking } from "@/types/animora.type";
import type { CustomerOrder } from "@/types/order.type";
import type {
  ManualRefundCompensationEntry,
  ServiceInvoiceRecord,
} from "@/data/receptionist/types";
import type { PurchaseOrder } from "@/data/managerOpsData";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import type { StockMovementRecord } from "@/sync/stockLedger";
import { computeProductReorderSuggestion } from "@/policies/shopInventoryPolicy";
import { getTodayLocalIso } from "@/utils/dateFormat";

export type FinanceWorkspaceMode = "manager" | "readonly";
export type FinancePeriodKey = "7d" | "30d" | "month" | "all";
export type FinancePaymentMethod =
  | "PayOS QR"
  | "Chuyển khoản"
  | "Tiền mặt / COD";
export type FinanceTxType =
  | "in_service"
  | "in_shop"
  | "in_surcharge"
  | "out_stock"
  | "out_refund";
export type FinanceTxStatus =
  | "completed"
  | "pending_cod"
  | "pending_counter"
  | "refunded";
export type FinanceRefType =
  | "booking"
  | "shop_order"
  | "po"
  | "invoice"
  | "manual_ledger";

export interface UnifiedFinanceTransaction {
  id: string;
  code: string;
  type: FinanceTxType;
  channel: "online" | "counter";
  description: string;
  amount: number;
  paymentMethod: FinancePaymentMethod;
  /** YYYY-MM-DD HH:mm */
  date: string;
  /** YYYY-MM-DD */
  dateIso: string;
  status: FinanceTxStatus;
  /** True nếu khoản tiền đã thực thu / thực chi (được cộng vào KPI thực tế) */
  countsTowardRealized: boolean;
  referenceType?: FinanceRefType;
  referenceCode?: string;
  actorName?: string;
  customerName?: string;
  isSeed?: boolean;
}

export interface FinanceKpiSummary {
  serviceRevenue: number;
  serviceOnlineRevenue: number;
  serviceCounterRevenue: number;
  servicePendingCounterAmount: number;
  servicePendingCounterCount: number;
  shopRevenue: number;
  shopCompletedCount: number;
  shopPendingCodAmount: number;
  shopPendingCodCount: number;
  stockImportExpense: number;
  refundTotal: number;
  totalOutflow: number;
  totalInflow: number;
  netCashflow: number;
  serviceSharePct: number;
  shopSharePct: number;
}

export interface FinanceChartBucket {
  label: string;
  onlineSvc: number;
  counterSvc: number;
  shop: number;
  total: number;
}

export interface DoctorPerformanceRow {
  staffId: string;
  staffName: string;
  roleLabel: "Bác sĩ thú y" | "NV Chăm sóc";
  totalBookings: number;
  completedCount: number;
  activeCount: number;
  cancelledCount: number;
  noShowCount: number;
  completionRatePct: number;
  estimatedUtilizationPct: number;
  generatedServiceRevenue: number;
}

export interface TopProductSalesRow {
  productId: string;
  productName: string;
  category: string;
  soldQty: number;
  revenue: number;
  currentStock: number;
  inTransitQty: number;
  dailyVelocity: number;
  suggestedQty: number;
  supplierName: string;
  needsReorder: boolean;
  isHidden: boolean;
}

export interface FinanceFilterState {
  searchQuery: string;
  typeFilter: "all" | "in" | "out" | FinanceTxType;
  channelFilter: "all" | "online" | "counter";
  paymentMethodFilter: "all" | FinancePaymentMethod;
}

export const FINANCE_PERIOD_LABELS: Record<FinancePeriodKey, string> = {
  "7d": "7 ngày gần nhất",
  "30d": "30 ngày gần nhất",
  month: "Tháng này",
  all: "Toàn bộ",
};

export interface FinanceStaffMember {
  staffId: string;
  staffName: string;
  roleLabel: "Bác sĩ thú y" | "NV Chăm sóc";
  aliases?: string[];
}

/**
 * BR-FIN-05 / EC-FIN-07:
 * Chuẩn hóa cổng thanh toán theo Animora v1.5 + backend PayOS (bỏ VNPay).
 * Tự động ánh xạ dữ liệu cũ (`vnpay`, `VNPAY QR`) sang `PayOS QR`.
 */
export function normalizePaymentMethodV15(
  raw?: string | null
): FinancePaymentMethod {
  const s = (raw || "").trim().toLowerCase();
  if (
    s.includes("payos") ||
    s.includes("vnpay") ||
    s === "online" ||
    s.includes("qr")
  ) {
    return "PayOS QR";
  }
  if (
    s.includes("bank") ||
    s.includes("chuyển khoản") ||
    s.includes("pos") ||
    s.includes("thẻ")
  ) {
    return "Chuyển khoản";
  }
  return "Tiền mặt / COD";
}

function parseDateIsoFromAny(raw?: string | null, fallbackIso = "2026-11-25"): string {
  if (!raw) return fallbackIso;
  const clean = raw.trim();
  const isoMatch = clean.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const dmyMatch = clean.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  const d = new Date(clean);
  if (!Number.isNaN(d.getTime())) {
    return getTodayLocalIso(d);
  }
  return fallbackIso;
}

function formatDateTimeIso(raw?: string | null, fallbackIso = "2026-11-25"): string {
  const dateIso = parseDateIsoFromAny(raw, fallbackIso);
  const timeMatch = (raw || "").match(/(\d{2}:\d{2})/);
  return `${dateIso} ${timeMatch ? timeMatch[1] : "09:30"}`;
}

function offsetLocalWorkingDateIso(daysAgo: number, now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - daysAgo);
  // v1.5: Chủ Nhật phòng khám nghỉ cố định -> lùi về Thứ 7 nếu trùng Chủ Nhật
  if (d.getDay() === 0) {
    d.setDate(d.getDate() - 1);
  }
  return getTodayLocalIso(d);
}

/**
 * Kiểm tra mốc `YYYY-MM-DD` có thuộc kỳ lọc thời gian đang chọn theo giờ địa phương UTC+7 không.
 */
export function isDateInFinancePeriod(
  dateIso: string,
  period: FinancePeriodKey,
  now: Date = new Date()
): boolean {
  if (period === "all") return true;
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return true;

  const targetMs = new Date(y, m - 1, d).getTime();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  if (period === "month") {
    return y === now.getFullYear() && m === now.getMonth() + 1;
  }

  const daysBack = period === "7d" ? 6 : 29;
  const cutoff = new Date(todayMidnight);
  cutoff.setDate(cutoff.getDate() - daysBack);
  return targetMs >= cutoff.getTime();
}

export interface Seed30DayFinanceBundle {
  transactions: UnifiedFinanceTransaction[];
  invoices: ServiceInvoiceRecord[];
  manualLedgers: ManualRefundCompensationEntry[];
}

/**
 * Phần IV.2 Animora v1.5:
 * Seed dữ liệu mẫu 30 ngày xác định (deterministic) chạy đúng nghiệp vụ:
 * - Chỉ T2–T7 (bỏ Chủ Nhật)
 * - Đủ 2 kênh Online (PayOS QR / Chuyển khoản) vs Tại quầy LT (Tiền mặt / Chuyển khoản)
 * - Có hủy < 3h giữ 30% / hoàn 70%, No-show trả trước, thu bù/hoàn cân nặng LT, bán Shop & nhập kho đạt chuẩn
 * - Tuyệt đối không có lương nhân sự và công nợ NCC.
 */
export function buildSeed30DayFinanceBundle(
  now: Date = new Date()
): Seed30DayFinanceBundle {
  const d = (daysAgo: number) => offsetLocalWorkingDateIso(daysAgo, now);

  const transactions: UnifiedFinanceTransaction[] = [
    // Tuần gần nhất (1–6 ngày trước)
    {
      id: "seed-fin-1",
      code: "DL-2026-0981",
      type: "in_service",
      channel: "online",
      description: "Khám tổng quát & Tiêm phòng 7 bệnh (Đích danh +10%) — Nguyễn Minh Anh",
      amount: 605000,
      paymentMethod: "PayOS QR",
      date: `${d(1)} 09:30`,
      dateIso: d(1),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "booking",
      referenceCode: "DL-2026-0981",
      customerName: "Nguyễn Minh Anh",
      actorName: "Hệ thống PayOS",
      isSeed: true,
    },
    {
      id: "seed-fin-2",
      code: "INV-202611-011",
      type: "in_service",
      channel: "counter",
      description: "Spa Thảo dược & Cắt tỉa lông (Cân thực tế tại quầy LT) — Chú Lê Văn Hòa",
      amount: 420000,
      paymentMethod: "Tiền mặt / COD",
      date: `${d(1)} 14:15`,
      dateIso: d(1),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "invoice",
      referenceCode: "INV-202611-011",
      customerName: "Chú Lê Văn Hòa",
      actorName: "LT. Phan Thị Đình Thùy",
      isSeed: true,
    },
    {
      id: "seed-fin-3",
      code: "ORD-94790",
      type: "in_shop",
      channel: "online",
      description: "Đơn Shop ORD-94790 — Phan Thị Đinh Thùy (Hạt NutriPet & Sữa tắm)",
      amount: 890000,
      paymentMethod: "PayOS QR",
      date: `${d(2)} 11:05`,
      dateIso: d(2),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "shop_order",
      referenceCode: "ORD-94790",
      customerName: "Phan Thị Đinh Thùy",
      actorName: "Hệ thống PayOS",
      isSeed: true,
    },
    {
      id: "seed-fin-4",
      code: "SUR-WT-1102",
      type: "in_surcharge",
      channel: "counter",
      description: "Thu bù chênh lệch cân thực tế tại quầy (9.5kg → 11.4kg) — Cô Bạch Tuyết",
      amount: 70000,
      paymentMethod: "Tiền mặt / COD",
      date: `${d(2)} 15:20`,
      dateIso: d(2),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "manual_ledger",
      referenceCode: "SUR-WT-1102",
      customerName: "Cô Nguyễn Thị Bạch Tuyết",
      actorName: "LT. Phan Thị Đình Thùy",
      isSeed: true,
    },
    {
      id: "seed-fin-5",
      code: "FEE-DL-0968",
      type: "in_service",
      channel: "online",
      description: "Phí giữ chỗ 30% hủy lịch < 3 giờ (Trả trước PayOS) — Trần Minh Quân",
      amount: 135000,
      paymentMethod: "PayOS QR",
      date: `${d(3)} 08:40`,
      dateIso: d(3),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "booking",
      referenceCode: "DL-2026-0968",
      customerName: "Trần Minh Quân",
      actorName: "Hệ thống Chính sách",
      isSeed: true,
    },
    {
      id: "seed-fin-6",
      code: "REF-DL-0968",
      type: "out_refund",
      channel: "online",
      description: "Hoàn 70% tiền trả trước đơn hủy lịch < 3 giờ DL-2026-0968 — Trần Minh Quân",
      amount: 315000,
      paymentMethod: "Chuyển khoản",
      date: `${d(3)} 08:45`,
      dateIso: d(3),
      status: "refunded",
      countsTowardRealized: true,
      referenceType: "manual_ledger",
      referenceCode: "REF-DL-0968",
      customerName: "Trần Minh Quân",
      actorName: "LT. Phan Thị Đình Thùy",
      isSeed: true,
    },
    {
      id: "seed-fin-7",
      code: "ORD-94755",
      type: "in_shop",
      channel: "online",
      description: "Đơn Shop ORD-94755 — Đỗ Quốc Bảo (Tháp trụ cào móng & Pate)",
      amount: 1350000,
      paymentMethod: "Chuyển khoản",
      date: `${d(4)} 16:10`,
      dateIso: d(4),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "shop_order",
      referenceCode: "ORD-94755",
      customerName: "Đỗ Quốc Bảo",
      actorName: "Hệ thống Shop",
      isSeed: true,
    },
    {
      id: "seed-fin-8",
      code: "INV-202611-009",
      type: "in_service",
      channel: "counter",
      description: "Khám da liễu & Thu tiền đơn thuốc kê theo ca — Vũ Hoàng Nam",
      amount: 760000,
      paymentMethod: "Chuyển khoản",
      date: `${d(5)} 10:25`,
      dateIso: d(5),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "invoice",
      referenceCode: "INV-202611-009",
      customerName: "Vũ Hoàng Nam",
      actorName: "LT. Phan Thị Đình Thùy",
      isSeed: true,
    },
    // Tuần 2 (8–14 ngày trước)
    {
      id: "seed-fin-9",
      code: "PO-202611-000",
      type: "out_stock",
      channel: "counter",
      description: "Chi nhập kho đạt chuẩn đơn PO-202611-000 — Royal Canin Việt Nam (25 túi)",
      amount: 5200000,
      paymentMethod: "Chuyển khoản",
      date: `${d(9)} 09:15`,
      dateIso: d(9),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "po",
      referenceCode: "PO-202611-000",
      actorName: "Animora Manager",
      isSeed: true,
    },
    {
      id: "seed-fin-10",
      code: "DL-2026-0912",
      type: "in_service",
      channel: "online",
      description: "Siêu âm ổ bụng & Xét nghiệm máu định kỳ — Phạm Bảo Ngọc",
      amount: 950000,
      paymentMethod: "PayOS QR",
      date: `${d(10)} 10:00`,
      dateIso: d(10),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "booking",
      referenceCode: "DL-2026-0912",
      customerName: "Phạm Bảo Ngọc",
      actorName: "Hệ thống PayOS",
      isSeed: true,
    },
    {
      id: "seed-fin-11",
      code: "ORD-94680",
      type: "in_shop",
      channel: "online",
      description: "Đơn Shop ORD-94680 — Lê Hoài Anh (Combo Hạt Royal Canin & Cỏ Timothy)",
      amount: 1620000,
      paymentMethod: "Tiền mặt / COD",
      date: `${d(11)} 13:50`,
      dateIso: d(11),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "shop_order",
      referenceCode: "ORD-94680",
      customerName: "Lê Hoài Anh",
      actorName: "Animora Manager",
      isSeed: true,
    },
    {
      id: "seed-fin-12",
      code: "INV-202611-006",
      type: "in_service",
      channel: "counter",
      description: "Tắm vệ sinh & Cắt móng chó lớn (Tại quầy LT) — Hoàng Văn Tuấn",
      amount: 580000,
      paymentMethod: "Tiền mặt / COD",
      date: `${d(12)} 15:40`,
      dateIso: d(12),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "invoice",
      referenceCode: "INV-202611-006",
      customerName: "Hoàng Văn Tuấn",
      actorName: "LT. Phan Thị Đình Thùy",
      isSeed: true,
    },
    // Tuần 3–4 (15–28 ngày trước)
    {
      id: "seed-fin-13",
      code: "NOSHOW-DL-0884",
      type: "in_service",
      channel: "online",
      description: "Giữ 100% phí đặt trước Không đến quá 15p (DL-2026-0884) — Đặng Quốc Minh",
      amount: 350000,
      paymentMethod: "PayOS QR",
      date: `${d(16)} 10:16`,
      dateIso: d(16),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "booking",
      referenceCode: "DL-2026-0884",
      customerName: "Đặng Quốc Minh",
      actorName: "Hệ thống Chính sách",
      isSeed: true,
    },
    {
      id: "seed-fin-14",
      code: "ORD-94590",
      type: "in_shop",
      channel: "online",
      description: "Đơn Shop ORD-94590 — Phan Thị Đình Thùy (Dầu cá hồi & Phụ kiện)",
      amount: 1180000,
      paymentMethod: "PayOS QR",
      date: `${d(18)} 14:30`,
      dateIso: d(18),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "shop_order",
      referenceCode: "ORD-94590",
      customerName: "Phan Thị Đình Thùy",
      actorName: "Hệ thống PayOS",
      isSeed: true,
    },
    {
      id: "seed-fin-15",
      code: "INV-202611-003",
      type: "in_service",
      channel: "counter",
      description: "Khám nội khoa & Thu đơn thuốc kê tại quầy — Nguyễn Minh Anh",
      amount: 840000,
      paymentMethod: "Chuyển khoản",
      date: `${d(20)} 11:20`,
      dateIso: d(20),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "invoice",
      referenceCode: "INV-202611-003",
      customerName: "Nguyễn Minh Anh",
      actorName: "LT. Phan Thị Đình Thùy",
      isSeed: true,
    },
    {
      id: "seed-fin-16",
      code: "PO-202610-099",
      type: "out_stock",
      channel: "counter",
      description: "Chi nhập kho đạt chuẩn lô Vắc-xin & Thuốc thú y — Dược Thú Y Vemedim",
      amount: 4650000,
      paymentMethod: "Chuyển khoản",
      date: `${d(22)} 09:00`,
      dateIso: d(22),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "po",
      referenceCode: "PO-202610-099",
      actorName: "Animora Manager",
      isSeed: true,
    },
    {
      id: "seed-fin-17",
      code: "DL-2026-0830",
      type: "in_service",
      channel: "online",
      description: "Gói Spa Thảo dược toàn diện — Phan Thị Đinh Thùy",
      amount: 520000,
      paymentMethod: "PayOS QR",
      date: `${d(25)} 14:00`,
      dateIso: d(25),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "booking",
      referenceCode: "DL-2026-0830",
      customerName: "Phan Thị Đinh Thùy",
      actorName: "Hệ thống PayOS",
      isSeed: true,
    },
    {
      id: "seed-fin-18",
      code: "ORD-94420",
      type: "in_shop",
      channel: "online",
      description: "Đơn Shop ORD-94420 — Hoàng Văn Tuấn (Hạt Golden & Khớp Cosequin)",
      amount: 1490000,
      paymentMethod: "PayOS QR",
      date: `${d(27)} 16:45`,
      dateIso: d(27),
      status: "completed",
      countsTowardRealized: true,
      referenceType: "shop_order",
      referenceCode: "ORD-94420",
      customerName: "Hoàng Văn Tuấn",
      actorName: "Hệ thống PayOS",
      isSeed: true,
    },
  ];

  const invoices: ServiceInvoiceRecord[] = [
    {
      id: "seed-inv-11",
      invoiceCode: "INV-202611-011",
      bookingId: "seed-bk-11",
      bookingCode: "DL-2026-0979",
      customerName: "Chú Lê Văn Hòa",
      customerPhone: "0984111222",
      petName: "Mướp",
      petSpecies: "Mèo",
      serviceName: "Spa Thảo dược & Cắt tỉa lông",
      bookingChannel: "counter",
      paymentTiming: "postpaid",
      paymentMethod: "cash",
      originalPrice: 380000,
      declaredWeightKg: 4.5,
      actualWeightKg: 5.2,
      weightDifferenceAmount: 40000,
      finalAmount: 420000,
      issuedBy: "LT. Phan Thị Đình Thùy",
      issuedAt: `${d(1)}T14:15:00.000Z`,
      note: "Khách đồng ý điều chỉnh theo cân thực tế tại quầy",
    },
    {
      id: "seed-inv-09",
      invoiceCode: "INV-202611-009",
      bookingId: "seed-bk-09",
      bookingCode: "DL-2026-0952",
      customerName: "Vũ Hoàng Nam",
      customerPhone: "0905667788",
      petName: "Hạt Dẻ",
      petSpecies: "Chuột",
      serviceName: "Khám da liễu + Thu đơn thuốc theo ca",
      bookingChannel: "counter",
      paymentTiming: "postpaid",
      paymentMethod: "bank_transfer",
      originalPrice: 760000,
      weightDifferenceAmount: 0,
      finalAmount: 760000,
      issuedBy: "LT. Phan Thị Đình Thùy",
      issuedAt: `${d(5)}T10:25:00.000Z`,
    },
    {
      id: "seed-inv-06",
      invoiceCode: "INV-202611-006",
      bookingId: "seed-bk-06",
      bookingCode: "DL-2026-0901",
      customerName: "Hoàng Văn Tuấn",
      customerPhone: "0988776655",
      petName: "Rex",
      petSpecies: "Chó",
      serviceName: "Tắm vệ sinh & Cắt móng (Hạng > 20kg)",
      bookingChannel: "counter",
      paymentTiming: "postpaid",
      paymentMethod: "cash",
      originalPrice: 580000,
      declaredWeightKg: 28,
      actualWeightKg: 29.5,
      weightDifferenceAmount: 0,
      finalAmount: 580000,
      issuedBy: "LT. Phan Thị Đình Thùy",
      issuedAt: `${d(12)}T15:40:00.000Z`,
    },
  ];

  const manualLedgers: ManualRefundCompensationEntry[] = [
    {
      id: "seed-ml-1",
      code: "SUR-WT-1102",
      bookingId: "seed-bk-wt",
      bookingCode: "DL-2026-0975",
      customerName: "Cô Nguyễn Thị Bạch Tuyết",
      customerPhone: "0915888999",
      kind: "surcharge",
      amount: 70000,
      method: "cash",
      reason: "Thu bù chênh lệch cân nặng thực tế tại quầy (9.5kg → 11.4kg)",
      processedBy: "LT. Phan Thị Đình Thùy",
      createdAt: `${d(2)}T15:20:00.000Z`,
    },
    {
      id: "seed-ml-2",
      code: "REF-DL-0968",
      bookingId: "seed-bk-cancel",
      bookingCode: "DL-2026-0968",
      customerName: "Trần Minh Quân",
      customerPhone: "0903456789",
      kind: "refund",
      amount: 315000,
      method: "bank_transfer",
      reason: "Hoàn 70% tiền trả trước PayOS do khách hủy lịch < 3 giờ (giữ 30%)",
      processedBy: "LT. Phan Thị Đình Thùy",
      createdAt: `${d(3)}T08:45:00.000Z`,
    },
  ];

  return { transactions, invoices, manualLedgers };
}

export interface BuildUnifiedFinanceInput {
  bookings: Booking[];
  shopOrders: CustomerOrder[];
  serviceInvoices: ServiceInvoiceRecord[];
  manualLedgers: ManualRefundCompensationEntry[];
  purchaseOrders: PurchaseOrder[];
  products: ExtendedProduct[];
  stockMovements: StockMovementRecord[];
  supplierByProductId?: Record<string, string>;
  staffList?: FinanceStaffMember[];
  period: FinancePeriodKey;
  include30DaySeed?: boolean;
  now?: Date;
}

export interface UnifiedFinanceSnapshot {
  period: FinancePeriodKey;
  periodLabel: string;
  allPeriodTransactions: UnifiedFinanceTransaction[];
  kpis: FinanceKpiSummary;
  chartBuckets: FinanceChartBucket[];
  invoicesInPeriod: ServiceInvoiceRecord[];
  manualLedgersInPeriod: ManualRefundCompensationEntry[];
  doctorPerformance: DoctorPerformanceRow[];
  topProducts: TopProductSalesRow[];
  reorderProducts: TopProductSalesRow[];
}

function resolveBookingEffectivePrice(bk: Booking): number {
  const extPrice = (bk as Booking & { price?: number }).price;
  if (typeof bk.adjustedPrice === "number" && bk.adjustedPrice > 0) {
    return Math.round(bk.adjustedPrice);
  }
  if (typeof bk.estimatedPrice === "number" && bk.estimatedPrice > 0) {
    return Math.round(bk.estimatedPrice);
  }
  if (typeof extPrice === "number" && extPrice > 0) {
    return Math.round(extPrice);
  }
  return 0;
}

function buildChartBuckets(
  realizedTransactions: UnifiedFinanceTransaction[],
  period: FinancePeriodKey,
  now: Date
): FinanceChartBucket[] {
  if (period === "7d") {
    const buckets: FinanceChartBucket[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = getTodayLocalIso(dt);
      const label = `${String(dt.getDate()).padStart(2, "0")}/${String(
        dt.getMonth() + 1
      ).padStart(2, "0")}`;
      let onlineSvc = 0;
      let counterSvc = 0;
      let shop = 0;
      for (const tx of realizedTransactions) {
        if (tx.dateIso !== iso) continue;
        if (tx.type === "in_service" || tx.type === "in_surcharge") {
          if (tx.channel === "counter") counterSvc += tx.amount;
          else onlineSvc += tx.amount;
        } else if (tx.type === "in_shop") {
          shop += tx.amount;
        }
      }
      buckets.push({
        label,
        onlineSvc,
        counterSvc,
        shop,
        total: onlineSvc + counterSvc + shop,
      });
    }
    return buckets;
  }

  if (period === "30d" || period === "month") {
    const weeks: Array<{ label: string; minDays: number; maxDays: number }> = [
      { label: "Tuần 1", minDays: 22, maxDays: 31 },
      { label: "Tuần 2", minDays: 15, maxDays: 21 },
      { label: "Tuần 3", minDays: 8, maxDays: 14 },
      { label: "Tuần 4", minDays: 0, maxDays: 7 },
    ];
    const todayMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    return weeks.map((wk) => {
      let onlineSvc = 0;
      let counterSvc = 0;
      let shop = 0;
      for (const tx of realizedTransactions) {
        const [y, m, day] = tx.dateIso.split("-").map(Number);
        if (!y || !m || !day) continue;
        const diffDays = Math.max(
          0,
          Math.round(
            (todayMs - new Date(y, m - 1, day).getTime()) / (24 * 60 * 60 * 1000)
          )
        );
        if (diffDays < wk.minDays || diffDays > wk.maxDays) continue;
        if (tx.type === "in_service" || tx.type === "in_surcharge") {
          if (tx.channel === "counter") counterSvc += tx.amount;
          else onlineSvc += tx.amount;
        } else if (tx.type === "in_shop") {
          shop += tx.amount;
        }
      }
      return {
        label: wk.label,
        onlineSvc,
        counterSvc,
        shop,
        total: onlineSvc + counterSvc + shop,
      };
    });
  }

  // "all": nhóm theo tháng (YYYY-MM), lấy tối đa 6 tháng gần nhất
  const monthMap = new Map<
    string,
    { onlineSvc: number; counterSvc: number; shop: number }
  >();
  for (const tx of realizedTransactions) {
    const ym = tx.dateIso.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const entry = monthMap.get(ym) || { onlineSvc: 0, counterSvc: 0, shop: 0 };
    if (tx.type === "in_service" || tx.type === "in_surcharge") {
      if (tx.channel === "counter") entry.counterSvc += tx.amount;
      else entry.onlineSvc += tx.amount;
    } else if (tx.type === "in_shop") {
      entry.shop += tx.amount;
    }
    monthMap.set(ym, entry);
  }
  const sortedMonths = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6);
  if (sortedMonths.length === 0) {
    const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}`;
    return [
      {
        label: `T${Number(curYm.slice(5, 7))}/${curYm.slice(2, 4)}`,
        onlineSvc: 0,
        counterSvc: 0,
        shop: 0,
        total: 0,
      },
    ];
  }
  return sortedMonths.map(([ym, v]) => ({
    label: `T${Number(ym.slice(5, 7))}/${ym.slice(2, 4)}`,
    onlineSvc: v.onlineSvc,
    counterSvc: v.counterSvc,
    shop: v.shop,
    total: v.onlineSvc + v.counterSvc + v.shop,
  }));
}

/**
 * BR-FIN-01..09:
 * Bộ máy tổng hợp Tài chính & Thống kê SSOT cho `/manager/finance` & `/admin/finance`.
 */
export function buildUnifiedFinanceSnapshot(
  input: BuildUnifiedFinanceInput
): UnifiedFinanceSnapshot {
  const now = input.now ?? new Date();
  const todayIso = getTodayLocalIso(now);
  const includeSeed = input.include30DaySeed ?? false;

  const txList: UnifiedFinanceTransaction[] = [];
  const seenCodes = new Set<string>();
  const invoicedBookingCodes = new Set<string>();
  const manualRefundKeys = new Set<string>();

  // 1. Hóa đơn dịch vụ & đơn thuốc tại quầy LT (ưu tiên chống trùng với Booking — EC-FIN-03)
  const mergedInvoices: ServiceInvoiceRecord[] = [...input.serviceInvoices];
  const mergedManualLedgers: ManualRefundCompensationEntry[] = [
    ...input.manualLedgers,
  ];

  const seedBundle = includeSeed ? buildSeed30DayFinanceBundle(now) : null;
  if (seedBundle) {
    const liveInvCodes = new Set(mergedInvoices.map((i) => i.invoiceCode));
    for (const sInv of seedBundle.invoices) {
      if (!liveInvCodes.has(sInv.invoiceCode)) {
        mergedInvoices.push(sInv);
      }
    }
    const liveMlCodes = new Set(mergedManualLedgers.map((m) => m.code));
    for (const sMl of seedBundle.manualLedgers) {
      if (!liveMlCodes.has(sMl.code)) {
        mergedManualLedgers.push(sMl);
      }
    }
  }

  for (const inv of input.serviceInvoices) {
    const dateIso = parseDateIsoFromAny(inv.issuedAt, todayIso);
    const bkCodeUpper = (inv.bookingCode || "").trim().toUpperCase();
    if (bkCodeUpper) invoicedBookingCodes.add(bkCodeUpper);
    seenCodes.add(inv.invoiceCode.toUpperCase());

    txList.push({
      id: `live-inv-${inv.id}`,
      code: inv.invoiceCode,
      type: "in_service",
      channel: inv.bookingChannel === "counter" ? "counter" : "online",
      description: `Hóa đơn quầy ${inv.serviceName} (${inv.bookingCode}) — ${inv.customerName}`,
      amount: Math.round(inv.finalAmount),
      paymentMethod: normalizePaymentMethodV15(inv.paymentMethod),
      date: formatDateTimeIso(inv.issuedAt, todayIso),
      dateIso,
      status: "completed",
      countsTowardRealized: true,
      referenceType: "booking",
      referenceCode: inv.bookingCode,
      actorName: inv.issuedBy,
      customerName: inv.customerName,
    });
  }

  // 2. Sổ Hoàn / Bù tiền thủ công tại quầy LT (BR-FIN-04)
  for (const ml of input.manualLedgers) {
    const dateIso = parseDateIsoFromAny(ml.createdAt, todayIso);
    seenCodes.add(ml.code.toUpperCase());
    if (ml.kind === "refund") {
      manualRefundKeys.add(
        `${(ml.bookingCode || "").trim().toUpperCase()}|${Math.round(ml.amount)}`
      );
    }

    txList.push({
      id: `live-ml-${ml.id}`,
      code: ml.code,
      type: ml.kind === "surcharge" ? "in_surcharge" : "out_refund",
      channel: "counter",
      description: `${
        ml.kind === "surcharge" ? "Thu bù thủ công" : "Hoàn tiền thủ công"
      } (${ml.bookingCode}) — ${ml.customerName}: ${ml.reason}`,
      amount: Math.round(ml.amount),
      paymentMethod: normalizePaymentMethodV15(ml.method),
      date: formatDateTimeIso(ml.createdAt, todayIso),
      dateIso,
      status: ml.kind === "surcharge" ? "completed" : "refunded",
      countsTowardRealized: true,
      referenceType: "booking",
      referenceCode: ml.bookingCode,
      actorName: ml.processedBy,
      customerName: ml.customerName,
    });
  }

  // 3. Lịch hẹn dịch vụ sống (BR-FIN-02, EC-FIN-02, EC-FIN-04, EC-FIN-05)
  for (const bk of input.bookings) {
    const bkCode = (bk.code || bk.id).trim();
    const bkCodeUpper = bkCode.toUpperCase();
    const channel: "online" | "counter" =
      bk.bookingChannel === "counter" ? "counter" : "online";
    const price = resolveBookingEffectivePrice(bk);
    const payState =
      bk.paymentState ||
      (bk as Booking & { paymentStatus?: string }).paymentStatus ||
      "unpaid";
    const payMethod = normalizePaymentMethodV15(
      bk.paymentMethod || (bk.paymentTiming === "prepaid" ? "payos" : "cash")
    );
    const dateStr = formatDateTimeIso(
      bk.completedAt || bk.cancelledAt || `${bk.date} ${bk.startTime || "09:00"}`,
      todayIso
    );
    const dateIso = parseDateIsoFromAny(dateStr, todayIso);

    if (bk.status === "Không đến") {
      if (payState === "partial_fee" && price > 0) {
        const feeCode = `NOSHOW-${bkCode}`;
        seenCodes.add(feeCode.toUpperCase());
        txList.push({
          id: `live-bk-noshow-${bk.id}`,
          code: feeCode,
          type: "in_service",
          channel,
          description: `Giữ 100% phí đặt trước Không đến quá 15p (${bkCode}) — ${bk.fullName}`,
          amount: price,
          paymentMethod: payMethod,
          date: dateStr,
          dateIso,
          status: "completed",
          countsTowardRealized: true,
          referenceType: "booking",
          referenceCode: bkCode,
          customerName: bk.fullName,
          actorName: "Hệ thống Chính sách",
        });
      }
      continue;
    }

    if (bk.status === "Đã hủy") {
      const cancelFee = Math.round(bk.cancellationFee ?? 0);
      const refundAmt = Math.round(bk.refundAmount ?? 0);

      if (payState === "partial_fee" && cancelFee > 0) {
        const feeCode = `FEE-${bkCode}`;
        seenCodes.add(feeCode.toUpperCase());
        txList.push({
          id: `live-bk-fee-${bk.id}`,
          code: feeCode,
          type: "in_service",
          channel,
          description: `Phí giữ chỗ 30% hủy lịch < 3 giờ (${bkCode}) — ${bk.fullName}`,
          amount: cancelFee,
          paymentMethod: payMethod,
          date: dateStr,
          dateIso,
          status: "completed",
          countsTowardRealized: true,
          referenceType: "booking",
          referenceCode: bkCode,
          customerName: bk.fullName,
          actorName: "Hệ thống Chính sách",
        });
      }

      if (
        (payState === "refunded" || payState === "partial_fee") &&
        refundAmt > 0 &&
        !manualRefundKeys.has(`${bkCodeUpper}|${refundAmt}`)
      ) {
        const refCode = `REF-${bkCode}`;
        seenCodes.add(refCode.toUpperCase());
        txList.push({
          id: `live-bk-ref-${bk.id}`,
          code: refCode,
          type: "out_refund",
          channel,
          description: `Hoàn tiền hủy lịch (${bkCode}) — ${bk.fullName}${
            bk.cancelReason ? `: ${bk.cancelReason}` : ""
          }`,
          amount: refundAmt,
          paymentMethod:
            payMethod === "Tiền mặt / COD" ? "Tiền mặt / COD" : "Chuyển khoản",
          date: dateStr,
          dateIso,
          status: "refunded",
          countsTowardRealized: true,
          referenceType: "booking",
          referenceCode: bkCode,
          customerName: bk.fullName,
          actorName: "Quản lý / Lễ tân",
        });
      }
      continue;
    }

    if (bk.status === "Hết hạn giữ chỗ" || price <= 0) continue;
    if (invoicedBookingCodes.has(bkCodeUpper)) continue; // Đã hạch toán qua hóa đơn quầy

    if (payState === "paid") {
      seenCodes.add(bkCodeUpper);
      txList.push({
        id: `live-bk-${bk.id}`,
        code: bkCode,
        type: "in_service",
        channel,
        description: `Dịch vụ ${bk.service} (${bkCode}) — ${bk.fullName}`,
        amount: price,
        paymentMethod: payMethod,
        date: dateStr,
        dateIso,
        status: "completed",
        countsTowardRealized: true,
        referenceType: "booking",
        referenceCode: bkCode,
        customerName: bk.fullName,
        actorName:
          bk.collectedByName ||
          (channel === "online" ? "Hệ thống PayOS" : "Quầy Lễ tân"),
      });
    } else if (bk.status === "Hoàn thành" && payState === "unpaid") {
      // EC-FIN-02: Ca hoàn thành nhưng chưa thu tiền -> hiện "Chờ thu quầy", KHÔNG cộng KPI thực thu
      seenCodes.add(bkCodeUpper);
      txList.push({
        id: `live-bk-unpaid-${bk.id}`,
        code: bkCode,
        type: "in_service",
        channel,
        description: `Ca hoàn thành chờ thu tại quầy: ${bk.service} (${bkCode}) — ${bk.fullName}`,
        amount: price,
        paymentMethod: "Tiền mặt / COD",
        date: dateStr,
        dateIso,
        status: "pending_counter",
        countsTowardRealized: false,
        referenceType: "booking",
        referenceCode: bkCode,
        customerName: bk.fullName,
        actorName: "Chờ Lễ tân thu tiền",
      });
    }
  }

  // 4. Đơn hàng Cửa hàng Shop (BR-FIN-03, EC-FIN-01)
  for (const ord of input.shopOrders) {
    const ordCode = (ord.orderCode || ord.id).trim();
    const ordCodeUpper = ordCode.toUpperCase();
    const pmLower = String(ord.paymentMethod || "").toLowerCase();
    const isPrepaidOnline =
      ord.paymentMethod === "Banking" ||
      pmLower.includes("payos") ||
      pmLower.includes("bank");
    const payMethod = normalizePaymentMethodV15(ord.paymentMethod);
    const dateStr = formatDateTimeIso(
      ord.returnedAt || ord.cancelledAt || ord.createdAt,
      todayIso
    );
    const dateIso = parseDateIsoFromAny(dateStr, todayIso);

    if (ord.status === "cancelled") {
      if (isPrepaidOnline && ord.totalAmount > 0) {
        const cnCode = `RF-${ordCode}`;
        seenCodes.add(cnCode.toUpperCase());
        txList.push({
          id: `live-ord-cancel-${ord.id}`,
          code: cnCode,
          type: "out_refund",
          channel: "online",
          description: `Hoàn tiền hủy đơn Shop ${ordCode} — ${ord.customerName}`,
          amount: Math.round(ord.totalAmount),
          paymentMethod: "Chuyển khoản",
          date: dateStr,
          dateIso,
          status: "refunded",
          countsTowardRealized: true,
          referenceType: "shop_order",
          referenceCode: ordCode,
          customerName: ord.customerName,
          actorName: "Quản lý cửa hàng",
        });
      }
      continue;
    }

    if (ord.status === "returned") {
      if (ord.totalAmount > 0) {
        const rfCode = `RF-${ordCode}`;
        seenCodes.add(rfCode.toUpperCase());
        txList.push({
          id: `live-ord-ret-${ord.id}`,
          code: rfCode,
          type: "out_refund",
          channel: "online",
          description: `Hoàn tiền đổi trả đơn Shop ${ordCode} — ${ord.customerName}`,
          amount: Math.round(ord.totalAmount),
          paymentMethod: isPrepaidOnline ? "Chuyển khoản" : "Tiền mặt / COD",
          date: dateStr,
          dateIso,
          status: "refunded",
          countsTowardRealized: true,
          referenceType: "shop_order",
          referenceCode: ordCode,
          customerName: ord.customerName,
          actorName: "Quản lý cửa hàng",
        });
      }
      continue;
    }

    const isDeliveredOrReceived =
      ord.status === "delivered" || ord.status === "received";
    const realized = isPrepaidOnline || isDeliveredOrReceived;
    seenCodes.add(ordCodeUpper);

    txList.push({
      id: `live-ord-${ord.id}`,
      code: ordCode,
      type: "in_shop",
      channel: ord.fulfillmentMethod === "pickup" ? "counter" : "online",
      description: `Đơn Shop ${ordCode} — ${ord.customerName} (${ord.items.length} SP)`,
      amount: Math.round(ord.totalAmount),
      paymentMethod: payMethod,
      date: formatDateTimeIso(ord.createdAt, todayIso),
      dateIso: parseDateIsoFromAny(ord.createdAt, todayIso),
      status: realized ? "completed" : "pending_cod",
      countsTowardRealized: realized,
      referenceType: "shop_order",
      referenceCode: ordCode,
      customerName: ord.customerName,
      actorName: isPrepaidOnline ? "Hệ thống PayOS" : "Đơn vị vận chuyển COD",
    });
  }

  // 5. Chi phí nhập kho thực nhận đạt chuẩn từ Đơn nhập NCC (BR-FIN-04, EC-FIN-06)
  for (const po of input.purchaseOrders) {
    if (
      po.status !== "received" &&
      po.status !== "received_partial" &&
      po.status !== "closed_short"
    ) {
      continue;
    }
    const goodImportAmount = po.lines.reduce((sum, line) => {
      const goodQty =
        typeof line.receivedQuantity === "number"
          ? Math.max(0, line.receivedQuantity)
          : po.status === "received"
          ? Math.max(0, line.confirmedQuantity ?? line.quantity)
          : 0;
      return sum + goodQty * Math.max(0, line.unitCost || 0);
    }, 0);

    if (goodImportAmount <= 0) continue;
    const poCode = po.code.trim();
    seenCodes.add(poCode.toUpperCase());
    const poDateStr = formatDateTimeIso(
      po.receivedAt || po.closedAt || po.createdAt,
      todayIso
    );
    const poDateIso = parseDateIsoFromAny(poDateStr, todayIso);
    const goodUnits = po.lines.reduce(
      (s, l) =>
        s +
        (typeof l.receivedQuantity === "number"
          ? Math.max(0, l.receivedQuantity)
          : po.status === "received"
          ? Math.max(0, l.confirmedQuantity ?? l.quantity)
          : 0),
      0
    );

    txList.push({
      id: `live-po-${po.id}`,
      code: poCode,
      type: "out_stock",
      channel: "counter",
      description: `Chi nhập kho đạt chuẩn đơn ${poCode} — ${po.supplierName} (${goodUnits} món đạt chuẩn)`,
      amount: Math.round(goodImportAmount),
      paymentMethod: "Chuyển khoản",
      date: poDateStr,
      dateIso: poDateIso,
      status: "completed",
      countsTowardRealized: true,
      referenceType: "po",
      referenceCode: poCode,
      actorName: "Animora Manager",
    });
  }

  // 6. Gộp Seed nghiệp vụ 30 ngày (chống trùng tuyệt đối theo mã chứng từ)
  if (seedBundle) {
    for (const sTx of seedBundle.transactions) {
      if (seenCodes.has(sTx.code.toUpperCase())) continue;
      if (
        sTx.referenceCode &&
        seenCodes.has(sTx.referenceCode.toUpperCase())
      ) {
        continue;
      }
      txList.push(sTx);
    }
  }

  // Lọc toàn bộ giao dịch theo kỳ đang chọn & sắp xếp mới nhất trước
  const allPeriodTransactions = txList
    .filter((tx) => isDateInFinancePeriod(tx.dateIso, input.period, now))
    .sort((a, b) => b.date.localeCompare(a.date));

  // Tính KPI thực thu (BR-FIN-02, BR-FIN-03, BR-FIN-04, EC-FIN-09)
  let serviceOnlineRevenue = 0;
  let serviceCounterRevenue = 0;
  let servicePendingCounterAmount = 0;
  let servicePendingCounterCount = 0;
  let shopRevenue = 0;
  let shopCompletedCount = 0;
  let shopPendingCodAmount = 0;
  let shopPendingCodCount = 0;
  let stockImportExpense = 0;
  let refundTotal = 0;

  for (const tx of allPeriodTransactions) {
    if (tx.type === "in_service" || tx.type === "in_surcharge") {
      if (tx.countsTowardRealized) {
        if (tx.channel === "counter") serviceCounterRevenue += tx.amount;
        else serviceOnlineRevenue += tx.amount;
      } else if (tx.status === "pending_counter") {
        servicePendingCounterAmount += tx.amount;
        servicePendingCounterCount += 1;
      }
    } else if (tx.type === "in_shop") {
      if (tx.countsTowardRealized) {
        shopRevenue += tx.amount;
        shopCompletedCount += 1;
      } else if (tx.status === "pending_cod") {
        shopPendingCodAmount += tx.amount;
        shopPendingCodCount += 1;
      }
    } else if (tx.type === "out_stock" && tx.countsTowardRealized) {
      stockImportExpense += tx.amount;
    } else if (tx.type === "out_refund" && tx.countsTowardRealized) {
      refundTotal += tx.amount;
    }
  }

  const serviceRevenue = serviceOnlineRevenue + serviceCounterRevenue;
  const totalInflow = serviceRevenue + shopRevenue;
  const totalOutflow = stockImportExpense + refundTotal;
  const netCashflow = totalInflow - totalOutflow;
  const serviceSharePct =
    totalInflow > 0 ? Number(((serviceRevenue / totalInflow) * 100).toFixed(1)) : 0;
  const shopSharePct =
    totalInflow > 0 ? Number(((shopRevenue / totalInflow) * 100).toFixed(1)) : 0;

  const kpis: FinanceKpiSummary = {
    serviceRevenue,
    serviceOnlineRevenue,
    serviceCounterRevenue,
    servicePendingCounterAmount,
    servicePendingCounterCount,
    shopRevenue,
    shopCompletedCount,
    shopPendingCodAmount,
    shopPendingCodCount,
    stockImportExpense,
    refundTotal,
    totalOutflow,
    totalInflow,
    netCashflow,
    serviceSharePct,
    shopSharePct,
  };

  const realizedTransactions = allPeriodTransactions.filter(
    (t) => t.countsTowardRealized
  );
  const chartBuckets = buildChartBuckets(realizedTransactions, input.period, now);

  // Tab 2: Hóa đơn & Hoàn/Bù Quầy LT trong kỳ
  const invoicesInPeriod = mergedInvoices
    .filter((inv) =>
      isDateInFinancePeriod(parseDateIsoFromAny(inv.issuedAt, todayIso), input.period, now)
    )
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  const manualLedgersInPeriod = mergedManualLedgers
    .filter((ml) =>
      isDateInFinancePeriod(parseDateIsoFromAny(ml.createdAt, todayIso), input.period, now)
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // Tab 3: Hiệu suất Bác sĩ & NVCS + Công suất lịch (100% nhân sự sống từ SQL Server)
  const periodBookings = input.bookings.filter((bk) =>
    isDateInFinancePeriod(parseDateIsoFromAny(bk.date, todayIso), input.period, now)
  );
  const workingDaysInPeriod =
    input.period === "7d" ? 6 : input.period === "all" ? 26 : 24;
  const capacitySlotsPerStaff = workingDaysInPeriod * 7; // 7 slot/ngày (08:00-17:00 trừ 12:00-13:00)

  const effectiveClinicStaff: FinanceStaffMember[] = [];
  const seenStaffKeys = new Set<string>();
  for (const s of input.staffList ?? []) {
    const key = String(s.staffId || s.staffName).trim().toLowerCase();
    if (!key || seenStaffKeys.has(key)) continue;
    seenStaffKeys.add(key);
    effectiveClinicStaff.push({
      ...s,
      aliases: [
        ...(s.aliases ?? []),
        s.staffId.toLowerCase(),
        s.staffName.trim().toLowerCase(),
      ],
    });
  }
  for (const bk of periodBookings) {
    const docId = String(bk.doctorId || "").trim();
    const docName = String(bk.doctorName || "").trim();
    if (!docId && !docName) continue;
    const alreadyInPool = effectiveClinicStaff.some(
      (s) =>
        (docId && s.staffId.toLowerCase() === docId.toLowerCase()) ||
        (docName &&
          (s.staffName.trim().toLowerCase() === docName.toLowerCase() ||
            (s.aliases ?? []).some((al) => docName.toLowerCase().includes(al))))
    );
    if (!alreadyInPool) {
      const syntheticId = docId || docName;
      const isVetName =
        docName.toLowerCase().startsWith("bs.") ||
        docName.toLowerCase().includes("bác sĩ");
      effectiveClinicStaff.push({
        staffId: syntheticId,
        staffName: docName || `Nhân sự #${docId}`,
        roleLabel: isVetName ? "Bác sĩ thú y" : "NV Chăm sóc",
        aliases: [syntheticId.toLowerCase(), docName.toLowerCase()].filter(Boolean),
      });
    }
  }

  const doctorPerformance: DoctorPerformanceRow[] = effectiveClinicStaff
    .map((staff) => {
      const aliases = (staff.aliases ?? []).filter(Boolean);
      const staffBookings = periodBookings.filter((bk) => {
        const docId = (bk.doctorId || "").trim().toLowerCase();
        const docName = (bk.doctorName || "").trim().toLowerCase();
        return (
          (docId && docId === staff.staffId.toLowerCase()) ||
          (docName && docName === staff.staffName.trim().toLowerCase()) ||
          aliases.some((alias) => (docName && docName.includes(alias)) || (docId && docId === alias))
        );
      });

      let completedCount = 0;
      let activeCount = 0;
      let cancelledCount = 0;
      let noShowCount = 0;
      let generatedServiceRevenue = 0;

      for (const bk of staffBookings) {
        if (bk.status === "Hoàn thành") {
          completedCount += 1;
          if (bk.paymentState === "paid") {
            generatedServiceRevenue += resolveBookingEffectivePrice(bk);
          }
        } else if (bk.status === "Đã hủy" || bk.status === "Hết hạn giữ chỗ") {
          cancelledCount += 1;
        } else if (bk.status === "Không đến") {
          noShowCount += 1;
        } else {
          activeCount += 1;
        }
      }

      const totalBookings = staffBookings.length;
      const completionRatePct =
        totalBookings > 0
          ? Math.round((completedCount / totalBookings) * 100)
          : 0;
      const estimatedUtilizationPct = Math.min(
        100,
        Math.round(((completedCount + activeCount) / capacitySlotsPerStaff) * 100)
      );

      return {
        staffId: staff.staffId,
        staffName: staff.staffName,
        roleLabel: staff.roleLabel,
        totalBookings,
        completedCount,
        activeCount,
        cancelledCount,
        noShowCount,
        completionRatePct,
        estimatedUtilizationPct,
        generatedServiceRevenue,
      };
    }
  ).sort((a, b) => b.completedCount - a.completedCount);

  // Tab 4: Sản phẩm bán chạy & Gợi ý nhập kho (BR-FIN-09 — dùng SSOT Module 6.4)
  const periodValidOrders = input.shopOrders.filter(
    (ord) =>
      ord.status !== "cancelled" &&
      ord.status !== "returned" &&
      isDateInFinancePeriod(
        parseDateIsoFromAny(ord.createdAt, todayIso),
        input.period,
        now
      )
  );
  const salesByProductId = new Map<string, { qty: number; revenue: number }>();
  for (const ord of periodValidOrders) {
    for (const item of ord.items || []) {
      const itemNameNorm = String(item.productName || "").trim().toLowerCase();
      const matchedProd = input.products.find(
        (p) =>
          (item.productId && p.id === item.productId) ||
          (itemNameNorm && String(p.name || "").trim().toLowerCase() === itemNameNorm)
      );
      const pid = matchedProd?.id || item.productId || item.productName || "unknown";
      const prev = salesByProductId.get(pid) || { qty: 0, revenue: 0 };
      prev.qty += Math.max(1, Math.trunc(item.quantity || 1));
      prev.revenue += Math.round((item.price || 0) * Math.max(1, item.quantity || 1));
      salesByProductId.set(pid, prev);
    }
  }
  // Bổ sung sản lượng xuất bán từ stockMovements nếu chưa có trong order live
  for (const mv of input.stockMovements) {
    if (mv.type !== "sale") continue;
    if (
      !isDateInFinancePeriod(
        parseDateIsoFromAny(mv.createdAt, todayIso),
        input.period,
        now
      )
    ) {
      continue;
    }
    if (!salesByProductId.has(mv.productId)) {
      const prod = input.products.find((p) => p.id === mv.productId);
      const qty = Math.abs(mv.rawQuantity || mv.quantityDelta);
      salesByProductId.set(mv.productId, {
        qty,
        revenue: qty * (prod?.price || 0),
      });
    }
  }

  const productRows: TopProductSalesRow[] = input.products.map((prod) => {
    const supplierName =
      input.supplierByProductId?.[prod.id] ||
      (prod.category === "medicine"
        ? "Công ty CP Dược Thú Y Vemedim"
        : "Công ty TNHH Royal Canin Việt Nam");
    const suggestion = computeProductReorderSuggestion({
      product: prod,
      movements: input.stockMovements,
      purchaseOrders: input.purchaseOrders,
      supplierName,
      leadTimeDays: 3,
      periodDays: input.period === "7d" ? 7 : 14,
      reserveDays: 7,
      now,
    });
    const sales = salesByProductId.get(prod.id) || { qty: 0, revenue: 0 };
    return {
      productId: prod.id,
      productName: prod.name,
      category: prod.category,
      soldQty: sales.qty,
      revenue: sales.revenue,
      currentStock: Math.max(0, prod.stock ?? 0),
      inTransitQty: suggestion.inTransitQty,
      dailyVelocity: Number(suggestion.dailyVelocity.toFixed(2)),
      suggestedQty: suggestion.suggestedQty,
      supplierName,
      needsReorder: suggestion.needsReorder,
      isHidden: Boolean(prod.isHidden),
    };
  });

  const topProducts = [...productRows]
    .filter((r) => !r.isHidden)
    .sort((a, b) => b.revenue - a.revenue || b.soldQty - a.soldQty)
    .slice(0, 10);

  const reorderProducts = [...productRows]
    .filter((r) => !r.isHidden && (r.needsReorder || r.currentStock < 5))
    .sort((a, b) => b.suggestedQty - a.suggestedQty || a.currentStock - b.currentStock);

  return {
    period: input.period,
    periodLabel: FINANCE_PERIOD_LABELS[input.period],
    allPeriodTransactions,
    kpis,
    chartBuckets,
    invoicesInPeriod,
    manualLedgersInPeriod,
    doctorPerformance,
    topProducts,
    reorderProducts,
  };
}

export function filterFinanceTransactions(
  transactions: UnifiedFinanceTransaction[],
  filter: FinanceFilterState
): UnifiedFinanceTransaction[] {
  const q = filter.searchQuery.trim().toLowerCase();
  return transactions.filter((tx) => {
    if (filter.typeFilter === "in" && !tx.type.startsWith("in_")) return false;
    if (filter.typeFilter === "out" && !tx.type.startsWith("out_")) return false;
    if (
      filter.typeFilter !== "all" &&
      filter.typeFilter !== "in" &&
      filter.typeFilter !== "out" &&
      tx.type !== filter.typeFilter
    ) {
      return false;
    }
    if (filter.channelFilter !== "all" && tx.channel !== filter.channelFilter) {
      return false;
    }
    if (
      filter.paymentMethodFilter !== "all" &&
      tx.paymentMethod !== filter.paymentMethodFilter
    ) {
      return false;
    }
    if (q) {
      const hay = [
        tx.code,
        tx.referenceCode,
        tx.description,
        tx.customerName,
        tx.actorName,
        tx.paymentMethod,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
