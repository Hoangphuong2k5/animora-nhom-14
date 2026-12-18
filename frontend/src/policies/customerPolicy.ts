import type { Booking, UserAccount } from "@/types";
import type { CustomerOrder } from "@/types/order.type";
import type { PetProfileEntity } from "@/data/petProfilesData";
import { formatBookingPhoneOnBlur } from "@/data/serviceBookingData";
import {
  type AllowedV14Species,
  type CustomerViolationAssessment,
  type WalkInCustomerRecord,
  type WalkInPetRecord,
} from "@/data/receptionist/types";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import { evaluateCustomerViolationStatus } from "@/data/receptionist/violationOps";
import { getOrderStatusLabel } from "@/sync/orderSync";
import type {
  CustomerProfile,
  CustomerReview,
} from "@/components/admin/customers/customersData";
import {
  getCanonicalPaymentStatus,
  getDisplayBookingStatus,
  type ExtendedBooking,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";

export type CustomerWorkspaceMode = "manager" | "admin";
export type CustomerAccountType = "web" | "walk_in";
export type CustomerViolationRiskLevel =
  | "normal"
  | "warning"
  | "locked_postpaid";

export type CustomerAuditCategory =
  | "account_lock"
  | "pet_restore"
  | "walk_in_ops"
  | "internal_note"
  | "postpaid_policy";

export interface CustomerLockMetadata {
  status: "active" | "locked";
  reason?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CustomerInternalNote {
  id: string;
  customerPhone: string;
  customerName: string;
  content: string;
  createdBy: string;
  createdByRole: "manager" | "admin" | "receptionist";
  createdAt: string;
}

export interface CustomerAuditLogEntry {
  id: string;
  category: CustomerAuditCategory;
  actionLabel: string;
  actorId: string;
  actorName: string;
  actorRole: "manager" | "admin" | "receptionist" | "system";
  customerPhone: string;
  customerName: string;
  targetRef?: string;
  beforeState: string;
  afterState: string;
  reason?: string;
  createdAt: string;
}

/** Hồ sơ thú cưng chuẩn hóa v1.5 — chỉ 4 loài (Chó, Mèo, Chuột, Thỏ), tuyệt đối KHÔNG có microchip. */
export interface UnifiedCustomerPet {
  id: string;
  name: string;
  species: AllowedV14Species;
  breed: string;
  age: string;
  gender?: "Đực" | "Cái";
  weightLabel?: string;
  weightSource: "vet_locked" | "customer_declared";
  allergies?: string;
  isHidden: boolean;
  hiddenAt?: string;
  hiddenReason?: string;
  restoredAt?: string;
  restoredBy?: string;
  restoredReason?: string;
  sourceStore:
    | "customer_seed"
    | "pet_profiles"
    | "receptionist_pets"
    | "booking_inferred";
}

export interface UnifiedCustomerBookingItem {
  id: string;
  code: string;
  service: string;
  petName?: string;
  date: string;
  timeSlot?: string;
  total: number;
  status: string;
  paymentStatus: "paid" | "unpaid" | "partial_fee" | "refunded";
  paymentTiming: "prepaid" | "postpaid";
  channel: "online" | "counter";
  staffName?: string;
  isLiveBooking: boolean;
}

export interface UnifiedCustomerOrderItem {
  id: string;
  code: string;
  items: string;
  date: string;
  total: number;
  status: string;
  rawStatus?: string;
}

export interface UnifiedCustomerProfile {
  id: string;
  fullName: string;
  avatar: string;
  email: string;
  /** SĐT chuẩn hóa 10 số Việt Nam (khóa chống trùng duy nhất) */
  phone: string;
  displayPhone: string;
  accountType: CustomerAccountType;
  hasWebAccount: boolean;
  webAccountMethod?: "otp" | "password";
  webAccountActivatedAt?: string;
  isWalkInUpgraded: boolean;
  registeredDate: string;
  createdBy: string;
  status: "active" | "locked";
  lockedReason?: string;
  lockedBy?: string;
  lockedAt?: string;
  activePets: UnifiedCustomerPet[];
  hiddenPets: UnifiedCustomerPet[];
  allPets: UnifiedCustomerPet[];
  petCount: number;
  hiddenPetCount: number;
  bookingsCount: number;
  serviceSpent: number;
  shopSpent: number;
  totalSpent: number;
  bookingHistory: UnifiedCustomerBookingItem[];
  orderHistory: UnifiedCustomerOrderItem[];
  reviews: CustomerReview[];
  violation: CustomerViolationAssessment;
  violationLevel: CustomerViolationRiskLevel;
  internalNotes: CustomerInternalNote[];
}

export interface UnifiedCustomerFilterState {
  searchQuery: string;
  accountType: "all" | "web" | "walk_in";
  violationFilter: "all" | "normal" | "warning" | "locked_postpaid";
  statusFilter: "all" | "active" | "locked" | "has_hidden_pets";
}

export interface CustomerDirectoryKpis {
  totalCustomers: number;
  webAccountCount: number;
  walkInCount: number;
  postpaidLockedCount: number;
  warningViolationCount: number;
  totalActivePets: number;
  totalHiddenPets: number;
  customersWithHiddenPetsCount: number;
  lockedAccountCount: number;
  totalSystemSpend: number;
  totalServiceSpend: number;
  totalShopSpend: number;
}

const DEFAULT_AVATARS = [
  "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=150&auto=format&fit=crop&q=80",
];

function pickDeterministicAvatar(phoneOrName: string): string {
  let hash = 0;
  for (let i = 0; i < phoneOrName.length; i += 1) {
    hash = (hash * 31 + phoneOrName.charCodeAt(i)) >>> 0;
  }
  return DEFAULT_AVATARS[hash % DEFAULT_AVATARS.length];
}

/**
 * BR-CUS-05 / EC-CUS-06:
 * Chuẩn hóa loài thú cưng về đúng 4 loài chuẩn v1.5 (Chó, Mèo, Chuột, Thỏ).
 * Loại bỏ các loài nằm ngoài phạm vi (Chim, Bò sát, Khác).
 */
export function normalizeCustomerSpecies(
  rawSpecies?: string | null
): AllowedV14Species | null {
  const s = (rawSpecies || "").trim().toLowerCase();
  if (!s) return null;
  if (s === "chó" || s === "dog" || s.includes("chó")) return "Chó";
  if (s === "mèo" || s === "cat" || s.includes("mèo")) return "Mèo";
  if (s === "thỏ" || s === "rabbit" || s.includes("thỏ")) return "Thỏ";
  if (
    s === "chuột" ||
    s === "hamster" ||
    s.includes("chuột") ||
    s.includes("hamster")
  ) {
    return "Chuột";
  }
  return null;
}

/**
 * BR-CUS-01 / EC-CUS-02:
 * Guard phân quyền Khóa / Mở khóa tài khoản Web:
 * - Quản lý (/manager/customers) KHÔNG có quyền khóa/mở tài khoản.
 * - Khách vãng lai (chưa có tài khoản Web) KHÔNG áp dụng khóa đăng nhập.
 * - Chỉ Admin (/admin/customers) được khóa/mở tài khoản Web (có lý do + Audit Log).
 */
export function canToggleCustomerAccountLock(
  mode: CustomerWorkspaceMode,
  customer: Pick<UnifiedCustomerProfile, "accountType" | "hasWebAccount">
): { allowed: boolean; reason?: string } {
  if (mode !== "admin") {
    return {
      allowed: false,
      reason:
        "Phân quyền hệ thống: Thao tác Khóa / Mở khóa tài khoản Web thuộc thẩm quyền độc quyền của Admin (/admin/customers).",
    };
  }
  if (customer.accountType !== "web" || !customer.hasWebAccount) {
    return {
      allowed: false,
      reason:
        "Khách vãng lai chưa kích hoạt tài khoản Web nên không áp dụng khóa/mở đăng nhập.",
    };
  }
  return { allowed: true };
}

/**
 * BR-CUS-01 / BR-CUS-06:
 * Guard phân quyền Khôi phục thú cưng đã ẩn:
 * - Chỉ Quản lý (/manager/customers) mới có quyền khôi phục thú cưng đã ẩn (bắt buộc nhập lý do + Audit Log).
 * - Admin chỉ xem (read-only).
 */
export function canRestoreHiddenPet(
  mode: CustomerWorkspaceMode,
  pet: Pick<UnifiedCustomerPet, "isHidden">
): { allowed: boolean; reason?: string } {
  if (mode !== "manager") {
    return {
      allowed: false,
      reason:
        "Phân quyền hệ thống: Thao tác khôi phục thú cưng đã ẩn thuộc nghiệp vụ vận hành của Quản lý phòng khám (/manager/customers).",
    };
  }
  if (!pet.isHidden) {
    return {
      allowed: false,
      reason: "Thú cưng này đang ở trạng thái hoạt động, không cần khôi phục.",
    };
  }
  return { allowed: true };
}

/**
 * BR-CUS-01 / BR-CUS-07:
 * Chỉ Quản lý được thêm ghi chú chăm sóc nội bộ tại màn Quản Lý Khách Hàng (AD xem read-only).
 */
export function canAddCustomerInternalNote(mode: CustomerWorkspaceMode): {
  allowed: boolean;
  reason?: string;
} {
  if (mode !== "manager") {
    return {
      allowed: false,
      reason: "Tài khoản Admin ở chế độ chỉ xem ghi chú chăm sóc nội bộ.",
    };
  }
  return { allowed: true };
}

export function resolveViolationRiskLevel(
  assessment: CustomerViolationAssessment
): CustomerViolationRiskLevel {
  if (assessment.isPostpaidLocked) return "locked_postpaid";
  if (assessment.violationCount > 0 || assessment.hasWarning) return "warning";
  return "normal";
}

function getBookingRevenueValue(b: ExtendedBooking): number {
  const status = getDisplayBookingStatus(b);
  const payStatus = getCanonicalPaymentStatus(b);
  if (
    status === "Đã hủy" ||
    status === "Không đến" ||
    status === "Hết hạn giữ chỗ"
  ) {
    if (payStatus === "partial_fee" && b.cancellationFee && b.cancellationFee > 0) {
      return Number(b.cancellationFee);
    }
    return 0;
  }
  if (status === "Hoàn thành" || payStatus === "paid") {
    return Number(b.adjustedPrice ?? b.price ?? b.estimatedPrice ?? 0);
  }
  return 0;
}

function getShopOrderRevenueValue(o: CustomerOrder): number {
  if (o.status === "returned" || o.status === "cancelled") return 0;
  return Number(o.totalAmount || 0);
}

function buildPetDedupeKey(name: string, species: AllowedV14Species): string {
  return `${name.trim().toLowerCase()}::${species}`;
}

export interface BuildUnifiedCustomerDirectoryInput {
  seedCustomers: CustomerProfile[];
  walkInCustomers: WalkInCustomerRecord[];
  webUsers?: UserAccount[];
  petProfiles?: PetProfileEntity[];
  walkInPets: WalkInPetRecord[];
  bookings: ExtendedBooking[];
  shopOrders: CustomerOrder[];
  internalNotes?: CustomerInternalNote[];
  lockMetaByPhone?: Record<string, CustomerLockMetadata>;
  now?: Date;
}

/**
 * BR-CUS-02 / BR-CUS-03 / BR-CUS-04 / BR-CUS-05 / EC-CUS-01:
 * Hợp nhất dữ liệu sống khách hàng toàn hệ thống chống trùng theo SĐT 10 số chuẩn hóa.
 */
export function buildUnifiedCustomerDirectory(
  input: BuildUnifiedCustomerDirectoryInput
): UnifiedCustomerProfile[] {
  const now = input.now || new Date();
  const lockMetaMap = input.lockMetaByPhone || {};
  const allNotes = input.internalNotes || [];

  interface MutableBucket {
    id: string;
    fullName: string;
    avatar: string;
    email: string;
    phone: string;
    accountType: CustomerAccountType;
    hasWebAccount: boolean;
    webAccountMethod?: "otp" | "password";
    webAccountActivatedAt?: string;
    isWalkInUpgraded: boolean;
    registeredDate: string;
    createdBy: string;
    status: "active" | "locked";
    lockedReason?: string;
    lockedBy?: string;
    lockedAt?: string;
    petMap: Map<string, UnifiedCustomerPet>;
    seedBookingHistory: UnifiedCustomerBookingItem[];
    seedOrderHistory: UnifiedCustomerOrderItem[];
    reviews: CustomerReview[];
  }

  const buckets = new Map<string, MutableBucket>();

  const upsertPetIntoBucket = (
    bucket: MutableBucket,
    candidate: UnifiedCustomerPet
  ) => {
    const key = buildPetDedupeKey(candidate.name, candidate.species);
    const existing = bucket.petMap.get(key);
    if (!existing) {
      bucket.petMap.set(key, candidate);
      return;
    }
    // Ưu tiên bản ghi sống từ pet_profiles / receptionist_pets đè lên bản ghi seed / suy luận từ lịch hẹn
    const priority: Record<UnifiedCustomerPet["sourceStore"], number> = {
      booking_inferred: 1,
      customer_seed: 2,
      pet_profiles: 3,
      receptionist_pets: 4,
    };
    const winner =
      priority[candidate.sourceStore] >= priority[existing.sourceStore]
        ? candidate
        : existing;
    const loser = winner === candidate ? existing : candidate;

    bucket.petMap.set(key, {
      ...loser,
      ...winner,
      weightSource:
        existing.weightSource === "vet_locked" ||
        candidate.weightSource === "vet_locked"
          ? "vet_locked"
          : "customer_declared",
      weightLabel: winner.weightLabel || loser.weightLabel,
      allergies: winner.allergies || loser.allergies,
      breed:
        winner.breed && winner.breed !== "Chưa rõ"
          ? winner.breed
          : loser.breed,
    });
  };

  // 1. Nạp danh sách khách Web gốc (animora_customers_v2)
  for (const sc of input.seedCustomers) {
    const phone = normalizeVietnamPhone(sc.phone);
    if (!phone) continue;
    const petMap = new Map<string, UnifiedCustomerPet>();
    for (const p of sc.pets || []) {
      const species = normalizeCustomerSpecies(p.species);
      if (!species) continue;
      const petExt = p as typeof p & {
        weightLabel?: string;
        weightLocked?: boolean;
        isHidden?: boolean;
        hiddenAt?: string;
        hiddenReason?: string;
        restoredAt?: string;
        restoredBy?: string;
        restoredReason?: string;
        allergies?: string;
      };
      const entry: UnifiedCustomerPet = {
        id: p.id,
        name: p.name,
        species,
        breed: p.breed || "Chưa rõ",
        age: p.age || "Chưa rõ",
        weightLabel: petExt.weightLabel,
        weightSource: petExt.weightLocked ? "vet_locked" : "customer_declared",
        allergies: petExt.allergies,
        isHidden: Boolean(petExt.isHidden),
        hiddenAt: petExt.hiddenAt,
        hiddenReason: petExt.hiddenReason,
        restoredAt: petExt.restoredAt,
        restoredBy: petExt.restoredBy,
        restoredReason: petExt.restoredReason,
        sourceStore: "customer_seed",
      };
      petMap.set(buildPetDedupeKey(entry.name, entry.species), entry);
    }

    buckets.set(phone, {
      id: sc.id,
      fullName: sc.fullName,
      avatar: sc.avatar || pickDeterministicAvatar(phone),
      email: sc.email || "",
      phone,
      accountType: "web",
      hasWebAccount: true,
      webAccountMethod: "password",
      isWalkInUpgraded: false,
      registeredDate: sc.registeredDate || "2026-01-15",
      createdBy: "Đăng ký Web",
      status: sc.status || "active",
      petMap,
      seedBookingHistory: (sc.bookingHistory || []).map((b) => ({
        id: b.id,
        code: b.code,
        service: b.service,
        date: b.date,
        total: b.total,
        status: b.status,
        paymentStatus: b.status === "Hoàn thành" ? "paid" : "unpaid",
        paymentTiming: "postpaid",
        channel: "online",
        isLiveBooking: false,
      })),
      seedOrderHistory: (sc.orderHistory || []).map((o) => ({
        id: o.id,
        code: o.code,
        items: o.items,
        date: o.date,
        total: o.total,
        status: o.status,
      })),
      reviews: sc.reviews || [],
    });
  }

  // 2. Hợp nhất khách vãng lai & khách đã nâng cấp từ Quầy Lễ tân (animora_receptionist_customers_v1)
  for (const wc of input.walkInCustomers) {
    const phone = normalizeVietnamPhone(wc.phone);
    if (!phone) continue;
    const existing = buckets.get(phone);
    const isUpgraded = Boolean(wc.isWalkInGuest && wc.hasWebAccount);
    if (existing) {
      if (wc.hasWebAccount) {
        existing.accountType = "web";
        existing.hasWebAccount = true;
        existing.webAccountMethod =
          wc.webAccountMethod || existing.webAccountMethod;
        existing.webAccountActivatedAt =
          wc.webAccountActivatedAt || existing.webAccountActivatedAt;
        if (isUpgraded) existing.isWalkInUpgraded = true;
      }
      if (!existing.email && wc.email) {
        existing.email = wc.email;
      }
    } else {
      buckets.set(phone, {
        id: wc.id,
        fullName: wc.fullName,
        avatar: pickDeterministicAvatar(phone),
        email: wc.email || "",
        phone,
        accountType: wc.hasWebAccount ? "web" : "walk_in",
        hasWebAccount: wc.hasWebAccount,
        webAccountMethod: wc.webAccountMethod,
        webAccountActivatedAt: wc.webAccountActivatedAt,
        isWalkInUpgraded: isUpgraded,
        registeredDate: (wc.createdAt || "").slice(0, 10) || "2026-11-20",
        createdBy: wc.createdBy || "Lễ tân",
        status: "active",
        petMap: new Map(),
        seedBookingHistory: [],
        seedOrderHistory: [],
        reviews: [],
      });
    }
  }

  // 3. Hợp nhất tài khoản khách hàng (role === "owner") từ animora_users_v2 nếu có
  for (const user of input.webUsers || []) {
    if (user.role && user.role !== "owner") continue;
    const phone = normalizeVietnamPhone(user.phone || "");
    if (!phone) continue;
    const existing = buckets.get(phone);
    if (existing) {
      existing.accountType = "web";
      existing.hasWebAccount = true;
      if (user.email) existing.email = user.email;
      if (!existing.registeredDate && user.createdAt) {
        existing.registeredDate = user.createdAt.slice(0, 10);
      }
    } else {
      buckets.set(phone, {
        id: user.id,
        fullName: user.fullName,
        avatar: pickDeterministicAvatar(phone),
        email: user.email || "",
        phone,
        accountType: "web",
        hasWebAccount: true,
        webAccountMethod: "password",
        isWalkInUpgraded: false,
        registeredDate: (user.createdAt || "").slice(0, 10) || "2026-11-01",
        createdBy: "Đăng ký Web",
        status: "active",
        petMap: new Map(),
        seedBookingHistory: [],
        seedOrderHistory: [],
        reviews: [],
      });
    }
  }

  // 4. Hợp nhất khách hàng phát sinh từ lịch hẹn sống (animora_bookings_v2)
  for (const b of input.bookings) {
    const phone = normalizeVietnamPhone(b.phone || "");
    if (!phone) continue;
    const isOnlineBooking =
      b.bookingChannel === "online" || b.createdByRole === "owner";
    let bucket = buckets.get(phone);
    if (!bucket) {
      const inferredWalkIn = !isOnlineBooking && !b.email;
      bucket = {
        id: `cus-live-${phone}`,
        fullName: b.fullName || "Khách hàng Animora",
        avatar: pickDeterministicAvatar(phone),
        email: b.email || "",
        phone,
        accountType: inferredWalkIn ? "walk_in" : "web",
        hasWebAccount: !inferredWalkIn,
        webAccountMethod: inferredWalkIn ? undefined : "password",
        isWalkInUpgraded: false,
        registeredDate:
          (b.createdAt || b.date || "").slice(0, 10) || "2026-11-18",
        createdBy:
          b.createdByName ||
          (b.bookingChannel === "counter" ? "Lễ tân" : "Đặt lịch Online"),
        status: "active",
        petMap: new Map(),
        seedBookingHistory: [],
        seedOrderHistory: [],
        reviews: [],
      };
      buckets.set(phone, bucket);
    } else {
      if (isOnlineBooking && bucket.accountType !== "web") {
        bucket.accountType = "web";
        bucket.hasWebAccount = true;
        bucket.webAccountMethod = bucket.webAccountMethod || "password";
      }
      if (!bucket.email && b.email) {
        bucket.email = b.email;
      }
    }

    // Suy luận hồ sơ thú cưng từ booking (chỉ 4 loài chuẩn, kiểm tra cân nặng khóa tại quầy/BS)
    const species = normalizeCustomerSpecies(b.petType);
    const petName = (b.petName || "").trim();
    if (species && petName) {
      const hasMeasuredWeight =
        typeof b.actualWeightKg === "number" && b.actualWeightKg > 0;
      const weightLabel = hasMeasuredWeight
        ? `${b.actualWeightKg} kg`
        : b.petWeight || undefined;
      const isWeightLocked =
        hasMeasuredWeight &&
        (b.weightSource === "counter_measured" ||
          b.weightSource === "vet_measured");

      upsertPetIntoBucket(bucket, {
        id: `bpet-${phone}-${petName.toLowerCase().replace(/\s+/g, "-")}`,
        name: petName,
        species,
        breed: b.petBreed || "Chưa rõ",
        age: b.petAge || "Chưa rõ",
        weightLabel,
        weightSource: isWeightLocked ? "vet_locked" : "customer_declared",
        isHidden: false,
        sourceStore: "booking_inferred",
      });
    }
  }

  // 5. Gắn thú cưng sống từ Quầy Lễ tân (animora_receptionist_pets_v1)
  for (const wp of input.walkInPets) {
    const phone = normalizeVietnamPhone(wp.ownerPhone);
    const bucket = buckets.get(phone);
    if (!bucket) continue;
    const species = normalizeCustomerSpecies(wp.species);
    if (!species) continue;
    upsertPetIntoBucket(bucket, {
      id: wp.id,
      name: wp.name,
      species,
      breed: wp.breed || "Chưa rõ",
      age: wp.age || "Chưa rõ",
      gender: wp.gender,
      weightLabel: wp.weightKg ? `${wp.weightKg} kg` : undefined,
      weightSource:
        wp.lockedByVet || wp.declarationSource === "vet_locked"
          ? "vet_locked"
          : "customer_declared",
      allergies: wp.allergies,
      isHidden: Boolean(wp.isHidden),
      hiddenAt: wp.hiddenAt,
      hiddenReason: wp.hiddenReason,
      restoredAt: wp.restoredAt,
      restoredBy: wp.restoredBy,
      restoredReason: wp.restoredReason,
      sourceStore: "receptionist_pets",
    });
  }

  // 6. Gắn thú cưng từ Sổ sức khỏe KH (animora_pet_profiles_v3) nếu khớp ownerPhone hoặc tên chủ nuôi
  for (const pp of input.petProfiles || []) {
    const species = normalizeCustomerSpecies(pp.species);
    if (!species) continue; // EC-CUS-06: bỏ Chim/Bò sát/Khác ngoài 4 loài v1.5
    let targetBucket: MutableBucket | undefined;
    if (pp.ownerPhone) {
      targetBucket = buckets.get(normalizeVietnamPhone(pp.ownerPhone));
    }
    if (!targetBucket && pp.owner) {
      const ownerLower = pp.owner.trim().toLowerCase();
      for (const b of buckets.values()) {
        if (b.fullName.trim().toLowerCase() === ownerLower) {
          targetBucket = b;
          break;
        }
      }
    }
    if (!targetBucket) continue;

    // Tuyệt đối KHÔNG sao chép pp.microchip (Ngoài phạm vi v1.5 Mục 1.1)
    upsertPetIntoBucket(targetBucket, {
      id: pp.id,
      name: pp.name,
      species,
      breed: pp.breed || "Chưa rõ",
      age: pp.age || "Chưa rõ",
      gender: pp.gender,
      weightLabel: pp.weight || undefined,
      weightSource: pp.weightLocked ? "vet_locked" : "customer_declared",
      allergies: pp.allergies,
      isHidden: Boolean(pp.isHidden),
      hiddenAt: pp.hiddenAt,
      hiddenReason: pp.hiddenReason,
      restoredAt: pp.restoredAt,
      restoredBy: pp.restoredBy,
      restoredReason: pp.restoredReason,
      sourceStore: "pet_profiles",
    });
  }

  // 7. Tổng hợp lịch hẹn sống, đơn Shop sống, vi phạm 90 ngày, ghi chú nội bộ & trạng thái khóa
  const results: UnifiedCustomerProfile[] = [];

  for (const bucket of buckets.values()) {
    const liveBookings = input.bookings
      .filter((b) => normalizeVietnamPhone(b.phone || "") === bucket.phone)
      .sort((a, b) => {
        const da = `${a.date || ""} ${a.startTime || a.timeSlot || ""}`;
        const db = `${b.date || ""} ${b.startTime || b.timeSlot || ""}`;
        return db.localeCompare(da);
      });

    const mappedLiveBookings: UnifiedCustomerBookingItem[] = liveBookings.map(
      (b) => ({
        id: b.id,
        code: b.code || b.id,
        service: b.service,
        petName: b.petName,
        date: b.date,
        timeSlot: b.timeSlot,
        total: Number(b.adjustedPrice ?? b.price ?? b.estimatedPrice ?? 0),
        status: getDisplayBookingStatus(b),
        paymentStatus: getCanonicalPaymentStatus(b),
        paymentTiming: b.paymentTiming || "postpaid",
        channel: b.bookingChannel || "online",
        staffName: b.staffName || b.doctorName,
        isLiveBooking: true,
      })
    );

    const existingBookingCodes = new Set(
      mappedLiveBookings.map((b) => b.code.toUpperCase())
    );
    const mergedBookings: UnifiedCustomerBookingItem[] = [
      ...mappedLiveBookings,
      ...bucket.seedBookingHistory.filter(
        (sb) => !existingBookingCodes.has(sb.code.toUpperCase())
      ),
    ];

    const liveOrders = input.shopOrders
      .filter((o) => normalizeVietnamPhone(o.phone || "") === bucket.phone)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

    const mappedLiveOrders: UnifiedCustomerOrderItem[] = liveOrders.map((o) => ({
      id: o.id,
      code: o.orderCode,
      items: (o.items || [])
        .map((it) =>
          it.quantity > 1
            ? `${it.productName} (x${it.quantity})`
            : it.productName
        )
        .join(", "),
      date: (o.createdAt || "").slice(0, 10),
      total: Number(o.totalAmount || 0),
      status: getOrderStatusLabel(o.status, "vi"),
      rawStatus: o.status,
    }));

    const liveOrderCodes = new Set(
      mappedLiveOrders.map((o) => o.code.toUpperCase())
    );
    const mergedOrders: UnifiedCustomerOrderItem[] = [
      ...mappedLiveOrders,
      ...bucket.seedOrderHistory.filter(
        (so) => !liveOrderCodes.has(so.code.toUpperCase())
      ),
    ];

    const liveServiceSpent = liveBookings.reduce(
      (sum, b) => sum + getBookingRevenueValue(b),
      0
    );
    const seedOnlyServiceSpent = bucket.seedBookingHistory
      .filter((sb) => !existingBookingCodes.has(sb.code.toUpperCase()))
      .reduce(
        (sum, sb) => (sb.status === "Hoàn thành" ? sum + sb.total : sum),
        0
      );
    const serviceSpent = liveServiceSpent + seedOnlyServiceSpent;

    const liveShopSpent = liveOrders.reduce(
      (sum, o) => sum + getShopOrderRevenueValue(o),
      0
    );
    const seedOnlyShopSpent = bucket.seedOrderHistory
      .filter((so) => !liveOrderCodes.has(so.code.toUpperCase()))
      .reduce(
        (sum, so) =>
          so.status.toLowerCase().includes("hủy") ||
          so.status.toLowerCase().includes("hoàn")
            ? sum
            : sum + so.total,
        0
      );
    const shopSpent = liveShopSpent + seedOnlyShopSpent;

    const allPets = Array.from(bucket.petMap.values());
    const activePets = allPets.filter((p) => !p.isHidden);
    const hiddenPets = allPets.filter((p) => p.isHidden);

    const rawViolation = evaluateCustomerViolationStatus(
      bucket.phone,
      liveBookings as Booking[],
      now
    );
    // Khách vãng lai (chưa tạo TK Web) không tự đặt lịch Online Trả sau -> không áp dụng khóa Trả sau
    const violation =
      bucket.accountType === "walk_in"
        ? {
            ...rawViolation,
            isPostpaidLocked: false,
            violationCount: 0,
            lateCancelCount: 0,
            noShowCount: 0,
            violatingBookings: [],
          }
        : rawViolation;
    const violationLevel =
      bucket.accountType === "walk_in"
        ? "normal"
        : resolveViolationRiskLevel(violation);

    const lockMeta = lockMetaMap[bucket.phone];
    // EC-CUS-02: Khách vãng lai không áp dụng khóa TK Web
    const effectiveStatus: "active" | "locked" =
      bucket.accountType === "walk_in"
        ? "active"
        : lockMeta?.status ?? bucket.status;

    const customerNotes = allNotes
      .filter((n) => normalizeVietnamPhone(n.customerPhone) === bucket.phone)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    results.push({
      id: bucket.id,
      fullName: bucket.fullName,
      avatar: bucket.avatar,
      email: bucket.email,
      phone: bucket.phone,
      displayPhone: formatBookingPhoneOnBlur(bucket.phone) || bucket.phone,
      accountType: bucket.accountType,
      hasWebAccount: bucket.hasWebAccount,
      webAccountMethod: bucket.webAccountMethod,
      webAccountActivatedAt: bucket.webAccountActivatedAt,
      isWalkInUpgraded: bucket.isWalkInUpgraded,
      registeredDate: bucket.registeredDate,
      createdBy: bucket.createdBy,
      status: effectiveStatus,
      lockedReason:
        effectiveStatus === "locked"
          ? lockMeta?.reason ||
            bucket.lockedReason ||
            "Khóa tài khoản theo kiểm tra tuân thủ của Admin"
          : undefined,
      lockedBy: effectiveStatus === "locked" ? lockMeta?.updatedBy || "Animora Admin" : undefined,
      lockedAt: effectiveStatus === "locked" ? lockMeta?.updatedAt : undefined,
      activePets,
      hiddenPets,
      allPets,
      petCount: activePets.length,
      hiddenPetCount: hiddenPets.length,
      bookingsCount: mergedBookings.length,
      serviceSpent,
      shopSpent,
      totalSpent: serviceSpent + shopSpent,
      bookingHistory: mergedBookings,
      orderHistory: mergedOrders,
      reviews: bucket.reviews,
      violation,
      violationLevel,
      internalNotes: customerNotes,
    });
  }

  // Sắp xếp ưu tiên: khách đang khóa Trả sau / có thú cưng ẩn / chi tiêu cao lên dễ theo dõi
  return results.sort((a, b) => {
    const score = (c: UnifiedCustomerProfile) =>
      (c.violationLevel === "locked_postpaid" ? 1000 : 0) +
      (c.hiddenPetCount > 0 ? 500 : 0) +
      (c.status === "locked" ? 300 : 0) +
      (c.accountType === "walk_in" ? 100 : 0);
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return b.totalSpent - a.totalSpent;
  });
}

/**
 * BR-CUS-02 / EC-CUS-08:
 * Bộ lọc đa chiều + chuẩn hóa SĐT 10 số VN & tìm khớp cả tên thú cưng (hiện & ẩn).
 */
export function filterUnifiedCustomers(
  customers: UnifiedCustomerProfile[],
  filters: UnifiedCustomerFilterState
): UnifiedCustomerProfile[] {
  const rawQuery = (filters.searchQuery || "").trim().toLowerCase();
  const normalizedPhoneQuery = normalizeVietnamPhone(filters.searchQuery || "");
  const digitOnlyQuery = (filters.searchQuery || "").replace(/\D/g, "");

  return customers.filter((c) => {
    if (
      filters.accountType !== "all" &&
      c.accountType !== filters.accountType
    ) {
      return false;
    }

    if (
      filters.violationFilter !== "all" &&
      c.violationLevel !== filters.violationFilter
    ) {
      return false;
    }

    if (filters.statusFilter === "active" && c.status !== "active") {
      return false;
    }
    if (filters.statusFilter === "locked" && c.status !== "locked") {
      return false;
    }
    if (filters.statusFilter === "has_hidden_pets" && c.hiddenPetCount === 0) {
      return false;
    }

    if (!rawQuery) return true;

    const matchName = c.fullName.toLowerCase().includes(rawQuery);
    const matchEmail = c.email.toLowerCase().includes(rawQuery);
    const matchPhone =
      c.phone.includes(rawQuery) ||
      (normalizedPhoneQuery.length >= 3 &&
        c.phone.includes(normalizedPhoneQuery)) ||
      (digitOnlyQuery.length >= 3 && c.phone.includes(digitOnlyQuery));
    const matchPet = c.allPets.some(
      (p) =>
        p.name.toLowerCase().includes(rawQuery) ||
        p.breed.toLowerCase().includes(rawQuery)
    );

    return matchName || matchEmail || matchPhone || matchPet;
  });
}

/**
 * Thống kê 4 thẻ KPI tổng quan đầu trang /manager/customers & /admin/customers.
 */
export function computeCustomerDirectoryKpis(
  customers: UnifiedCustomerProfile[]
): CustomerDirectoryKpis {
  let webAccountCount = 0;
  let walkInCount = 0;
  let postpaidLockedCount = 0;
  let warningViolationCount = 0;
  let totalActivePets = 0;
  let totalHiddenPets = 0;
  let customersWithHiddenPetsCount = 0;
  let lockedAccountCount = 0;
  let totalServiceSpend = 0;
  let totalShopSpend = 0;

  for (const c of customers) {
    if (c.accountType === "web") webAccountCount += 1;
    else walkInCount += 1;

    if (c.violationLevel === "locked_postpaid") postpaidLockedCount += 1;
    else if (c.violationLevel === "warning") warningViolationCount += 1;

    totalActivePets += c.petCount;
    totalHiddenPets += c.hiddenPetCount;
    if (c.hiddenPetCount > 0) customersWithHiddenPetsCount += 1;

    if (c.status === "locked") lockedAccountCount += 1;

    totalServiceSpend += c.serviceSpent;
    totalShopSpend += c.shopSpent;
  }

  return {
    totalCustomers: customers.length,
    webAccountCount,
    walkInCount,
    postpaidLockedCount,
    warningViolationCount,
    totalActivePets,
    totalHiddenPets,
    customersWithHiddenPetsCount,
    lockedAccountCount,
    totalSystemSpend: totalServiceSpend + totalShopSpend,
    totalServiceSpend,
    totalShopSpend,
  };
}
