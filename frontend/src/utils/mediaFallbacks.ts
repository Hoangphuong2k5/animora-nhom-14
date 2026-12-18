/**
 * Shared SSOT media fallback resolvers for Animora frontend.
 * Prevents duplicate default avatars across staff, pets, and customers
 * and ensures all fallback paths point to verified local assets.
 */

export const STAFF_PORTRAITS = {
  bs01: '/assets/staff/staff-bs01-tuan-anh.jpg',
  bs02: '/assets/staff/staff-bs02-dinh-thuy.jpg',
  bs03: '/assets/staff/staff-bs03-phuoc-toan.jpg',
  bs04: '/assets/staff/staff-bs04-nguyen-tuan-anh.jpg',
  nvcs01: '/assets/staff/staff-nvcs01-dinh-thuy.jpg',
  nvcs02: '/assets/staff/staff-nvcs02-tuan-anh.jpg',
  lt01: '/assets/staff/staff-lt01-dinh-thuy.jpg',
  ql01: '/assets/staff/staff-ql01-manager.jpg',
  ad01: '/assets/staff/staff-ad01-admin.jpg',
} as const;

const VET_PORTRAIT_POOL = [
  STAFF_PORTRAITS.bs01,
  STAFF_PORTRAITS.bs02,
  STAFF_PORTRAITS.bs03,
  STAFF_PORTRAITS.bs04,
];

const CARE_PORTRAIT_POOL = [
  STAFF_PORTRAITS.nvcs01,
  STAFF_PORTRAITS.nvcs02,
];

const PET_POOL_BY_SPECIES = {
  DOG: [
    '/assets/images/hero_golden_retriever_1793177482877.jpg',
    '/assets/images/pet_spa_grooming_1793177484004.jpg',
    '/assets/images/adopt_french_bulldog_1793177483032.jpg',
    '/assets/images/hero_apricot_puppy_1793180428505.jpg',
    '/assets/adoption/dau-dau-1.jpg',
    '/assets/adoption/mat-mat-1.jpg',
    '/assets/adoption/kem-bo-1.jpg',
    '/assets/adoption/bong-xu-1.jpg',
    '/assets/adoption/dau-dau-2.jpg',
    '/assets/adoption/mat-mat-2.jpg',
    '/assets/adoption/kem-bo-2.jpg',
    '/assets/adoption/bong-xu-2.jpg',
    '/assets/adoption/dau-dau-3.jpg',
    '/assets/adoption/mat-mat-3.jpg',
    '/assets/adoption/kem-bo-3.jpg',
    '/assets/adoption/bong-xu-3.jpg',
    '/assets/adoption/dau-dau-4.jpg',
    '/assets/adoption/mat-mat-4.jpg',
    '/assets/adoption/kem-bo-4.jpg',
    '/assets/adoption/bong-xu-4.jpg',
    '/assets/images/waving_dog_asset_1793188269999.jpg',
  ],
  CAT: [
    '/assets/images/about_fluffy_cat_1793177483392.jpg',
    '/assets/images/auth_login_ragdoll.jpg',
    '/assets/adoption/bup-be-1.jpg',
    '/assets/adoption/me-den-1.jpg',
    '/assets/adoption/cam-mat-1.jpg',
    '/assets/images/tabby_waving_kitten_1793182648115.jpg',
    '/assets/adoption/bup-be-2.jpg',
    '/assets/adoption/me-den-2.jpg',
    '/assets/adoption/cam-mat-2.jpg',
    '/assets/adoption/bup-be-3.jpg',
    '/assets/adoption/me-den-3.jpg',
    '/assets/adoption/cam-mat-3.jpg',
    '/assets/adoption/bup-be-4.jpg',
    '/assets/adoption/me-den-4.jpg',
    '/assets/adoption/cam-mat-4.jpg',
    '/assets/images/peek_kitten_highres_1793182882613.jpg',
  ],
  RABBIT: [
    '/assets/adoption/tuyet-nhung-1.jpg',
    '/assets/aistudio/shop_promo_bunny.jpg',
    '/assets/adoption/tuyet-nhung-2.jpg',
    '/assets/adoption/tuyet-nhung-3.jpg',
    '/assets/adoption/tuyet-nhung-4.jpg',
  ],
  RODENT: [
    '/assets/adoption/banh-quy-1.jpg',
    '/assets/aistudio/shop_promo_hamster_centered.jpg',
    '/assets/adoption/banh-quy-2.jpg',
    '/assets/adoption/banh-quy-3.jpg',
    '/assets/adoption/banh-quy-4.jpg',
  ],
} as const;

function stableHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function resolveStaffAvatarFallback(params: {
  role?: 'vet' | 'care_staff' | 'care' | 'receptionist' | 'manager' | 'admin';
  staffCode?: string | null;
  staffId?: string | number | null;
  userId?: string | number | null;
  fullName?: string | null;
}): string {
  const code = String(params.staffCode || '').trim().toUpperCase();
  const name = String(params.fullName || '').trim().toLowerCase();

  if (code === 'BS01' || name.includes('nguyễn văn tuấn anh') && params.role === 'vet') {
    return STAFF_PORTRAITS.bs01;
  }
  if (code === 'BS02' || (name.includes('đình thùy') && params.role === 'vet')) {
    return STAFF_PORTRAITS.bs02;
  }
  if (code === 'BS03' || name.includes('phước toàn')) {
    return STAFF_PORTRAITS.bs03;
  }
  if (code === 'BS-776712' || name.includes('nguyễn tuấn anh')) {
    return STAFF_PORTRAITS.bs04;
  }
  if (code === 'NVCS01' || (name.includes('đình thùy') && (params.role === 'care_staff' || params.role === 'care'))) {
    return STAFF_PORTRAITS.nvcs01;
  }
  if (code === 'NVCS02' || (name.includes('nguyễn văn tuấn anh') && (params.role === 'care_staff' || params.role === 'care'))) {
    return STAFF_PORTRAITS.nvcs02;
  }
  if (code === 'LT01' || params.role === 'receptionist') {
    return STAFF_PORTRAITS.lt01;
  }
  if (code === 'QL01' || params.role === 'manager') {
    return STAFF_PORTRAITS.ql01;
  }
  if (params.role === 'admin') {
    return STAFF_PORTRAITS.ad01;
  }

  const seed = String(
    params.staffId || params.userId || params.staffCode || params.fullName || 'animora-staff'
  );
  if (params.role === 'care_staff' || params.role === 'care') {
    return CARE_PORTRAIT_POOL[stableHash(seed) % CARE_PORTRAIT_POOL.length];
  }
  return VET_PORTRAIT_POOL[stableHash(seed) % VET_PORTRAIT_POOL.length];
}

export function normalizeMediaSpeciesKey(rawSpecies?: string | null): 'DOG' | 'CAT' | 'RABBIT' | 'RODENT' {
  const s = String(rawSpecies || '').trim().toLowerCase();
  if (s === 'cat' || s.includes('mèo')) return 'CAT';
  if (s === 'rabbit' || s.includes('thỏ')) return 'RABBIT';
  if (s === 'rodent' || s === 'hamster' || s.includes('chuột')) return 'RODENT';
  return 'DOG';
}

export function resolvePetSpeciesFallback(
  species?: string | null,
  seedKey?: string | number | null
): string {
  const key = normalizeMediaSpeciesKey(species);
  const pool = PET_POOL_BY_SPECIES[key];
  const seed = String(seedKey ?? '').trim();
  if (!seed) return pool[0];
  return pool[stableHash(seed) % pool.length];
}
