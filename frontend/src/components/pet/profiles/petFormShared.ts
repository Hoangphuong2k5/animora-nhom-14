import type { Language, PetSpecies } from '@/types';

export const STANDARD_PET_SPECIES: readonly PetSpecies[] = [
  'Chó',
  'Mèo',
  'Chuột',
  'Thỏ',
] as const;

export const DEFAULT_SPECIES_PHOTOS: Record<PetSpecies, string> = {
  Chó: '/assets/images/hero_golden_retriever_1793177482877.jpg',
  Mèo: '/assets/images/about_fluffy_cat_1793177483392.jpg',
  Chuột: '/assets/adoption/banh-quy-1.jpg',
  Thỏ: '/assets/adoption/tuyet-nhung-1.jpg',
};

export function normalizePetSpecies(raw?: string): PetSpecies {
  if (raw === 'Chó' || raw === 'Mèo' || raw === 'Chuột' || raw === 'Thỏ') {
    return raw;
  }
  if (raw && raw.toLowerCase().includes('hamster')) return 'Chuột';
  if (raw && raw.toLowerCase().includes('chuột')) return 'Chuột';
  if (raw && raw.toLowerCase().includes('thỏ')) return 'Thỏ';
  if (raw && raw.toLowerCase().includes('mèo')) return 'Mèo';
  return 'Chó';
}

export function getSpeciesSelectItems(lang: Language): Record<PetSpecies, string> {
  return {
    Chó: lang === 'vi' ? 'Chó' : 'Dog',
    Mèo: lang === 'vi' ? 'Mèo' : 'Cat',
    Chuột: lang === 'vi' ? 'Chuột' : 'Rodent',
    Thỏ: lang === 'vi' ? 'Thỏ' : 'Rabbit',
  };
}

export function toIsoDateValue(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return '';
}

export function computeAgeLabels(
  birthDateIso: string,
  fallbackVi: string,
  fallbackEn?: string
): { age: string; ageEn: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso)) {
    return { age: fallbackVi, ageEn: fallbackEn || fallbackVi };
  }
  const dob = new Date(`${birthDateIso}T00:00:00`);
  if (Number.isNaN(dob.getTime())) {
    return { age: fallbackVi, ageEn: fallbackEn || fallbackVi };
  }
  const now = new Date();
  const months =
    (now.getFullYear() - dob.getFullYear()) * 12 +
    (now.getMonth() - dob.getMonth());
  if (months < 1) {
    return { age: 'Dưới 1 tháng', ageEn: 'Under 1 month' };
  }
  if (months < 12) {
    return { age: `${months} tháng`, ageEn: `${months} months` };
  }
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  if (remMonths >= 6 && years < 3) {
    const halfYears = years + 0.5;
    return {
      age: `${halfYears} tuổi`,
      ageEn: `${halfYears} years old`,
    };
  }
  return {
    age: `${years} tuổi`,
    ageEn: years === 1 ? '1 year old' : `${years} years old`,
  };
}

