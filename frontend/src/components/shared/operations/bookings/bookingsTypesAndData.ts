import { Booking, type BookingStatus } from "@/types";
import { parseBookingStart } from "@/data/managerOpsData";
import { getIsoDateLocal } from "@/components/admin/schedule/scheduleData";

export interface BookingServiceChangeEntry {
  action: "changed" | "cancelled";
  fromService: string;
  toService?: string;
  priceDiff?: number;
  updatedBy: string;
  updatedAt: string;
  note?: string;
}

export interface BookingWeightAdjustmentEntry {
  oldWeight: string;
  actualWeight: string;
  oldPrice: number;
  newPrice: number;
  surchargeOrRefund: number;
  settlementMethod:
    | "surcharge"
    | "wallet_refund"
    | "cash_refund"
    | "postpaid_updated";
  updatedBy: string;
  updatedAt: string;
  note?: string;
}

export interface ExtendedBooking extends Booking {
  staffName?: string;
  price?: number;
  surcharge?: number;
  paymentMethod?: "online" | "counter";
  paymentStatus?: "paid" | "unpaid" | "partial_fee" | "refunded";
  cancellationFee?: number;
  prescription?: string;
  progressStep?: number;
  progressNotes?: { step: string; timestamp: string; note?: string }[];
  serviceChanges?: BookingServiceChangeEntry[];
  weightPriceAdjustments?: BookingWeightAdjustmentEntry[];
  needsEmergencyReassign?: boolean;
  reassignmentId?: string;
  staffRole?: string;
  medicalWeightKg?: number;
  emergencyNote?: string;
  emergencyResolution?: "pa1_reassigned" | "pa2_rescheduled" | "cancelled_refund";
  checkedInAt?: string;
  startedAt?: string;
  counterWeighedAt?: string;
  weightAdjustmentDelta?: number;
  delayed30mCount?: number;
  delayed30mAt?: string;
  noShowRevertedAt?: string;
  noShowRevertReason?: string;
  cancelSource?: string;
  careStepStage?: number;
  updatedAt?: string;
}

export type DisplayBookingStatus =
  | "Giữ chỗ"
  | "Hết hạn giữ chỗ"
  | "Đã xác nhận"
  | "Đã đến"
  | "Đang làm"
  | "Hoàn thành"
  | "Đã hủy"
  | "Không đến"
  | "Cần điều phối";

export type CanonicalPaymentStatus = "unpaid" | "paid" | "partial_fee" | "refunded";

/** Khung giờ chuẩn T2–T7 08:00–17:00, khóa nghỉ trưa 12:00–13:00 (v1.5). */
export const RESCHEDULE_SLOTS = [
  "08:00 - 10:00",
  "10:00 - 12:00",
  "13:00 - 15:00",
  "15:00 - 17:00",
] as const;

export const CANCEL_REASON_OPTIONS = [
  "Khách yêu cầu hủy / bận đột xuất",
  "Không liên lạc được với khách hàng",
  "Khách đổi sang ngày / khung giờ khác",
  "Chuyên viên nghỉ đột xuất / không có người thay",
  "Khách từ chối giá mới sau khi cân thực tế tại quầy",
  "Khác",
] as const;

export const ASSIGNABLE_STAFF_OPTIONS = [
  { id: "exp-vet-01", name: "BS. Nguyễn Văn Tuấn Anh", role: "vet" as const },
  { id: "exp-vet-02", name: "BS. Phan Thị Đình Thùy", role: "vet" as const },
  { id: "exp-vet-03", name: "BS. Ngô Phước Toàn", role: "vet" as const },
  { id: "exp-spa-01", name: "Phan Thị Đình Thùy (NV Chăm sóc)", role: "care" as const },
  { id: "exp-spa-02", name: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)", role: "care" as const },
] as const;

export const BOOKING_WEEK_FILTER_LABELS = {
  all: "Tất cả ngày",
  today: "Hôm nay",
  tomorrow: "Ngày mai",
  this_week: "Tuần này (T2 – T7)",
  next_week: "Tuần sau (T2 – T7)",
  this_month: "Tháng này",
  last_7_days: "7 ngày qua",
} as const;

export type BookingWeekFilter = keyof typeof BOOKING_WEEK_FILTER_LABELS;

/** Checks whether a booking date falls within the selected date/week/month range. */
export function matchesBookingWeekFilter(
  dateStr: string | undefined,
  filter: string,
  now: Date = new Date()
): boolean {
  if (!filter || filter === "all") return true;
  const parsed = parseBookingStart(dateStr || "");
  if (!parsed) return false;

  const MS_PER_DAY = 86_400_000;
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const targetDay = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  ).getTime();

  const mondayOffset = (now.getDay() + 6) % 7;
  const thisWeekStart = todayStart - mondayOffset * MS_PER_DAY;
  const thisWeekEnd = thisWeekStart + 6 * MS_PER_DAY;
  const nextWeekStart = thisWeekStart + 7 * MS_PER_DAY;
  const nextWeekEnd = nextWeekStart + 6 * MS_PER_DAY;

  switch (filter) {
    case "today":
      return targetDay === todayStart;
    case "tomorrow":
      return targetDay === todayStart + MS_PER_DAY;
    case "this_week":
      return targetDay >= thisWeekStart && targetDay < thisWeekEnd;
    case "next_week":
      return targetDay >= nextWeekStart && targetDay < nextWeekEnd;
    case "this_month":
      return (
        parsed.getFullYear() === now.getFullYear() &&
        parsed.getMonth() === now.getMonth()
      );
    case "last_7_days":
      return targetDay >= todayStart - 7 * MS_PER_DAY && targetDay < todayStart;
    default:
      return true;
  }
}

/** Chỉ hỗ trợ 4 loài chuẩn v1.5: Chó, Mèo, Thỏ, Chuột (đã bỏ Chim & Khác). */
const SPECIES_FALLBACK_PHOTOS: Record<string, string> = {
  Chó: "/assets/images/hero_golden_retriever_1793177482877.jpg",
  Mèo: "/assets/images/about_fluffy_cat_1793177483392.jpg",
  Thỏ: "/assets/adoption/tuyet-nhung-1.jpg",
  Chuột: "/assets/adoption/banh-quy-1.jpg",
};

