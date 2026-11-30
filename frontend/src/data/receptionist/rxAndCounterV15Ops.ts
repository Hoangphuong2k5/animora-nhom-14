import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { MEDICINE_CATALOG } from "@/data/medicineCatalog";
import { SHOP_PRODUCTS } from "@/data/shopData";
import {
  calculateServiceEndTime,
  getServiceDurationMinutes,
  getTodayLocalIso,
  resolveServiceBySlugOrName,
} from "@/data/serviceBookingData";
import {
  assessBookingCancellationPolicy,
  assignAvailableStaff,
} from "@/utils/bookingPolicy";
import {
  computePrescriptionLineUnits,
  EXPERT_SYNC_EVENT,
  readAllVetStores,
  readExpertPetsRegistry,
} from "@/utils/clinicalSync";
import { MEDICINE_BOX_SYNC_EVENT } from "@/utils/medicineBoxSync";
import { appendStockMovementsBatch } from "@/utils/stockLedger";
import { dispatchReceptionistSync } from "./storage";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { Booking, Product } from "@/types";
import type { Prescription } from "@/types/expert.type";
import {
  createAuditLogEntry,
  RECEPTIONIST_STORAGE_KEYS,
  type ManualRefundCompensationEntry,
  type ReceptionistAuditLogEntry,
  type ServiceInvoiceRecord,
} from "./types";

const SHOP_PRODUCTS_STORAGE_KEY = "animora_shop_products_v2";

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

function readLiveShopProducts(): Product[] {
  const stored = safeGetStorage<Product[]>(SHOP_PRODUCTS_STORAGE_KEY, []);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  return SHOP_PRODUCTS;
}

export function readPaidPrescriptionIds(): string[] {
  return safeGetStorage<string[]>(
    RECEPTIONIST_STORAGE_KEYS.paidPrescriptionIds,
    []
  );
}

/**
 * Tìm các đơn thuốc BS đã kê gắn liền với lịch hẹn để Lễ tân thu tiền tại quầy (v1.5 Module 4.1 & 6.3).
 */
export function findPrescriptionsForBooking(
  booking: Booking
): CounterBookingPrescriptionSummary[] {
  if (typeof window === "undefined") return [];
  const vetStores = readAllVetStores();
  const petsRegistry = readExpertPetsRegistry();
  const liveProducts = readLiveShopProducts();
  const paidIds = new Set(readPaidPrescriptionIds());

  const cleanPetName = (booking.petName || "").trim().toLowerCase();
  const targetAptIds = new Set(
    [booking.id, `apt-cust-${booking.id}`, booking.code].filter(Boolean)
  );

  const seenRxIds = new Set<string>();
  const results: CounterBookingPrescriptionSummary[] = [];

  for (const { store } of vetStores) {
    for (const rx of store.prescriptions || []) {
      if (seenRxIds.has(rx.id)) continue;

      const matchedByApt = Boolean(
        rx.appointmentId &&
          (targetAptIds.has(rx.appointmentId) ||
            rx.appointmentId.startsWith(`apt-cust-${booking.id}-line-`))
      );
      let matchedByPetAndDate = false;
      if (!matchedByApt && cleanPetName && booking.date) {
        const rxPet = petsRegistry.find((p) => p.id === rx.petId);
        const rxDate = (rx.issuedAt || "").slice(0, 10);
        if (
          rxPet &&
          rxPet.name.trim().toLowerCase() === cleanPetName &&
          rxDate === booking.date
        ) {
          matchedByPetAndDate = true;
        }
      }

      if (!matchedByApt && !matchedByPetAndDate) continue;
      seenRxIds.add(rx.id);

      const resolvedLines: ResolvedPrescriptionItemLine[] = (rx.lines || []).map(
        (line) => {
          const med = MEDICINE_CATALOG.find(
            (m) => m.id === line.medicineId || m.shopProductId === line.medicineId
          );
          const shopProductId = med?.shopProductId || line.medicineId;
          const shopProd = liveProducts.find(
            (p) => p.id === shopProductId || p.id === line.medicineId
          );
          const unitPrice = shopProd?.price ?? med?.price ?? 120000;
          const currentStock = shopProd?.stock ?? med?.stock ?? 0;
          const quantity = computePrescriptionLineUnits(line.days);
          return {
            medicineId: line.medicineId,
            shopProductId: shopProd?.id || shopProductId,
            name: shopProd?.name || med?.name || line.medicineId,
            dosage: line.dosage,
            days: line.days,
            instruction: line.instruction,
            quantity,
            unitPrice,
            lineTotal: unitPrice * quantity,
            currentStock,
            hasEnoughStock: currentStock >= quantity,
          };
        }
      );

      const totalAmount = resolvedLines.reduce((s, l) => s + l.lineTotal, 0);
      results.push({
        prescription: rx,
        vetName: store.profile?.fullName || "Bác sĩ thú y Animora",
        lines: resolvedLines,
        totalAmount,
        allInStock:
          resolvedLines.length > 0 &&
          resolvedLines.every((l) => l.hasEnoughStock),
        isPaidAtCounter: paidIds.has(rx.id),
      });
    }
  }

  return results;
}

