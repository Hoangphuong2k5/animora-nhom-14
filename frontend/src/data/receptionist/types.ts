import type { Booking, BookingWeightRangeId } from "@/types";
import type { Prescription } from "@/types/expert.type";

export const RECEPTIONIST_SYNC_EVENT = "animora_receptionist_sync";

/** 4 loài hợp lệ duy nhất theo Animora v1.4 (Mục 1 & Mục 3) */
export const ALLOWED_V14_SPECIES = ["Chó", "Mèo", "Chuột", "Thỏ"] as const;
export type AllowedV14Species = (typeof ALLOWED_V14_SPECIES)[number];

export interface WalkInCustomerRecord {
  id: string;
  fullName: string;
  /** SĐT đã chuẩn hóa 10 số (0xxxxxxxxx) */
  phone: string;
  email?: string;
  isWalkInGuest: boolean;
  hasWebAccount: boolean;
  webAccountMethod?: "otp" | "password";
  webAccountActivatedAt?: string;
  createdBy: string;
  createdAt: string;
}

export interface WalkInPetRecord {
  id: string;
  customerId: string;
  ownerName: string;
  ownerPhone: string;
  name: string;
  species: AllowedV14Species;
  breed: string;
  gender: "Đực" | "Cái";
  age: string;
  weightKg: number;
  allergies: string;
  behaviorNote?: string;
  neutered?: boolean;
  /** Mục 3: Cân nặng và dị ứng do LT nhập tính là "do khách khai", BS cập nhật sau */
  declarationSource: "customer_declared" | "vet_locked";
  lockedByVet: boolean;
  isHidden?: boolean;
  hiddenAt?: string;
  hiddenReason?: string;
  restoredAt?: string;
  restoredBy?: string;
  restoredReason?: string;
  createdBy: string;
  createdAt: string;
}

export type ReceptionistAuditActionType =
  | "customer_create"
  | "web_account_activate"
  | "pet_create"
  | "booking_create"
  | "booking_checkin"
  | "booking_delay_30m"
  | "booking_reschedule"
  | "booking_emergency_sync"
  | "booking_cancel"
  | "booking_noshow"
  | "booking_undo_noshow"
  | "weight_price_adjust"
  | "weight_price_decline"
  | "payment_collect"
  | "prescription_collect"
  | "manual_refund_compensation"
  | "invoice_issue"
  | "leave_request_submit"
  | "leave_request_cancel"
  | "leave_request_review";

export type ReceptionistLeaveType = "rotational" | "sick" | "unpaid" | "emergency";

export interface ReceptionistLeaveRequest {
  id: string;
  staffId: string;
  staffName: string;
  staffEmail: string;
  /** Ngày nghỉ nguyên ngày (YYYY-MM-DD) */
  date: string;
  leaveType: ReceptionistLeaveType;
  reason: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  managerNote?: string;
  /** Người trực quầy thay thế khi LT nghỉ phép / nghỉ gấp */
  coverStaffName?: string;
  /** Đánh dấu bản ghi nghỉ gấp do Quản lý tạo hộ */
  createdByManager?: boolean;
  exceedsMonthlyLeaveLimit?: boolean;
  policyWarnings?: string[];
}

export interface ReceptionistNotification {
  id: string;
  staffId: string;
  type: "leave_approved" | "leave_rejected" | "leave_urgent_created";
  title: string;
  body: string;
  dateIso: string;
  createdAt: string;
  unread: boolean;
}

export interface ReceptionistAuditLogEntry {
  id: string;
  action: ReceptionistAuditActionType;
  actionLabel: string;
  actorId: string;
  actorName: string;
  targetCode?: string;
  customerName?: string;
  customerPhone?: string;
  beforeState: string;
  afterState: string;
  reason?: string;
  createdAt: string;
}

export interface ManualRefundCompensationEntry {
  id: string;
  code: string;
  bookingId: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  kind: "refund" | "surcharge";
  amount: number;
  method: "cash" | "vnpay" | "payos" | "bank_transfer";
  reason: string;
  processedBy: string;
  createdAt: string;
}

export interface ServiceInvoiceRecord {
  id: string;
  invoiceCode: string;
  bookingId: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  petName: string;
  petSpecies: string;
  serviceName: string;
  bookingChannel: "online" | "counter";
  paymentTiming: "prepaid" | "postpaid";
  paymentMethod: "cash" | "bank_transfer" | "vnpay" | "payos";
  originalPrice: number;
  declaredWeightKg?: number;
  actualWeightKg?: number;
  weightDifferenceAmount: number;
  prescriptionTotal?: number;
  alreadyPaidService?: number;
  collectedNow?: number;
  finalAmount: number;
  issuedBy: string;
  issuedAt: string;
  note?: string;
}

