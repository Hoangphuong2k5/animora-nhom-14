import { formatDateDdMmYyyy } from "@/utils/dateFormat";

export type StaffScheduleRole = "vet" | "care" | "receptionist";

export type ShiftItemType =
  | "booked"
  | "supplemental"
  | "blocked"
  | "leave"
  | "emergency_leave"
  | "free";

export interface StaffScheduleProfile {
  id: string;
  linkedExpertId?: string;
  receptionistStaffId?: string;
  role: StaffScheduleRole;
  roleLabel: string;
  name: string;
  color: string;
  bgLight: string;
}

export interface ShiftSlot {
  id: string;
  date: string; // YYYY-MM-DD (ngày thực)
  dayIndex: number; // 0 = T2, 1 = T3, ..., 6 = CN
  timeSlot: string; // Block 2h trên ma trận (08:00 - 10:00, ...)
  startTime: string; // HH:mm thực tế
  endTime: string; // HH:mm thực tế
  staffId: string;
  staffName: string;
  staffRole: StaffScheduleRole;
  staffColor: string;
  type: ShiftItemType;
  source: "booking" | "leave" | "manager_custom";
  bookingId?: string;
  bookingCode?: string;
  bookingStatus?: string;
  customerName?: string;
  petName?: string;
  service?: string;
  needsEmergencyReassign?: boolean;
  leaveType?: "rotational" | "sick" | "unpaid" | "emergency";
  impactedBookingCount?: number;
  disabledByLeave?: boolean;
  reason?: string;
  createdBy?: string;
  updatedAt?: string;
}

export interface ManagerCustomShift {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  staffId: string;
  kind: "supplemental" | "blocked";
  reason: string;
  createdBy: string;
  updatedAt: string;
}

export interface DailyCoverageAlert {
  date: string;
  missingVet: boolean;
  emptyReception: boolean;
  absentVets: string[];
  absentReceptionists: string[];
  impactedBookingsCount: number;
}

export const STAFF_COLOR_PALETTE: Array<{ color: string; bgLight: string }> = [
  {
    color: "#6B1F2E",
    bgLight:
      "bg-[#6B1F2E]/10 border-[#6B1F2E]/30 text-[#6B1F2E] dark:text-[#FF7F6B]",
  },
  {
    color: "#2563EB",
    bgLight:
      "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-400",
  },
  {
    color: "#10B981",
    bgLight:
      "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400",
  },
  {
    color: "#EC4899",
    bgLight:
      "bg-pink-500/10 border-pink-500/30 text-pink-600 dark:text-pink-400",
  },
  {
    color: "#0D9488",
    bgLight:
      "bg-teal-500/10 border-teal-500/30 text-teal-700 dark:text-teal-400",
  },
  {
    color: "#D97706",
    bgLight:
      "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400",
  },
  {
    color: "#7C3AED",
    bgLight:
      "bg-violet-500/10 border-violet-500/30 text-violet-700 dark:text-violet-400",
  },
  {
    color: "#0284C7",
    bgLight:
      "bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-400",
  },
];

export function mapDbStaffRoleToScheduleRole(
  rawRole?: string | null
): { role: StaffScheduleRole; roleLabel: string } {
  const upper = String(rawRole || "").trim().toUpperCase();
  if (upper === "BS" || upper === "VET" || upper === "DOCTOR") {
    return { role: "vet", roleLabel: "Bác sĩ thú y" };
  }
  if (upper === "LT" || upper === "RECEPTIONIST") {
    return { role: "receptionist", roleLabel: "Lễ tân" };
  }
  return { role: "care", roleLabel: "NV Chăm sóc" };
}

