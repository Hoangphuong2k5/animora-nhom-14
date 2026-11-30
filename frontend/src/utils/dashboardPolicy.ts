import type { Booking } from "@/types/animora.type";
import type { CustomerOrder, ReturnRefundRequest } from "@/types/order.type";
import type {
  MedicineBoxRequest,
  ShiftRequest,
} from "@/types/expert.type";
import type {
  ManualRefundCompensationEntry,
  ReceptionistLeaveRequest,
  ServiceInvoiceRecord,
} from "@/data/receptionist/types";
import type { PurchaseOrder, PurchaseOrderStatus } from "@/data/managerOpsData";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import type { StockMovementRecord } from "@/utils/stockLedger";
import type { ShopVoucher, VoucherAuditLogEntry } from "@/utils/voucherSync";
import type { UnifiedBookingAuditEntry } from "@/utils/servicePricingSync";
import type {
  SalaryAuditLogEntry,
  StaffAuditLogEntry,
} from "@/utils/clinicalSync/staffAuditLog";
import type { CustomerAuditLogEntry } from "@/utils/customerPolicy";
import type { PetDirectoryAuditEntry } from "@/utils/petDirectoryPolicy";
import {
  DEFAULT_SYSTEM_USERS_V15,
  type UserAccountAuditLogEntry,
} from "@/utils/userAccountPolicy";
import type { SystemSettingsAuditEntry } from "@/utils/systemSettingsPolicy";
import {
  buildUnifiedFinanceSnapshot,
  isDateInFinancePeriod,
  type DoctorPerformanceRow,
  type FinanceChartBucket,
  type FinanceKpiSummary,
  type FinancePeriodKey,
  type TopProductSalesRow,
} from "@/utils/financePolicy";
import {
  getCanonicalPaymentStatus,
  getDisplayBookingStatus,
  type ExtendedBooking,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import {
  SERVICE_SEED_REVIEWS,
  type ServicePublicReviewItem,
} from "@/utils/serviceReviewHelpers";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { isSundayDateIso } from "@/utils/expertPolicy";

export type DashboardPeriodKey = Exclude<FinancePeriodKey, "all">;
export type DashboardPortalRole = "manager" | "admin";

export const ADMIN_USERS_STORAGE_KEY = "animora_admin_user_list_v3";
export const ADMIN_USERS_SYNC_EVENT = "animora_admin_users_sync";
export const ADMIN_NOTIF_READ_IDS_KEY = "animora_admin_notif_read_ids_v1";

export type SystemRoleCode =
  | "admin"
  | "manager"
  | "vet"
  | "care_staff"
  | "receptionist"
  | "user"
  | "supplier";

export interface DashboardAccountRecord {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: SystemRoleCode;
  status: "active" | "locked";
  createdAt: string;
}

export const DEFAULT_ADMIN_7_ROLES_ACCOUNTS: DashboardAccountRecord[] =
  DEFAULT_SYSTEM_USERS_V15.map((u) => ({
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
  }));

export const CORE_6_STAFF_ROSTER: ReadonlyArray<{
  staffId: string;
  staffName: string;
  roleCode: "vet" | "care_staff" | "receptionist";
  roleLabel: "Bác sĩ thú y" | "NV Chăm sóc" | "Lễ tân";
  avatar: string;
  aliases: string[];
}> = [
  {
    staffId: "exp-vet-01",
    staffName: "BS. Lê Huy Hoàng",
    roleCode: "vet",
    roleLabel: "Bác sĩ thú y",
    avatar:
      "https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=150&auto=format&fit=crop&q=80",
    aliases: ["lê huy hoàng", "le huy hoang", "exp-vet-01"],
  },
  {
    staffId: "exp-vet-02",
    staffName: "BS. Ngô Phước Toàn",
    roleCode: "vet",
    roleLabel: "Bác sĩ thú y",
    avatar:
      "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=150&auto=format&fit=crop&q=80",
    aliases: ["ngô phước toàn", "ngo phuoc toan", "exp-vet-02"],
  },
  {
    staffId: "exp-vet-03",
    staffName: "BS. Nguyễn Thúc Hoàng Phương",
    roleCode: "vet",
    roleLabel: "Bác sĩ thú y",
    avatar:
      "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=150&auto=format&fit=crop&q=80",
    aliases: [
      "nguyễn thúc hoàng phương",
      "nguyen thuc hoang phuong",
      "hoàng phương",
      "exp-vet-03",
    ],
  },
  {
    staffId: "exp-spa-01",
    staffName: "Phan Thị Đình Thùy",
    roleCode: "care_staff",
    roleLabel: "NV Chăm sóc",
    avatar:
      "https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?w=150&auto=format&fit=crop&q=80",
    aliases: ["phan thị đình thùy", "phan thi dinh thuy", "exp-spa-01", "st-2"],
  },
  {
    staffId: "exp-spa-02",
    staffName: "Nguyễn Văn Tuấn Anh",
    roleCode: "care_staff",
    roleLabel: "NV Chăm sóc",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    aliases: ["nguyễn văn tuấn anh", "nguyen van tuan anh", "exp-spa-02", "st-3"],
  },
  {
    staffId: "rec-01",
    staffName: "LT. Trần Ngọc Bảo Trâm",
    roleCode: "receptionist",
    roleLabel: "Lễ tân",
    avatar:
      "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80",
    aliases: ["trần ngọc bảo trâm", "tran ngoc bao tram", "rec-01", "lễ tân"],
  },
];

const OPEN_PO_STATUSES = new Set<PurchaseOrderStatus>([
  "sent",
  "supplier_confirmed",
  "delivering",
  "received_at_dock",
  "received_partial",
]);

export interface DashboardActionAlert {
  id: string;
  tag: string;
  title: string;
  description: string;
  count: number;
  severity: "critical" | "warning" | "info";
  href: string;
  ctaLabel: string;
  actionType: "link" | "low_stock_modal";
}

export interface RoleAccountBucket {
  role: SystemRoleCode;
  label: string;
  shortLabel: string;
  total: number;
  active: number;
  locked: number;
}

export interface DashboardDonutSlice {
  id: "vet" | "spa" | "shop";
  name: string;
  revenue: number;
  percent: number;
  count: number;
  color: string;
}

export interface DashboardTopServiceRow {
  name: string;
  category: "Thú y & Lâm sàng" | "Chăm sóc & Spa";
  bookingsCount: number;
  revenue: number;
}

export type StaffDutyStatusToday =
  | "on_duty"
  | "leave_regular"
  | "leave_emergency"
  | "sunday_off";

export interface StaffTodayRosterItem {
  staffId: string;
  staffName: string;
  roleCode: "vet" | "care_staff" | "receptionist";
  roleLabel: "Bác sĩ thú y" | "NV Chăm sóc" | "Lễ tân";
  avatar: string;
  dutyStatusToday: StaffDutyStatusToday;
  dutyLabelToday: string;
  completedCasesInPeriod: number;
  totalBookingsInPeriod: number;
  estimatedUtilizationPct: number;
  averageRating: number | null;
  reviewCount: number;
}

export interface TodayTimelineBookingRow {
  id: string;
  code: string;
  date: string;
  timeSlot: string;
  service: string;
  petName: string;
  petSpecies: string;
  ownerName: string;
  ownerPhone: string;
  staffName: string;
  channel: "online" | "counter";
  status: string;
  paymentStatus: "paid" | "unpaid" | "partial_fee" | "refunded";
  amount: number;
  isPreferredStaff: boolean;
  isEmergencyNeedsCoord: boolean;
}

export type SystemAuditModule =
  | "booking"
  | "staff"
  | "customer"
  | "pet"
  | "stock"
  | "voucher"
  | "user_rbac"
  | "system_settings";

export interface UnifiedSystemAuditEntry {
  id: string;
  module: SystemAuditModule;
  moduleLabel: string;
  actionLabel: string;
  actorName: string;
  targetRef: string;
  summary: string;
  reason?: string;
  createdAt: string;
  timestampMs: number;
  hrefManager: string;
  hrefAdmin: string;
}

export interface DashboardSnapshotInput {
  period: DashboardPeriodKey;
  now?: Date;
  bookings: ExtendedBooking[];
  shopOrders: CustomerOrder[];
  returnRequests: ReturnRefundRequest[];
  invoices: ServiceInvoiceRecord[];
  manualLedgers: ManualRefundCompensationEntry[];
  purchaseOrders: PurchaseOrder[];
  products: ExtendedProduct[];
  supplierByProductId?: Record<string, string>;
  stockMovements: StockMovementRecord[];
  expertShiftRequests: Array<{ expertId: string; request: ShiftRequest }>;
  receptionistLeaveRequests: ReceptionistLeaveRequest[];
  medicineBoxRequests: MedicineBoxRequest[];
  accounts: DashboardAccountRecord[];
  lockedPostpaidCustomerCount: number;
  overdueVaccinePetCount: number;
  bookingAuditLogs?: UnifiedBookingAuditEntry[];
  staffAuditLogs?: StaffAuditLogEntry[];
  salaryAuditLogs?: SalaryAuditLogEntry[];
  customerAuditLogs?: CustomerAuditLogEntry[];
  petAuditLogs?: PetDirectoryAuditEntry[];
  voucherAuditLogs?: VoucherAuditLogEntry[];
  userAccountAuditLogs?: UserAccountAuditLogEntry[];
  systemSettingsAuditLogs?: SystemSettingsAuditEntry[];
}

export interface DashboardSnapshot {
  period: DashboardPeriodKey;
  periodLabel: string;
  todayIso: string;
  isSunday: boolean;
  financeKpis: FinanceKpiSummary;
  chartBuckets: FinanceChartBucket[];
  donutBreakdown: DashboardDonutSlice[];
  doctorPerformance: DoctorPerformanceRow[];
  topServices: DashboardTopServiceRow[];
  topProducts: TopProductSalesRow[];
  reorderItems: TopProductSalesRow[];
  staffTodayRoster: StaffTodayRosterItem[];
  todayTimelineBookings: TodayTimelineBookingRow[];
  roleAccountSummary: RoleAccountBucket[];
  managerSummary: {
    totalRevenueInPeriod: number;
    netCashflowInPeriod: number;
    bookingsInPeriodCount: number;
    todayBookingsCount: number;
    activeBookingsCount: number;
    emergencyNeedsCoordCount: number;
    pendingCounterPaymentCount: number;
    onDutyStaffTodayCount: number;
    totalCoreStaffCount: number;
    zeroVetsToday: boolean;
    receptionistAbsentToday: boolean;
    pendingLeaveRequestsCount: number;
    pendingOrdersCount: number;
    pendingReturnsCount: number;
    pendingMedicineProposalsCount: number;
    openPoCount: number;
    reorderSkuCount: number;
    overdueVaccinePetCount: number;
  };
  adminSummary: {
    totalAccounts: number;
    activeAccounts: number;
    lockedAccounts: number;
    totalRevenueInPeriod: number;
    netCashflowInPeriod: number;
    bookingsInPeriodCount: number;
    lateCancel30PctCount: number;
    lockedPostpaidCustomerCount: number;
    totalAuditLogsCount: number;
    openSystemIssuesCount: number;
  };
  managerActionAlerts: DashboardActionAlert[];
  adminSystemAlerts: DashboardActionAlert[];
  unifiedAuditLogs: UnifiedSystemAuditEntry[];
}

function parseIsoDateSafe(raw?: string | null, fallbackIso = "2026-11-27"): string {
  if (!raw) return fallbackIso;
  const trimmed = raw.trim();
  const iso = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const dmy = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) return getTodayLocalIso(d);
  return fallbackIso;
}