export interface CustomerViolationBookingRef {
  bookingId: string;
  code: string;
  date: string;
  timeSlot?: string;
  service: string;
  petName?: string;
  kind: "late_cancel" | "no_show";
  occurredAt: string;
  reason?: string;
}

export interface CustomerPrepaidUnlockRef {
  bookingId: string;
  code: string;
  date: string;
  service: string;
  completedAt: string;
  amount: number;
}

export interface CustomerViolationAssessment {
  phone: string;
  violationCount: number;
  lateCancelCount: number;
  noShowCount: number;
  prepaidCompletedSinceLock: number;
  isPostpaidLocked: boolean;
  /** Mốc thời điểm bị khóa Trả sau (khi chạm vi phạm thứ 2 trong chu kỳ hiện tại) */
  lockedAt?: string | null;
  /** Mốc thời điểm mở khóa trả sau gần nhất (tương ứng violation_reset_at ở DB) */
  postpaidUnlockedAt?: string | null;
  hasWarning: boolean;
  warningMessage: string | null;
  lockReasonMessage: string | null;
  /** Chi tiết từng ca vi phạm trong chu kỳ 90 ngày hiện hành (phục vụ đối chiếu trong Hồ sơ 360°) */
  violatingBookings?: CustomerViolationBookingRef[];
  /** Chi tiết các ca Trả trước (paid) đã hoàn thành kể từ lúc khóa (tiến độ X/2) */
  qualifyingPrepaidBookings?: CustomerPrepaidUnlockRef[];
}

export interface WeightPriceAdjustmentQuote {
  bookingId: string;
  serviceName: string;
  dependsOnWeight: boolean;
  oldWeightKg: number;
  newWeightKg: number;
  oldWeightRange: BookingWeightRangeId;
  newWeightRange: BookingWeightRangeId;
  oldTierLabel?: string;
  newTierLabel?: string;
  oldPrice: number;
  newPrice: number;
  differenceAmount: number;
  isPriceChanged: boolean;
  paymentTiming: "prepaid" | "postpaid";
  financialAction:
    | "no_change"
    | "postpaid_update"
    | "prepaid_surcharge"
    | "prepaid_refund";
  financialSummary: string;
}

/** Helper dùng chung tạo bản ghi Audit Log (loại bỏ lặp code tạo ID ở các hàm nghiệp vụ) */
export function createAuditLogEntry(params: {
  action: ReceptionistAuditActionType;
  actionLabel: string;
  actorId?: string;
  actorName: string;
  targetCode?: string;
  customerName?: string;
  customerPhone?: string;
  beforeState: string;
  afterState: string;
  reason?: string;
  now?: Date;
}): ReceptionistAuditLogEntry {
  const now = params.now || new Date();
  return {
    id: `aud-${now.getTime()}-${Math.floor(Math.random() * 1000)}`,
    action: params.action,
    actionLabel: params.actionLabel,
    actorId: params.actorId || "rec-01",
    actorName: params.actorName,
    targetCode: params.targetCode,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    beforeState: params.beforeState,
    afterState: params.afterState,
    reason: params.reason,
    createdAt: now.toISOString(),
  };
}

export interface ResolvedPrescriptionItemLine {
  medicineId: string;
  shopProductId: string;
  name: string;
  dosage: string;
  days: number;
  instruction: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  currentStock: number;
  hasEnoughStock: boolean;
}

export interface CounterBookingPrescriptionSummary {
  prescription: Prescription;
  vetName: string;
  lines: ResolvedPrescriptionItemLine[];
  totalAmount: number;
  allInStock: boolean;
  isPaidAtCounter: boolean;
}

/**
 * Kiểm tra lịch hẹn đã quá 15 phút sau giờ hẹn mà chưa check-in (Mục 5 v1.4).
 * Không áp dụng cho đơn "Làm ngay tại quầy" (walk_in_now).
 */
export function isBookingOverdue15Min(
  booking: Booking,
  now: Date = new Date()
): boolean {
  if (booking.bookingMode === "walk_in_now") return false;
  const status = booking.status || "Mới";
  if (status !== "Mới" && status !== "Đã xác nhận") return false;

  const startStr = (booking.startTime || booking.timeSlot || "09:00")
    .split(" - ")[0]
    .trim();
  const apptDt = new Date(`${booking.date}T${startStr}:00`);
  if (Number.isNaN(apptDt.getTime())) return false;
  return now.getTime() - apptDt.getTime() > 15 * 60 * 1000;
}