export function resolveBookingPetPhoto(b: Booking): string {
  const typeStr = (b.petType || "").toLowerCase();
  if (typeStr.includes("chó")) return SPECIES_FALLBACK_PHOTOS.Chó;
  if (typeStr.includes("thỏ")) return SPECIES_FALLBACK_PHOTOS.Thỏ;
  if (typeStr.includes("chuột") || typeStr.includes("hamster")) {
    return SPECIES_FALLBACK_PHOTOS.Chuột;
  }
  return SPECIES_FALLBACK_PHOTOS.Mèo;
}

/** Chuyển ngày lệch offset tránh Chủ Nhật (T2–T7). */
function shiftToWorkingDayIso(base: Date, dayOffset: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset);
  if (d.getDay() === 0) {
    d.setDate(d.getDate() + (dayOffset >= 0 ? 1 : -1));
  }
  return getIsoDateLocal(d);
}

export const BOOKINGS_SEED_VERSION = "2026-11-26-v8";

export function sortBookingsByNearestTime(
  list: ExtendedBooking[]
): ExtendedBooking[] {
  return [...list].sort((a, b) => {
    const aEmerg = getDisplayBookingStatus(a) === "Cần điều phối" ? 0 : 1;
    const bEmerg = getDisplayBookingStatus(b) === "Cần điều phối" ? 0 : 1;
    if (aEmerg !== bEmerg) return aEmerg - bEmerg;
    const timeA =
      parseBookingStart(a.date, a.timeSlot)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const timeB =
      parseBookingStart(b.date, b.timeSlot)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return timeB - timeA;
  });
}

/**
 * Seed dữ liệu chuẩn v1.5:
 * - Chỉ 4 loài (Chó, Mèo, Thỏ, Chuột) & 2 nhóm dịch vụ (Thú y, Chăm sóc & Spa).
 * - Giờ hẹn Strictly trong 08:00–12:00 & 13:00–17:00, T2–T7 (không CN, không Lưu trú/Huấn luyện).
 * - Phủ đủ toàn bộ trạng thái vận hành (Giữ chỗ 10p, Cần điều phối 24h, Đã xác nhận, Đã đến, Đang làm, Hoàn thành, Đã hủy partial_fee/refunded, Không đến, Multi-service line items).
 */
