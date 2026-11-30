/**
 * Dữ liệu & quy tắc nghiệp vụ cho Cổng Manager (/manager).
 * Bám theo PhanTichNghiepVu.md – Mục 2 (hủy/đổi lịch, thanh toán), Mục 3 (lương bác sĩ),
 * Mục 5 (Manager), Mục 7 (Supplier) và Mục 9 (nghỉ phép & thu nhập).
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { SERVICES_DATA } from "@/data/servicesData";

/* ------------------------------------------------------------------ */
/* Storage keys & sync                                                 */
/* ------------------------------------------------------------------ */

export const MANAGER_STORAGE_KEYS = {
  employees: "animora_manager_employees_v2",
  requests: "animora_manager_staff_requests_v1",
  quota: "animora_manager_leave_quota_v1",
  serviceConfig: "animora_manager_service_config_v3",
  serviceProgress: "animora_manager_service_progress_v1",
  purchaseOrders: "animora_manager_purchase_orders_v1",
} as const;

export const MANAGER_SYNC_EVENT = "animora_manager_ops_sync";

/**
 * Hook state đồng bộ với localStorage và giữa các component cùng trang
 * (qua custom event) – giúp các tab Nhân sự/Hạn mức/Lương luôn nhất quán.
 */
export function useManagerStore<T>(
  key: string,
  seed: T
): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(seed);
  const valueRef = useRef<T>(seed);
  const sourceId = useId();

  useEffect(() => {
    const load = () => {
      const saved = safeGetStorage<T | null>(key, null);
      if (saved !== null && saved !== undefined) {
        valueRef.current = saved;
        setValue(saved);
      } else {
        safeSetStorage(key, seed);
        valueRef.current = seed;
        setValue(seed);
      }
    };
    load();
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<{ key: string; sourceId?: string }>).detail;
      if (detail?.sourceId === sourceId) return;
      if (!detail || detail.key === key) load();
    };
    window.addEventListener(MANAGER_SYNC_EVENT, onSync);
    return () => window.removeEventListener(MANAGER_SYNC_EVENT, onSync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sourceId]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const saved = safeGetStorage<T | null>(key, null);
      const current = saved !== null && saved !== undefined ? saved : valueRef.current;
      const resolved = typeof next === "function" ? (next as (prev: T) => T)(current) : next;
      valueRef.current = resolved;
      safeSetStorage(key, resolved);
      setValue(resolved);
      queueMicrotask(() => {
        window.dispatchEvent(new CustomEvent(MANAGER_SYNC_EVENT, { detail: { key, sourceId } }));
      });
    },
    [key, sourceId]
  );

  return [value, update];
}

/* ------------------------------------------------------------------ */
/* Nhân sự, chứng chỉ                                                  */
/* ------------------------------------------------------------------ */

export type EmployeeRole = "vet" | "care_staff";
export type ContractType = "full_time";
export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface EmployeeCertificate {
  id: string;
  name: string;
  issuer: string;
  issuedAt: string;
}

export interface ManagerEmployee {
  id: string;
  name: string;
  role: EmployeeRole;
  contract: ContractType;
  title: string;
  phone: string;
  email: string;
  /** Thu nhập của 1 ca làm (dùng để trừ khi vắng vượt hạn mức) */
  shiftRate: number;
  /** Số ca đã làm trong tháng */
  shiftsWorked: number;
  /** Số lịch hẹn hoàn thành trong tháng (bác sĩ) */
  completedAppointments: number;
  rating: number;
  certificates: EmployeeCertificate[];
}

