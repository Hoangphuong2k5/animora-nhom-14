import { SERVICES_DATA, type ServiceEntity } from "@/data/servicesData";
import { readLiveSystemSettings } from "@/policies/systemSettingsPolicy";
import type { Booking, BookingWeightRangeId } from "@/types";

export type AllowedPetSpecies = "Chó" | "Mèo" | "Thỏ" | "Chuột";

export type ServicePricingPortalMode = "admin" | "manager" | "readonly";

/**
 * RBAC Guard v1.5 (BR-BKG-02):
 * - Chỉ Admin (`mode === "admin"` tại /admin/settings) được thêm/sửa/xóa/bật-tắt bảng giá & dịch vụ.
 * - Quản lý (`mode === "manager"` tại /manager/bookings) và chế độ tra cứu (`readonly`) chỉ xem.
 */
export function canManageServicePricing(
  mode: ServicePricingPortalMode
): { allowed: boolean; reason?: string } {
  if (mode === "admin") {
    return { allowed: true };
  }
  if (mode === "manager") {
    return {
      allowed: false,
      reason:
        "Phân quyền hệ thống: Quản lý chỉ xem bảng giá & dịch vụ. Cấu hình danh mục và bảng giá thuộc thẩm quyền Admin tại Cài đặt hệ thống (/admin/settings).",
    };
  }
  return {
    allowed: false,
    reason:
      "Đang ở chế độ tra cứu chỉ xem (Read-Only). Admin vui lòng cấu hình bảng giá tại /admin/settings.",
  };
}

export const ALLOWED_PET_SPECIES: readonly AllowedPetSpecies[] = [
  "Chó",
  "Mèo",
  "Thỏ",
  "Chuột",
] as const;

export const WEIGHT_TIER_IDS: readonly BookingWeightRangeId[] = [
  "under_5",
  "5_to_10",
  "10_to_20",
  "over_20",
] as const;

export const WEIGHT_TIER_LABELS: Record<BookingWeightRangeId, string> = {
  under_5: "Hạng 1 (Nhỏ)",
  "5_to_10": "Hạng 2 (Trung bình)",
  "10_to_20": "Hạng 3 (Lớn)",
  over_20: "Hạng 4 (Rất lớn)",
};

/** Nhãn hạng cân sinh học khớp 1:1 13 dòng dbo.weight_tiers trên SQL Server. */
export const SPECIES_WEIGHT_TIER_LABELS: Record<
  AllowedPetSpecies,
  Partial<Record<BookingWeightRangeId, string>>
> = {
  Chó: {
    under_5: "Nhỏ (< 5kg)",
    "5_to_10": "Trung bình (5–15kg)",
    "10_to_20": "Lớn (15–30kg)",
    over_20: "Rất lớn (≥ 30kg)",
  },
  Mèo: {
    under_5: "Nhỏ (< 3kg)",
    "5_to_10": "Trung bình (3–5kg)",
    "10_to_20": "Lớn (≥ 5kg)",
  },
  Thỏ: {
    under_5: "Nhỏ (< 1.5kg)",
    "5_to_10": "Trung bình (1.5–3kg)",
    "10_to_20": "Lớn (≥ 3kg)",
  },
  Chuột: {
    under_5: "Nhỏ (< 0.3kg)",
    "5_to_10": "Trung bình (0.3–0.8kg)",
    "10_to_20": "Lớn (≥ 0.8kg)",
  },
};

/** Hạng cân hợp lệ theo sinh học thực tế của từng loài (khớp đủ 13 dòng dbo.weight_tiers). */
export const ALLOWED_WEIGHT_TIERS_BY_SPECIES: Record<
  AllowedPetSpecies,
  readonly BookingWeightRangeId[]
> = {
  Chó: ["under_5", "5_to_10", "10_to_20", "over_20"],
  Mèo: ["under_5", "5_to_10", "10_to_20"],
  Thỏ: ["under_5", "5_to_10", "10_to_20"],
  Chuột: ["under_5", "5_to_10", "10_to_20"],
};