export function buildDefaultBookings(now: Date = new Date()): ExtendedBooking[] {
  const todayIso = shiftToWorkingDayIso(now, 0);
  const tomorrowIso = shiftToWorkingDayIso(now, 1);
  const plus2Iso = shiftToWorkingDayIso(now, 2);
  const minus1Iso = shiftToWorkingDayIso(now, -1);
  const minus2Iso = shiftToWorkingDayIso(now, -2);
  const minus4Iso = shiftToWorkingDayIso(now, -4);
  const minus6Iso = shiftToWorkingDayIso(now, -6);
  const nowIso = now.toISOString();

  // Tạo mốc hẹn trễ 6 phút so với hiện tại (nằm trong cửa sổ ân hạn 0–15p -> tự chuyển Không đến sau khi hết 15p)
  const graceDt = new Date(now.getTime() - 6 * 60_000);
  const graceHh = Math.min(16, Math.max(8, graceDt.getHours()));
  const graceMm = String(graceDt.getMinutes()).padStart(2, "0");
  const graceTimeStr =
    graceHh === 12
      ? "11:50"
      : `${String(graceHh).padStart(2, "0")}:${graceMm}`;

  const holdExpiresIso = new Date(now.getTime() + 8 * 60_000 + 30_000).toISOString();
  const emergDeadlineIso = new Date(now.getTime() + 18 * 3_600_000).toISOString();
  const emergOverdueDeadlineIso = new Date(now.getTime() - 2 * 3_600_000).toISOString();

  const records: ExtendedBooking[] = [
    // 1. Cần điều phối — Chọn đích danh (+10%), còn hạn 24h
    {
      id: "bkg-v15-01",
      code: "DL-2026-1001",
      serviceSlug: "kham-tong-quat",
      service: "Khám tổng quát lâm sàng",
      doctorId: "exp-vet-01",
      doctorName: "BS. Nguyễn Văn Tuấn Anh",
      staffName: "BS. Nguyễn Văn Tuấn Anh",
      petType: "Chó",
      petName: "Bơ",
      petBreed: "Golden Retriever",
      petAge: "2 tuổi",
      petWeight: "14.5 kg",
      weightRange: "10_to_20",
      date: tomorrowIso,
      timeSlot: "09:00 - 10:00",
      startTime: "09:00",
      endTime: "10:00",
      durationMinutes: 60,
      fullName: "Nguyễn Minh Khôi",
      phone: "0909 203 332",
      email: "minhkhoi@gmail.com",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      isPreferredStaff: true,
      preferredStaffSurcharge: 35000,
      price: 385000,
      estimatedPrice: 385000,
      status: "Cần điều phối",
      needsEmergencyReassign: true,
      emergencyDeadlineAt: emergDeadlineIso,
      emergencyNote:
        "BS. Nguyễn Văn Tuấn Anh báo nghỉ đột xuất (đã xác minh video call). Đơn chọn đích danh (+10%) — liên hệ khách chọn PA1 (đổi BS, hủy +10% & giảm 15%) hoặc PA2 (dời ngày quay lại + Voucher 15%).",
      items: [
        {
          id: "li-1001-1",
          serviceSlug: "kham-tong-quat",
          serviceName: "Khám tổng quát lâm sàng",
          category: "vet",
          durationMinutes: 60,
          startTime: "09:00",
          endTime: "10:00",
          doctorId: "exp-vet-01",
          staffName: "BS. Nguyễn Văn Tuấn Anh",
          isPreferredStaff: true,
          basePrice: 350000,
          preferredStaffSurcharge: 35000,
          finalPrice: 385000,
          status: "pending",
          weightBased: false,
        },
      ],
      createdAt: new Date(now.getTime() - 6 * 3_600_000).toISOString(),
    },

    // 2. Cần điều phối — Quá 24h phản hồi (sẵn sàng áp mặc định)
    {
      id: "bkg-v15-02",
      code: "DL-2026-1002",
      serviceSlug: "spa-tam",
      service: "Spa & Tắm thảo mộc",
      doctorId: "exp-spa-01",
      doctorName: "Phan Thị Đình Thùy (NV Chăm sóc)",
      staffName: "Phan Thị Đình Thùy (NV Chăm sóc)",
      petType: "Mèo",
      petName: "Miu",
      petBreed: "Mèo Anh lông ngắn",
      petAge: "1.5 tuổi",
      petWeight: "4.2 kg",
      weightRange: "under_5",
      date: tomorrowIso,
      timeSlot: "14:00 - 15:30",
      startTime: "14:00",
      endTime: "15:30",
      durationMinutes: 90,
      fullName: "Trần Thảo Vy",
      phone: "0938 411 229",
      email: "thaovy.tran@gmail.com",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      isPreferredStaff: true,
      preferredStaffSurcharge: 30000,
      price: 330000,
      estimatedPrice: 330000,
      status: "Cần điều phối",
      needsEmergencyReassign: true,
      emergencyDeadlineAt: emergOverdueDeadlineIso,
      emergencyNote:
        "NVCS Phan Thị Đình Thùy nghỉ đột xuất — Đã quá 24h chưa liên hệ được khách, có thể áp phương án mặc định.",
      items: [
        {
          id: "li-1002-1",
          serviceSlug: "spa-tam",
          serviceName: "Spa & Tắm thảo mộc",
          category: "spa",
          durationMinutes: 90,
          startTime: "14:00",
          endTime: "15:30",
          doctorId: "exp-spa-01",
          staffName: "Phan Thị Đình Thùy (NV Chăm sóc)",
          isPreferredStaff: true,
          basePrice: 300000,
          preferredStaffSurcharge: 30000,
          finalPrice: 330000,
          status: "pending",
          weightBased: true,
        },
      ],
      createdAt: new Date(now.getTime() - 28 * 3_600_000).toISOString(),
    },

    // 3. Giữ chỗ 10 phút (Online trả trước đang đếm ngược live)
    {
      id: "bkg-v15-03",
      code: "DL-2026-1003",
      serviceSlug: "tiem-vaccine",
      service: "Tiêm phòng Vaccine 7 bệnh",
      doctorId: "exp-vet-02",
      doctorName: "BS. Phan Thị Đình Thùy",
      staffName: "BS. Phan Thị Đình Thùy",
      petType: "Chó",
      petName: "Kuro",
      petBreed: "Shiba Inu",
      petAge: "10 tháng",
      petWeight: "8.2 kg",
      weightRange: "5_to_10",
      date: plus2Iso,
      timeSlot: "10:00 - 11:00",
      startTime: "10:00",
      endTime: "11:00",
      durationMinutes: 60,
      fullName: "Lê Hoàng Gia",
      phone: "0912 888 456",
      email: "hoanggia.le@gmail.com",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      isPreferredStaff: false,
      preferredStaffSurcharge: 0,
      price: 280000,
      estimatedPrice: 280000,
      status: "Giữ chỗ",
      holdExpiresAt: holdExpiresIso,
      createdAt: nowIso,
    },

    // 4. Đã xác nhận — Multi-Service 2 dòng nối tiếp (Khám + Tắm) có biến động cân tại quầy & chọn đích danh
    {
      id: "bkg-v15-04",
      code: "DL-2026-1004",
      serviceSlug: "kham-tong-quat",
      service: "Khám tổng quát + Spa & Tắm thảo mộc",
      doctorId: "exp-vet-03",
      doctorName: "BS. Ngô Phước Toàn",
      staffName: "BS. Ngô Phước Toàn",
      petType: "Chó",
      petName: "Max",
      petBreed: "Poodle",
      petAge: "3 tuổi",
      petWeight: "7.8 kg",
      weightRange: "5_to_10",
      date: tomorrowIso,
      timeSlot: "13:30 - 15:45",
      startTime: "13:30",
      endTime: "15:45",
      durationMinutes: 135,
      fullName: "Phạm Hữu Đạt",
      phone: "0977 223 891",
      email: "huudat.pham@gmail.com",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      isPreferredStaff: true,
      preferredStaffSurcharge: 35000,
      price: 735000,
      estimatedPrice: 735000,
      status: "Đã xác nhận",
      confirmedAt: new Date(now.getTime() - 18 * 3_600_000).toISOString(),
      items: [
        {
          id: "li-1004-1",
          serviceSlug: "kham-tong-quat",
          serviceName: "Khám tổng quát lâm sàng",
          category: "vet",
          durationMinutes: 45,
          startTime: "13:30",
          endTime: "14:15",
          doctorId: "exp-vet-03",
          staffName: "BS. Ngô Phước Toàn",
          isPreferredStaff: true,
          basePrice: 350000,
          preferredStaffSurcharge: 35000,
          finalPrice: 385000,
          status: "pending",
          weightBased: false,
        },
        {
          id: "li-1004-2",
          serviceSlug: "spa-tam",
          serviceName: "Spa & Tắm thảo mộc",
          category: "spa",
          durationMinutes: 90,
          startTime: "14:15",
          endTime: "15:45",
          doctorId: "exp-spa-02",
          staffName: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
          isPreferredStaff: false,
          basePrice: 350000,
          preferredStaffSurcharge: 0,
          finalPrice: 350000,
          status: "pending",
          weightBased: true,
        },
      ],
      createdAt: new Date(now.getTime() - 20 * 3_600_000).toISOString(),
    },

    // 5. Đã xác nhận — Đang trong ân hạn 0–15 phút chưa Check-in (sẽ tự chuyển Không đến khi quá 15p)
    {
      id: "bkg-v15-05",
      code: "DL-2026-1005",
      serviceSlug: "nha-khoa",
      service: "Nha khoa & Cạo vôi răng",
      doctorId: "exp-vet-03",
      doctorName: "BS. Ngô Phước Toàn",
      staffName: "BS. Ngô Phước Toàn",
      petType: "Chó",
      petName: "Kuro",
      petBreed: "Shiba Inu",
      petAge: "2 tuổi",
      petWeight: "10.5 kg",
      weightRange: "10_to_20",
      date: todayIso,
      timeSlot: graceTimeStr,
      startTime: graceTimeStr,
      durationMinutes: 45,
      fullName: "Đỗ Quốc Bảo",
      phone: "0933 445 566",
      email: "quocbao.do@outlook.com",
      bookingChannel: "counter",
      bookingMode: "scheduled",
      createdByRole: "receptionist",
      createdByName: "LT. Phan Thị Đình Thùy",
      paymentTiming: "postpaid",
      paymentMethod: "counter",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      price: 240000,
      estimatedPrice: 240000,
      status: "Đã xác nhận",
      confirmedAt: new Date(now.getTime() - 5 * 3_600_000).toISOString(),
      createdAt: new Date(now.getTime() - 5 * 3_600_000).toISOString(),
    },

    // 6. Đang làm — Check-in quầy + Cân thực tế tăng hạng cân + tiến độ 4 bước
    {
      id: "bkg-v15-06",
      code: "DL-2026-1006",
      serviceSlug: "spa-tam",
      service: "Cắt tỉa lông & Spa thảo mộc",
      doctorId: "exp-spa-02",
      doctorName: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
      staffName: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
      petType: "Chó",
      petName: "Bông Gòn",
      petBreed: "Samoyed",
      petAge: "2.5 tuổi",
      petWeight: "12.4 kg",
      declaredWeightKg: 9.0,
      actualWeightKg: 12.4,
      weightSource: "counter_measured",
      weightUpdatedBy: "LT. Phan Thị Đình Thùy",
      weightRange: "10_to_20",
      date: todayIso,
      timeSlot: "09:30 - 11:00",
      startTime: "09:30",
      endTime: "11:00",
      durationMinutes: 90,
      fullName: "Võ Thanh Trúc",
      phone: "0982 667 889",
      bookingChannel: "counter",
      bookingMode: "walk_in_now",
      createdByRole: "receptionist",
      createdByName: "LT. Phan Thị Đình Thùy",
      checkedInAt: `${todayIso}T09:28:00.000Z`,
      checkedInBy: "LT. Phan Thị Đình Thùy",
      paymentTiming: "postpaid",
      paymentMethod: "counter",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      originalEstimatedPrice: 350000,
      adjustedPrice: 450000,
      price: 450000,
      estimatedPrice: 450000,
      surcharge: 100000,
      weightAdjustmentStatus: "accepted",
      weightPriceAdjustments: [
        {
          oldWeight: "9.0 kg (5 – 10kg)",
          actualWeight: "12.4 kg (10 – 20kg)",
          oldPrice: 350000,
          newPrice: 450000,
          surchargeOrRefund: 100000,
          settlementMethod: "postpaid_updated",
          updatedBy: "LT. Phan Thị Đình Thùy",
          updatedAt: `${todayIso}T09:30:00.000Z`,
          note: "Cân thực tế tại quầy cao hơn khai báo — khách đồng ý giá mới trên hóa đơn trả sau",
        },
      ],
      status: "Đang làm",
      careStage: "performing",
      careProgressLog: [
        {
          stage: "checked_in",
          updatedAt: `${todayIso}T09:28:00.000Z`,
          updatedBy: "LT. Phan Thị Đình Thùy",
          note: "Đã tiếp nhận bé & xác nhận cân thực tế 12.4 kg",
        },
        {
          stage: "performing",
          updatedAt: `${todayIso}T09:42:00.000Z`,
          updatedBy: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
          note: "Đang tắm thảo mộc & gỡ rối lông",
        },
      ],
      items: [
        {
          id: "li-1006-1",
          serviceSlug: "spa-tam",
          serviceName: "Cắt tỉa lông & Spa thảo mộc",
          category: "spa",
          durationMinutes: 90,
          startTime: "09:30",
          endTime: "11:00",
          doctorId: "exp-spa-02",
          staffName: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
          isPreferredStaff: false,
          basePrice: 350000,
          preferredStaffSurcharge: 0,
          weightDelta: 100000,
          finalPrice: 450000,
          status: "in_progress",
          weightBased: true,
        },
      ],
      createdAt: `${todayIso}T09:25:00.000Z`,
    },

    // 7. Đã đến — Khách đặt Online, đã check-in tại quầy LT
    {
      id: "bkg-v15-07",
      code: "DL-2026-1007",
      serviceSlug: "kham-tong-quat",
      service: "Khám da liễu & Tai mũi họng",
      doctorId: "exp-vet-01",
      doctorName: "BS. Nguyễn Văn Tuấn Anh",
      staffName: "BS. Nguyễn Văn Tuấn Anh",
      petType: "Chuột",
      petName: "Bánh Quy",
      petBreed: "Hamster Bear",
      petAge: "6 tháng",
      petWeight: "0.15 kg",
      weightRange: "under_5",
      date: todayIso,
      timeSlot: "10:00 - 10:45",
      startTime: "10:00",
      endTime: "10:45",
      durationMinutes: 45,
      fullName: "Dương Thảo Nhi",
      phone: "0988 990 112",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      checkedInAt: `${todayIso}T09:55:00.000Z`,
      checkedInBy: "LT. Phan Thị Đình Thùy",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      price: 210000,
      estimatedPrice: 210000,
      status: "Đã đến",
      careStage: "checked_in",
      careProgressLog: [
        {
          stage: "checked_in",
          updatedAt: `${todayIso}T09:55:00.000Z`,
          updatedBy: "LT. Phan Thị Đình Thùy",
          note: "Khách đã check-in tại quầy, chờ BS tiếp nhận",
        },
      ],
      createdAt: `${minus1Iso}T14:00:00.000Z`,
    },

    // 8. Hoàn thành — Có đơn thuốc điện tử đã thu tiền tại quầy
    {
      id: "bkg-v15-08",
      code: "DL-2026-1008",
      serviceSlug: "kham-tong-quat",
      service: "Khám tổng quát lâm sàng",
      doctorId: "exp-vet-01",
      doctorName: "BS. Nguyễn Văn Tuấn Anh",
      staffName: "BS. Nguyễn Văn Tuấn Anh",
      petType: "Chó",
      petName: "Mực",
      petBreed: "Corgi",
      petAge: "3 tuổi",
      petWeight: "11.5 kg",
      weightRange: "10_to_20",
      date: minus1Iso,
      timeSlot: "10:00 - 10:45",
      startTime: "10:00",
      endTime: "10:45",
      durationMinutes: 45,
      fullName: "Trần Quốc Bảo",
      phone: "0918 234 562",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      price: 350000,
      estimatedPrice: 350000,
      status: "Hoàn thành",
      confirmedAt: `${minus2Iso}T09:00:00.000Z`,
      completedAt: `${minus1Iso}T10:45:00.000Z`,
      prescription: "Vitamin B-Complex 1 viên/ngày × 7 ngày; Dung dịch vệ sinh tai Oticlean 2 lần/ngày.",
      prescriptionPaidAtCounter: true,
      invoiceCode: "INV-2026-8812",
      collectedByName: "LT. Phan Thị Đình Thùy",
      createdAt: `${minus2Iso}T08:40:00.000Z`,
    },

    // 9. Đã hủy (< 3 giờ, Trả trước → partial_fee: giữ 30%, hoàn 70%)
    {
      id: "bkg-v15-09",
      code: "DL-2026-1009",
      serviceSlug: "spa-tam",
      service: "Spa & Tắm thảo mộc",
      doctorId: "exp-spa-01",
      doctorName: "Phan Thị Đình Thùy (NV Chăm sóc)",
      staffName: "Phan Thị Đình Thùy (NV Chăm sóc)",
      petType: "Mèo",
      petName: "Sữa",
      petBreed: "Mèo Ba Tư",
      petAge: "2 tuổi",
      petWeight: "4.5 kg",
      weightRange: "under_5",
      date: minus2Iso,
      timeSlot: "15:00 - 16:30",
      startTime: "15:00",
      endTime: "16:30",
      durationMinutes: 90,
      fullName: "Lê Ngọc Hân",
      phone: "0937 890 123",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "partial_fee",
      paymentState: "partial_fee",
      price: 300000,
      estimatedPrice: 300000,
      cancellationFee: 90000,
      refundAmount: 210000,
      status: "Đã hủy",
      cancelledAt: `${minus2Iso}T13:30:00.000Z`,
      cancelReason: "Khách hủy trong vòng < 3 giờ — Giữ 30% (90.000₫), hoàn 70% (210.000₫)",
      createdAt: `${minus4Iso}T10:00:00.000Z`,
    },

    // 10. Không đến (Trả sau, +1 violation — kèm 1 hủy muộn nữa cùng SĐT để minh họa Khóa trả sau 2/2!)
    {
      id: "bkg-v15-10",
      code: "DL-2026-1010",
      serviceSlug: "kham-tong-quat",
      service: "Khám tổng quát lâm sàng",
      doctorId: "exp-vet-02",
      doctorName: "BS. Phan Thị Đình Thùy",
      staffName: "BS. Phan Thị Đình Thùy",
      petType: "Chó",
      petName: "Rocky",
      petBreed: "Bull Pháp",
      petAge: "2 tuổi",
      petWeight: "12 kg",
      weightRange: "10_to_20",
      date: minus2Iso,
      timeSlot: "08:30 - 09:30",
      startTime: "08:30",
      endTime: "09:30",
      durationMinutes: 60,
      fullName: "Đặng Quốc Minh",
      phone: "0988 123 990",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "postpaid",
      paymentMethod: "counter",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      price: 350000,
      estimatedPrice: 350000,
      status: "Không đến",
      noShowMarkedAt: `${minus2Iso}T08:50:00.000Z`,
      cancelReason: "Quá 15 phút ân hạn chưa Check-in (+1 Violation)",
      createdAt: `${minus4Iso}T09:00:00.000Z`,
    },
    {
      id: "bkg-v15-11",
      code: "DL-2026-1011",
      serviceSlug: "spa-tam",
      service: "Spa & Tắm thảo mộc",
      doctorId: "exp-spa-02",
      doctorName: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
      staffName: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
      petType: "Chó",
      petName: "Rocky",
      petBreed: "Bull Pháp",
      petAge: "2 tuổi",
      petWeight: "12 kg",
      weightRange: "10_to_20",
      date: minus6Iso,
      timeSlot: "14:00 - 15:30",
      startTime: "14:00",
      endTime: "15:30",
      durationMinutes: 90,
      fullName: "Đặng Quốc Minh",
      phone: "0988 123 990",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "postpaid",
      paymentMethod: "counter",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      price: 420000,
      estimatedPrice: 420000,
      status: "Đã hủy",
      cancelledAt: `${minus6Iso}T12:45:00.000Z`,
      cancelReason: "Khách hủy đơn trả sau trong vòng < 3 giờ (+1 Violation)",
      createdAt: `${minus6Iso}T08:15:00.000Z`,
    },

    // 12. Đã hủy (Miễn phí ≥ 3 giờ → refunded 100%)
    {
      id: "bkg-v15-12",
      code: "DL-2026-1012",
      serviceSlug: "tiem-vaccine",
      service: "Tiêm phòng Vaccine 4 bệnh mèo",
      doctorId: "exp-vet-02",
      doctorName: "BS. Phan Thị Đình Thùy",
      staffName: "BS. Phan Thị Đình Thùy",
      petType: "Mèo",
      petName: "Momo",
      petBreed: "Mèo Munchkin",
      petAge: "8 tháng",
      petWeight: "3.1 kg",
      weightRange: "under_5",
      date: minus4Iso,
      timeSlot: "15:00 - 15:45",
      startTime: "15:00",
      endTime: "15:45",
      durationMinutes: 45,
      fullName: "Huỳnh Bảo Ngọc",
      phone: "0908 554 332",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "refunded",
      paymentState: "refunded",
      price: 250000,
      estimatedPrice: 250000,
      cancellationFee: 0,
      refundAmount: 250000,
      status: "Đã hủy",
      cancelledAt: `${minus6Iso}T10:00:00.000Z`,
      cancelReason: "Khách hủy trước ≥ 3 giờ — Hoàn 100% tiền đã trả",
      createdAt: `${minus6Iso}T08:00:00.000Z`,
    },

    // 13. Hôm nay — Đơn 2 dịch vụ nối tiếp (Khám tổng quát + Spa & Tắm thảo mộc), đã đến quầy, trả sau
    {
      id: "bkg-v15-13",
      code: "DL-2026-1013",
      serviceSlug: "kham-tong-quat",
      service: "Khám tổng quát lâm sàng + Spa & Tắm thảo mộc",
      doctorId: "exp-vet-01",
      doctorName: "BS. Nguyễn Văn Tuấn Anh",
      staffName: "BS. Nguyễn Văn Tuấn Anh",
      petType: "Chó",
      petName: "Milo",
      petBreed: "Poodle",
      petAge: "2 tuổi",
      petWeight: "6.2 kg",
      declaredWeightKg: 6.2,
      weightRange: "5_to_10",
      date: todayIso,
      timeSlot: "14:00 - 15:45",
      startTime: "14:00",
      endTime: "15:45",
      durationMinutes: 105,
      fullName: "Nguyễn Phương Linh",
      phone: "0904 331 882",
      email: "phuonglinh.nguyen@gmail.com",
      bookingChannel: "counter",
      bookingMode: "walk_in_now",
      createdByRole: "receptionist",
      createdByName: "LT. Phan Thị Đình Thùy",
      checkedInAt: `${todayIso}T13:55:00.000Z`,
      checkedInBy: "LT. Phan Thị Đình Thùy",
      paymentTiming: "postpaid",
      paymentMethod: "counter",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      price: 700000,
      estimatedPrice: 700000,
      status: "Đã đến",
      careStage: "checked_in",
      careProgressLog: [
        {
          stage: "checked_in",
          updatedAt: `${todayIso}T13:55:00.000Z`,
          updatedBy: "LT. Phan Thị Đình Thùy",
          note: "Khách đã đến quầy, tiếp nhận combo Khám + Spa trong ngày",
        },
      ],
      items: [
        {
          id: "li-1013-1",
          serviceSlug: "kham-tong-quat",
          serviceName: "Khám tổng quát lâm sàng",
          category: "vet",
          durationMinutes: 45,
          startTime: "14:00",
          endTime: "14:45",
          doctorId: "exp-vet-01",
          staffName: "BS. Nguyễn Văn Tuấn Anh",
          isPreferredStaff: false,
          basePrice: 350000,
          preferredStaffSurcharge: 0,
          finalPrice: 350000,
          status: "pending",
          weightBased: false,
        },
        {
          id: "li-1013-2",
          serviceSlug: "spa-tam",
          serviceName: "Spa & Tắm thảo mộc",
          category: "spa",
          durationMinutes: 60,
          startTime: "14:45",
          endTime: "15:45",
          doctorId: "exp-spa-01",
          staffName: "Phan Thị Đình Thùy (NV Chăm sóc)",
          isPreferredStaff: false,
          basePrice: 350000,
          preferredStaffSurcharge: 0,
          finalPrice: 350000,
          status: "pending",
          weightBased: true,
        },
      ],
      createdAt: `${todayIso}T13:50:00.000Z`,
    },

    // 14. Hôm nay — Đang làm (Spa Mèo, trả sau chưa thu tiền, sẵn sàng cân đo kiểm tra)
    {
      id: "bkg-v15-14",
      code: "DL-2026-1014",
      serviceSlug: "spa-tam",
      service: "Spa & Tắm thảo mộc",
      doctorId: "exp-spa-01",
      doctorName: "Phan Thị Đình Thùy (NV Chăm sóc)",
      staffName: "Phan Thị Đình Thùy (NV Chăm sóc)",
      petType: "Mèo",
      petName: "Bơ Sữa",
      petBreed: "Mèo Anh lông ngắn",
      petAge: "1.5 tuổi",
      petWeight: "4.6 kg",
      declaredWeightKg: 4.6,
      weightRange: "under_5",
      date: todayIso,
      timeSlot: "13:30 - 14:30",
      startTime: "13:30",
      endTime: "14:30",
      durationMinutes: 60,
      fullName: "Lê Minh Tú",
      phone: "0916 774 520",
      bookingChannel: "counter",
      bookingMode: "walk_in_now",
      createdByRole: "receptionist",
      createdByName: "LT. Phan Thị Đình Thùy",
      checkedInAt: `${todayIso}T13:25:00.000Z`,
      checkedInBy: "LT. Phan Thị Đình Thùy",
      paymentTiming: "postpaid",
      paymentMethod: "counter",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      price: 300000,
      estimatedPrice: 300000,
      status: "Đang làm",
      careStage: "performing",
      careProgressLog: [
        {
          stage: "checked_in",
          updatedAt: `${todayIso}T13:25:00.000Z`,
          updatedBy: "LT. Phan Thị Đình Thùy",
          note: "Tiếp nhận bé Bơ Sữa tại quầy",
        },
        {
          stage: "performing",
          updatedAt: `${todayIso}T13:35:00.000Z`,
          updatedBy: "Phan Thị Đình Thùy (NV Chăm sóc)",
          note: "Đang chải gỡ rối & tắm thảo mộc",
        },
      ],
      items: [
        {
          id: "li-1014-1",
          serviceSlug: "spa-tam",
          serviceName: "Spa & Tắm thảo mộc",
          category: "spa",
          durationMinutes: 60,
          startTime: "13:30",
          endTime: "14:30",
          doctorId: "exp-spa-01",
          staffName: "Phan Thị Đình Thùy (NV Chăm sóc)",
          isPreferredStaff: false,
          basePrice: 300000,
          preferredStaffSurcharge: 0,
          finalPrice: 300000,
          status: "in_progress",
          weightBased: true,
        },
      ],
      createdAt: `${todayIso}T13:20:00.000Z`,
    },

    // 15. Hôm nay — Hoàn thành nhưng Chờ thu tiền trả sau (Thỏ Tuyết Nhung)
    {
      id: "bkg-v15-15",
      code: "DL-2026-1015",
      serviceSlug: "tiem-vaccine",
      service: "Tiêm phòng Vaccine 7 bệnh",
      doctorId: "exp-vet-02",
      doctorName: "BS. Phan Thị Đình Thùy",
      staffName: "BS. Phan Thị Đình Thùy",
      petType: "Thỏ & chuột",
      petName: "Tuyết Nhung",
      petBreed: "Thỏ Hà Lan",
      petAge: "1 tuổi",
      petWeight: "2.1 kg",
      declaredWeightKg: 2.1,
      weightRange: "under_5",
      date: todayIso,
      timeSlot: "11:00 - 11:45",
      startTime: "11:00",
      endTime: "11:45",
      durationMinutes: 45,
      fullName: "Trần Gia Huy",
      phone: "0939 612 408",
      bookingChannel: "counter",
      bookingMode: "walk_in_now",
      createdByRole: "receptionist",
      createdByName: "LT. Phan Thị Đình Thùy",
      checkedInAt: `${todayIso}T10:55:00.000Z`,
      checkedInBy: "LT. Phan Thị Đình Thùy",
      completedAt: `${todayIso}T11:45:00.000Z`,
      paymentTiming: "postpaid",
      paymentMethod: "counter",
      paymentStatus: "unpaid",
      paymentState: "unpaid",
      price: 280000,
      estimatedPrice: 280000,
      status: "Hoàn thành",
      createdAt: `${todayIso}T10:50:00.000Z`,
    },

    // 16. Hôm nay — Hoàn thành & Đã thanh toán (Chó Bắp)
    {
      id: "bkg-v15-16",
      code: "DL-2026-1016",
      serviceSlug: "kham-tong-quat",
      service: "Khám tổng quát lâm sàng",
      doctorId: "exp-vet-01",
      doctorName: "BS. Nguyễn Văn Tuấn Anh",
      staffName: "BS. Nguyễn Văn Tuấn Anh",
      petType: "Chó",
      petName: "Bắp",
      petBreed: "Corgi",
      petAge: "3 tuổi",
      petWeight: "11.2 kg",
      declaredWeightKg: 11.2,
      weightRange: "10_to_20",
      date: todayIso,
      timeSlot: "08:30 - 09:15",
      startTime: "08:30",
      endTime: "09:15",
      durationMinutes: 45,
      fullName: "Phạm Bảo Châu",
      phone: "0975 440 219",
      email: "baochau.pham@gmail.com",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      checkedInAt: `${todayIso}T08:25:00.000Z`,
      checkedInBy: "LT. Phan Thị Đình Thùy",
      completedAt: `${todayIso}T09:15:00.000Z`,
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      price: 350000,
      estimatedPrice: 350000,
      invoiceCode: "INV-2026-8901",
      collectedByName: "LT. Phan Thị Đình Thùy",
      status: "Hoàn thành",
      createdAt: `${minus1Iso}T16:10:00.000Z`,
    },

    // 17. Hôm nay — Lịch chiều (Chờ Check-in trong giờ làm, hoặc Đã đến sau 16:00 để không bị tự đánh Không đến)
    {
      id: "bkg-v15-17",
      code: "DL-2026-1017",
      serviceSlug: "tiem-vaccine",
      service: "Tiêm phòng Vaccine 4 bệnh mèo",
      doctorId: "exp-vet-02",
      doctorName: "BS. Phan Thị Đình Thùy",
      staffName: "BS. Phan Thị Đình Thùy",
      petType: "Mèo",
      petName: "Na",
      petBreed: "Mèo Mỹ lông ngắn",
      petAge: "1 tuổi",
      petWeight: "3.8 kg",
      declaredWeightKg: 3.8,
      weightRange: "under_5",
      date: todayIso,
      timeSlot: "15:30 - 16:15",
      startTime: "15:30",
      endTime: "16:15",
      durationMinutes: 45,
      fullName: "Hoàng Minh Quân",
      phone: "0907 518 264",
      email: "minhquan.hoang@gmail.com",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      price: 250000,
      estimatedPrice: 250000,
      status: now.getHours() < 16 ? "Đã xác nhận" : "Đã đến",
      ...(now.getHours() >= 16
        ? {
            checkedInAt: `${todayIso}T15:25:00.000Z`,
            checkedInBy: "LT. Phan Thị Đình Thùy",
            careStage: "checked_in" as const,
          }
        : {}),
      confirmedAt: `${minus1Iso}T18:00:00.000Z`,
      createdAt: `${minus1Iso}T17:30:00.000Z`,
    },
  ];

  return sortBookingsByNearestTime(records);
}