export function buildStaffScheduleProfilesFromRows(
  rows: Array<{
    user_id: number;
    full_name: string;
    staff_role?: string | null;
    is_active?: boolean | number;
  }>
): StaffScheduleProfile[] {
  const seen = new Set<string>();
  const profiles: StaffScheduleProfile[] = [];
  for (const row of rows) {
    if (row.is_active === false || row.is_active === 0) continue;
    const id = String(row.user_id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const { role, roleLabel } = mapDbStaffRoleToScheduleRole(row.staff_role);
    const palette = STAFF_COLOR_PALETTE[profiles.length % STAFF_COLOR_PALETTE.length];
    profiles.push({
      id,
      linkedExpertId: role !== "receptionist" ? id : undefined,
      receptionistStaffId: role === "receptionist" ? id : undefined,
      role,
      roleLabel,
      name: row.full_name || `Nhân sự #${id}`,
      color: palette.color,
      bgLight: palette.bgLight,
    });
  }
  return profiles;
}

export const STAFF_PROFILES: StaffScheduleProfile[] = [
  {
    id: "st-1",
    linkedExpertId: "exp-vet-01",
    role: "vet",
    roleLabel: "Bác sĩ thú y",
    name: "BS. Nguyễn Văn Tuấn Anh",
    color: "#6B1F2E",
    bgLight:
      "bg-[#6B1F2E]/10 border-[#6B1F2E]/30 text-[#6B1F2E] dark:text-[#FF7F6B]",
  },
  {
    id: "st-5",
    linkedExpertId: "exp-vet-03",
    role: "vet",
    roleLabel: "Bác sĩ thú y",
    name: "BS. Ngô Phước Toàn",
    color: "#2563EB",
    bgLight:
      "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-400",
  },
  {
    id: "st-4",
    linkedExpertId: "exp-vet-02",
    role: "vet",
    roleLabel: "Bác sĩ thú y",
    name: "BS. Phan Thị Đình Thùy",
    color: "#10B981",
    bgLight:
      "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400",
  },
  {
    id: "st-2",
    linkedExpertId: "exp-spa-01",
    role: "care",
    roleLabel: "NV Chăm sóc",
    name: "Phan Thị Đình Thùy (NV Chăm sóc)",
    color: "#EC4899",
    bgLight:
      "bg-pink-500/10 border-pink-500/30 text-pink-600 dark:text-pink-400",
  },
  {
    id: "st-3",
    linkedExpertId: "exp-spa-02",
    role: "care",
    roleLabel: "NV Chăm sóc",
    name: "Nguyễn Văn Tuấn Anh (NV Chăm sóc)",
    color: "#0D9488",
    bgLight:
      "bg-teal-500/10 border-teal-500/30 text-teal-700 dark:text-teal-400",
  },
  {
    id: "st-6",
    receptionistStaffId: "rec-01",
    role: "receptionist",
    roleLabel: "Lễ tân",
    name: "LT. Phan Thị Đình Thùy",
    color: "#D97706",
    bgLight:
      "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400",
  },
];

export const DAYS_OF_WEEK = [
  { label: "Thứ 2", date: "03/11" },
  { label: "Thứ 3", date: "04/11" },
  { label: "Thứ 4", date: "05/11" },
  { label: "Thứ 5", date: "06/11" },
  { label: "Thứ 6", date: "07/11" },
  { label: "Thứ 7", date: "08/11" },
  { label: "Chủ Nhật", date: "09/11" },
];

/** 4 block 2 tiếng phủ kín khung vận hành chuẩn 08:00–17:00 (trừ nghỉ trưa cố định 12:00–13:00). */
export const TIME_SLOTS = [
  "08:00 - 10:00",
  "10:00 - 12:00",
  "13:00 - 15:00",
  "15:00 - 17:00",
] as const;

export const LUNCH_SLOT = "12:00 - 13:00";

export const TIME_POINT_OPTIONS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "12:00",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
] as const;

export const WORK_START_MIN = 8 * 60; // 08:00
export const LUNCH_START_MIN = 12 * 60; // 12:00
export const LUNCH_END_MIN = 13 * 60; // 13:00
export const WORK_END_MIN = 17 * 60; // 17:00

export function getIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getDayIndexFromIso(dateIso: string): number {
  const d = new Date(`${dateIso}T00:00:00`);
  return (d.getDay() + 6) % 7; // 0 = T2 ... 6 = CN
}

export function isPastDateIso(dateIso: string, refDate?: Date | null): boolean {
  const todayIso = getIsoDateLocal(refDate ?? new Date());
  return dateIso < todayIso;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => Number(n));
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function formatMinutesToTime(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMin));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function resolveMatrixBlockForTime(startTime: string): string {
  const mins = parseTimeToMinutes(startTime);
  if (mins < 10 * 60) return TIME_SLOTS[0];
  if (mins < 12 * 60) return TIME_SLOTS[1];
  if (mins < 15 * 60) return TIME_SLOTS[2];
  return TIME_SLOTS[3];
}

