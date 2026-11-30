import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import { INITIAL_CUSTOMERS } from "@/components/admin/customers/customersData";
import type { DoctorDirectoryItem } from "@/data/doctorsDirectory";
import type { ServiceEntity } from "@/data/servicesData";
import {
  calculateServiceEndTime,
  estimateServicePrice,
  generateServiceBookingCode,
  mapPetSpeciesToBookingPetType,
} from "@/data/serviceBookingData";
import {
  assignAvailableStaff,
  PREFERRED_STAFF_SURCHARGE_RATE,
} from "@/utils/bookingPolicy";
import { safeGetStorage } from "@/utils/cartLogic";
import {
  readExpertStoreByKey,
  resolveExpertStoreKey,
} from "@/utils/clinicalSync";
import { buildUnifiedCustomerDirectory } from "@/utils/customerPolicy";
import { collectScopedCustomerPetsFromStorage } from "@/utils/petDirectoryPolicy";
import type {
  BookingServiceLineItem,
  BookingWeightRangeId,
  UserAccount,
} from "@/types";
import { normalizeVietnamPhone } from "./customerPetOps";
import {
  getPetWeightBounds,
  validatePetWeightForSpecies,
} from "./petWeightConstraints";
import { loadWalkInCustomers, loadWalkInPets } from "./storage";
import {
  type AllowedV14Species,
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

function doesBookingBelongToStaff(
  booking: ExtendedBooking,
  staff: DoctorDirectoryItem
): boolean {
  if (booking.doctorId && booking.doctorId === staff.id) return true;
  const targetName = normalizeStaffName(staff.name);
  if (!targetName) return false;
  return (
    normalizeStaffName(booking.doctorName) === targetName ||
    normalizeStaffName(booking.staffName) === targetName
  );
}

/**
 * Kiểm tra BS/NVCS có đơn nghỉ phép thường hoặc nghỉ đột xuất đã được duyệt trong ngày `dateIso` không.
 * Dùng chung cho POS Đặt lịch, Dời 30 phút và Hoàn tác Không đến.
 */
export function isExpertOnApprovedLeave(
  staffId: string | undefined,
  dateIso: string
): boolean {
  if (!staffId || !dateIso || typeof window === "undefined") return false;
  try {
    const { expertId, storageKey } = resolveExpertStoreKey(staffId);
    const store = readExpertStoreByKey(expertId, storageKey);
    return store.shiftRequests.some(
      (r) =>
        r.kind === "leave" &&
        r.date === dateIso &&
        r.status === "approved"
    );
  } catch {
    return false;
  }
}

/**
 * Lọc nhân sự thực sự RẢNH tại khung giờ [startTime, startTime + durationMinutes] trong ngày,
 * đồng bộ 100% với `assignAvailableStaff()` (chặn nghỉ phép `approved`, hold `pending`, `Khóa slot tạm` & lịch hẹn trùng),
 * sắp xếp theo ít ca nhất trong ngày -> hòa theo mã nhân sự (v1.5 BR-BKG-04).
 */
export function getAvailableStaffForPosSlot(params: {
  eligibleStaff: DoctorDirectoryItem[];
  bookings: ExtendedBooking[];
  date: string;
  startTime: string;
  durationMinutes: number;
  category?: "vet" | "spa";
}): DoctorDirectoryItem[] {
  const { eligibleStaff, bookings, date, startTime, durationMinutes, category } =
    params;
  if (!startTime) {
    return eligibleStaff.filter((s) => !isExpertOnApprovedLeave(s.id, date));
  }

  const safeCategory: "vet" | "spa" =
    category ||
    (eligibleStaff[0]?.expertType === "vet" ? "vet" : "spa");
  const cleanStart = startTime.split(" - ")[0].trim().slice(0, 5);
  const endTime = calculateServiceEndTime(
    cleanStart,
    Math.max(15, durationMinutes || 45)
  );

  const alloc = assignAvailableStaff({
    category: safeCategory,
    dateIso: date,
    startTime: cleanStart,
    endTime,
    allBookings: bookings,
  });

  if (alloc.availablePool.length > 0) {
    const matched: DoctorDirectoryItem[] = [];
    for (const candidate of alloc.availablePool) {
      const found = eligibleStaff.find(
        (s) =>
          s.id === candidate.expertId ||
          s.id === candidate.staffProfileId ||
          normalizeStaffName(s.name) === normalizeStaffName(candidate.name)
      );
      if (found) matched.push(found);
    }
    if (matched.length > 0) return matched;
  }

  // Fallback nếu ngày/giờ không hợp lệ từ assignAvailableStaff (vd: tràn trưa / CN / hết người)
  if (!alloc.ok) return [];

  const slotStart = parseTimeToMinutes(startTime);
  const slotDuration = Math.max(15, durationMinutes || 45);
  const slotEnd = slotStart !== null ? slotStart + slotDuration : null;
  const activeBookingsOnDate = bookings.filter(
    (b) =>
      b.date === date &&
      b.status !== "Đã hủy" &&
      b.status !== "Không đến"
  );

  const available = eligibleStaff.filter((staff) => {
    if (isExpertOnApprovedLeave(staff.id, date)) return false;
    if (slotStart === null || slotEnd === null) return true;
    const hasOverlap = activeBookingsOnDate.some((b) => {
      if (!doesBookingBelongToStaff(b, staff)) return false;
      const bStart = parseTimeToMinutes(b.startTime || b.timeSlot);
      if (bStart === null) return false;
      const rawEnd = b.endTime || b.timeSlot?.split(" - ")[1];
      const parsedEnd = parseTimeToMinutes(rawEnd);
      const bEnd =
        parsedEnd !== null && parsedEnd > bStart
          ? parsedEnd
          : bStart + (b.durationMinutes || 60);
      return bStart < slotEnd && bEnd > slotStart;
    });
    return !hasOverlap;
  });

  const countOnDate = (staff: DoctorDirectoryItem) =>
    activeBookingsOnDate.filter((b) => doesBookingBelongToStaff(b, staff)).length;

  return [...available].sort((a, b) => {
    const diff = countOnDate(a) - countOnDate(b);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export type CounterPosPaymentOption =
  | "postpaid_cash"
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
  preferredStaffByServiceId: Record<string, string>;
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
    preferredStaffByServiceId,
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
    const basePrice = estimateServicePrice(srv, weightRange, petType);

    const eligibleForCategory = allDoctors.filter((d) =>
      d.serviceCategories.includes(category)
    );
    const preferredStaffId = (preferredStaffByServiceId[srv.id] || "").trim();
    const isPreferredStaff = Boolean(preferredStaffId);

    let lineError: string | undefined;
    let availableStaffPool: DoctorDirectoryItem[] = [];
    let autoAssignedStaff: DoctorDirectoryItem | null = null;
    let assignedStaff: DoctorDirectoryItem | null = null;

    if (parsedStart === null) {
      availableStaffPool = eligibleForCategory.filter(
        (s) => !isExpertOnApprovedLeave(s.id, dateIso)
      );
      autoAssignedStaff = availableStaffPool[0] || null;
      assignedStaff = isPreferredStaff
        ? availableStaffPool.find((s) => s.id === preferredStaffId) || null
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
      });

      const matchedPool: DoctorDirectoryItem[] = [];
      for (const candidate of alloc.availablePool) {
        const found = eligibleForCategory.find(
          (s) =>
            s.id === candidate.expertId ||
            s.id === candidate.staffProfileId ||
            normalizeStaffName(s.name) === normalizeStaffName(candidate.name)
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
          matchedPool.find(
            (s) =>
              s.id === alloc.assignedStaff?.expertId ||
              s.id === alloc.assignedStaff?.staffProfileId ||
              normalizeStaffName(s.name) ===
                normalizeStaffName(alloc.assignedStaff?.name)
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
 * Re-export SSOT từ `@/utils/clinicalSync` (không viết lại logic đồng bộ đa dịch vụ).
 */
export { syncMultiServiceBookingToAllExperts } from "@/utils/clinicalSync";

function parseWeightKgForSpecies(
  weightLabel: string | undefined,
  species: AllowedV14Species
): number {
  const bounds = getPetWeightBounds(species);
  if (!weightLabel) return bounds.defaultKg;
  const match = weightLabel.replace(",", ".").match(/(\d+(\.\d+)?)/);
  if (!match) return bounds.defaultKg;
  const kg = parseFloat(match[1]);
  const check = validatePetWeightForSpecies(species, kg);
  return check.valid ? Math.round(kg * 100) / 100 : bounds.defaultKg;
}

/**
 * Hợp nhất danh sách Khách hàng & Thú cưng hoạt động cho màn Đặt lịch tại quầy POS:
 * kết hợp live cả Khách Vãng lai tại quầy lẫn Tài khoản Web (`INITIAL_CUSTOMERS`, `animora_users_v2`,
 * các bucket thú cưng `animora_pet_profiles_u_*` & lịch hẹn), chống trùng theo SĐT 10 số.
 */
export function loadUnifiedPosDirectory(bookings: ExtendedBooking[]): {
  customers: WalkInCustomerRecord[];
  pets: WalkInPetRecord[];
} {
  const walkInCustomers = loadWalkInCustomers();
  const walkInPets = loadWalkInPets();
  const webUsers =
    typeof window !== "undefined"
      ? safeGetStorage<UserAccount[]>("animora_users_v2", [])
      : [];
  const scopedSnapshot = collectScopedCustomerPetsFromStorage();

  const unified = buildUnifiedCustomerDirectory({
    seedCustomers: INITIAL_CUSTOMERS,
    walkInCustomers,
    webUsers: Array.isArray(webUsers) ? webUsers : [],
    petProfiles: scopedSnapshot.webProfiles,
    walkInPets,
    bookings,
    shopOrders: [],
  });

  const walkInCustomerPhones = new Set(
    walkInCustomers.map((c) => normalizeVietnamPhone(c.phone))
  );
  const walkInPetById = new Map(walkInPets.map((p) => [p.id, p]));
  const walkInPetByKey = new Map(
    walkInPets.map((p) => [
      `${normalizeVietnamPhone(p.ownerPhone)}::${p.name.trim().toLowerCase()}::${p.species}`,
      p,
    ])
  );

  // Sắp xếp ưu tiên khách mới/vãng lai quầy ở đầu danh sách chọn nhanh nhưng vẫn đầy đủ toàn bộ khách Web
  const sortedUnified = [...unified].sort((a, b) => {
    const aInWalkIn = walkInCustomerPhones.has(a.phone) ? 0 : 1;
    const bInWalkIn = walkInCustomerPhones.has(b.phone) ? 0 : 1;
    if (aInWalkIn !== bInWalkIn) return aInWalkIn - bInWalkIn;
    return b.registeredDate.localeCompare(a.registeredDate);
  });

  const customers: WalkInCustomerRecord[] = [];
  const pets: WalkInPetRecord[] = [];

  for (const u of sortedUnified) {
    const existingWalkIn = walkInCustomers.find(
      (c) => normalizeVietnamPhone(c.phone) === u.phone
    );
    const customerRecord: WalkInCustomerRecord = {
      id: existingWalkIn?.id || u.id,
      fullName: u.fullName,
      phone: u.phone,
      email: u.email || existingWalkIn?.email || undefined,
      isWalkInGuest: u.accountType === "walk_in",
      hasWebAccount: u.hasWebAccount,
      webAccountMethod: u.webAccountMethod || existingWalkIn?.webAccountMethod,
      webAccountActivatedAt:
        u.webAccountActivatedAt || existingWalkIn?.webAccountActivatedAt,
      createdBy: u.createdBy || existingWalkIn?.createdBy || "Hệ thống",
      createdAt:
        existingWalkIn?.createdAt ||
        (u.registeredDate ? `${u.registeredDate}T08:00:00.000Z` : new Date().toISOString()),
    };
    customers.push(customerRecord);

    for (const p of u.activePets) {
      const matchedWalkInPet =
        walkInPetById.get(p.id) ||
        walkInPetByKey.get(`${u.phone}::${p.name.trim().toLowerCase()}::${p.species}`);
      if (matchedWalkInPet) {
        pets.push({
          ...matchedWalkInPet,
          customerId: customerRecord.id,
          ownerName: customerRecord.fullName,
          ownerPhone: customerRecord.phone,
        });
      } else {
        pets.push({
          id: p.id,
          customerId: customerRecord.id,
          ownerName: customerRecord.fullName,
          ownerPhone: customerRecord.phone,
          name: p.name,
          species: p.species,
          breed: p.breed || "Lai",
          gender: p.gender === "Cái" ? "Cái" : "Đực",
          age: p.age || "Chưa rõ",
          weightKg: parseWeightKgForSpecies(p.weightLabel, p.species),
          allergies: p.allergies || "Chưa ghi nhận",
          declarationSource:
            p.weightSource === "vet_locked" ? "vet_locked" : "customer_declared",
          lockedByVet: p.weightSource === "vet_locked",
          isHidden: false,
          createdBy: u.hasWebAccount ? "Tài khoản Web" : customerRecord.createdBy,
          createdAt: customerRecord.createdAt,
        });
      }
    }
  }

  return { customers, pets };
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
      (Boolean(petId) && Boolean(b.petId) && b.petId === petId) ||
      (Boolean(normPetName) &&
        (b.petName || "").trim().toLowerCase() === normPetName &&
        (!normPhone ||
          !b.phone ||
          normalizeVietnamPhone(b.phone) === normPhone));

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
  const isPrepaid = paymentOption !== "postpaid_cash";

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
    paymentMethod: paymentOption === "prepaid_bank" ? "online" : "counter",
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
            paymentOption === "prepaid_bank" ? "bank_transfer" : "cash",
          originalPrice: totalPrice,
          declaredWeightKg: pet.weightKg,
          weightDifferenceAmount: 0,
          finalAmount: totalPrice,
          issuedBy: actorName,
          issuedAt: nowIso,
          note: note.trim() || "Thu trả trước ngay khi đặt lịch tại quầy (POS)",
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
    beforeState: "Tạo đơn POS mới tại quầy",
    afterState: `Đơn ${code} • ${serviceNames} (${pet.name}) • ${totalPrice.toLocaleString(
      "vi-VN"
    )}đ • Nhân sự: ${allAssignedStaffNames || assignedStaff.name} • Trạng thái: ${booking.status}${
      invoiceCode ? ` • Đã thu & xuất HĐ ${invoiceCode}` : ""
    }`,
  });

  return { booking, auditLog, invoice };
}