export function getCanonicalPaymentStatus(b: ExtendedBooking): CanonicalPaymentStatus {
  const raw = b.paymentState || b.paymentStatus;
  if (raw === "refunded") return "refunded";
  if (raw === "partial_fee") return "partial_fee";
  if ((b.serviceBalanceDue ?? 0) > 0) return "unpaid";
  if (raw === "paid") return "paid";
  return "unpaid";
}

export const isBookingPaid = (b: ExtendedBooking) =>
  getCanonicalPaymentStatus(b) === "paid";

export const isBookingFinalized = (b: ExtendedBooking) =>
  b.status === "Hoàn thành" ||
  b.status === "Đã hủy" ||
  b.status === "Không đến" ||
  b.status === "Hết hạn giữ chỗ";

export const isBookingChanged = (b: ExtendedBooking) =>
  (Array.isArray(b.serviceChanges) && b.serviceChanges.length > 0) ||
  (Array.isArray(b.weightPriceAdjustments) && b.weightPriceAdjustments.length > 0) ||
  (Array.isArray(b.rescheduledFrom) && b.rescheduledFrom.length > 0);

/** Ánh xạ chính xác về 9 trạng thái `appointment_status` chuẩn v1.5 (Module 2.1). */
export function getDisplayBookingStatus(b: ExtendedBooking): DisplayBookingStatus {
  if (
    (b.status === "Cần điều phối" || b.needsEmergencyReassign) &&
    !b.emergencyResolution &&
    !isBookingFinalized(b)
  ) {
    return "Cần điều phối";
  }
  if (b.status === "Giữ chỗ") return "Giữ chỗ";
  if (b.status === "Hết hạn giữ chỗ") return "Hết hạn giữ chỗ";
  if (b.status === "Đã đến") return "Đã đến";
  if (b.status === "Đang làm") return "Đang làm";
  if (b.status === "Hoàn thành") return "Hoàn thành";
  if (b.status === "Đã hủy") return "Đã hủy";
  if (b.status === "Không đến") return "Không đến";
  return "Đã xác nhận";
}