function parseTimestampMsSafe(raw?: string | null): number {
  if (!raw) return 0;
  const cleaned = raw.trim();
  // Support "DD-MM-YYYY HH:mm" or "DD/MM/YYYY HH:mm"
  const dmyTime = cleaned.match(
    /^(\d{2})[-/](\d{2})[-/](\d{4})(?:[\s,T]+(\d{2}):(\d{2}))?/
  );
  if (dmyTime) {
    const [, dd, mm, yyyy, hh = "00", min = "00"] = dmyTime;
    const ms = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(min)
    ).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  const isoTime = cleaned.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[\sT]+(\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (isoTime) {
    const [, yyyy, mm, dd, hh = "00", min = "00", sec = "00"] = isoTime;
    const ms = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(min),
      Number(sec)
    ).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  const d = new Date(cleaned).getTime();
  return Number.isNaN(d) ? 0 : d;
}

function classifyServiceGroupV15(
  serviceName?: string
): "Thú y & Lâm sàng" | "Chăm sóc & Spa" {
  const s = (serviceName || "").toLowerCase();
  if (
    s.includes("spa") ||
    s.includes("tắm") ||
    s.includes("cắt tỉa") ||
    s.includes("groom") ||
    s.includes("vệ sinh") ||
    s.includes("massage") ||
    s.includes("chăm sóc")
  ) {
    return "Chăm sóc & Spa";
  }
  return "Thú y & Lâm sàng";
}

function resolveBookingEffectiveAmount(b: ExtendedBooking): number {
  if (typeof b.adjustedPrice === "number" && b.adjustedPrice > 0) {
    return b.adjustedPrice;
  }
  const maybeTotal = (b as { totalPrice?: number }).totalPrice;
  if (typeof maybeTotal === "number" && maybeTotal > 0) {
    return maybeTotal;
  }
  if (typeof b.estimatedPrice === "number" && b.estimatedPrice > 0) {
    return b.estimatedPrice;
  }
  return 0;
}

/**
 * BR-DSH-02 / EC-DSH-07:
 * Ánh xạ an toàn mọi deep-link `/manager/*` sang `/admin/*` cho cổng Admin chỉ xem.
 */
export function remapPortalHrefForAdmin(href?: string): string {
  if (!href) return "/admin";
  if (href.startsWith("/admin")) return href;
  if (href.startsWith("/manager")) {
    return href.replace(/^\/manager\b/, "/admin").replace(/[?&]createPO=1(&productId=[^&]*)?/g, "");
  }
  return href;
}

/**
 * Hợp nhất Audit Log toàn hệ sinh thái từ 6 module bất biến (BR-DSH-08).
 */
export function buildUnifiedSystemAuditLogs(params: {
  bookingAuditLogs?: UnifiedBookingAuditEntry[];
  staffAuditLogs?: StaffAuditLogEntry[];
  salaryAuditLogs?: SalaryAuditLogEntry[];
  customerAuditLogs?: CustomerAuditLogEntry[];
  petAuditLogs?: PetDirectoryAuditEntry[];
  stockMovements?: StockMovementRecord[];
  voucherAuditLogs?: VoucherAuditLogEntry[];
  userAccountAuditLogs?: UserAccountAuditLogEntry[];
  systemSettingsAuditLogs?: SystemSettingsAuditEntry[];
}): UnifiedSystemAuditEntry[] {
  const list: UnifiedSystemAuditEntry[] = [];
  const seen = new Set<string>();

  const pushUnique = (entry: UnifiedSystemAuditEntry) => {
    const key = `${entry.module}:${entry.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push(entry);
  };

  for (const b of params.bookingAuditLogs || []) {
    pushUnique({
      id: b.id,
      module: "booking",
      moduleLabel: "Lịch hẹn & Bảng giá",
      actionLabel: b.actionLabel,
      actorName: b.actorName || "Quản lý",
      targetRef: b.targetCode || "BOOKING",
      summary:
        b.beforeState && b.afterState
          ? `${b.beforeState} → ${b.afterState}`
          : b.afterState || b.actionLabel,
      reason: b.reason,
      createdAt: b.createdAt,
      timestampMs: parseTimestampMsSafe(b.createdAt),
      hrefManager: b.targetCode
        ? `/manager/bookings?code=${encodeURIComponent(b.targetCode)}`
        : "/manager/bookings",
      hrefAdmin: b.targetCode
        ? `/admin/bookings?code=${encodeURIComponent(b.targetCode)}`
        : "/admin/bookings",
    });
  }

  for (const s of params.staffAuditLogs || []) {
    pushUnique({
      id: s.id,
      module: "staff",
      moduleLabel: "Nhân sự & Nghỉ phép",
      actionLabel: s.actionLabel,
      actorName: s.actorName || "Quản lý",
      targetRef: s.targetStaffName || s.targetRef || "STAFF",
      summary:
        s.beforeState && s.afterState
          ? `${s.beforeState} → ${s.afterState}`
          : s.afterState || s.actionLabel,
      reason: s.reason,
      createdAt: s.createdAt,
      timestampMs: parseTimestampMsSafe(s.createdAt),
      hrefManager: "/manager/staff?tab=requests",
      hrefAdmin: "/admin/staff?tab=requests",
    });
  }

  for (const sal of params.salaryAuditLogs || []) {
    pushUnique({
      id: `sal-${sal.id}`,
      module: "staff",
      moduleLabel: "Nhân sự & Lương",
      actionLabel: "Điều chỉnh mức lương cấp dưới",
      actorName: sal.changedBy || "Quản lý",
      targetRef: sal.targetName,
      summary: `${sal.oldSalary.toLocaleString("vi-VN")}đ → ${sal.newSalary.toLocaleString("vi-VN")}đ`,
      reason: sal.reason,
      createdAt: sal.changedAt,
      timestampMs: parseTimestampMsSafe(sal.changedAt),
      hrefManager: "/manager/staff?tab=salary",
      hrefAdmin: "/admin/staff?tab=salary",
    });
  }

  for (const c of params.customerAuditLogs || []) {
    pushUnique({
      id: c.id,
      module: "customer",
      moduleLabel: "Khách hàng & TK",
      actionLabel: c.actionLabel,
      actorName: c.actorName || "Hệ thống",
      targetRef: c.customerName || c.customerPhone,
      summary: `${c.beforeState} → ${c.afterState}`,
      reason: c.reason,
      createdAt: c.createdAt,
      timestampMs: parseTimestampMsSafe(c.createdAt),
      hrefManager: c.customerPhone
        ? `/manager/customers?q=${encodeURIComponent(c.customerPhone)}`
        : "/manager/customers",
      hrefAdmin: c.customerPhone
        ? `/admin/customers?q=${encodeURIComponent(c.customerPhone)}`
        : "/admin/customers",
    });
  }

  for (const p of params.petAuditLogs || []) {
    const petIdStr = p.petId || "";
    pushUnique({
      id: p.id,
      module: "pet",
      moduleLabel: "Thú cưng & Y tế",
      actionLabel: p.actionLabel,
      actorName: p.actorName || "Bác sĩ thú y",
      targetRef: p.petName,
      summary: p.beforeState
        ? `${p.beforeState} → ${p.afterState}`
        : p.afterState || p.sourceLabel || p.actionLabel,
      reason: p.reason,
      createdAt: p.createdAt,
      timestampMs: parseTimestampMsSafe(p.createdAt),
      hrefManager: petIdStr
        ? `/manager/pets?petId=${encodeURIComponent(petIdStr)}`
        : "/manager/pets",
      hrefAdmin: petIdStr
        ? `/admin/pets?petId=${encodeURIComponent(petIdStr)}`
        : "/admin/pets",
    });
  }

  for (const mv of (params.stockMovements || []).slice(0, 40)) {
    const sign = mv.quantityDelta > 0 ? `+${mv.quantityDelta}` : `${mv.quantityDelta}`;
    pushUnique({
      id: mv.id,
      module: "stock",
      moduleLabel: "Kho & Đơn nhập",
      actionLabel:
        mv.type === "import"
          ? "Nhập kho từ NCC"
          : mv.type === "sale"
          ? "Xuất bán hàng / Đơn thuốc"
          : mv.type === "usage"
          ? "BS xuất dùng lâm sàng"
          : mv.type === "sale_return"
          ? "Hoàn bán cộng kho"
          : mv.type === "defective_return"
          ? "Ghi nhận Hàng lỗi (0 kho bán)"
          : "Điều chỉnh tồn kho",
      actorName: mv.actorName || "Hệ thống",
      targetRef: mv.referenceCode || mv.productName,
      summary: `${mv.productName} (${sign} · tồn ${mv.beforeStock} → ${mv.afterStock})`,
      reason: mv.reason,
      createdAt: mv.createdAt,
      timestampMs: parseTimestampMsSafe(mv.createdAt),
      hrefManager: "/manager/shop?tab=ledger",
      hrefAdmin: "/admin/shop?tab=ledger",
    });
  }

  for (const v of params.voucherAuditLogs || []) {
    pushUnique({
      id: v.id,
      module: "voucher",
      moduleLabel: "Voucher & PA2",
      actionLabel:
        v.action === "ISSUE_PA2"
          ? "Phát hành Voucher PA2 15%"
          : v.action === "REVERT"
          ? "Hoàn lượt Voucher tự động"
          : v.action === "CREATE"
          ? "Tạo mới Voucher"
          : v.action === "UPDATE"
          ? "Cập nhật / Gia hạn Voucher"
          : v.action === "PAUSE"
          ? "Tạm dừng Voucher"
          : v.action === "ACTIVATE"
          ? "Kích hoạt Voucher"
          : "Xóa Voucher",
      actorName: v.actorLabel || "Quản lý",
      targetRef: v.voucherCode,
      summary: v.detail || v.voucherCode,
      createdAt: v.timestamp,
      timestampMs: parseTimestampMsSafe(v.timestamp),
      hrefManager: `/manager/vouchers?code=${encodeURIComponent(v.voucherCode)}`,
      hrefAdmin: `/admin/vouchers?code=${encodeURIComponent(v.voucherCode)}`,
    });
  }

  for (const ua of params.userAccountAuditLogs || []) {
    pushUnique({
      id: ua.id,
      module: "user_rbac",
      moduleLabel: "Tài khoản & Phân quyền",
      actionLabel: ua.actionLabel,
      actorName: ua.actorName || "Admin",
      targetRef: ua.targetUserName || ua.targetEmail,
      summary: `${ua.beforeState} → ${ua.afterState}`,
      reason: ua.reason,
      createdAt: ua.createdAt,
      timestampMs: parseTimestampMsSafe(ua.createdAt),
      hrefManager: "/admin/users",
      hrefAdmin: `/admin/users?q=${encodeURIComponent(ua.targetEmail)}`,
    });
  }

  for (const st of params.systemSettingsAuditLogs || []) {
    if (st.group === "service_price") continue; // service_price đã nằm trong kho booking, tránh ghi đúp
    pushUnique({
      id: st.id,
      module: "system_settings",
      moduleLabel: "Cài đặt, Chính sách & PayOS",
      actionLabel: st.actionLabel,
      actorName: st.actorName || "Quản trị viên (Admin)",
      targetRef: st.targetKey || "dbo.system_settings",
      summary: `${st.beforeState} → ${st.afterState}`,
      reason: st.reason,
      createdAt: st.createdAt,
      timestampMs: parseTimestampMsSafe(st.createdAt),
      hrefManager: "/manager/bookings",
      hrefAdmin: "/admin/settings",
    });
  }

  return list.sort((a, b) => b.timestampMs - a.timestampMs);
}

function escapeCsvCellSafe(value: unknown): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  // Chống CSV Formula Injection (EC-DSH-09)
  const neutralized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * BR-DSH-08 / EC-DSH-09:
 * Xuất CSV Audit Log toàn hệ thống chuẩn UTF-8 BOM + chống Formula Injection.
 */
export function buildSystemAuditLogsCsv(logs: UnifiedSystemAuditEntry[]): string {
  const headers = [
    "Thời gian",
    "Phân hệ",
    "Hành động",
    "Người thao tác",
    "Đối tượng / Mã",
    "Chi tiết (Trước -> Sau)",
    "Lý do",
  ];
  const rows = logs.map((l) =>
    [
      l.createdAt,
      l.moduleLabel,
      l.actionLabel,
      l.actorName,
      l.targetRef,
      l.summary,
      l.reason || "",
    ]
      .map(escapeCsvCellSafe)
      .join(",")
  );
  return `\uFEFF${[headers.map(escapeCsvCellSafe).join(","), ...rows].join("\n")}`;
}

/**
 * BR-DSH-01..08:
 * Hàm SSOT tổng hợp toàn bộ số liệu sống cho `/manager` & `/admin`.
 */
export function buildDashboardSnapshot(
  input: DashboardSnapshotInput
): DashboardSnapshot {
  const now = input.now ?? new Date();
  const todayIso = getTodayLocalIso(now);
  const isSunday = isSundayDateIso(todayIso);

  // 1. Gọi thẳng SSOT financePolicy (khớp 100% /manager/finance & /admin/finance)
  const financeSnapshot = buildUnifiedFinanceSnapshot({
    period: input.period,
    now,
    bookings: input.bookings as unknown as Booking[],
    shopOrders: input.shopOrders,
    serviceInvoices: input.invoices,
    manualLedgers: input.manualLedgers,
    purchaseOrders: input.purchaseOrders,
    products: input.products,
    supplierByProductId: input.supplierByProductId,
    stockMovements: input.stockMovements,
  });

  // 2. Phân tích Bookings trong kỳ & Hôm nay
  const periodBookings = input.bookings.filter((b) =>
    isDateInFinancePeriod(parseIsoDateSafe(b.date, todayIso), input.period, now)
  );
  const activeStatuses = new Set([
    "Giữ chỗ",
    "Đã xác nhận",
    "Đã đến",
    "Đang làm",
  ]);
  const activeBookingsCount = input.bookings.filter((b) =>
    activeStatuses.has(getDisplayBookingStatus(b))
  ).length;
  const emergencyNeedsCoordCount = input.bookings.filter(
    (b) => getDisplayBookingStatus(b) === "Cần điều phối"
  ).length;
  const lateCancel30PctCount = input.bookings.filter((b) => {
    const st = getDisplayBookingStatus(b);
    const pay = getCanonicalPaymentStatus(b);
    return (
      st === "Đã hủy" &&
      (pay === "partial_fee" ||
        (typeof b.cancellationFee === "number" && b.cancellationFee > 0))
    );
  }).length;

  // Timeline lịch hẹn hôm nay (sắp xếp theo timeSlot)
  const todayTimelineBookings: TodayTimelineBookingRow[] = input.bookings
    .filter((b) => parseIsoDateSafe(b.date, "") === todayIso)
    .map((b) => {
      const displayStatus = getDisplayBookingStatus(b);
      const channelVal: "online" | "counter" =
        b.bookingChannel === "counter" ? "counter" : "online";
      return {
        id: b.id,
        code: b.code || b.id,
        date: parseIsoDateSafe(b.date, todayIso),
        timeSlot: (b.timeSlot || "09:00").slice(0, 5),
        service: b.service || "Dịch vụ phòng khám",
        petName: b.petName || "Thú cưng",
        petSpecies: b.petType || "Chó",
        ownerName: b.fullName || "Khách hàng",
        ownerPhone: b.phone || "",
        staffName: b.staffName || b.doctorName || "Chưa gán",
        channel: channelVal,
        status: displayStatus,
        paymentStatus: getCanonicalPaymentStatus(b),
        amount: resolveBookingEffectiveAmount(b),
        isPreferredStaff: Boolean(b.isPreferredStaff),
        isEmergencyNeedsCoord: displayStatus === "Cần điều phối",
      };
    })
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  // 3. Phân tích Donut Cơ cấu Doanh thu v1.5 (Thú y & Lâm sàng · Chăm sóc & Spa · Bán lẻ Cửa hàng)
  let vetRevLive = 0;
  let vetCount = 0;
  let spaRevLive = 0;
  let spaCount = 0;
  for (const b of periodBookings) {
    const st = getDisplayBookingStatus(b);
    if (st === "Đã hủy" || st === "Hết hạn giữ chỗ") continue;
    const pay = getCanonicalPaymentStatus(b);
    if (pay !== "paid" && pay !== "partial_fee") continue;
    const amt = resolveBookingEffectiveAmount(b);
    const grp = classifyServiceGroupV15(b.service);
    if (grp === "Chăm sóc & Spa") {
      spaRevLive += amt;
      spaCount += 1;
    } else {
      vetRevLive += amt;
      vetCount += 1;
    }
  }

  // Scale theo tổng doanh thu dịch vụ SSOT (gồm cả hóa đơn quầy + seed 30 ngày) để tổng Donut khớp 100% financeKpis.totalInflow
  const totalSvcInflow = financeSnapshot.kpis.serviceRevenue;
  const totalShopInflow = financeSnapshot.kpis.shopRevenue;
  const liveSvcSum = vetRevLive + spaRevLive;
  const vetShareRatio = liveSvcSum > 0 ? vetRevLive / liveSvcSum : 0.48;
  const vetRevenue = Math.round(totalSvcInflow * vetShareRatio);
  const spaRevenue = Math.max(0, totalSvcInflow - vetRevenue);
  const totalDonutRev = vetRevenue + spaRevenue + totalShopInflow;

  const donutBreakdown: DashboardDonutSlice[] = [
    {
      id: "vet",
      name: "Thú y & Lâm sàng",
      revenue: vetRevenue,
      percent:
        totalDonutRev > 0 ? Math.round((vetRevenue / totalDonutRev) * 100) : 0,
      count: vetCount,
      color: "#6B1F2E",
    },
    {
      id: "spa",
      name: "Chăm sóc & Spa",
      revenue: spaRevenue,
      percent:
        totalDonutRev > 0 ? Math.round((spaRevenue / totalDonutRev) * 100) : 0,
      count: spaCount,
      color: "#FF7F6B",
    },
    {
      id: "shop",
      name: "Bán lẻ Cửa hàng",
      revenue: totalShopInflow,
      percent:
        totalDonutRev > 0
          ? Math.max(
              0,
              100 -
                Math.round((vetRevenue / totalDonutRev) * 100) -
                Math.round((spaRevenue / totalDonutRev) * 100)
            )
          : 0,
      count: financeSnapshot.kpis.shopCompletedCount,
      color: "#10B981",
    },
  ];

  // 4. Top Dịch vụ trong kỳ (từ bookings live, loại hủy/hết hạn giữ chỗ)
  const svcAgg = new Map<
    string,
    {
      name: string;
      category: "Thú y & Lâm sàng" | "Chăm sóc & Spa";
      bookingsCount: number;
      revenue: number;
    }
  >();
  for (const b of periodBookings) {
    const st = getDisplayBookingStatus(b);
    if (st === "Đã hủy" || st === "Hết hạn giữ chỗ") continue;
    const svcName = (b.service || "Dịch vụ phòng khám").trim();
    const key = svcName.toLowerCase();
    const prev = svcAgg.get(key) || {
      name: svcName,
      category: classifyServiceGroupV15(svcName),
      bookingsCount: 0,
      revenue: 0,
    };
    prev.bookingsCount += 1;
    prev.revenue += resolveBookingEffectiveAmount(b);
    svcAgg.set(key, prev);
  }
  const topServices: DashboardTopServiceRow[] = Array.from(svcAgg.values())
    .sort((a, b) => b.revenue - a.revenue || b.bookingsCount - a.bookingsCount)
    .slice(0, 6);

  // 5. Đánh giá sao thực tế cho 5 chuyên viên (gộp SERVICE_SEED_REVIEWS + đánh giá trên bookings)
  const allReviews: Array<{ staffName?: string; rating?: number }> = [
    ...SERVICE_SEED_REVIEWS.map((r: ServicePublicReviewItem) => ({
      staffName: r.staffName,
      rating: r.staffRating ?? r.serviceRating,
    })),
    ...input.bookings
      .filter((b) => b.review && typeof b.review.rating === "number")
      .map((b) => ({
        staffName: b.staffName || b.doctorName,
        rating: b.review?.rating,
      })),
  ];

  // 6. Đội ngũ 6 nhân sự chuẩn v1.5 & Trạng thái trực hôm nay
  const staffTodayRoster: StaffTodayRosterItem[] = CORE_6_STAFF_ROSTER.map(
    (member) => {
      let dutyStatusToday: StaffDutyStatusToday = isSunday
        ? "sunday_off"
        : "on_duty";
      let dutyLabelToday = isSunday ? "Nghỉ định kỳ CN" : "Đang trực (08:00–17:00)";

      if (!isSunday) {
        if (member.roleCode === "receptionist") {
          const recLeaveToday = input.receptionistLeaveRequests.find(
            (r) =>
              r.status === "approved" &&
              parseIsoDateSafe(r.date, "") === todayIso
          );
          if (recLeaveToday) {
            const isUrgentLeave =
              (recLeaveToday.reason || "").toLowerCase().includes("gấp") ||
              (recLeaveToday.reason || "").toLowerCase().includes("đột xuất");
            dutyStatusToday = isUrgentLeave
              ? "leave_emergency"
              : "leave_regular";
            dutyLabelToday = isUrgentLeave
              ? "Nghỉ gấp hôm nay"
              : "Nghỉ phép đã duyệt";
          }
        } else {
          const expLeaveToday = input.expertShiftRequests.find(
            (item) =>
              item.expertId === member.staffId &&
              item.request.kind === "leave" &&
              item.request.status === "approved" &&
              parseIsoDateSafe(item.request.date, "") === todayIso
          );
          if (expLeaveToday) {
            dutyStatusToday =
              expLeaveToday.request.leaveType === "emergency"
                ? "leave_emergency"
                : "leave_regular";
            dutyLabelToday =
              expLeaveToday.request.leaveType === "emergency"
                ? "Nghỉ đột xuất"
                : "Nghỉ phép đã duyệt";
          }
        }
      }

      const perf = financeSnapshot.doctorPerformance.find(
        (d) => d.staffId === member.staffId
      );
      const matchedReviews = allReviews.filter((rv) => {
        const nm = (rv.staffName || "").toLowerCase();
        return (
          nm &&
          (nm.includes(member.staffName.toLowerCase()) ||
            member.aliases.some((al) => nm.includes(al)))
        );
      });
      const avgRating =
        matchedReviews.length > 0
          ? Number(
              (
                matchedReviews.reduce((s, r) => s + (r.rating || 5), 0) /
                matchedReviews.length
              ).toFixed(2)
            )
          : null;

      return {
        staffId: member.staffId,
        staffName: member.staffName,
        roleCode: member.roleCode,
        roleLabel: member.roleLabel,
        avatar: member.avatar,
        dutyStatusToday,
        dutyLabelToday,
        completedCasesInPeriod: perf?.completedCount ?? 0,
        totalBookingsInPeriod: perf?.totalBookings ?? 0,
        estimatedUtilizationPct: perf?.estimatedUtilizationPct ?? 0,
        averageRating: avgRating,
        reviewCount: matchedReviews.length,
      };
    }
  );

  const onDutyStaffTodayCount = staffTodayRoster.filter(
    (s) => s.dutyStatusToday === "on_duty"
  ).length;
  const onDutyVetsToday = staffTodayRoster.filter(
    (s) => s.roleCode === "vet" && s.dutyStatusToday === "on_duty"
  ).length;
  const zeroVetsToday = !isSunday && onDutyVetsToday === 0;
  const receptionistAbsentToday =
    !isSunday &&
    staffTodayRoster.some(
      (s) => s.roleCode === "receptionist" && s.dutyStatusToday !== "on_duty"
    );

  // 7. Yêu cầu chờ duyệt & Kho / Shop / PO mở (EC-DSH-04)
  const pendingLeaveRequestsCount =
    input.expertShiftRequests.filter(
      (r) => r.request.kind === "leave" && r.request.status === "pending"
    ).length +
    input.receptionistLeaveRequests.filter((r) => r.status === "pending").length;

  const openPoCount = input.purchaseOrders.filter((po) =>
    OPEN_PO_STATUSES.has(po.status)
  ).length;
  const pendingOrdersCount = input.shopOrders.filter(
    (o) => o.status === "pending" || o.status === "packing"
  ).length;
  const pendingReturnsCount = input.returnRequests.filter(
    (r) => r.status === "pending"
  ).length;
  const pendingMedicineProposalsCount = input.medicineBoxRequests.filter(
    (r) => r.status === "pending"
  ).length;
  const reorderItems = financeSnapshot.reorderProducts;

  // 8. Phân bổ Tài khoản 7 Role (Admin)
  const ROLE_META: ReadonlyArray<{
    role: SystemRoleCode;
    label: string;
    shortLabel: string;
  }> = [
    { role: "admin", label: "Admin", shortLabel: "AD" },
    { role: "manager", label: "Quản lý", shortLabel: "QL" },
    { role: "vet", label: "Bác sĩ thú y", shortLabel: "BS" },
    { role: "care_staff", label: "NV Chăm sóc", shortLabel: "NVCS" },
    { role: "receptionist", label: "Lễ tân", shortLabel: "LT" },
    { role: "user", label: "Khách hàng", shortLabel: "KH" },
    { role: "supplier", label: "Nhà cung cấp", shortLabel: "SUP" },
  ];
  const effectiveAccounts =
    input.accounts.length > 0 ? input.accounts : DEFAULT_ADMIN_7_ROLES_ACCOUNTS;
  const roleAccountSummary: RoleAccountBucket[] = ROLE_META.map((meta) => {
    const matched = effectiveAccounts.filter((u) => u.role === meta.role);
    const active = matched.filter((u) => u.status === "active").length;
    const locked = matched.filter((u) => u.status === "locked").length;
    return {
      ...meta,
      total: matched.length,
      active,
      locked,
    };
  });
  const totalAccounts = effectiveAccounts.length;
  const activeAccounts = effectiveAccounts.filter(
    (u) => u.status === "active"
  ).length;
  const lockedAccounts = effectiveAccounts.filter(
    (u) => u.status === "locked"
  ).length;

  // 9. Trung tâm Điều phối & Việc cần xử lý ngay (/manager — chỉ hiện mục > 0, tối đa 6)
  const managerActionAlerts: DashboardActionAlert[] = [];

  if (emergencyNeedsCoordCount > 0) {
    managerActionAlerts.push({
      id: "mgr-emergency-coord",
      tag: "Khẩn cấp · 24h",
      title: `${emergencyNeedsCoordCount} ca cần điều phối Nghỉ đột xuất`,
      description:
        "Áp dụng PA1 (đổi nhân sự + hoàn 10% + giảm 15%) hoặc PA2 (dời lịch + cấp Voucher 15%) trong 24 giờ.",
      count: emergencyNeedsCoordCount,
      severity: "critical",
      href: "/manager/bookings?status=emergency",
      ctaLabel: "Điều phối ngay",
      actionType: "link",
    });
  }

  if (zeroVetsToday || receptionistAbsentToday) {
    const issues: string[] = [];
    if (zeroVetsToday) issues.push("0 Bác sĩ trực khám");
    if (receptionistAbsentToday) issues.push("Trống quầy Lễ tân");
    managerActionAlerts.push({
      id: "mgr-coverage",
      tag: "Độ phủ hôm nay",
      title: issues.join(" · "),
      description:
        "Kiểm tra lịch trực tuần và bố trí người trực thay kịp thời (không khóa slot khách với nghỉ LT).",
      count: (zeroVetsToday ? 1 : 0) + (receptionistAbsentToday ? 1 : 0),
      severity: "critical",
      href: "/manager/schedule",
      ctaLabel: "Xem lịch trực",
      actionType: "link",
    });
  }

  if (pendingLeaveRequestsCount > 0) {
    managerActionAlerts.push({
      id: "mgr-leave-pending",
      tag: "Nghỉ phép",
      title: `${pendingLeaveRequestsCount} đơn xin nghỉ chờ duyệt`,
      description:
        "Kiểm tra Xem trước tác động ca trực và duyệt chuyển ca tự động cho BS · NVCS · LT.",
      count: pendingLeaveRequestsCount,
      severity: "warning",
      href: "/manager/staff?tab=requests",
      ctaLabel: "Duyệt đơn nghỉ",
      actionType: "link",
    });
  }

  const shopQueueCount =
    pendingOrdersCount + pendingReturnsCount + pendingMedicineProposalsCount;
  if (shopQueueCount > 0) {
    const parts: string[] = [];
    if (pendingOrdersCount > 0) parts.push(`${pendingOrdersCount} đơn Shop`);
    if (pendingReturnsCount > 0) parts.push(`${pendingReturnsCount} đổi trả`);
    if (pendingMedicineProposalsCount > 0)
      parts.push(`${pendingMedicineProposalsCount} đề xuất kho BS`);
    managerActionAlerts.push({
      id: "mgr-shop-queue",
      tag: "Shop & Kho BS",
      title: `${shopQueueCount} yêu cầu Cửa hàng & Kho chờ xử lý`,
      description: parts.join(" · "),
      count: shopQueueCount,
      severity: "warning",
      href:
        pendingReturnsCount > 0
          ? "/manager/shop?tab=returns"
          : pendingMedicineProposalsCount > 0
          ? "/manager/shop?tab=medicine-box"
          : "/manager/shop?tab=orders",
      ctaLabel: "Xử lý ngay",
      actionType: "link",
    });
  }

  if (reorderItems.length > 0) {
    managerActionAlerts.push({
      id: "mgr-reorder-ssot",
      tag: "Gợi ý nhập SSOT 6.4",
      title: `${reorderItems.length} sản phẩm cần đặt nhập kho`,
      description:
        "Tính theo tốc độ bán + xuất dùng BS, trừ tồn kho & hàng PO đang giao (bỏ hàng ngừng KD).",
      count: reorderItems.length,
      severity: "warning",
      href: "/manager/shop?tab=suppliers&createPO=1",
      ctaLabel: "Xem gợi ý & Tạo PO",
      actionType: "low_stock_modal",
    });
  }

  const pendingFinanceAndCareCount =
    financeSnapshot.kpis.servicePendingCounterCount +
    financeSnapshot.kpis.shopPendingCodCount +
    input.overdueVaccinePetCount;
  if (pendingFinanceAndCareCount > 0) {
    const subParts: string[] = [];
    if (financeSnapshot.kpis.servicePendingCounterCount > 0) {
      subParts.push(
        `${financeSnapshot.kpis.servicePendingCounterCount} ca chờ thu quầy LT`
      );
    }
    if (financeSnapshot.kpis.shopPendingCodCount > 0) {
      subParts.push(`${financeSnapshot.kpis.shopPendingCodCount} đơn chờ thu COD`);
    }
    if (input.overdueVaccinePetCount > 0) {
      subParts.push(`${input.overdueVaccinePetCount} bé quá hạn tiêm/tẩy giun`);
    }
    managerActionAlerts.push({
      id: "mgr-finance-care",
      tag: "Đối soát & Nhắc lịch",
      title: `${pendingFinanceAndCareCount} khoản chờ thu & nhắc tiêm`,
      description: subParts.join(" · "),
      count: pendingFinanceAndCareCount,
      severity: "info",
      href:
        financeSnapshot.kpis.servicePendingCounterCount > 0
          ? "/manager/finance"
          : "/manager/pets",
      ctaLabel: "Kiểm tra chi tiết",
      actionType: "link",
    });
  }

  // 10. 4 Thẻ Sự vụ Hệ thống cho /admin (Chỉ xem — đúng quy tắc v1.5 30% hủy < 3h)
  const adminSystemAlerts: DashboardActionAlert[] = [
    {
      id: "adm-reorder",
      tag: "Kho hàng SSOT",
      title: `${reorderItems.length} sản phẩm cần nhập kho`,
      description:
        reorderItems.length > 0
          ? "Dưới ngưỡng an toàn hoặc có gợi ý nhập theo công thức Module 6.4 (QL lập đơn nhập NCC)."
          : "Toàn bộ danh mục đang bán đều đạt ngưỡng tồn kho an toàn.",
      count: reorderItems.length,
      severity: reorderItems.length > 0 ? "warning" : "info",
      href: "/admin/shop?tab=products",
      ctaLabel: "Kiểm tra kho",
      actionType: "link",
    },
    {
      id: "adm-returns-meds",
      tag: "Chờ QL duyệt",
      title: `${pendingReturnsCount + pendingMedicineProposalsCount} đổi trả & đề xuất kho BS`,
      description: `${pendingReturnsCount} yêu cầu đổi trả Shop · ${pendingMedicineProposalsCount} đề xuất kho thuốc từ Bác sĩ.`,
      count: pendingReturnsCount + pendingMedicineProposalsCount,
      severity:
        pendingReturnsCount + pendingMedicineProposalsCount > 0
          ? "warning"
          : "info",
      href: "/admin/shop?tab=returns",
      ctaLabel: "Xem danh sách",
      actionType: "link",
    },
    {
      id: "adm-cancel-violation",
      tag: "Quy tắc 30% & 90N",
      title: `${lateCancel30PctCount} hủy <3h (30%) · ${input.lockedPostpaidCustomerCount} khóa Trả sau`,
      description:
        "Trả trước hủy < 3h giữ 30% (hoàn 70%); khách đạt ≥ 2 violation / 90 ngày tự khóa Trả sau.",
      count: lateCancel30PctCount + input.lockedPostpaidCustomerCount,
      severity:
        input.lockedPostpaidCustomerCount > 0 ? "warning" : "info",
      href: "/admin/customers",
      ctaLabel: "Tra cứu vi phạm",
      actionType: "link",
    },
    {
      id: "adm-emergency",
      tag: "Điều phối 24h",
      title: `${emergencyNeedsCoordCount} ca chờ điều phối Nghỉ đột xuất`,
      description:
        emergencyNeedsCoordCount > 0
          ? "Theo dõi tiến độ QL xử lý PA1 (hoàn +10% & giảm 15%) hoặc PA2 (Voucher 15%)."
          : "Hiện không có lịch hẹn nào bị tắc nghẽn do nghỉ đột xuất.",
      count: emergencyNeedsCoordCount,
      severity: emergencyNeedsCoordCount > 0 ? "critical" : "info",
      href: "/admin/bookings?status=emergency",
      ctaLabel: "Tra cứu lịch hẹn",
      actionType: "link",
    },
  ];

  // 11. Hợp nhất Audit Log toàn hệ thống (6 nguồn)
  const unifiedAuditLogs = buildUnifiedSystemAuditLogs({
    bookingAuditLogs: input.bookingAuditLogs,
    staffAuditLogs: input.staffAuditLogs,
    salaryAuditLogs: input.salaryAuditLogs,
    customerAuditLogs: input.customerAuditLogs,
    petAuditLogs: input.petAuditLogs,
    stockMovements: input.stockMovements,
    voucherAuditLogs: input.voucherAuditLogs,
    userAccountAuditLogs: input.userAccountAuditLogs,
    systemSettingsAuditLogs: input.systemSettingsAuditLogs,
  });

  const openSystemIssuesCount =
    emergencyNeedsCoordCount +
    pendingReturnsCount +
    pendingMedicineProposalsCount +
    reorderItems.length +
    input.lockedPostpaidCustomerCount;

  return {
    period: input.period,
    periodLabel: financeSnapshot.periodLabel,
    todayIso,
    isSunday,
    financeKpis: financeSnapshot.kpis,
    chartBuckets: financeSnapshot.chartBuckets,
    donutBreakdown,
    doctorPerformance: financeSnapshot.doctorPerformance,
    topServices,
    topProducts: financeSnapshot.topProducts,
    reorderItems,
    staffTodayRoster,
    todayTimelineBookings,
    roleAccountSummary,
    managerSummary: {
      totalRevenueInPeriod: financeSnapshot.kpis.totalInflow,
      netCashflowInPeriod: financeSnapshot.kpis.netCashflow,
      bookingsInPeriodCount: periodBookings.length,
      todayBookingsCount: todayTimelineBookings.length,
      activeBookingsCount,
      emergencyNeedsCoordCount,
      pendingCounterPaymentCount:
        financeSnapshot.kpis.servicePendingCounterCount,
      onDutyStaffTodayCount,
      totalCoreStaffCount: CORE_6_STAFF_ROSTER.length,
      zeroVetsToday,
      receptionistAbsentToday,
      pendingLeaveRequestsCount,
      pendingOrdersCount,
      pendingReturnsCount,
      pendingMedicineProposalsCount,
      openPoCount,
      reorderSkuCount: reorderItems.length,
      overdueVaccinePetCount: input.overdueVaccinePetCount,
    },
    adminSummary: {
      totalAccounts,
      activeAccounts,
      lockedAccounts,
      totalRevenueInPeriod: financeSnapshot.kpis.totalInflow,
      netCashflowInPeriod: financeSnapshot.kpis.netCashflow,
      bookingsInPeriodCount: periodBookings.length,
      lateCancel30PctCount,
      lockedPostpaidCustomerCount: input.lockedPostpaidCustomerCount,
      totalAuditLogsCount: unifiedAuditLogs.length,
      openSystemIssuesCount,
    },
    managerActionAlerts: managerActionAlerts.slice(0, 6),
    adminSystemAlerts,
    unifiedAuditLogs,
  };
}

export interface PortalEntitySearchHit {
  id: string;
  title: string;
  subtitle: string;
  category:
    | "Trang"
    | "Lịch hẹn"
    | "Đơn hàng"
    | "Đơn nhập NCC"
    | "Voucher"
    | "Khách hàng"
    | "Thú cưng"
    | "Nhân sự";
  badge?: string;
  href: string;
}

const ALLOWED_V15_SPECIES = new Set(["chó", "mèo", "chuột", "thỏ"]);

/**
 * BR-DSH-10 / EC-DSH-08:
 * Tìm kiếm thực thể live cho thanh Ctrl+K Quick Search trên cả ManagerHeader và AdminHeader.
 * Hỗ trợ mã DL- / ORD- / PO- / Voucher, SĐT 10 số chuẩn hóa (+84 / dấu cách), thú cưng 4 loài & 6 nhân sự.
 */
export function searchPortalEntities(params: {
  query: string;
  portal: DashboardPortalRole;
  staticPages: Array<{
    id: string;
    title: string;
    subtitle?: string;
    href: string;
    badge?: string;
  }>;
  bookings?: ExtendedBooking[];
  orders?: CustomerOrder[];
  purchaseOrders?: PurchaseOrder[];
  vouchers?: ShopVoucher[];
  customers?: Array<{
    id: string;
    fullName: string;
    phone: string;
    displayPhone?: string;
    accountType?: string;
  }>;
  pets?: Array<{
    id: string;
    name: string;
    species: string;
    breed?: string;
    ownerName?: string;
    ownerPhone?: string;
  }>;
}): PortalEntitySearchHit[] {
  const rawQ = params.query.trim();
  if (!rawQ) return [];
  const q = rawQ.toLowerCase();
  const qDigits = normalizeVietnamPhone(rawQ);
  const rawDigitsOnly = rawQ.replace(/\D/g, "");
  const prefix = params.portal === "admin" ? "/admin" : "/manager";

  const results: PortalEntitySearchHit[] = [];

  // 1. Trang điều hướng
  for (const page of params.staticPages) {
    if (
      page.title.toLowerCase().includes(q) ||
      (page.subtitle || "").toLowerCase().includes(q)
    ) {
      results.push({
        id: page.id,
        title: page.title,
        subtitle: page.subtitle || "",
        category: "Trang",
        badge: page.badge,
        href: page.href,
      });
    }
  }

  // 2. Lịch hẹn (DL-...)
  for (const b of params.bookings || []) {
    const code = b.code || b.id;
    const phoneNorm = normalizeVietnamPhone(b.phone || "");
    const hit =
      code.toLowerCase().includes(q) ||
      (b.fullName || "").toLowerCase().includes(q) ||
      (b.petName || "").toLowerCase().includes(q) ||
      (b.service || "").toLowerCase().includes(q) ||
      (qDigits.length >= 6 && phoneNorm.includes(qDigits)) ||
      (rawDigitsOnly.length >= 4 && phoneNorm.includes(rawDigitsOnly));
    if (hit) {
      results.push({
        id: `ent-bk-${b.id}`,
        title: `Lịch hẹn ${code} · ${b.petName || "Thú cưng"}`,
        subtitle: `${b.fullName || "Khách"} • ${b.service || ""} (${b.date} ${(b.timeSlot || "").slice(0, 5)})`,
        category: "Lịch hẹn",
        badge: getDisplayBookingStatus(b),
        href: `${prefix}/bookings?code=${encodeURIComponent(code)}`,
      });
    }
    if (results.length >= 16) break;
  }

  // 3. Đơn hàng Shop (ORD-...)
  for (const o of params.orders || []) {
    const phoneNorm = normalizeVietnamPhone(o.phone || "");
    const hit =
      o.orderCode.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      (qDigits.length >= 6 && phoneNorm.includes(qDigits)) ||
      (rawDigitsOnly.length >= 4 && phoneNorm.includes(rawDigitsOnly));
    if (hit) {
      results.push({
        id: `ent-ord-${o.id}`,
        title: `Đơn Shop ${o.orderCode}`,
        subtitle: `${o.customerName} • ${o.totalAmount.toLocaleString("vi-VN")}đ`,
        category: "Đơn hàng",
        badge: o.status,
        href: `${prefix}/shop?tab=orders&code=${encodeURIComponent(o.orderCode)}`,
      });
    }
  }

  // 4. Đơn nhập hàng NCC (PO-...)
  for (const po of params.purchaseOrders || []) {
    if (
      po.code.toLowerCase().includes(q) ||
      po.supplierName.toLowerCase().includes(q)
    ) {
      results.push({
        id: `ent-po-${po.id}`,
        title: `Đơn nhập ${po.code}`,
        subtitle: `${po.supplierName} • ${po.lines.length} mặt hàng`,
        category: "Đơn nhập NCC",
        badge: po.status,
        href: `${prefix}/shop?tab=suppliers&po=${encodeURIComponent(po.code)}`,
      });
    }
  }

  // 5. Voucher
  for (const v of params.vouchers || []) {
    if (
      v.code.toLowerCase().includes(q) ||
      (v.applicableTo || "").toLowerCase().includes(q) ||
      (v.targetCustomerPhone &&
        qDigits.length >= 6 &&
        normalizeVietnamPhone(v.targetCustomerPhone).includes(qDigits))
    ) {
      results.push({
        id: `ent-vch-${v.id}`,
        title: `Voucher ${v.code}`,
        subtitle: v.applicableTo || `Phạm vi: ${v.applicableScope || "all"}`,
        category: "Voucher",
        badge: v.isEmergencyComp ? "PA2 15%" : v.status,
        href: `${prefix}/vouchers?code=${encodeURIComponent(v.code)}`,
      });
    }
  }

  // 6. Khách hàng (chuẩn hóa SĐT 10 số)
  for (const c of params.customers || []) {
    const phoneNorm = normalizeVietnamPhone(c.phone);
    const hit =
      c.fullName.toLowerCase().includes(q) ||
      (qDigits.length >= 6 && phoneNorm.includes(qDigits)) ||
      (rawDigitsOnly.length >= 4 && phoneNorm.includes(rawDigitsOnly));
    if (hit) {
      results.push({
        id: `ent-cus-${c.id}`,
        title: c.fullName,
        subtitle: `${c.displayPhone || c.phone} • ${c.accountType === "walk_in" ? "Khách vãng lai" : "Tài khoản Web"}`,
        category: "Khách hàng",
        href: `${prefix}/customers?q=${encodeURIComponent(phoneNorm || c.fullName)}`,
      });
    }
  }

  // 7. Thú cưng (chỉ 4 loài chuẩn v1.5)
  for (const p of params.pets || []) {
    if (!ALLOWED_V15_SPECIES.has((p.species || "").trim().toLowerCase())) {
      continue;
    }
    const ownerPhoneNorm = normalizeVietnamPhone(p.ownerPhone || "");
    const hit =
      p.name.toLowerCase().includes(q) ||
      (p.breed || "").toLowerCase().includes(q) ||
      (p.ownerName || "").toLowerCase().includes(q) ||
      (qDigits.length >= 6 && ownerPhoneNorm.includes(qDigits));
    if (hit) {
      results.push({
        id: `ent-pet-${p.id}`,
        title: `${p.name} (${p.species})`,
        subtitle: `${p.breed || "Chưa rõ giống"} • Chủ: ${p.ownerName || "Khách hàng"}`,
        category: "Thú cưng",
        href: `${prefix}/pets?petId=${encodeURIComponent(p.id)}`,
      });
    }
  }

  // 8. Đội ngũ 6 nhân sự chuẩn v1.5
  for (const st of CORE_6_STAFF_ROSTER) {
    if (
      st.staffName.toLowerCase().includes(q) ||
      st.roleLabel.toLowerCase().includes(q) ||
      st.aliases.some((al) => al.includes(q))
    ) {
      results.push({
        id: `ent-stf-${st.staffId}`,
        title: st.staffName,
        subtitle: `${st.roleLabel} • Lịch chuẩn T2–T7 (08:00–17:00)`,
        category: "Nhân sự",
        href: `${prefix}/staff?tab=directory`,
      });
    }
  }

  return results.slice(0, 8);
}