export const SEED_EMPLOYEES: ManagerEmployee[] = [
  {
    id: "st-1",
    name: "BS. Lê Huy Hoàng",
    role: "vet",
    contract: "full_time",
    title: "Bác sĩ thú y CKI",
    phone: "0918.234.567",
    email: "quochung.vet@animora.vn",
    shiftRate: 450000,
    shiftsWorked: 22,
    completedAppointments: 48,
    rating: 4.95,
    certificates: [
      { id: "c-1", name: "Bằng Bác sĩ Thú y CKI", issuer: "ĐH Nông Lâm TP.HCM", issuedAt: "2018-06-20" },
      { id: "c-2", name: "Chứng chỉ Siêu âm & X-Quang thú nhỏ (ISFM)", issuer: "ISFM", issuedAt: "2025-09-12" },
    ],
  },
  {
    id: "st-4",
    name: "BS. Ngô Phước Toàn",
    role: "vet",
    contract: "full_time",
    title: "Bác sĩ thú y",
    phone: "0903.456.789",
    email: "hoangmai.vet@animora.vn",
    shiftRate: 400000,
    shiftsWorked: 18,
    completedAppointments: 35,
    rating: 4.7,
    certificates: [
      { id: "c-3", name: "Bằng Bác sĩ Thú y", issuer: "Học viện Nông nghiệp Việt Nam", issuedAt: "2020-07-01" },
      { id: "c-4", name: "Chứng chỉ Kiểm soát Dịch bệnh (CDC VET)", issuer: "CDC VET", issuedAt: "2026-10-02" },
    ],
  },
  {
    id: "st-2",
    name: "Phan Thị Đình Thùy",
    role: "care_staff",
    contract: "full_time",
    title: "Master Groomer",
    phone: "0912.111.222",
    email: "thaovy.care@animora.vn",
    shiftRate: 350000,
    shiftsWorked: 24,
    completedAppointments: 0,
    rating: 4.9,
    certificates: [
      { id: "c-5", name: "Chứng chỉ Grooming quốc tế (IPG)", issuer: "International Professional Groomers", issuedAt: "2022-03-15" },
    ],
  },
  {
    id: "st-3",
    name: "Nguyễn Văn Tuấn Anh",
    role: "care_staff",
    contract: "full_time",
    title: "Chuyên viên Spa",
    phone: "0934.333.444",
    email: "hoangtoan.care@animora.vn",
    shiftRate: 300000,
    shiftsWorked: 21,
    completedAppointments: 0,
    rating: 4.6,
    certificates: [
      { id: "c-6", name: "Chứng chỉ Spa thú cưng cơ bản", issuer: "Animora Academy", issuedAt: "2026-10-20" },
    ],
  },
  {
    id: "st-5",
    name: "Phạm Ngọc Hân",
    role: "care_staff",
    contract: "full_time",
    title: "Nhân viên chăm sóc thú cưng",
    phone: "0977.555.666",
    email: "ngochan.care@animora.vn",
    shiftRate: 280000,
    shiftsWorked: 20,
    completedAppointments: 0,
    rating: 4.5,
    certificates: [
      { id: "c-7", name: "Chứng chỉ Chăm sóc thú cưng cơ bản", issuer: "Animora Academy", issuedAt: "2026-11-01" },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Đơn nghỉ phép thường (Animora v1.4 - Mục 4.1)                       */
/* ------------------------------------------------------------------ */

export type StaffRequestType = "leave";
export type LeaveKind = "annual" | "sick" | "unpaid";

export interface StaffRequest {
  id: string;
  employeeId: string;
  type: StaffRequestType;
  /** Ngày áp dụng (YYYY-MM-DD) */
  date: string;
  /** Số ca nghỉ */
  shifts: number;
  hours?: number;
  leaveKind?: LeaveKind;
  reason: string;
  status: ApprovalStatus;
  createdAt: string;
  reviewedAt?: string;
  rejectReason?: string;
}

export const SEED_REQUESTS: StaffRequest[] = [
  { id: "rq-1", employeeId: "st-1", type: "leave", leaveKind: "annual", date: "2026-11-15", shifts: 2, reason: "Về quê dự đám cưới em gái", status: "pending", createdAt: "2026-11-10" },
  { id: "rq-2", employeeId: "st-3", type: "leave", leaveKind: "sick", date: "2026-11-08", shifts: 1, reason: "Sốt siêu vi, có giấy khám bệnh", status: "approved", createdAt: "2026-11-08", reviewedAt: "2026-11-08" },
  { id: "rq-5", employeeId: "st-4", type: "leave", leaveKind: "unpaid", date: "2026-11-20", shifts: 1, reason: "Việc gia đình", status: "pending", createdAt: "2026-11-12" },
  { id: "rq-6", employeeId: "st-3", type: "leave", leaveKind: "annual", date: "2026-10-02", shifts: 12, reason: "Nghỉ phép dài ngày (đã duyệt)", status: "approved", createdAt: "2026-09-20", reviewedAt: "2026-09-21" },
];

export const REQUEST_TYPE_LABEL: Record<StaffRequestType, string> = {
  leave: "Nghỉ phép",
};

export const LEAVE_KIND_LABEL: Record<LeaveKind, string> = {
  annual: "Nghỉ phép năm",
  sick: "Nghỉ ốm",
  unpaid: "Nghỉ không lương",
};

/**
 * Kiểm tra quy tắc hợp lệ của đơn (Animora v1.4):
 * Toàn bộ nhân sự (BS & NVCS) là Full-time, chỉ áp dụng đơn nghỉ phép thường.
 */
export function validateRequestForContract(type: StaffRequestType, _contract: ContractType): string | null {
  if (type !== "leave") {
    return "Hệ thống chỉ áp dụng đơn xin nghỉ phép thường cho nhân sự Full-time.";
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Hạn mức nghỉ phép & vắng mặt (Mục 9)                                */
/* ------------------------------------------------------------------ */

export interface LeaveQuotaConfig {
  /** Số ca nghỉ tối đa mỗi tháng (Mục 9: tối đa 4 ngày/tháng, reset đầu mỗi tháng) */
  daysPerMonth: number;
  year: number;
  updatedAt: string;
}

export const SEED_QUOTA: LeaveQuotaConfig = {
  daysPerMonth: 4,
  year: 2026,
  updatedAt: "2026-01-01",
};

export interface AbsenceSummary {
  employeeId: string;
  totalAbsent: number;
  withinQuota: number;
  overQuota: number;
  remaining: number;
  deduction: number;
}

/**
 * Mỗi ca nghỉ (luân phiên, ốm, không lương) đều là 1 ca vắng trừ vào hạn mức tháng (4 ngày/tháng).
 */
export function computeAbsence(
  employee: ManagerEmployee,
  requests: StaffRequest[],
  quota: LeaveQuotaConfig
): AbsenceSummary {
  const currentMonthPrefix = todayIso().slice(0, 7); // YYYY-MM
  const totalAbsent = requests
    .filter(
      (r) =>
        r.employeeId === employee.id &&
        r.type === "leave" &&
        r.status === "approved" &&
        r.date.startsWith(currentMonthPrefix)
    )
    .reduce((sum, r) => sum + r.shifts, 0);
  const withinQuota = Math.min(totalAbsent, quota.daysPerMonth);
  const overQuota = Math.max(0, totalAbsent - quota.daysPerMonth);
  return {
    employeeId: employee.id,
    totalAbsent,
    withinQuota,
    overQuota,
    remaining: Math.max(0, quota.daysPerMonth - totalAbsent),
    deduction: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Dịch vụ & hình thức thanh toán (Mục 2, 5)                           */
/* ------------------------------------------------------------------ */

export type PaymentPolicy = "prepaid" | "postpaid" | "flexible";

export interface ServiceConfigItem {
  id: string;
  name: string;
  category: "vet" | "spa" | "training";
  price: number;
  durationMinutes: number;
  paymentPolicy: PaymentPolicy;
  /** % đặt cọc khi chọn linh hoạt */
  depositPercent: number;
  active: boolean;
}

export const PAYMENT_POLICY_LABEL: Record<PaymentPolicy, string> = {
  prepaid: "Trả trước khi đặt lịch",
  postpaid: "Trả sau khi hoàn thành",
  flexible: "Linh hoạt (cọc hoặc trả sau)",
};

function parseServiceDurationMinutes(durationVi: string): number {
  const nums = durationVi.match(/\d+/g);
  if (!nums || nums.length === 0) return 45;
  return Number(nums[nums.length - 1]) || 45;
}

export const SEED_SERVICE_CONFIG: ServiceConfigItem[] = SERVICES_DATA.map((svc) => {
  const paymentPolicy: PaymentPolicy = svc.defaultPaymentTiming ?? "postpaid";
  return {
    id: svc.id,
    name: svc.name.vi,
    category: svc.category,
    price: svc.priceFrom,
    durationMinutes: parseServiceDurationMinutes(svc.duration.vi),
    paymentPolicy,
    depositPercent: paymentPolicy === "prepaid" ? 100 : 0,
    active: true,
  };
});

/* ------------------------------------------------------------------ */
/* Tiến trình dịch vụ & chính sách hủy/đổi lịch (Mục 2, 5)              */
/* ------------------------------------------------------------------ */

export const SERVICE_PROGRESS_STEPS = [
  "Chờ xác nhận",
  "Đã tiếp nhận thú cưng",
  "Đang thực hiện dịch vụ",
  "Đã hoàn tất chăm sóc",
  "Đã bàn giao cho chủ",
] as const;

export interface ServiceProgressEntry {
  step: number;
  history: { step: number; at: string; by: string }[];
}

export type ServiceProgressMap = Record<string, ServiceProgressEntry>;

export interface CancellationAssessment {
  hoursBefore: number;
  zone: "free" | "exception" | "penalty";
  feePercent: number;
  label: string;
}

/** Lấy giờ bắt đầu từ timeSlot dạng "08:30 - 10:00" hoặc "08:30". */
export function parseBookingStart(date: string, timeSlot?: string): Date | null {
  if (!date) return null;
  const match = (timeSlot || "").match(/(\d{1,2}):(\d{2})/);
  const hh = match ? match[1].padStart(2, "0") : "08";
  const mm = match ? match[2] : "00";
  const d = new Date(`${date}T${hh}:${mm}:00`);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Chính sách hủy/đổi lịch chuẩn Animora v1.5 (Module 3.2):
 * - Hủy trước ≥ 3 giờ: miễn phí 100% (trả trước hoàn 100%, trả sau 0đ / 0 violation).
 * - Hủy < 3 giờ: đơn trả trước giữ 30% (hoàn 70%); đơn trả sau 0đ + 1 violation.
 */
export function assessCancellation(start: Date | null, now: Date = new Date()): CancellationAssessment {
  if (!start) {
    return { hoursBefore: Infinity, zone: "free", feePercent: 0, label: "Không xác định giờ hẹn – miễn phí" };
  }
  const hoursBefore = (start.getTime() - now.getTime()) / 3_600_000;
  if (hoursBefore >= 3) {
    return { hoursBefore, zone: "free", feePercent: 0, label: "Hủy trước ≥ 3 giờ – Miễn phí 100% (0đ, 0 violation)" };
  }
  if (hoursBefore > 0) {
    return {
      hoursBefore,
      zone: "penalty",
      feePercent: 30,
      label: "Hủy trong vòng < 3 giờ – Trả trước giữ 30% (hoàn 70%); Trả sau 0đ + 1 violation",
    };
  }
  return {
    hoursBefore,
    zone: "exception",
    feePercent: 30,
    label: "Đã qua giờ hẹn – Áp dụng chính sách hủy muộn (< 3 giờ) / Không đến",
  };
}

/* ------------------------------------------------------------------ */
/* Đơn nhập hàng từ Supplier – Purchase Orders (Mục 5, 7)              */
/* ------------------------------------------------------------------ */

export type PurchaseOrderStatus =
  | "draft"
  | "sent"
  | "supplier_confirmed"
  | "supplier_rejected"
  | "delivering"
  | "received_at_dock"
  | "received_partial"
  | "closed_short"
  | "received";

export const PO_STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  draft: "Nháp (Chưa gửi)",
  sent: "Đã gửi NCC",
  supplier_confirmed: "NCC đã xác nhận",
  supplier_rejected: "NCC từ chối",
  delivering: "Đang giao hàng",
  received_at_dock: "Đã nhận hàng (Chờ kiểm đếm)",
  received_partial: "Giao thiếu (Chờ giao bù)",
  closed_short: "Đóng đơn (Chốt thực nhận)",
  received: "Đã nhập kho đủ",
};

export interface NewProductPOMeta {
  name: string;
  category: "food" | "care" | "toys" | "accessories" | "medicine";
  retailPrice: number;
  requiresPrescription: boolean;
}

export interface PurchaseOrderLine {
  productId: string;
  productName: string;
  quantity: number;
  /** Số lượng NCC xác nhận (nếu điều chỉnh) */
  confirmedQuantity?: number;
  /** Tổng số lượng ĐẠT CHUẨN đã kiểm đếm nhập vào tồn bán */
  receivedQuantity?: number;
  /** Tổng số lượng HÀNG LỖI / HƯ HỎNG phát hiện lúc nhập PO (ghi Sổ hàng lỗi, 0 vào tồn bán) */
  receivedDefectiveQuantity?: number;
  unitCost: number;
  /** Thông tin SKU mới nếu mặt hàng chưa có trong kho */
  newProductMeta?: NewProductPOMeta;
}

export type PurchaseOrderLogEventType =
  | "created_draft"
  | "updated_draft"
  | "sent"
  | "supplier_confirmed"
  | "supplier_rejected"
  | "manager_cancelled"
  | "delivering"
  | "backorder_delivering"
  | "received_at_dock"
  | "counted_short"
  | "counted_backorder"
  | "counted_full"
  | "closed_short";

export interface PurchaseOrderLogItemDetail {
  productId: string;
  productName: string;
  /** Dùng khi NCC đề xuất điều chỉnh số lượng hoặc QL chấp nhận */
  fromQty?: number;
  toQty?: number;
  /** Dùng khi kiểm đếm / nhập kho / nhập bù từng đợt */
  goodQty?: number;
  defectiveQty?: number;
  remainingQty?: number;
}

export interface PurchaseOrderLogEntry {
  id: string;
  type: PurchaseOrderLogEventType;
  /** ISO date hoặc datetime (YYYY-MM-DD hoặc YYYY-MM-DDTHH:mm:ss) */
  at: string;
  actor: string;
  actorRole: "manager" | "supplier" | "system";
  /** Số thứ tự đợt giao/nhận (1, 2, 3...) */
  batchNo?: number;
  title: string;
  summary?: string;
  note?: string;
  items?: PurchaseOrderLogItemDetail[];
}

export interface PurchaseOrder {
  id: string;
  code: string;
  supplierName: string;
  lines: PurchaseOrderLine[];
  status: PurchaseOrderStatus;
  createdAt: string;
  sentAt?: string;
  supplierRespondedAt?: string;
  deliveringAt?: string;
  expectedDate: string;
  receivedAtDockAt?: string;
  receivedAt?: string;
  managerAcceptedAdjustAt?: string;
  managerAcceptedAdjustmentAt?: string;
  closedAt?: string;
  note?: string;
  /** Ghi chú chênh lệch khi giao thiếu hoặc phát hiện hàng lỗi */
  discrepancyNote?: string;
  /** Nhật ký sự kiện vòng đời (append-only) ghi chi tiết kiểm đếm thiếu, giao bù, nhập bù... */
  lifecycleLogs?: PurchaseOrderLogEntry[];
}

export const SUPPLIER_OPTIONS = [
  "Công ty TNHH Royal Canin Việt Nam",
  "Công ty CP Dược Thú Y Vemedim",
  "Petcare Accessories Co.",
];

export const SEED_PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    id: "po-1",
    code: "PO-202611-001",
    supplierName: "Công ty TNHH Royal Canin Việt Nam",
    lines: [
      {
        productId: "prod-1",
        productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
        quantity: 20,
        confirmedQuantity: 20,
        unitCost: 210000,
      },
      {
        productId: "prod-2",
        productName: "Hạt cá hồi hữu cơ Animora Royal cho mèo (1.5kg)",
        quantity: 15,
        confirmedQuantity: 15,
        unitCost: 245000,
      },
    ],
    status: "delivering",
    createdAt: "2026-11-18",
    sentAt: "2026-11-18",
    supplierRespondedAt: "2026-11-19",
    deliveringAt: "2026-11-24",
    expectedDate: "2026-11-25",
    note: "Đơn nhập đa dòng thức ăn định kỳ tuần 4",
    lifecycleLogs: [
      {
        id: "seed-log-po1-1",
        type: "sent",
        at: "2026-11-18T09:15:00",
        actor: "Quản lý kho",
        actorRole: "manager",
        title: "Gửi đơn đặt hàng tới NCC",
        summary: "Gửi 2 mặt hàng tới Công ty TNHH Royal Canin Việt Nam · Dự kiến giao 25-11-2026",
        note: "Đơn nhập thức ăn định kỳ tuần 4",
      },
      {
        id: "seed-log-po1-2",
        type: "supplier_confirmed",
        at: "2026-11-19T10:30:00",
        actor: "Công ty TNHH Royal Canin Việt Nam",
        actorRole: "supplier",
        title: "NCC xác nhận đủ số lượng",
        summary: "Xác nhận đủ 2 mặt hàng · Chốt lịch giao 25-11-2026",
      },
      {
        id: "seed-log-po1-3",
        type: "delivering",
        at: "2026-11-24T08:00:00",
        actor: "Công ty TNHH Royal Canin Việt Nam",
        actorRole: "supplier",
        batchNo: 1,
        title: "NCC xuất giao hàng",
        summary: "Kiện hàng đang trên đường giao tới kho Animora",
      },
    ],
  },
  {
    id: "po-2",
    code: "PO-202611-002",
    supplierName: "Công ty CP Dược Thú Y Vemedim",
    lines: [
      {
        productId: "prod-rx-02",
        productName: "Meloxicam Oral Suspension 1.5mg/ml (Metacam)",
        quantity: 20,
        confirmedQuantity: 20,
        unitCost: 115000,
      },
    ],
    status: "supplier_confirmed",
    createdAt: "2026-11-20",
    sentAt: "2026-11-20",
    supplierRespondedAt: "2026-11-21",
    expectedDate: "2026-11-27",
    note: "Đơn nhập bổ sung thuốc giảm đau thú y theo tồn sẵn có tại NCC",
    lifecycleLogs: [
      {
        id: "seed-log-po2-1",
        type: "sent",
        at: "2026-11-20T14:20:00",
        actor: "Quản lý kho",
        actorRole: "manager",
        title: "Gửi đơn đặt hàng tới NCC",
        summary: "Gửi 1 mặt hàng tới Công ty CP Dược Thú Y Vemedim",
      },
      {
        id: "seed-log-po2-2",
        type: "supplier_confirmed",
        at: "2026-11-21T09:45:00",
        actor: "Công ty CP Dược Thú Y Vemedim",
        actorRole: "supplier",
        title: "NCC xác nhận đủ số lượng",
        summary: "Xác nhận đủ 1 mặt hàng · Chốt lịch giao 27-11-2026",
      },
    ],
  },
  {
    id: "po-3",
    code: "PO-202611-003",
    supplierName: "Petcare Accessories Co.",
    lines: [
      {
        productId: "prod-15",
        productName: "Bộ dây dắt và yếm ngực da mềm lót đệm thoáng khí Animora",
        quantity: 15,
        unitCost: 185000,
      },
      {
        productId: "prod-11",
        productName: "Tháp trụ cào móng gỗ sồi và nhà nghỉ ấm áp cho mèo",
        quantity: 8,
        unitCost: 420000,
      },
    ],
    status: "sent",
    createdAt: "2026-11-22",
    sentAt: "2026-11-22",
    expectedDate: "2026-11-28",
    lifecycleLogs: [
      {
        id: "seed-log-po3-1",
        type: "sent",
        at: "2026-11-22T11:00:00",
        actor: "Quản lý kho",
        actorRole: "manager",
        title: "Gửi đơn đặt hàng tới NCC",
        summary: "Gửi 2 mặt hàng tới Petcare Accessories Co. · Dự kiến giao 28-11-2026",
      },
    ],
  },
  {
    id: "po-4",
    code: "PO-202611-004",
    supplierName: "Công ty CP Dược Thú Y Vemedim",
    lines: [
      {
        productId: "prod-rx-01",
        productName: "Amoxicillin Clavulanate (Synulox 250mg)",
        quantity: 100,
        unitCost: 12000,
      },
    ],
    status: "draft",
    createdAt: "2026-11-24",
    expectedDate: "2026-11-30",
    note: "Bản nháp dự trù thuốc kháng sinh cho tháng 12",
    lifecycleLogs: [
      {
        id: "seed-log-po4-1",
        type: "created_draft",
        at: "2026-11-24T16:10:00",
        actor: "Quản lý kho",
        actorRole: "manager",
        title: "Tạo đơn nháp nội bộ",
        summary: "Lưu nháp 1 mặt hàng cho Công ty CP Dược Thú Y Vemedim (chưa gửi NCC)",
        note: "Bản nháp dự trù thuốc kháng sinh cho tháng 12",
      },
    ],
  },
];

const LEGACY_PO_PRODUCT_MIGRATION: Record<
  string,
  { productId: string; productName: string }
> = {
  "p-seed-1": {
    productId: "prod-1",
    productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
  },
  "p-seed-2": {
    productId: "prod-rx-02",
    productName: "Meloxicam Oral Suspension 1.5mg/ml (Metacam)",
  },
  "p-seed-3": {
    productId: "prod-15",
    productName: "Bộ dây dắt và yếm ngực da mềm lót đệm thoáng khí Animora",
  },
};

/**
 * EC-SHP-09 + Migration:
 * - Tự động ánh xạ các PO seed cũ (`p-seed-1..3`) sang mã sản phẩm thật để nhập kho cộng đúng tồn.
 * - Tự động chuyển các PO cũ còn kẹt ở trạng thái legacy `supplier_adjusted` sang `supplier_confirmed`.
 */
export function migrateLegacySeedPurchaseOrders(
  pos: PurchaseOrder[]
): { migrated: PurchaseOrder[]; changed: boolean } {
  let changed = false;
  const migrated = pos.map((po) => {
    let poChanged = false;
    const nextLines = po.lines.map((line) => {
      const replacement = LEGACY_PO_PRODUCT_MIGRATION[line.productId];
      if (!replacement) return line;
      poChanged = true;
      changed = true;
      return {
        ...line,
        productId: replacement.productId,
        productName: replacement.productName,
      };
    });

    let nextStatus = po.status;
    if ((po.status as string) === "supplier_adjusted") {
      nextStatus = "supplier_confirmed";
      poChanged = true;
      changed = true;
    }

    return poChanged ? { ...po, status: nextStatus, lines: nextLines } : po;
  });
  return { migrated, changed };
}

export function poTotal(po: PurchaseOrder): number {
  return po.lines.reduce(
    (s, l) => s + (l.receivedQuantity ?? l.confirmedQuantity ?? l.quantity) * l.unitCost,
    0
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export const formatVnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")}đ`;
export const todayIso = () => new Date().toISOString().split("T")[0];