export function isWeightTierAllowedForSpecies(
  species: AllowedPetSpecies,
  tier: BookingWeightRangeId
): boolean {
  return ALLOWED_WEIGHT_TIERS_BY_SPECIES[species].includes(tier);
}

export function clampWeightTierForSpecies(
  species: AllowedPetSpecies,
  tier: BookingWeightRangeId
): BookingWeightRangeId {
  const allowed = ALLOWED_WEIGHT_TIERS_BY_SPECIES[species];
  if (allowed.includes(tier)) return tier;
  return allowed[allowed.length - 1] ?? "under_5";
}

export function getSpeciesPriceDisplayRange(
  item: ServiceCatalogConfigItem,
  species: AllowedPetSpecies
): { minPrice: number; maxPrice: number } {
  if (!item.weightBased) {
    const p = item.speciesFixedPrices[species] ?? 300000;
    return { minPrice: p, maxPrice: p };
  }
  const allowed = ALLOWED_WEIGHT_TIERS_BY_SPECIES[species];
  const prices = allowed.map(
    (t) =>
      item.speciesWeightMatrix[species]?.[t] ??
      item.speciesFixedPrices[species] ??
      300000
  );
  return {
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices),
  };
}

export type SpeciesWeightMatrix = Record<
  AllowedPetSpecies,
  Record<BookingWeightRangeId, number>
>;

export type SpeciesFixedPrices = Record<AllowedPetSpecies, number>;

export type ServiceOnlinePaymentMode = "allow_both" | "prepaid_only";
export type ServiceCounterPaymentMode = "flexible" | "prepay_before_service";

export interface ServiceCatalogConfigItem {
  id: string;
  slug: string;
  name: string;
  category: "vet" | "spa";
  thumbnailUrl?: string;
  durationMinutes: number;
  /** true: giá thay đổi theo 4 loài × 4 hạng cân; false: 1 giá cố định/loài */
  weightBased: boolean;
  paymentPolicy: "prepaid" | "postpaid";
  /** Chính sách thanh toán kênh Online (khóa cứng không có "tiền mặt nộp trước Online") */
  onlinePaymentMode?: ServiceOnlinePaymentMode;
  /** Chính sách thanh toán kênh Quầy Lễ tân (Linh hoạt hoặc Thu ngay trước khi làm) */
  counterPaymentMode?: ServiceCounterPaymentMode;
  active: boolean;
  /** Giá cố định theo loài (dùng khi weightBased = false hoặc giá khởi điểm) */
  speciesFixedPrices: SpeciesFixedPrices;
  /** Ma trận giá 4 loài × 4 hạng cân (dùng khi weightBased = true) */
  speciesWeightMatrix: SpeciesWeightMatrix;
  updatedAt: string;
  updatedBy: string;
}

export function resolveServiceOnlinePaymentMode(
  item: Pick<ServiceCatalogConfigItem, "paymentPolicy" | "onlinePaymentMode">
): ServiceOnlinePaymentMode {
  if (item.onlinePaymentMode === "prepaid_only" || item.onlinePaymentMode === "allow_both") {
    return item.onlinePaymentMode;
  }
  return item.paymentPolicy === "prepaid" ? "prepaid_only" : "allow_both";
}

export function resolveServiceCounterPaymentMode(
  item: Pick<ServiceCatalogConfigItem, "counterPaymentMode">
): ServiceCounterPaymentMode {
  return item.counterPaymentMode === "prepay_before_service"
    ? "prepay_before_service"
    : "flexible";
}

export interface UnifiedBookingAuditEntry {
  id: string;
  category:
    | "service_price"
    | "emergency_coordination"
    | "counter_ops"
    | "policy_violation";
  actionLabel: string;
  actorName: string;
  targetCode: string;
  beforeState: string;
  afterState: string;
  reason?: string;
  createdAt: string;
}

export const SERVICE_PRICING_SYNC_EVENT = "animora_service_pricing_sync";