export function matchStaffProfile(input: {
  staffId?: string;
  doctorId?: string;
  staffName?: string;
  receptionistStaffId?: string;
}): StaffScheduleProfile | undefined {
  if (input.staffId) {
    const byId = STAFF_PROFILES.find((s) => s.id === input.staffId);
    if (byId) return byId;
  }
  if (input.doctorId) {
    const byExp = STAFF_PROFILES.find(
      (s) => s.linkedExpertId === input.doctorId || s.id === input.doctorId
    );
    if (byExp) return byExp;
  }
  if (input.receptionistStaffId) {
    const byRec = STAFF_PROFILES.find(
      (s) => s.receptionistStaffId === input.receptionistStaffId
    );
    if (byRec) return byRec;
  }
  if (input.staffName) {
    const norm = input.staffName.toLowerCase().trim();
    const exact = STAFF_PROFILES.find((s) => s.name.toLowerCase() === norm);
    if (exact) return exact;
    const isCareHint = norm.includes("groomer") || norm.includes("chăm sóc") || norm.includes("spa");
    const isVetHint = norm.includes("bs.") || norm.includes("bác sĩ");
    const stripped = norm
      .replace(/^bs\.\s*/i, "")
      .replace(/^lt\.\s*/i, "")
      .replace(/\s*\([^)]*\)\s*/g, "")
      .trim();
    const candidates = STAFF_PROFILES.filter((s) => {
      const sStripped = s.name
        .toLowerCase()
        .replace(/^bs\.\s*/i, "")
        .replace(/^lt\.\s*/i, "")
        .replace(/\s*\([^)]*\)\s*/g, "")
        .trim();
      return sStripped === stripped || s.name.toLowerCase().includes(stripped);
    });
    if (candidates.length === 1) return candidates[0];
    if (candidates.length > 1) {
      if (isCareHint) return candidates.find((c) => c.role === "care") ?? candidates[0];
      if (isVetHint) return candidates.find((c) => c.role === "vet") ?? candidates[0];
      return candidates[0];
    }
  }
  return undefined;
}

/** Kiểm tra hai khoảng [s1, e1) và [s2, e2) có giao nhau hay không. */
export function hasTimeOverlap(
  s1: number,
  e1: number,
  s2: number,
  e2: number
): boolean {
  return s1 < e2 && s2 < e1;
}

/**
 * Validator chuẩn v1.5 cho Ca bổ sung & Khóa slot tạm (BR-SCH-01, BR-SCH-03, BR-SCH-04, BR-SCH-06):
 * - Chặn Chủ Nhật, ngày quá khứ
 * - Chặn khung ngoài 08:00–17:00, thời lượng < 30 phút, tràn nghỉ trưa 12:00–13:00
 * - Chặn Lễ tân tạo Ca bổ sung chuyên môn
 * - Chặn xung đột 2 chiều với Nghỉ phép/Đột xuất, Booking đang hiệu lực, hoặc ca tùy chỉnh khác
 */
export function validateCustomShiftRange(params: {
  date: string;
  startTime: string;
  endTime: string;
  staffId: string;
  kind: "supplemental" | "blocked";
  existingItems: ShiftSlot[];
  ignoreId?: string;
  refDate?: Date | null;
  staffProfiles?: StaffScheduleProfile[];
}): string | null {
  const {
    date,
    startTime,
    endTime,
    staffId,
    kind,
    existingItems,
    ignoreId,
    refDate,
    staffProfiles,
  } = params;

  if (!date) return "Vui lòng chọn ngày làm việc.";

  const pool =
    staffProfiles && staffProfiles.length > 0 ? staffProfiles : STAFF_PROFILES;
  const staff = pool.find((s) => s.id === staffId);
  if (!staff) return "Không tìm thấy thông tin nhân sự.";

  if (isPastDateIso(date, refDate)) {
    return `Không thể xếp hoặc chỉnh sửa ca cho ngày đã qua (${formatDateDdMmYyyy(date)}).`;
  }

  if (getDayIndexFromIso(date) === 6) {
    return "Chủ Nhật là ngày nghỉ cố định toàn trung tâm (chỉ làm việc T2–T7).";
  }

  if (staff.role === "receptionist" && kind === "supplemental") {
    return "Lễ tân không thuộc nhóm chuyên môn khám/spa — chỉ hỗ trợ 'Khóa slot tạm' hoặc theo dõi nghỉ phép.";
  }

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (startMin < 0 || endMin < 0) {
    return "Khung giờ bắt đầu / kết thúc không hợp lệ.";
  }
  if (endMin <= startMin) {
    return "Giờ kết thúc phải lớn hơn giờ bắt đầu.";
  }
  if (endMin - startMin < 30) {
    return "Thời lượng ca tối thiểu là 30 phút.";
  }
  if (startMin < WORK_START_MIN || endMin > WORK_END_MIN) {
    return "Khung giờ phải nằm trong giờ chuẩn 08:00–17:00 (không hỗ trợ tăng ca).";
  }
  if (hasTimeOverlap(startMin, endMin, LUNCH_START_MIN, LUNCH_END_MIN)) {
    return "Không được tràn qua khung Nghỉ trưa cố định (12:00–13:00).";
  }

  const sameDayStaffItems = existingItems.filter(
    (item) =>
      item.date === date &&
      item.staffId === staffId &&
      item.id !== ignoreId &&
      !item.disabledByLeave
  );

  // Chặn nếu nhân sự đang nghỉ phép / nghỉ đột xuất trong ngày
  const leaveItem = sameDayStaffItems.find(
    (item) => item.type === "leave" || item.type === "emergency_leave"
  );
  if (leaveItem) {
    return `${staff.name} đã có lịch ${
      leaveItem.type === "emergency_leave" ? "Nghỉ đột xuất" : "Nghỉ phép đã duyệt"
    } ngày ${formatDateDdMmYyyy(date)}, không thể xếp ca.`;
  }

  // Chặn trùng khung giờ với Booking đang hiệu lực (EC-03 / BR-SCH-06)
  const conflictingBooking = sameDayStaffItems.find((item) => {
    if (item.type !== "booked") return false;
    const bStart = parseTimeToMinutes(item.startTime);
    const bEnd = parseTimeToMinutes(item.endTime);
    return hasTimeOverlap(startMin, endMin, bStart, bEnd);
  });
  if (conflictingBooking) {
    const code = conflictingBooking.bookingCode || conflictingBooking.id;
    return `Trùng lịch hẹn ${code} (${conflictingBooking.startTime}–${conflictingBooking.endTime}) của ${staff.name}. Vui lòng chọn khung giờ khác hoặc điều phối lịch hẹn trước.`;
  }

  // Chặn trùng với Ca bổ sung / Khóa slot tạm đã tồn tại
  const conflictingCustom = sameDayStaffItems.find((item) => {
    if (item.type !== "supplemental" && item.type !== "blocked") return false;
    const cStart = parseTimeToMinutes(item.startTime);
    const cEnd = parseTimeToMinutes(item.endTime);
    return hasTimeOverlap(startMin, endMin, cStart, cEnd);
  });
  if (conflictingCustom) {
    const label =
      conflictingCustom.type === "supplemental"
        ? "Ca bổ sung"
        : "Khóa slot tạm";
    return `${staff.name} đã có "${label}" (${conflictingCustom.startTime}–${conflictingCustom.endTime}) trùng khung giờ này.`;
  }

  return null;
}