/** 4 trạng thái `payment_status` độc lập chuẩn v1.5: unpaid / paid / partial_fee / refunded. */
export function getBookingPaymentMeta(b: ExtendedBooking) {
  const status = getCanonicalPaymentStatus(b);
  const balanceDue = Math.max(0, Number(b.serviceBalanceDue ?? 0));
  const paidAmount = Math.max(0, Number(b.paidAmount ?? 0));
  const refundedAmount = Math.max(0, Number(b.refundAmount ?? 0));
  const refundDue = Math.max(0, Number(b.serviceRefundDue ?? 0));
  const hasWeightTopupDue = balanceDue > 0 && paidAmount > 0;
  const hasWeightRefundDue = refundDue > 0;
  const isOnline =
    b.bookingChannel === "online" ||
    b.paymentMethod === "online" ||
    b.paymentTiming === "prepaid";
  const isCounter = !isOnline;
  const channelText = isOnline ? "Online" : "Tại quầy";

  let badgeLabel = "";
  let badgeClass = "";
  switch (status) {
    case "paid":
      if (hasWeightRefundDue) {
        badgeLabel = `${channelText} • Cần hoàn (-${refundDue.toLocaleString("vi-VN")}đ)`;
        badgeClass = "bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30";
      } else if (refundedAmount > 0) {
        badgeLabel = `${channelText} • Đã trả (Đã hoàn ${refundedAmount.toLocaleString("vi-VN")}đ)`;
        badgeClass = "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400";
      } else {
        badgeLabel = `${channelText} • Đã trả`;
        badgeClass = "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400";
      }
      break;
    case "partial_fee":
      badgeLabel = "Thu phí hủy / Hoàn 1 phần";
      badgeClass = "bg-amber-500/15 text-amber-700 dark:text-amber-300";
      break;
    case "refunded":
      badgeLabel = "Đã hoàn đủ 100%";
      badgeClass = "bg-sky-500/15 text-sky-700 dark:text-sky-300";
      break;
    default:
      if (hasWeightTopupDue) {
        badgeLabel = `${channelText} • Thiếu phụ thu (+${balanceDue.toLocaleString("vi-VN")}đ)`;
        badgeClass = "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30";
      } else {
        badgeLabel = isOnline ? "Online • Chờ trả" : "Tại quầy • Chưa trả";
        badgeClass = isOnline
          ? "bg-amber-500/12 text-amber-700 dark:text-amber-400"
          : "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300";
      }
      break;
  }

  return {
    paymentStatus: status,
    isPaid: status === "paid",
    hasWeightTopupDue,
    hasWeightRefundDue,
    balanceDue,
    refundDue,
    refundedAmount,
    isOnline,
    isCounter,
    badgeLabel,
    badgeClass,
  };
}