export function normalizePetSpeciesToV15(raw?: string): AllowedPetSpecies {
  const lower = (raw || "").toLowerCase().trim();
  if (lower.includes("mèo") || lower.includes("cat")) return "Mèo";
  if (lower.includes("thỏ") || lower.includes("rabbit")) return "Thỏ";
  if (
    lower.includes("chuột") ||
    lower.includes("hamster") ||
    lower.includes("rodent")
  ) {
    return "Chuột";
  }
  return "Chó";
}

function buildMatrixFromService(svc: ServiceEntity): {
  fixed: SpeciesFixedPrices;
  matrix: SpeciesWeightMatrix;
} {
  const row0 = svc.priceTable[0]?.price ?? svc.priceFrom;
  const row1 = svc.priceTable[1]?.price ?? Math.round(row0 * 1.15);
  const row2 = svc.priceTable[2]?.price ?? Math.round(row0 * 1.35);
  const row3 = svc.priceTable[3]?.price ?? Math.round(row0 * 1.6);

  const catFactor = 0.9;
  const rabbitFactor = 0.8;
  const rodentFactor = 0.7;

  const round10k = (n: number) => Math.max(50000, Math.round(n / 10000) * 10000);

  const fixed: SpeciesFixedPrices = {
    Chó: row0,
    Mèo: round10k(row0 * catFactor),
    Thỏ: round10k(row0 * rabbitFactor),
    Chuột: round10k(row0 * rodentFactor),
  };

  const matrix: SpeciesWeightMatrix = {
    Chó: {
      under_5: row0,
      "5_to_10": row1,
      "10_to_20": row2,
      over_20: row3,
    },
    Mèo: {
      under_5: round10k(row0 * catFactor),
      "5_to_10": round10k(row1 * catFactor),
      "10_to_20": round10k(row2 * catFactor),
      over_20: round10k(row3 * catFactor),
    },
    Thỏ: {
      under_5: round10k(row0 * rabbitFactor),
      "5_to_10": round10k(row1 * rabbitFactor),
      "10_to_20": round10k(row2 * rabbitFactor),
      over_20: round10k(row3 * rabbitFactor),
    },
    Chuột: {
      under_5: round10k(row0 * rodentFactor),
      "5_to_10": round10k(row0 * rodentFactor),
      "10_to_20": round10k(row0 * rodentFactor),
      over_20: round10k(row0 * rodentFactor),
    },
  };

  return { fixed, matrix };
}

/** Chỉ giữ 2 nhóm dịch vụ thuộc phạm vi v1.5: Thú y (vet) & Chăm sóc/Spa (spa). Loại bỏ Lưu trú & Huấn luyện. */
export function buildDefaultServiceCatalog(): ServiceCatalogConfigItem[] {
  return SERVICES_DATA.filter(
    (s) => s.category === "vet" || s.category === "spa"
  ).map((svc) => {
    const { fixed, matrix } = buildMatrixFromService(svc);
    return {
      id: svc.id,
      slug: svc.slug,
      name: svc.name.vi,
      category: svc.category as "vet" | "spa",
      durationMinutes: svc.durationMinutes || 45,
      weightBased: Boolean(svc.dependsOnWeight),
      paymentPolicy: svc.defaultPaymentTiming ?? "postpaid",
      onlinePaymentMode:
        svc.defaultPaymentTiming === "prepaid" ? "prepaid_only" : "allow_both",
      counterPaymentMode: "flexible",
      active: true,
      speciesFixedPrices: fixed,
      speciesWeightMatrix: matrix,
      updatedAt: "2026-11-22T08:00:00.000Z",
      updatedBy: "Hệ thống",
    };
  });
}

let liveServiceCatalogCache: ServiceCatalogConfigItem[] | null = null;

