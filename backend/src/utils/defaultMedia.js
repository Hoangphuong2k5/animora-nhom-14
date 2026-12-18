/**
 * Default local media pools for staff avatars and supplier product thumbnails
 * so newly created DB records never default to NULL or a single repeated placeholder.
 */

const STAFF_AVATAR_POOLS = {
  BS: [
    '/assets/staff/staff-bs01-tuan-anh.jpg',
    '/assets/staff/staff-bs02-dinh-thuy.jpg',
    '/assets/staff/staff-bs03-phuoc-toan.jpg',
    '/assets/staff/staff-bs04-nguyen-tuan-anh.jpg',
  ],
  NVCS: [
    '/assets/staff/staff-nvcs01-dinh-thuy.jpg',
    '/assets/staff/staff-nvcs02-tuan-anh.jpg',
  ],
  LT: ['/assets/staff/staff-lt01-dinh-thuy.jpg'],
  QL: ['/assets/staff/staff-ql01-manager.jpg'],
  AD: ['/assets/staff/staff-ad01-admin.jpg'],
};

const PRODUCT_FALLBACK_BY_TYPE = {
  MEDICINE: [
    '/assets/products/rx-synulox-250mg.png',
    '/assets/products/rx-metacam-15ml.png',
    '/assets/products/rx-prednisolone-5mg.png',
    '/assets/products/rx-baytril-50mg.png',
  ],
  VACCINE: [
    '/assets/products/vac-dog-7in1.png',
    '/assets/products/vac-cat-4in1.png',
    '/assets/products/vac-rabisin.png',
    '/assets/products/vac-nobivac-kc.png',
    '/assets/products/vac-feligen-5in1.png',
  ],
  HYGIENE: [
    '/assets/products/shampoo-oatmeal-lavender.png',
    '/assets/products/ear-eye-cleanser.png',
    '/assets/products/off-vemedim-antitick.png',
  ],
  ACCESSORIES: [
    '/assets/products/off-petcare-backpack.png',
    '/assets/products/off-petcare-feather-wand.png',
    '/assets/products/rope-chew-ball.png',
    '/assets/products/ceramic-double-bowl.png',
  ],
  FOOD: [
    '/assets/products/nutripet-organic-2kg.png',
    '/assets/products/royal-salmon-cat.png',
    '/assets/products/off-royal-urinary-cat.png',
    '/assets/products/off-royal-gastro-dog.png',
  ],
};

function stableHash(input) {
  const s = String(input || '');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function resolveDefaultStaffAvatar(roleCode, seedKey = '') {
  const pool = STAFF_AVATAR_POOLS[String(roleCode || '').toUpperCase()];
  if (!pool || pool.length === 0) return null;
  const idx = stableHash(seedKey) % pool.length;
  return pool[idx];
}

export function resolveDefaultSupplierThumbnail({ productType, categoryKey, productName }) {
  const type = String(productType || '').toUpperCase();
  const cat = String(categoryKey || '').toLowerCase();
  let pool = PRODUCT_FALLBACK_BY_TYPE.FOOD;
  if (type === 'VACCINE') {
    pool = PRODUCT_FALLBACK_BY_TYPE.VACCINE;
  } else if (type === 'MEDICINE') {
    pool = PRODUCT_FALLBACK_BY_TYPE.MEDICINE;
  } else if (cat === 'hygiene' || cat === 'care') {
    pool = PRODUCT_FALLBACK_BY_TYPE.HYGIENE;
  } else if (cat === 'accessories' || cat === 'toys') {
    pool = PRODUCT_FALLBACK_BY_TYPE.ACCESSORIES;
  }
  return pool[stableHash(productName) % pool.length];
}
