/**
 * Types & helper chuẩn hóa cho Cổng Manager & Supplier.
 */

export const MANAGER_SYNC_EVENT = "animora_manager_ops_sync";

/* ------------------------------------------------------------------ */
/* Nhân sự, chứng chỉ & nghỉ phép                                      */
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
  baseSalary?: number;
  commissionRate?: number;
  shiftRate?: number;
  shiftsWorked?: number;
  completedAppointments?: number;
  rating?: number;
  certificates: EmployeeCertificate[];
  weeklyAssignedHours?: number;
  status?: "active" | "on_leave";
}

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

export interface LeaveQuotaConfig {
  /** Số ca nghỉ tối đa mỗi tháng (Mục 9: tối đa 4 ngày/tháng, reset đầu mỗi tháng) */
  daysPerMonth: number;
  year: number;
  updatedAt: string;
}

export type PaymentPolicy = "prepaid" | "postpaid" | "flexible";

/* ------------------------------------------------------------------ */
/* Tiến trình dịch vụ & đơn nhập hàng (Purchase Orders)               */
/* ------------------------------------------------------------------ */

/** Lấy giờ bắt đầu từ timeSlot dạng "08:30 - 10:00" hoặc "08:30". */
export function parseBookingStart(date: string, timeSlot?: string): Date | null {
  if (!date) return null;
  const match = (timeSlot || "").match(/(\d{1,2}):(\d{2})/);
  const hh = match ? match[1].padStart(2, "0") : "08";
  const mm = match ? match[2] : "00";
  const d = new Date(`${date}T${hh}:${mm}:00`);
  return isNaN(d.getTime()) ? null : d;
}

export type PurchaseOrderStatus =
  | "draft"
  | "sent"
  | "supplier_adjusted"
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
  supplier_adjusted: "NCC đề xuất điều chỉnh",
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
  fromQty?: number;
  toQty?: number;
  goodQty?: number;
  defectiveQty?: number;
  remainingQty?: number;
}

export interface PurchaseOrderLogEntry {
  id: string;
  type: PurchaseOrderLogEventType;
  at: string;
  actor: string;
  actorRole: "manager" | "supplier" | "system";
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
  discrepancyNote?: string;
  lifecycleLogs?: PurchaseOrderLogEntry[];
}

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

    if (po.status === ("supplier_adjusted" as PurchaseOrderStatus)) {
      poChanged = true;
      changed = true;
      return {
        ...po,
        lines: nextLines,
        status: "supplier_confirmed" as PurchaseOrderStatus,
      };
    }

    return poChanged ? { ...po, lines: nextLines } : po;
  });
  return { migrated, changed };
}

export function poTotal(po: PurchaseOrder): number {
  return po.lines.reduce(
    (s, l) => s + (l.receivedQuantity ?? l.confirmedQuantity ?? l.quantity) * l.unitCost,
    0
  );
}

export const formatVnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")}đ`;
export const todayIso = () => new Date().toISOString().split("T")[0];