/** Đồng bộ danh mục dịch vụ live từ SQL Server vào bộ nhớ runtime. */
export function syncLiveServiceCatalogFromEntities(
  liveServices: ServiceEntity[]
): ServiceCatalogConfigItem[] {
  const mapped: ServiceCatalogConfigItem[] = liveServices
    .filter((s) => s.category === "vet" || s.category === "spa")
    .map((svc) => {
      const { fixed, matrix } = buildMatrixFromService(svc);
      const rawDto = svc as ServiceEntity & {
        speciesPrices?: Array<{
          species_code?: string;
          sort_order?: number;
          price?: number;
        }>;
      };
      if (Array.isArray(rawDto.speciesPrices) && rawDto.speciesPrices.length > 0) {
        const tierOrder: BookingWeightRangeId[] = [
          "under_5",
          "5_to_10",
          "10_to_20",
          "over_20",
        ];
        const spMap: Record<string, AllowedPetSpecies> = {
          DOG: "Chó",
          CAT: "Mèo",
          RABBIT: "Thỏ",
          RODENT: "Chuột",
        };
        for (const p of rawDto.speciesPrices) {
          const sp = spMap[String(p.species_code || "").toUpperCase()];
          const priceVal = Number(p.price ?? 0);
          if (!sp || !Number.isFinite(priceVal) || priceVal <= 0) continue;
          const tierIdx = Math.max(0, Math.min(3, Number(p.sort_order ?? 1) - 1));
          const tierId = tierOrder[tierIdx];
          if (svc.dependsOnWeight) {
            matrix[sp][tierId] = priceVal;
          } else {
            fixed[sp] = priceVal;
          }
        }
      }
      return {
        id: svc.id,
        slug: svc.slug,
        name: svc.name.vi,
        category: svc.category as "vet" | "spa",
        durationMinutes: svc.durationMinutes || 45,
        weightBased: Boolean(svc.dependsOnWeight),
        paymentPolicy: svc.defaultPaymentTiming ?? "postpaid",
        onlinePaymentMode:
          svc.defaultPaymentTiming === "prepaid" ? "prepaid_only" : "allow_both",
        counterPaymentMode: "flexible",
        active: true,
        speciesFixedPrices: fixed,
        speciesWeightMatrix: matrix,
        updatedAt: new Date().toISOString(),
        updatedBy: "AnimoraDB",
      };
    });
  liveServiceCatalogCache = mapped;
  return mapped;
}

export function readLiveServiceCatalog(): ServiceCatalogConfigItem[] {
  if (liveServiceCatalogCache && liveServiceCatalogCache.length > 0) {
    return liveServiceCatalogCache;
  }
  return buildDefaultServiceCatalog();
}

export function saveLiveServiceCatalog(
  items: ServiceCatalogConfigItem[]
): void {
  liveServiceCatalogCache = items;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SERVICE_PRICING_SYNC_EVENT));
  }
}

/**
 * Tính giá dịch vụ realtime theo bảng giá Admin đã cấu hình tại /admin/settings (4 loài × 4 hạng cân + phụ phí +10% đích danh).
 * Nếu chạy trên SSR/Node (hoặc chưa cấu hình override), tự fallback về bảng giá mặc định an toàn.
 */
export function resolveDynamicServicePrice(params: {
  serviceIdOrSlug: string;
  species?: string;
  weightRange?: BookingWeightRangeId | string;
  isPreferredStaff?: boolean;
}): {
  basePrice: number;
  preferredStaffSurcharge: number;
  totalPrice: number;
  weightBased: boolean;
  resolvedSpecies: AllowedPetSpecies;
  resolvedTier: BookingWeightRangeId;
} | null {
  const catalog = readLiveServiceCatalog();
  const key = params.serviceIdOrSlug.trim().toLowerCase();
  const item = catalog.find(
    (c) =>
      c.id.toLowerCase() === key ||
      c.slug.toLowerCase() === key ||
      c.name.toLowerCase() === key
  );
  if (!item) return null;

  const species = normalizePetSpeciesToV15(params.species);
  const rawTier: BookingWeightRangeId = (
    WEIGHT_TIER_IDS as readonly string[]
  ).includes(params.weightRange || "")
    ? (params.weightRange as BookingWeightRangeId)
    : "under_5";
  const tier = clampWeightTierForSpecies(species, rawTier);

  const basePrice = item.weightBased
    ? item.speciesWeightMatrix[species]?.[tier] ??
      item.speciesFixedPrices[species] ??
      300000
    : item.speciesFixedPrices[species] ?? 300000;

  const surchargeRate =
    readLiveSystemSettings().policies.preferredStaffSurchargePct / 100;
  const preferredStaffSurcharge = params.isPreferredStaff
    ? Math.round(basePrice * surchargeRate)
    : 0;

  return {
    basePrice,
    preferredStaffSurcharge,
    totalPrice: basePrice + preferredStaffSurcharge,
    weightBased: item.weightBased,
    resolvedSpecies: species,
    resolvedTier: tier,
  };
}

