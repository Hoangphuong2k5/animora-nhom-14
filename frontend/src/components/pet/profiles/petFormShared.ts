import type { Gender, Language, PetSpecies } from '@/types';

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

export const FALLBACK_BREEDS_BY_SPECIES: Record<PetSpecies, readonly string[]> = {
  Chó: [
    'Poodle',
    'Corgi',
    'Golden Retriever',
    'Husky',
    'Shiba Inu',
    'Samoyed',
    'Pomeranian',
    'Chihuahua',
    'Bull Pháp',
    'Pug',
    'Phú Quốc',
    'Chó lai',
  ],
  Mèo: [
    'Anh lông ngắn',
    'Scottish Fold',
    'Ba Tư',
    'Munchkin',
    'Maine Coon',
    'Ragdoll',
    'Mèo Mỹ lông ngắn',
    'Xiêm',
    'Mèo ta/lai',
  ],
  Chuột: [
    'Hamster Bear',
    'Hamster Robo',
    'Hamster Winter White',
    'Hamster Syrian',
    'Chuột lang (Guinea Pig)',
  ],
  Thỏ: [
    'Thỏ Hà Lan (Holland Lop)',
    'Thỏ Mini Lop',
    'Thỏ sư tử (Lionhead)',
    'Thỏ Minirex',
    'Thỏ ta',
  ],
};

export const BREED_PLACEHOLDERS_BY_SPECIES: Record<
  PetSpecies,
  { vi: string; en: string }
> = {
  Chó: {
    vi: 'VD: Corgi, Poodle, Golden...',
    en: 'e.g. Corgi, Poodle, Golden Retriever...',
  },
  Mèo: {
    vi: 'VD: Anh lông ngắn, Scottish Fold...',
    en: 'e.g. British Shorthair, Scottish Fold...',
  },
  Chuột: {
    vi: 'VD: Hamster Bear, Chuột lang...',
    en: 'e.g. Syrian Hamster, Guinea Pig...',
  },
  Thỏ: {
    vi: 'VD: Thỏ Holland Lop, Thỏ sư tử...',
    en: 'e.g. Holland Lop, Lionhead...',
  },
};

export const ACCEPTED_PET_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const MAX_PET_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

export function isDefaultSpeciesPhoto(url?: string | null): boolean {
  if (!url) return true;
  return Object.values(DEFAULT_SPECIES_PHOTOS).includes(url);
}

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

export function getGenderSelectItems(lang: Language): Record<Gender, string> {
  return {
    Cái: lang === 'vi' ? 'Cái' : 'Female',
    Đực: lang === 'vi' ? 'Đực' : 'Male',
  };
}

export function validatePetImageFile(
  file: File,
  lang: Language
): { valid: boolean; error?: string } {
  const mime = (file.type || '').toLowerCase();
  const isAllowedMime =
    mime.startsWith('image/') &&
    (ACCEPTED_PET_IMAGE_MIME_TYPES as readonly string[]).includes(mime);

  if (!isAllowedMime) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Chỉ hỗ trợ ảnh định dạng JPG, PNG, WEBP hoặc GIF.'
          : 'Only JPG, PNG, WEBP, or GIF images are supported.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Tệp ảnh trống hoặc không đọc được.'
          : 'The selected image file is empty.',
    };
  }

  if (file.size > MAX_PET_IMAGE_BYTES) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Ảnh vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhẹ hơn.'
          : 'Image exceeds the 5MB limit. Please choose a smaller file.',
    };
  }

  return { valid: true };
}

/**
 * Resize large camera photos (e.g. > 1200px or > 1.5MB) to a crisp max 1024px JPEG
 * so uploads stay fast and lightweight; keeps GIF animations and small photos untouched.
 */
export async function preparePetImageForUpload(file: File): Promise<Blob> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    file.type === 'image/gif' ||
    file.size <= 1.2 * 1024 * 1024
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const maxEdge = 1024;
    const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, width, height);

    const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputMime, 0.86)
    );

    if (blob && blob.size > 0 && blob.size < file.size) {
      return blob;
    }
    return file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
