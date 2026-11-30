import type { BookingWeightRangeId } from "@/types";
import {
  type AllowedPetSpecies,
  clampWeightTierForSpecies,
  normalizePetSpeciesToV15,
} from "@/utils/servicePricingSync";

export interface PetWeightSpeciesBound {
  species: AllowedPetSpecies;
  minKg: number;
  maxKg: number;
  stepKg: number;
  defaultKg: number;
  tiersLabel: string;
}

/**
 * Ngưỡng cân nặng sinh học dùng chung (SSOT) cho 4 loài chuẩn Animora v1.5,
 * khớp 100% ma trận hạng cân `ALLOWED_WEIGHT_TIERS_BY_SPECIES`:
 * - Chó: 0.5–60 kg (4 hạng: <5, 5–10, 10–20, >20)
 * - Mèo: 0.3–10 kg (2 hạng: <5, 5–10)
 * - Thỏ: 0.3–10 kg (2 hạng: <5, 5–10)
 * - Chuột: 0.05–4.9 kg (1 hạng duy nhất: <5)
 */
export const PET_WEIGHT_BOUNDS_BY_SPECIES: Record<
  AllowedPetSpecies,
  PetWeightSpeciesBound
> = {
  Chó: {
    species: "Chó",
    minKg: 0.5,
    maxKg: 60,
    stepKg: 0.1,
    defaultKg: 5.0,
    tiersLabel: "4 hạng (<5kg, 5–10kg, 10–20kg, >20kg)",
  },
  Mèo: {
    species: "Mèo",
    minKg: 0.3,
    maxKg: 10,
    stepKg: 0.1,
    defaultKg: 3.5,
    tiersLabel: "2 hạng (<5kg, 5–10kg)",
  },
  Thỏ: {
    species: "Thỏ",
    minKg: 0.3,
    maxKg: 10,
    stepKg: 0.1,
    defaultKg: 2.0,
    tiersLabel: "2 hạng (<5kg, 5–10kg)",
  },
  Chuột: {
    species: "Chuột",
    minKg: 0.05,
    maxKg: 4.9,
    stepKg: 0.05,
    defaultKg: 0.3,
    tiersLabel: "1 hạng (<5kg)",
  },
};

export function getPetWeightBounds(species?: string): PetWeightSpeciesBound {
  const normalized = normalizePetSpeciesToV15(species);
  return PET_WEIGHT_BOUNDS_BY_SPECIES[normalized];
}

/**
 * Xác định chính xác 1 trong 4 loài (Chó / Mèo / Thỏ / Chuột) từ bản ghi lịch hẹn,
 * xử lý đúng cả trường hợp lịch hẹn cũ lưu gộp `petType = "Thỏ & chuột"`.
 */
export function resolveBookingSpeciesForWeight(booking: {
  petSpecies?: string;
  petType?: string;
  petBreed?: string;
  petName?: string;
}): AllowedPetSpecies {
  if (booking.petSpecies) {
    return normalizePetSpeciesToV15(booking.petSpecies);
  }
  const combinedHint = `${booking.petType || ""} ${booking.petBreed || ""} ${booking.petName || ""}`
    .trim()
    .toLowerCase();
  if (
    combinedHint.includes("chuột") ||
    combinedHint.includes("hamster") ||
    combinedHint.includes("mouse") ||
    combinedHint.includes("rat")
  ) {
    if (!combinedHint.includes("thỏ") || combinedHint.includes("hamster")) {
      return "Chuột";
    }
  }
  if (combinedHint.includes("thỏ") || combinedHint.includes("rabbit")) {
    return "Thỏ";
  }
  if (combinedHint.includes("mèo") || combinedHint.includes("cat")) {
    return "Mèo";
  }
  return normalizePetSpeciesToV15(booking.petType);
}

export function mapValidatedWeightToRangeId(
  species: string | undefined,
  weightKg: number
): BookingWeightRangeId {
  const normalized = normalizePetSpeciesToV15(species);
  let rawTier: BookingWeightRangeId = "under_5";
  if (weightKg >= 5 && weightKg <= 10) rawTier = "5_to_10";
  else if (weightKg > 10 && weightKg <= 20) rawTier = "10_to_20";
  else if (weightKg > 20) rawTier = "over_20";
  return clampWeightTierForSpecies(normalized, rawTier);
}

export interface PetWeightValidationResult {
  valid: boolean;
  normalizedSpecies: AllowedPetSpecies;
  bounds: PetWeightSpeciesBound;
  weightKg?: number;
  weightRange?: BookingWeightRangeId;
  error?: string;
}

export function validatePetWeightForSpecies(
  species: string | undefined,
  rawWeight: number | string | undefined | null
): PetWeightValidationResult {
  const bounds = getPetWeightBounds(species);
  const normalizedSpecies = bounds.species;

  const parsed =
    typeof rawWeight === "number"
      ? rawWeight
      : typeof rawWeight === "string"
      ? parseFloat(rawWeight.trim().replace(",", "."))
      : Number.NaN;

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return {
      valid: false,
      normalizedSpecies,
      bounds,
      error: `Vui lòng nhập cân nặng hợp lệ cho loài ${normalizedSpecies} (${bounds.minKg} – ${bounds.maxKg} kg).`,
    };
  }

  const rounded = Number(parsed.toFixed(2));
  if (rounded < bounds.minKg) {
    return {
      valid: false,
      normalizedSpecies,
      bounds,
      error: `Cân nặng loài ${normalizedSpecies} tối thiểu là ${bounds.minKg} kg (ngưỡng hợp lệ: ${bounds.minKg} – ${bounds.maxKg} kg).`,
    };
  }

  if (rounded > bounds.maxKg) {
    return {
      valid: false,
      normalizedSpecies,
      bounds,
      error: `Cân nặng loài ${normalizedSpecies} tối đa là ${bounds.maxKg} kg theo bảng hạng cân (ngưỡng hợp lệ: ${bounds.minKg} – ${bounds.maxKg} kg).`,
    };
  }

  return {
    valid: true,
    normalizedSpecies,
    bounds,
    weightKg: rounded,
    weightRange: mapValidatedWeightToRangeId(normalizedSpecies, rounded),
  };
}