export const MIN_SERVICE_PRICE_VND = 50000;

export function buildServiceSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function isBookingMatchingService(
  booking: Booking,
  service: Pick<ServiceCatalogConfigItem, "id" | "slug" | "name">
): boolean {
  const targetKeys = new Set(
    [service.id, service.slug, service.name]
      .filter(Boolean)
      .map((v) => v.trim().toLowerCase())
  );
  const directKeys = [booking.serviceSlug, booking.service]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  if (directKeys.some((k) => targetKeys.has(k))) return true;
  if (Array.isArray(booking.items)) {
    for (const line of booking.items) {
      const lineKeys = [line.id, line.serviceSlug, line.serviceName]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase());
      if (lineKeys.some((k) => targetKeys.has(k))) return true;
    }
  }
  return false;
}

const ACTIVE_BOOKING_STATUSES = new Set([
  "Giữ chỗ",
  "Mới",
  "Đã xác nhận",
  "Đã đến",
  "Đang làm",
  "Cần điều phối",
]);

/**
 * BR-SET-03 / EC-SET-01 / EC-SET-02:
 * Guard 2 lớp chặn xóa vật lý dịch vụ khi đã có lịch hẹn liên quan (bất kể trạng thái)
 * hoặc khi đây là dịch vụ đang mở cuối cùng của hệ thống.
 */
export function evaluateServiceDeleteGuard(
  target: ServiceCatalogConfigItem,
  allServices: ServiceCatalogConfigItem[],
  bookings: Booking[]
): {
  allowed: boolean;
  reason?: string;
  relatedBookingCount: number;
  activeBookingCount: number;
  activeBookingCodes: string[];
  suggestPauseInstead: boolean;
} {
  const activeCount = allServices.filter((s) => s.active).length;
  if (target.active && activeCount <= 1) {
    return {
      allowed: false,
      reason:
        "Không thể xóa dịch vụ đang mở bán cuối cùng. Hệ thống yêu cầu duy trì tối thiểu 1 dịch vụ hoạt động.",
      relatedBookingCount: 0,
      activeBookingCount: 0,
      activeBookingCodes: [],
      suggestPauseInstead: false,
    };
  }

  const matched = bookings.filter((b) => isBookingMatchingService(b, target));
  const activeMatches = matched.filter((b) =>
    ACTIVE_BOOKING_STATUSES.has(b.status || "")
  );
  const activeCodes = activeMatches
    .map((b) => b.code || b.id)
    .slice(0, 5);

  if (matched.length > 0) {
    const activeNote =
      activeMatches.length > 0
        ? ` (trong đó có ${activeMatches.length} ca đang hiệu lực: ${activeCodes.join(", ")})`
        : "";
    return {
      allowed: false,
      reason: `Dịch vụ "${target.name}" đã phát sinh ${matched.length} lịch hẹn trong hệ thống${activeNote}. Không thể xóa vật lý — vui lòng chuyển sang "Tạm ngưng" để ẩn khỏi đặt lịch mới nhưng vẫn bảo toàn lịch sử & giá chụp.`,
      relatedBookingCount: matched.length,
      activeBookingCount: activeMatches.length,
      activeBookingCodes: activeCodes,
      suggestPauseInstead: true,
    };
  }

  return {
    allowed: true,
    relatedBookingCount: 0,
    activeBookingCount: 0,
    activeBookingCodes: [],
    suggestPauseInstead: false,
  };
}