export function getBookingStatusBadgeClass(status: DisplayBookingStatus): string {
  switch (status) {
    case "Cần điều phối":
      return "bg-rose-600 text-white border-rose-600 shadow-xs";
    case "Giữ chỗ":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "Đã xác nhận":
      return "bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/25";
    case "Đã đến":
      return "bg-indigo-500/12 text-indigo-700 dark:text-indigo-400 border-indigo-500/25";
    case "Đang làm":
      return "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30";
    case "Hoàn thành":
      return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25";
    case "Hết hạn giữ chỗ":
      return "bg-zinc-200/80 dark:bg-muted text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-border";
    case "Đã hủy":
    case "Không đến":
    default:
      return "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25";
  }
}

export function isStatusInGroupTab(
  status: DisplayBookingStatus,
  tabId: string
): boolean {
  if (tabId === "all") return true;
  if (tabId === "emergency") return status === "Cần điều phối";
  if (tabId === "upcoming") return status === "Giữ chỗ" || status === "Đã xác nhận";
  if (tabId === "in_service") return status === "Đã đến" || status === "Đang làm";
  if (tabId === "Hoàn thành") return status === "Hoàn thành";
  if (tabId === "cancelled_or_noshow") {
    return (
      status === "Đã hủy" ||
      status === "Không đến" ||
      status === "Hết hạn giữ chỗ"
    );
  }
  return status === tabId;
}

export const BOOKING_STATUS_ENUM_REFERENCE: readonly BookingStatus[] = [
  "Giữ chỗ",
  "Hết hạn giữ chỗ",
  "Mới",
  "Đã xác nhận",
  "Đã đến",
  "Đang làm",
  "Hoàn thành",
  "Đã hủy",
  "Không đến",
  "Cần điều phối",
];
