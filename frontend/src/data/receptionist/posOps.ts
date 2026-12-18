import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { DoctorDirectoryItem } from "@/data/doctorsDirectory";
import type { ServiceEntity } from "@/data/servicesData";
import {
  calculateServiceEndTime,
  estimateServicePrice,
  generateServiceBookingCode,
  mapPetSpeciesToBookingPetType,
  type TimeSlotAvailability,
} from "@/data/serviceBookingData";
import {
  assignAvailableStaff,
  type BlockedShiftWindow,
  type LiveStaffPoolMember,
  PREFERRED_STAFF_SURCHARGE_RATE,
} from "@/policies/bookingPolicy";
import type {
  BookingServiceLineItem,
  BookingWeightRangeId,
} from "@/types";
import { normalizeVietnamPhone } from "./customerPetOps";
import {
  createAuditLogEntry,
  type ReceptionistAuditLogEntry,
  type ServiceInvoiceRecord,
  type WalkInCustomerRecord,
  type WalkInPetRecord,
} from "./types";

function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const clean = timeStr.split(" - ")[0].trim();
  const [h, m] = clean.split(":").map(Number);
  if (Number.isNaN(h)) return null;
  return h * 60 + (Number.isNaN(m) ? 0 : m);
}

function normalizeStaffName(name?: string): string {
  return (name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

type LiveDoctorCandidate = DoctorDirectoryItem & {
  userId?: number;
  staffId?: number;
};

function buildLiveStaffPool(
  doctors: DoctorDirectoryItem[]
): LiveStaffPoolMember[] | undefined {
  const livePool: LiveStaffPoolMember[] = [];
  for (const d of doctors) {
    const liveDoc = d as LiveDoctorCandidate;
    const uid = Number(liveDoc.userId ?? 0);
    if (uid > 0) {
      livePool.push({
        userId: uid,
        staffId: Number(liveDoc.staffId ?? 0) || undefined,
        name: d.name,
        role: d.staffRole === "vet" || d.expertType === "vet" ? "vet" : "care",
      });
    }
  }
  return livePool.length > 0 ? livePool : undefined;
}

function matchesDoctorCandidate(
  doctor: DoctorDirectoryItem,
  candidate: { expertId?: string; staffProfileId?: string; name?: string }
): boolean {
  const liveDoc = doctor as LiveDoctorCandidate;
  const uidStr = liveDoc.userId ? String(liveDoc.userId) : "";
  const sidStr = liveDoc.staffId ? String(liveDoc.staffId) : "";
  return (
    (Boolean(candidate.expertId) &&
      (doctor.id === candidate.expertId ||
        uidStr === candidate.expertId ||
        sidStr === candidate.expertId)) ||
    (Boolean(candidate.staffProfileId) &&
      (doctor.id === candidate.staffProfileId ||
        uidStr === candidate.staffProfileId ||
        sidStr === candidate.staffProfileId)) ||
    (Boolean(candidate.name) &&
      normalizeStaffName(doctor.name) === normalizeStaffName(candidate.name))
  );
}

function doesStaffMatchLeaveSet(
  staff: DoctorDirectoryItem,
  leaveBlockedSet: Set<string>
): boolean {
  const liveDoc = staff as LiveDoctorCandidate;
  return (
    leaveBlockedSet.has(staff.id) ||
    (Boolean(liveDoc.userId) && leaveBlockedSet.has(String(liveDoc.userId))) ||
    (Boolean(liveDoc.staffId) && leaveBlockedSet.has(String(liveDoc.staffId)))
  );
}

/**
 * Kiểm tra BS/NVCS có thuộc danh sách nhân sự đang nghỉ (APPROVED/PENDING)
 * lấy live từ SQL Server `/bookings/availability` trong ngày đó không.
 */
export function isExpertOnApprovedLeave(
  staffId: string | undefined,
  _dateIso: string,
  leaveBlockedStaffIds?: Array<string | number>
): boolean {
  if (!staffId || !leaveBlockedStaffIds || leaveBlockedStaffIds.length === 0) {
    return false;
  }
  const cleanId = String(staffId);
  return leaveBlockedStaffIds.some((id) => String(id) === cleanId);
}

export type CounterPosPaymentOption =
  | "postpaid_cash"
  | "postpaid_bank"
  | "prepaid_cash"
  | "prepaid_bank";

export interface PosSequentialServiceLinePreview {
  serviceId: string;
  serviceSlug: string;
  serviceName: string;
  category: "vet" | "spa";
  durationMinutes: number;
  weightBased: boolean;
  startTime: string;
  endTime: string;
  basePrice: number;
  isPreferredStaff: boolean;
  preferredStaffId: string;
  preferredStaffSurcharge: number;
  finalPrice: number;
  availableStaffPool: DoctorDirectoryItem[];
  autoAssignedStaff: DoctorDirectoryItem | null;
  assignedStaff: DoctorDirectoryItem | null;
  error?: string;
}

const WORK_START_MIN = 8 * 60;
const LUNCH_START_MIN = 12 * 60;
const LUNCH_END_MIN = 13 * 60;
const WORK_END_MIN = 17 * 60;

function formatMinutesHhMm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Xem trước lộ trình xếp nối tiếp nhiều dịch vụ realtime tại quầy POS (Animora v1.5):
 * - Giữ nguyên thứ tự dịch vụ Lễ tân chọn (#1, #2...).
 * - Cấm tràn nghỉ trưa cố định 12:00–13:00 và quá giờ đóng cửa 17:00.
 * - Kiểm tra nhân sự rảnh & tự gán riêng từng dòng theo đúng chuyên môn (BS vs NVCS) & khung giờ của riêng dòng đó.
 * - Chỉ cộng phụ phí chọn đích danh +10% trên đúng dòng có chọn đích danh.
 */
export function buildPosSequentialSchedulePreview(params: {
  selectedServices: ServiceEntity[];
  allDoctors: DoctorDirectoryItem[];
  bookings: ExtendedBooking[];
  dateIso: string;
  firstStartTime: string;
  weightRange: BookingWeightRangeId;
  petType: string;
  weightKg?: number;
  preferredStaffByServiceId: Record<string, string>;
  leaveBlockedStaffIds?: Array<string | number>;
  blockedShifts?: BlockedShiftWindow[];
}): {
  ok: boolean;
  lines: PosSequentialServiceLinePreview[];
  totalBasePrice: number;
  totalPreferredSurcharge: number;
  grandTotal: number;
  firstError: string | null;
} {
  const {
    selectedServices,
    allDoctors,
    bookings,
    dateIso,
    firstStartTime,
    weightRange,
    petType,
    weightKg,
    preferredStaffByServiceId,
    leaveBlockedStaffIds = [],
    blockedShifts = [],
  } = params;

  if (selectedServices.length === 0) {
    return {
      ok: false,
      lines: [],
      totalBasePrice: 0,
      totalPreferredSurcharge: 0,
      grandTotal: 0,
      firstError: null,
    };
  }

  const parsedStart = firstStartTime
    ? parseTimeToMinutes(firstStartTime)
    : null;
  let cursorMin = parsedStart ?? WORK_START_MIN;

  const liveStaffPool = buildLiveStaffPool(allDoctors);

  const lines: PosSequentialServiceLinePreview[] = [];
  let totalBasePrice = 0;
  let totalPreferredSurcharge = 0;
  let firstError: string | null = null;

  for (const srv of selectedServices) {
    const category: "vet" | "spa" = srv.category === "vet" ? "vet" : "spa";
    const durationMinutes = Math.max(15, srv.durationMinutes || 45);
    const startMin = cursorMin;
    const endMin = startMin + durationMinutes;
    const startTime = parsedStart !== null ? formatMinutesHhMm(startMin) : "";
    const endTime = parsedStart !== null ? formatMinutesHhMm(endMin) : "";
    const basePrice = estimateServicePrice(srv, weightRange, petType, weightKg);

    const eligibleForCategory = allDoctors.filter((d) =>
      d.serviceCategories.includes(category)
    );
    const preferredStaffId = (preferredStaffByServiceId[srv.id] || "").trim();
    const isPreferredStaff = Boolean(preferredStaffId);

    let lineError: string | undefined;
    let availableStaffPool: DoctorDirectoryItem[] = [];
    let autoAssignedStaff: DoctorDirectoryItem | null = null;
    let assignedStaff: DoctorDirectoryItem | null = null;

    const leaveBlockedSet = new Set(leaveBlockedStaffIds.map(String));

    if (parsedStart === null) {
      availableStaffPool = eligibleForCategory.filter(
        (s) => !doesStaffMatchLeaveSet(s, leaveBlockedSet)
      );
      autoAssignedStaff = availableStaffPool[0] || null;
      assignedStaff = isPreferredStaff
        ? availableStaffPool.find((s) => {
            const liveDoc = s as LiveDoctorCandidate;
            return (
              s.id === preferredStaffId ||
              (liveDoc.userId && String(liveDoc.userId) === preferredStaffId) ||
              (liveDoc.staffId && String(liveDoc.staffId) === preferredStaffId)
            );
          }) || null
        : autoAssignedStaff;
    } else if (startMin < WORK_START_MIN || startMin >= WORK_END_MIN) {
      lineError = "Giờ bắt đầu phải nằm trong khung 08:00–17:00.";
    } else if (startMin < LUNCH_END_MIN && endMin > LUNCH_START_MIN) {
      lineError = `Dịch vụ "${srv.name.vi}" (${startTime}–${endTime}) bị tràn vào giờ Nghỉ trưa cố định (12:00–13:00). Hãy chọn giờ sớm hơn hoặc chuyển sang từ 13:00.`;
    } else if (endMin > WORK_END_MIN) {
      lineError = `Dịch vụ "${srv.name.vi}" kết thúc lúc ${endTime}, vượt quá giờ đóng cửa 17:00.`;
    } else {
      const alloc = assignAvailableStaff({
        category,
        dateIso,
        startTime,
        endTime,
        allBookings: bookings,
        preferredStaffId: isPreferredStaff ? preferredStaffId : undefined,
        liveStaffPool,
        leaveBlockedStaffIds,
        blockedShifts,
      });

      const matchedPool: DoctorDirectoryItem[] = [];
      for (const candidate of alloc.availablePool) {
        const found = eligibleForCategory.find((s) =>
          matchesDoctorCandidate(s, candidate)
        );
        if (found) matchedPool.push(found);
      }

      availableStaffPool = matchedPool;
      autoAssignedStaff = matchedPool[0] || null;

      if (!alloc.ok || !alloc.assignedStaff) {
        lineError =
          alloc.reason ||
          `Không còn ${category === "vet" ? "Bác sĩ" : "NV Chăm sóc"} rảnh cho "${srv.name.vi}" lúc ${startTime}–${endTime}.`;
      } else {
        const resolved =
          matchedPool.find((s) =>
            matchesDoctorCandidate(s, alloc.assignedStaff!)
          ) || autoAssignedStaff;
        assignedStaff = resolved;
      }
    }

    const surcharge = isPreferredStaff
      ? Math.round(basePrice * PREFERRED_STAFF_SURCHARGE_RATE)
      : 0;
    const finalPrice = basePrice + surcharge;

    totalBasePrice += basePrice;
    totalPreferredSurcharge += surcharge;

    if (lineError && !firstError) {
      firstError = lineError;
    }

    lines.push({
      serviceId: srv.id,
      serviceSlug: srv.slug,
      serviceName: srv.name.vi,
      category,
      durationMinutes,
      weightBased: Boolean(srv.dependsOnWeight),
      startTime,
      endTime,
      basePrice,
      isPreferredStaff,
      preferredStaffId,
      preferredStaffSurcharge: surcharge,
      finalPrice,
      availableStaffPool,
      autoAssignedStaff,
      assignedStaff,
      error: lineError,
    });

    cursorMin = endMin;
  }

  return {
    ok:
      parsedStart !== null &&
      !firstError &&
      lines.every((l) => Boolean(l.assignedStaff)),
    lines,
    totalBasePrice,
    totalPreferredSurcharge,
    grandTotal: totalBasePrice + totalPreferredSurcharge,
    firstError,
  };
}

/**
 * Đánh giá nhân sự thực sự RẢNH cho từng khung giờ trên POS (`/receptionist/booking`):
 * - Nếu chưa chọn dịch vụ: tính số BS & NVCS thực sự rảnh trong khung [slot, slot + 30p];
 *   khóa slot nếu cả BS và NVCS đều = 0.
 * - Nếu đã chọn 1+ dịch vụ: kiểm tra `buildPosSequentialSchedulePreview()` cho chính khung giờ đó;
 *   khóa slot khi thiếu đúng chuyên môn BS/NVCS cần thiết, nhân sự đích danh bận,
 *   hoặc tràn nghỉ trưa 12:00–13:00 / quá 17:00; chỉ hiển thị số lượng rảnh của chuyên môn liên quan.
 */
export function evaluatePosTimeSlotsWithStaff(params: {
  rawTimeSlots: TimeSlotAvailability[];
  allDoctors: DoctorDirectoryItem[];
  bookings: ExtendedBooking[];
  dateIso: string;
  selectedServices: ServiceEntity[];
  weightRange: BookingWeightRangeId;
  petType: string;
  weightKg?: number;
  preferredStaffByServiceId: Record<string, string>;
  leaveBlockedStaffIds?: Array<string | number>;
  blockedShifts?: BlockedShiftWindow[];
}): {
  timeSlots: TimeSlotAvailability[];
  freeStaffLabelsBySlot: Record<string, string>;
} {
  const {
    rawTimeSlots,
    allDoctors,
    bookings,
    dateIso,
    selectedServices,
    weightRange,
    petType,
    weightKg,
    preferredStaffByServiceId,
    leaveBlockedStaffIds = [],
    blockedShifts = [],
  } = params;

  const freeStaffLabelsBySlot: Record<string, string> = {};
  const liveStaffPool = buildLiveStaffPool(allDoctors);

  const timeSlots = rawTimeSlots.map((slot) => {
    if (slot.disabled || slot.time === "12:00") {
      return slot;
    }

    const hr = parseInt(slot.time.split(":")[0], 10);
    if (Number.isNaN(hr) || hr < 8 || hr >= 17) {
      return slot;
    }

    if (selectedServices.length === 0) {
      const probeEnd = calculateServiceEndTime(slot.time, 30);
      const freeVet = assignAvailableStaff({
        category: "vet",
        dateIso,
        startTime: slot.time,
        endTime: probeEnd,
        allBookings: bookings,
        liveStaffPool,
        leaveBlockedStaffIds,
        blockedShifts,
      }).availablePool.length;
      const freeCare = assignAvailableStaff({
        category: "spa",
        dateIso,
        startTime: slot.time,
        endTime: probeEnd,
        allBookings: bookings,
        liveStaffPool,
        leaveBlockedStaffIds,
        blockedShifts,
      }).availablePool.length;

      if (freeVet === 0 && freeCare === 0) {
        return {
          ...slot,
          isFull: true,
          disabled: true,
          reasonVi: "Hết nhân sự",
          reasonEn: "No staff available",
        };
      }
      freeStaffLabelsBySlot[slot.time] = `${freeVet} BS • ${freeCare} NVCS`;
      return slot;
    }

    const seq = buildPosSequentialSchedulePreview({
      selectedServices,
      allDoctors,
      bookings,
      dateIso,
      firstStartTime: slot.time,
      weightRange,
      petType,
      weightKg,
      preferredStaffByServiceId,
      leaveBlockedStaffIds,
      blockedShifts,
    });

    if (!seq.ok) {
      let reasonVi = "Hết nhân sự";
      if (seq.firstError?.includes("Nghỉ trưa")) {
        reasonVi = "Tràn nghỉ trưa";
      } else if (seq.firstError?.includes("17:00")) {
        reasonVi = "Quá giờ 17:00";
      } else {
        const failedLine = seq.lines.find((l) => Boolean(l.error));
        if (failedLine && failedLine.availableStaffPool.length === 0) {
          reasonVi =
            failedLine.category === "vet" ? "Hết BS rảnh" : "Hết NVCS rảnh";
        } else if (failedLine?.preferredStaffId) {
          reasonVi = "Nhân sự bận";
        }
      }
      return {
        ...slot,
        isFull: true,
        disabled: true,
        reasonVi,
        reasonEn: "No staff available",
      };
    }

    const vetLines = seq.lines.filter((l) => l.category === "vet");
    const careLines = seq.lines.filter((l) => l.category === "spa");
    const minFreeVet =
      vetLines.length > 0
        ? Math.min(...vetLines.map((l) => l.availableStaffPool.length))
        : 0;
    const minFreeCare =
      careLines.length > 0
        ? Math.min(...careLines.map((l) => l.availableStaffPool.length))
        : 0;

    if (vetLines.length > 0 && careLines.length === 0) {
      freeStaffLabelsBySlot[slot.time] = `${minFreeVet} BS rảnh`;
    } else if (careLines.length > 0 && vetLines.length === 0) {
      freeStaffLabelsBySlot[slot.time] = `${minFreeCare} NVCS rảnh`;
    } else {
      freeStaffLabelsBySlot[slot.time] = `${minFreeVet} BS • ${minFreeCare} NVCS`;
    }

    return slot;
  });

  return { timeSlots, freeStaffLabelsBySlot };
}

/**
 * Kiểm tra trùng khung giờ của ĐÚNG thú cưng (khớp petId hoặc cùng SĐT chủ + tên bé)
 * trên toàn bộ khoảng [startTime, startTime + durationMinutes] trong ngày (bao gồm cả đơn 2+ dịch vụ).
 */
export function findPetScheduleConflict(params: {
  bookings: ExtendedBooking[];
  dateIso: string;
  startTime: string;
  durationMinutes: number;
  customerPhone: string;
  petId?: string;
  petName: string;
  excludeBookingId?: string;
}): ExtendedBooking | null {
  const {
    bookings,
    dateIso,
    startTime,
    durationMinutes,
    customerPhone,
    petId,
    petName,
    excludeBookingId,
  } = params;
  const reqStart = parseTimeToMinutes(startTime);
  if (reqStart === null) return null;
  const reqEnd = reqStart + Math.max(15, durationMinutes || 45);
  const normPhone = normalizeVietnamPhone(customerPhone);
  const normPetName = petName.trim().toLowerCase();

  for (const b of bookings) {
    if (excludeBookingId && b.id === excludeBookingId) continue;
    if (b.date !== dateIso) continue;
    if (
      b.status === "Đã hủy" ||
      b.status === "Không đến" ||
      b.status === "Hết hạn giữ chỗ"
    ) {
      continue;
    }

    const matchesSamePet =
      Boolean(petId) && Boolean(b.petId)
        ? b.petId === petId
        : Boolean(normPetName) &&
          (b.petName || "").trim().toLowerCase() === normPetName &&
          (!normPhone ||
            !b.phone ||
            normalizeVietnamPhone(b.phone) === normPhone);

    if (!matchesSamePet) continue;

    const bStart = parseTimeToMinutes(b.startTime || b.timeSlot);
    if (bStart === null) continue;
    const rawEnd = b.endTime || b.timeSlot?.split(" - ")[1];
    const parsedEnd = parseTimeToMinutes(rawEnd);
    const bEnd =
      parsedEnd !== null && parsedEnd > bStart
        ? parsedEnd
        : bStart + Math.max(15, b.durationMinutes || 60);

    if (reqStart < bEnd && reqEnd > bStart) {
      return b;
    }
  }

  return null;
}

/**
 * Tạo đầy đủ ExtendedBooking + AuditLog + (tự xuất ServiceInvoiceRecord nếu Trả trước tại quầy).
 */
export function buildCounterPosBookingAndInvoice(params: {
  existingBookingsCount: number;
  customer: WalkInCustomerRecord;
  pet: WalkInPetRecord;
  weightRange: BookingWeightRangeId;
  selectedServices: ServiceEntity[];
  items?: BookingServiceLineItem[];
  totalDurationMinutes: number;
  basePrice?: number;
  isPreferredStaff?: boolean;
  preferredStaffSurcharge?: number;
  totalPrice: number;
  voucherCode?: string;
  voucherDiscountAmount?: number;
  subtotalBeforeVoucher?: number;
  bookingMode: "walk_in_now" | "scheduled";
  date: string;
  startTime: string;
  assignedStaff: DoctorDirectoryItem;
  paymentOption: CounterPosPaymentOption;
  note: string;
  actorId: string;
  actorName: string;
}): {
  booking: ExtendedBooking;
  auditLog: ReceptionistAuditLogEntry;
  invoice?: ServiceInvoiceRecord;
} {
  const {
    existingBookingsCount,
    customer,
    pet,
    weightRange,
    selectedServices,
    items,
    totalDurationMinutes,
    basePrice,
    isPreferredStaff = false,
    preferredStaffSurcharge = 0,
    totalPrice,
    voucherCode,
    voucherDiscountAmount = 0,
    subtotalBeforeVoucher,
    bookingMode,
    date,
    startTime,
    assignedStaff,
    paymentOption,
    note,
    actorId,
    actorName,
  } = params;

  const now = new Date();
  const nowIso = now.toISOString();
  const code = generateServiceBookingCode(existingBookingsCount);
  const serviceNames = selectedServices.map((s) => s.name.vi).join(" + ");
  const primarySrv = selectedServices[0];
  const safeDuration = totalDurationMinutes || 45;
  const endTime = calculateServiceEndTime(startTime, safeDuration);
  const isPrepaid = paymentOption.startsWith("prepaid_");

  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}${String(now.getDate()).padStart(2, "0")}`;
  const invoiceCode = isPrepaid
    ? `INV-${ymd}-${String(Math.floor(1000 + Math.random() * 9000))}`
    : undefined;

  const booking: ExtendedBooking = {
    id: `bk-pos-${Date.now()}`,
    code,
    service: serviceNames,
    serviceSlug: primarySrv.slug,
    date,
    timeSlot: `${startTime} - ${endTime}`,
    startTime,
    endTime,
    durationMinutes: safeDuration,
    fullName: customer.fullName,
    phone: customer.phone,
    email: customer.email || "",
    petId: pet.id,
    petName: pet.name,
    petType: mapPetSpeciesToBookingPetType(pet.species),
    petBreed: pet.breed && pet.breed !== "Lai" ? pet.breed : pet.species,
    weightRange,
    declaredWeightKg: pet.weightKg,
    petWeight: `${pet.weightKg}kg`,
    petAllergies: pet.allergies,
    note: note.trim(),
    status: bookingMode === "walk_in_now" ? "Đã đến" : "Đã xác nhận",
    createdAt: nowIso,
    confirmedAt: nowIso,
    checkedInAt: bookingMode === "walk_in_now" ? nowIso : undefined,
    checkedInBy: bookingMode === "walk_in_now" ? actorName : undefined,
    doctorId: assignedStaff.id,
    doctorName: assignedStaff.name,
    staffName: assignedStaff.name,
    isPreferredStaff,
    preferredStaffSurcharge,
    items: items && items.length > 0 ? items : undefined,
    originalEstimatedPrice: basePrice ?? totalPrice,
    estimatedPrice: totalPrice,
    price: totalPrice,
    voucherCode: voucherCode || undefined,
    voucherDiscountAmount: voucherDiscountAmount > 0 ? voucherDiscountAmount : undefined,
    subtotalBeforeVoucher:
      voucherDiscountAmount > 0 ? subtotalBeforeVoucher ?? totalPrice + voucherDiscountAmount : undefined,
    bookingChannel: "counter",
    bookingMode,
    createdByRole: "receptionist",
    createdByUserId: actorId,
    createdByName: actorName,
    paymentTiming: isPrepaid ? "prepaid" : "postpaid",
    paymentState: isPrepaid ? "paid" : "unpaid",
    paymentStatus: isPrepaid ? "paid" : "unpaid",
    paymentMethod: paymentOption.endsWith("_bank") ? "online" : "counter",
    invoiceCode,
    invoiceIssuedAt: isPrepaid ? nowIso : undefined,
    collectedByName: isPrepaid ? actorName : undefined,
  };

  const invoice: ServiceInvoiceRecord | undefined =
    isPrepaid && invoiceCode
      ? {
          id: `inv-pos-${Date.now()}`,
          invoiceCode,
          bookingId: booking.id,
          bookingCode: code,
          customerName: customer.fullName,
          customerPhone: customer.phone,
          petName: pet.name,
          petSpecies: pet.species,
          serviceName: serviceNames,
          bookingChannel: "counter",
          paymentTiming: "prepaid",
          paymentMethod:
            paymentOption.endsWith("_bank") ? "bank_transfer" : "cash",
          originalPrice: totalPrice,
          declaredWeightKg: pet.weightKg,
          weightDifferenceAmount: 0,
          finalAmount: totalPrice,
          issuedBy: actorName,
          issuedAt: nowIso,
          note: note.trim() || "Thu trả trước ngay khi đặt lịch tại quầy",
        }
      : undefined;

  const allAssignedStaffNames = Array.from(
    new Set(
      (items && items.length > 0
        ? items.map((it) => it.staffName).filter(Boolean)
        : [assignedStaff.name]) as string[]
    )
  ).join(", ");

  const auditLog = createAuditLogEntry({
    action: "booking_create",
    actionLabel:
      bookingMode === "walk_in_now"
        ? "Đặt lịch tại quầy (Làm ngay)"
        : "Đặt lịch tại quầy (Hẹn giờ)",
    actorId,
    actorName,
    targetCode: code,
    customerName: customer.fullName,
    customerPhone: customer.phone,
    beforeState: "Tạo đơn mới tại quầy",
    afterState: `Đơn ${code} • ${serviceNames} (${pet.name}) • ${totalPrice.toLocaleString(
      "vi-VN"
    )}đ • Nhân sự: ${allAssignedStaffNames || assignedStaff.name} • Trạng thái: ${booking.status}${
      invoiceCode ? ` • Đã thu & xuất HĐ ${invoiceCode}` : ""
    }`,
  });

  return { booking, auditLog, invoice };
}