/**
 * BR-SET-03 / EC-SET-02:
 * Chặn tạm ngưng dịch vụ hoạt động cuối cùng; đồng thời thống kê lịch hẹn sắp tới để cảnh báo trong modal xác nhận.
 */
export function evaluateServiceDeactivateGuard(
  target: ServiceCatalogConfigItem,
  allServices: ServiceCatalogConfigItem[],
  bookings: Booking[]
): {
  allowed: boolean;
  reason?: string;
  upcomingBookingCount: number;
  upcomingBookingCodes: string[];
} {
  if (target.active) {
    const activeCount = allServices.filter((s) => s.active).length;
    if (activeCount <= 1) {
      return {
        allowed: false,
        reason:
          "Không thể tạm ngưng dịch vụ hoạt động cuối cùng. Vui lòng bật thêm ít nhất 1 dịch vụ khác trước khi tạm ngưng.",
        upcomingBookingCount: 0,
        upcomingBookingCodes: [],
      };
    }
  }

  const upcoming = bookings.filter(
    (b) =>
      ACTIVE_BOOKING_STATUSES.has(b.status || "") &&
      isBookingMatchingService(b, target)
  );
  return {
    allowed: true,
    upcomingBookingCount: upcoming.length,
    upcomingBookingCodes: upcoming.map((b) => b.code || b.id).slice(0, 5),
  };
}

export interface ServiceValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  firstErrorField?: string;
  firstErrorMessage?: string;
}

/**
 * BR-SET-03 / EC-SET-03:
 * Validate tên không trống/không trùng (name hoặc slug), thời lượng 15–240p, giá >= 50.000₫,
 * và với dịch vụ theo hạng cân, giá các bậc cân sinh học hợp lệ phải đơn điệu không giảm.
 */
export function validateServiceCatalogInput(
  input: {
    name: string;
    durationMinutes: number;
    weightBased: boolean;
    active: boolean;
    speciesFixedPrices: SpeciesFixedPrices;
    speciesWeightMatrix: SpeciesWeightMatrix;
  },
  allServices: ServiceCatalogConfigItem[],
  editingId?: string | null
): ServiceValidationResult {
  const errors: Record<string, string> = {};
  const cleanName = input.name.trim();
  const cleanSlug = buildServiceSlug(cleanName);

  if (!cleanName || cleanName.length < 3) {
    errors.name = "Tên dịch vụ bắt buộc tối thiểu 3 ký tự.";
  } else {
    const dup = allServices.find(
      (s) =>
        s.id !== editingId &&
        (s.name.trim().toLowerCase() === cleanName.toLowerCase() ||
          (cleanSlug && s.slug.trim().toLowerCase() === cleanSlug))
    );
    if (dup) {
      errors.name = `Tên hoặc mã dịch vụ đã trùng với "${dup.name}". Vui lòng chọn tên khác.`;
    }
  }

  if (
    !Number.isFinite(input.durationMinutes) ||
    input.durationMinutes < 15 ||
    input.durationMinutes > 240
  ) {
    errors.durationMinutes = "Thời lượng dịch vụ hợp lệ từ 15 đến 240 phút.";
  }

  if (!input.active && editingId) {
    const othersActive = allServices.filter(
      (s) => s.id !== editingId && s.active
    ).length;
    if (othersActive === 0) {
      errors.active =
        "Không thể chuyển sang Tạm ngưng vì đây là dịch vụ đang mở bán cuối cùng.";
    }
  }

  if (input.weightBased) {
    for (const sp of ALLOWED_PET_SPECIES) {
      const tiers = ALLOWED_WEIGHT_TIERS_BY_SPECIES[sp];
      let prevPrice = 0;
      let prevTierLabel = "";
      for (const tier of tiers) {
        const val = Number(input.speciesWeightMatrix[sp]?.[tier] ?? 0);
        const fieldKey = `matrix_${sp}_${tier}`;
        if (!Number.isFinite(val) || val < MIN_SERVICE_PRICE_VND) {
          errors[fieldKey] = `Giá ${sp} (${WEIGHT_TIER_LABELS[tier]}) phải tối thiểu ${MIN_SERVICE_PRICE_VND.toLocaleString("vi-VN")}₫.`;
          continue;
        }
        if (prevPrice > 0 && val < prevPrice) {
          errors[fieldKey] = `Giá ${sp} (${WEIGHT_TIER_LABELS[tier]}) không được thấp hơn hạng ${prevTierLabel} (${prevPrice.toLocaleString("vi-VN")}₫).`;
        }
        prevPrice = val;
        prevTierLabel = WEIGHT_TIER_LABELS[tier];
      }
    }
  } else {
    for (const sp of ALLOWED_PET_SPECIES) {
      const val = Number(input.speciesFixedPrices[sp] ?? 0);
      if (!Number.isFinite(val) || val < MIN_SERVICE_PRICE_VND) {
        errors[`fixed_${sp}`] = `Giá cố định cho ${sp} phải tối thiểu ${MIN_SERVICE_PRICE_VND.toLocaleString("vi-VN")}₫.`;
      }
    }
  }

  const keys = Object.keys(errors);
  return {
    valid: keys.length === 0,
    errors,
    firstErrorField: keys[0],
    firstErrorMessage: keys[0] ? errors[keys[0]] : undefined,
  };
}