/** Seed mẫu gọn cho tuần hiện tại (chỉ gồm Ca bổ sung / Khóa slot, còn Booking & Nghỉ phép tự đồng bộ từ store thật). */
export function buildDefaultCustomShifts(refDate?: Date): ManagerCustomShift[] {
  const base = refDate ?? new Date();
  const dow = base.getDay();
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + mondayOffset
  );

  const dayIso = (offset: number) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + offset);
    return getIsoDateLocal(d);
  };

  const nowIso = base.toISOString();
  return [
    {
      id: "cshift-seed-1",
      date: dayIso(2), // Thứ 4 tuần hiện tại
      startTime: "13:00",
      endTime: "15:00",
      staffId: "st-3",
      kind: "supplemental",
      reason: "Tăng cường ca chiều cao điểm Spa giữa tuần",
      createdBy: "Manager",
      updatedAt: nowIso,
    },
    {
      id: "cshift-seed-2",
      date: dayIso(4), // Thứ 6 tuần hiện tại
      startTime: "15:00",
      endTime: "16:30",
      staffId: "st-5",
      kind: "supplemental",
      reason: "Ca khám bổ sung tiêm phòng cuối tuần",
      createdBy: "Manager",
      updatedAt: nowIso,
    },
  ];
}

/** Legacy seed giữ tương thích cho unit test `scheduleData.test.ts`. */
export const INITIAL_SHIFTS: ShiftSlot[] = [
  {
    id: "s1",
    date: "2026-11-23",
    dayIndex: 0,
    timeSlot: "08:00 - 10:00",
    startTime: "08:30",
    endTime: "10:00",
    staffId: "st-1",
    staffName: "BS. Nguyễn Văn Tuấn Anh",
    staffRole: "vet",
    staffColor: "#6B1F2E",
    type: "booked",
    source: "booking",
    bookingCode: "BK-9821",
    petName: "Bơ (Corgi)",
    service: "Khám Tổng Quát",
  },
];

/** Legacy wrapper giữ tương thích unit test cũ + kiểm tra theo khoảng [start, end). */
export function checkShiftConflict(
  shifts: ShiftSlot[],
  day: number,
  slot: string,
  staffId: string
): string | null {
  const [rawStart, rawEnd] = slot.split("-").map((s) => s.trim());
  const sMin = parseTimeToMinutes(rawStart || "");
  const eMin = parseTimeToMinutes(rawEnd || "");
  const existing = shifts.find((s) => {
    if (s.dayIndex !== day || s.staffId !== staffId) return false;
    if (sMin >= 0 && eMin > sMin && s.startTime && s.endTime) {
      return hasTimeOverlap(
        sMin,
        eMin,
        parseTimeToMinutes(s.startTime),
        parseTimeToMinutes(s.endTime)
      );
    }
    return s.timeSlot === slot;
  });
  if (existing) {
    return `Chuyên viên này đã được xếp ca "${
      existing.type === "booked" ? "Có khách" : "Ca trực"
    }" vào khung giờ này!`;
  }
  return null;
}