/**
 * Lễ tân thu tiền đơn thuốc BS kê gắn với lịch hẹn -> Trừ kho chung (Bán −, referenceType: booking_rx) + Xuất hóa đơn + Audit Log.
 * Chống thu trùng & trừ kho đúp qua `paidPrescriptionIds`.
 */
export function collectPrescriptionAtCounter(params: {
  booking: ExtendedBooking;
  summary: CounterBookingPrescriptionSummary;
  paymentMethod: "cash" | "bank_transfer";
  actorId?: string;
  actorName: string;
  note?: string;
}): {
  ok: boolean;
  error?: string;
  invoice?: ServiceInvoiceRecord;
  auditLog?: ReceptionistAuditLogEntry;
} {
  const { booking, summary, paymentMethod, actorId, actorName, note } = params;
  const paidIds = readPaidPrescriptionIds();
  if (paidIds.includes(summary.prescription.id)) {
    return {
      ok: false,
      error: `Đơn thuốc ${summary.prescription.code} đã được thu tiền tại quầy trước đó.`,
    };
  }

  const products = readLiveShopProducts();
  const insufficient = summary.lines.find((line) => {
    const prod = products.find((p) => p.id === line.shopProductId);
    const liveStock = prod?.stock ?? line.currentStock ?? 0;
    return liveStock < line.quantity;
  });

  if (insufficient) {
    return {
      ok: false,
      error: `Thuốc "${insufficient.name}" không đủ tồn kho chung để xuất bán tại quầy.`,
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const stockMovements: Parameters<typeof appendStockMovementsBatch>[0] = [];

  const nextProducts = products.map((prod) => {
    const matchedLine = summary.lines.find(
      (l) => l.shopProductId === prod.id
    );
    if (!matchedLine) return prod;
    const beforeStock = prod.stock ?? matchedLine.currentStock ?? 0;
    const afterStock = Math.max(0, beforeStock - matchedLine.quantity);
    stockMovements.push({
      type: "sale",
      productId: prod.id,
      productName: prod.name,
      category: prod.category,
      quantityDelta: -matchedLine.quantity,
      rawQuantity: matchedLine.quantity,
      beforeStock,
      afterStock,
      referenceCode: summary.prescription.code,
      referenceType: "booking_rx",
      actorName,
      actorRole: "receptionist",
      expertId: summary.prescription.expertId,
      expertName: summary.vetName,
      bookingCode: booking.code || booking.id,
      reason: `Lễ tân thu tiền đơn thuốc ${summary.prescription.code} gắn ca khám ${booking.code || booking.id}`,
      createdAt: nowIso,
    });
    return { ...prod, stock: afterStock };
  });

  if (typeof window !== "undefined") {
    safeSetStorage(SHOP_PRODUCTS_STORAGE_KEY, nextProducts);
    appendStockMovementsBatch(stockMovements);
    safeSetStorage(RECEPTIONIST_STORAGE_KEYS.paidPrescriptionIds, [
      summary.prescription.id,
      ...paidIds,
    ]);
    window.dispatchEvent(new Event(MEDICINE_BOX_SYNC_EVENT));
    window.dispatchEvent(new Event(EXPERT_SYNC_EVENT));
    dispatchReceptionistSync();
  }

  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}${String(now.getDate()).padStart(2, "0")}`;
  const invoiceCode = `INV-RX-${ymd}-${String(
    Math.floor(1000 + Math.random() * 9000)
  )}`;

  const medicineSummary = summary.lines
    .map((l) => `${l.name} x${l.quantity}`)
    .join(", ");

  const invoice: ServiceInvoiceRecord = {
    id: `inv-rx-${now.getTime()}`,
    invoiceCode,
    bookingId: booking.id,
    bookingCode: booking.code || booking.id,
    customerName: booking.fullName,
    customerPhone: booking.phone,
    petName: booking.petName || "Bé cưng",
    petSpecies: booking.petType,
    serviceName: `Đơn thuốc ${summary.prescription.code}: ${medicineSummary}`,
    bookingChannel: "counter",
    paymentTiming: "postpaid",
    paymentMethod,
    originalPrice: summary.totalAmount,
    weightDifferenceAmount: 0,
    finalAmount: summary.totalAmount,
    issuedBy: actorName,
    issuedAt: nowIso,
    note: note?.trim() || `Thu đơn thuốc kê bởi ${summary.vetName}`,
  };

  const auditLog = createAuditLogEntry({
    action: "prescription_collect",
    actionLabel: "Thu tiền đơn thuốc theo ca & Trừ kho chung",
    actorId,
    actorName,
    targetCode: summary.prescription.code,
    customerName: booking.fullName,
    customerPhone: booking.phone,
    beforeState: `Đơn thuốc ${summary.prescription.code} chưa thu (${summary.lines.length} món)`,
    afterState: `Đã thu ${summary.totalAmount.toLocaleString(
      "vi-VN"
    )}đ • Xuất HĐ ${invoiceCode} • Đã trừ kho chung (Bán −)`,
    reason: note?.trim() || undefined,
    now,
  });

  return { ok: true, invoice, auditLog };
}

/**
 * Lễ tân hủy lịch hẹn tại quầy chuẩn v1.5 (dùng chung `assessBookingCancellationPolicy`).
 */
export function cancelBookingAtCounter(params: {
  booking: ExtendedBooking;
  reason: string;
  waivePenalty?: boolean;
  actorId?: string;
  actorName: string;
  now?: Date;
}): {
  ok: boolean;
  error?: string;
  updatedBooking?: ExtendedBooking;
  manualLedgerEntry?: ManualRefundCompensationEntry;
  auditLog?: ReceptionistAuditLogEntry;
} {
  const { booking, waivePenalty = false, actorId, actorName } = params;
  const now = params.now || new Date();
  const cleanReason = params.reason.trim();

  if (
    booking.status === "Hoàn thành" ||
    booking.status === "Đã hủy" ||
    booking.status === "Không đến"
  ) {
    return {
      ok: false,
      error: `Không thể hủy lịch hẹn đang ở trạng thái "${booking.status}".`,
    };
  }
  if (cleanReason.length < 4) {
    return {
      ok: false,
      error: "Vui lòng nhập lý do hủy lịch tại quầy (tối thiểu 4 ký tự).",
    };
  }

  const startStr = (booking.startTime || booking.timeSlot || "09:00")
    .split(" - ")[0]
    .trim()
    .slice(0, 5);
  const startDt = new Date(`${booking.date}T${startStr}:00`);
  const price = Math.max(
    0,
    Math.round(booking.adjustedPrice ?? booking.estimatedPrice ?? booking.price ?? 0)
  );
  const isPaid =
    booking.paymentState === "paid" || booking.paymentStatus === "paid";

  const policy = assessBookingCancellationPolicy({
    startDateTime: Number.isNaN(startDt.getTime()) ? null : startDt,
    paymentTiming: booking.paymentTiming || "postpaid",
    isPaid,
    price,
    cancelWithoutPenalty: waivePenalty,
    now,
  });

  const nowIso = now.toISOString();
  const updatedBooking: ExtendedBooking = {
    ...booking,
    status: "Đã hủy",
    cancelledAt: nowIso,
    cancelReason: cleanReason,
    cancelWithoutPenalty: waivePenalty,
    cancellationFee: policy.feeAmount,
    refundAmount: policy.refundAmount,
    paymentState: policy.nextPaymentState,
    paymentStatus: policy.nextPaymentState,
    internalNote: `LT ${actorName} hủy lịch tại quầy: ${cleanReason} (${policy.label})`,
  };

  const manualLedgerEntry: ManualRefundCompensationEntry | undefined =
    policy.refundAmount > 0
      ? {
          id: `led-can-${now.getTime()}`,
          code: `REF-CAN-${now.getTime().toString().slice(-6)}`,
          bookingId: booking.id,
          bookingCode: booking.code || booking.id,
          customerName: booking.fullName,
          customerPhone: booking.phone,
          kind: "refund",
          amount: policy.refundAmount,
          method: "cash",
          reason: `Hoàn tiền hủy lịch tại quầy (${policy.label}) — ${cleanReason}`,
          processedBy: actorName,
          createdAt: nowIso,
        }
      : undefined;

  const auditLog = createAuditLogEntry({
    action: "booking_cancel",
    actionLabel: "Hủy lịch hẹn tại quầy",
    actorId,
    actorName,
    targetCode: booking.code || booking.id,
    customerName: booking.fullName,
    customerPhone: booking.phone,
    beforeState: `Trạng thái: ${booking.status || "Đã xác nhận"} • ${booking.date} ${booking.timeSlot}`,
    afterState: `Đã hủy • ${policy.label}`,
    reason: cleanReason,
    now,
  });

  return { ok: true, updatedBooking, manualLedgerEntry, auditLog };
}

/**
 * Lễ tân đổi lịch hẹn tại quầy chuẩn v1.5 (miễn phạt có Audit Log, phân bổ nhân sự qua `assignAvailableStaff`).
 */
export function rescheduleBookingAtCounter(params: {
  booking: ExtendedBooking;
  newDate: string;
  newStartTime: string;
  reason: string;
  allBookings: Booking[];
  actorId?: string;
  actorName: string;
  now?: Date;
}): {
  ok: boolean;
  error?: string;
  updatedBooking?: ExtendedBooking;
  prevDoctorId?: string;
  auditLog?: ReceptionistAuditLogEntry;
} {
  const { booking, newDate, newStartTime, allBookings, actorId, actorName } =
    params;
  const now = params.now || new Date();
  const cleanReason = params.reason.trim();

  if (
    booking.status === "Hoàn thành" ||
    booking.status === "Đã hủy" ||
    booking.status === "Không đến"
  ) {
    return {
      ok: false,
      error: `Không thể đổi lịch cho đơn ở trạng thái "${booking.status}".`,
    };
  }
  if (!newDate || newDate < getTodayLocalIso(now)) {
    return { ok: false, error: "Không thể đổi lịch về ngày trong quá khứ." };
  }
  if (cleanReason.length < 3) {
    return { ok: false, error: "Vui lòng nhập lý do đổi lịch (tối thiểu 3 ký tự)." };
  }

  const duration =
    booking.durationMinutes ||
    getServiceDurationMinutes(booking.serviceSlug || booking.service) ||
    60;
  const cleanStart = newStartTime.split(" - ")[0].trim().slice(0, 5);
  const newEndTime = calculateServiceEndTime(cleanStart, duration);
  const srv = resolveServiceBySlugOrName(booking.serviceSlug || booking.service);
  const category: "vet" | "spa" = srv.category === "vet" ? "vet" : "spa";

  const alloc = assignAvailableStaff({
    category,
    dateIso: newDate,
    startTime: cleanStart,
    endTime: newEndTime,
    allBookings,
    ignoreBookingId: booking.id,
    preferredStaffId: booking.isPreferredStaff ? booking.doctorId : undefined,
  });

  if (!alloc.ok || !alloc.assignedStaff) {
    return {
      ok: false,
      error:
        alloc.reason ||
        "Không có nhân sự rảnh phù hợp ở khung giờ mới. Vui lòng chọn giờ khác.",
    };
  }

  const nowIso = now.toISOString();
  const newSlotStr = `${cleanStart} - ${newEndTime}`;
  const updatedBooking: ExtendedBooking = {
    ...booking,
    date: newDate,
    timeSlot: newSlotStr,
    startTime: cleanStart,
    endTime: newEndTime,
    doctorId: alloc.assignedStaff.expertId,
    doctorName: alloc.assignedStaff.name,
    staffName: alloc.assignedStaff.name,
    rescheduledFrom: [
      ...(booking.rescheduledFrom || []),
      {
        fromDate: booking.date,
        fromTimeSlot: booking.timeSlot || "09:00",
        toDate: newDate,
        toTimeSlot: newSlotStr,
        changedAt: nowIso,
      },
    ],
    internalNote: `LT ${actorName} đổi lịch sang ${newDate} ${newSlotStr} (miễn phạt) • Phụ trách: ${alloc.assignedStaff.name}`,
  };

  const auditLog = createAuditLogEntry({
    action: "booking_reschedule",
    actionLabel: "Đổi lịch hẹn tại quầy (Miễn phạt)",
    actorId,
    actorName,
    targetCode: booking.code || booking.id,
    customerName: booking.fullName,
    customerPhone: booking.phone,
    beforeState: `${booking.date} ${booking.timeSlot} (${booking.doctorName || booking.staffName || ""})`,
    afterState: `${newDate} ${newSlotStr} (${alloc.assignedStaff.name})`,
    reason: cleanReason,
    now,
  });

  return {
    ok: true,
    updatedBooking,
    prevDoctorId: booking.doctorId,
    auditLog,
  };
}