export interface BulkPricePreviewRow {
  id: string;
  name: string;
  category: "vet" | "spa";
  weightBased: boolean;
  dogBefore: number;
  dogAfter: number;
  catBefore: number;
  catAfter: number;
}

function adjustSinglePriceByPercent(price: number, percentDelta: number): number {
  const raw = price * (1 + percentDelta / 100);
  const rounded10k = Math.round(raw / 10000) * 10000;
  return Math.max(MIN_SERVICE_PRICE_VND, rounded10k);
}

/**
 * BR-SET-04: Xem trước & áp dụng điều chỉnh giá hàng loạt theo % (làm tròn 10.000₫, sàn >= 50.000₫).
 */
export function previewBulkPriceAdjustment(
  services: ServiceCatalogConfigItem[],
  scope: "all" | "vet" | "spa",
  percentDelta: number
): {
  valid: boolean;
  error?: string;
  rows: BulkPricePreviewRow[];
  updatedServices: ServiceCatalogConfigItem[];
} {
  if (
    !Number.isFinite(percentDelta) ||
    percentDelta === 0 ||
    percentDelta < -50 ||
    percentDelta > 100
  ) {
    return {
      valid: false,
      error: "Mức điều chỉnh hợp lệ từ -50% đến +100% (và khác 0%).",
      rows: [],
      updatedServices: services,
    };
  }

  const rows: BulkPricePreviewRow[] = [];
  const updatedServices = services.map((item) => {
    if (scope !== "all" && item.category !== scope) return item;

    const nextFixed: SpeciesFixedPrices = {
      Chó: adjustSinglePriceByPercent(item.speciesFixedPrices.Chó, percentDelta),
      Mèo: adjustSinglePriceByPercent(item.speciesFixedPrices.Mèo, percentDelta),
      Thỏ: adjustSinglePriceByPercent(item.speciesFixedPrices.Thỏ, percentDelta),
      Chuột: adjustSinglePriceByPercent(item.speciesFixedPrices.Chuột, percentDelta),
    };

    const nextMatrix: SpeciesWeightMatrix = {
      Chó: {
        under_5: adjustSinglePriceByPercent(item.speciesWeightMatrix.Chó.under_5, percentDelta),
        "5_to_10": adjustSinglePriceByPercent(item.speciesWeightMatrix.Chó["5_to_10"], percentDelta),
        "10_to_20": adjustSinglePriceByPercent(item.speciesWeightMatrix.Chó["10_to_20"], percentDelta),
        over_20: adjustSinglePriceByPercent(item.speciesWeightMatrix.Chó.over_20, percentDelta),
      },
      Mèo: {
        under_5: adjustSinglePriceByPercent(item.speciesWeightMatrix.Mèo.under_5, percentDelta),
        "5_to_10": adjustSinglePriceByPercent(item.speciesWeightMatrix.Mèo["5_to_10"], percentDelta),
        "10_to_20": adjustSinglePriceByPercent(item.speciesWeightMatrix.Mèo["10_to_20"], percentDelta),
        over_20: adjustSinglePriceByPercent(item.speciesWeightMatrix.Mèo.over_20, percentDelta),
      },
      Thỏ: {
        under_5: adjustSinglePriceByPercent(item.speciesWeightMatrix.Thỏ.under_5, percentDelta),
        "5_to_10": adjustSinglePriceByPercent(item.speciesWeightMatrix.Thỏ["5_to_10"], percentDelta),
        "10_to_20": adjustSinglePriceByPercent(item.speciesWeightMatrix.Thỏ["10_to_20"], percentDelta),
        over_20: adjustSinglePriceByPercent(item.speciesWeightMatrix.Thỏ.over_20, percentDelta),
      },
      Chuột: {
        under_5: adjustSinglePriceByPercent(item.speciesWeightMatrix.Chuột.under_5, percentDelta),
        "5_to_10": adjustSinglePriceByPercent(item.speciesWeightMatrix.Chuột["5_to_10"], percentDelta),
        "10_to_20": adjustSinglePriceByPercent(item.speciesWeightMatrix.Chuột["10_to_20"], percentDelta),
        over_20: adjustSinglePriceByPercent(item.speciesWeightMatrix.Chuột.over_20, percentDelta),
      },
    };

    const dogBefore = item.weightBased
      ? item.speciesWeightMatrix.Chó.under_5
      : item.speciesFixedPrices.Chó;
    const dogAfter = item.weightBased ? nextMatrix.Chó.under_5 : nextFixed.Chó;
    const catBefore = item.weightBased
      ? item.speciesWeightMatrix.Mèo.under_5
      : item.speciesFixedPrices.Mèo;
    const catAfter = item.weightBased ? nextMatrix.Mèo.under_5 : nextFixed.Mèo;

    rows.push({
      id: item.id,
      name: item.name,
      category: item.category,
      weightBased: item.weightBased,
      dogBefore,
      dogAfter,
      catBefore,
      catAfter,
    });

    return {
      ...item,
      speciesFixedPrices: nextFixed,
      speciesWeightMatrix: nextMatrix,
    };
  });

  return {
    valid: rows.length > 0,
    error: rows.length === 0 ? "Không có dịch vụ nào thuộc nhóm đã chọn." : undefined,
    rows,
    updatedServices,
  };
}

/**
 * BR-SET-04: Tạo bản nháp nhân bản dịch vụ kèm ma trận giá sinh học 4 loài & cấu hình kênh, đảm bảo tên không trùng.
 */
export function buildClonedServiceDraft(
  source: ServiceCatalogConfigItem,
  allServices: ServiceCatalogConfigItem[]
): Omit<ServiceCatalogConfigItem, "id" | "slug" | "updatedAt" | "updatedBy"> {
  const existingNames = new Set(
    allServices.map((s) => s.name.trim().toLowerCase())
  );
  let candidateName = `${source.name} (Bản sao)`;
  let counter = 2;
  while (existingNames.has(candidateName.toLowerCase())) {
    candidateName = `${source.name} (Bản sao ${counter})`;
    counter += 1;
  }

  return {
    name: candidateName,
    category: source.category,
    durationMinutes: source.durationMinutes,
    weightBased: source.weightBased,
    paymentPolicy: source.paymentPolicy,
    onlinePaymentMode: resolveServiceOnlinePaymentMode(source),
    counterPaymentMode: resolveServiceCounterPaymentMode(source),
    active: true,
    speciesFixedPrices: { ...source.speciesFixedPrices },
    speciesWeightMatrix: {
      Chó: { ...source.speciesWeightMatrix.Chó },
      Mèo: { ...source.speciesWeightMatrix.Mèo },
      Thỏ: { ...source.speciesWeightMatrix.Thỏ },
      Chuột: { ...source.speciesWeightMatrix.Chuột },
    },
  };
}
