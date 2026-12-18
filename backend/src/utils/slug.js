/**
 * Chuẩn hóa chuỗi tiếng Việt sang URL slug an toàn & nhất quán
 */
export const slugify = (input) => {
  if (!input) return '';
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

export const SERVICE_CODE_TO_SLUG = {
  'SV-KHAM-TQ': 'kham-tong-quat',
  'SV-TIEM': 'tiem-phong-vaccine',
  'SV-TAY-GIUN': 'tay-giun-dinh-ky',
  'SV-XN': 'sieu-am-xet-nghiem',
  'SV-TAM': 'tam-ve-sinh',
  'SV-CAT-TIA': 'cat-tia-tao-kieu',
  'SV-SPA': 'spa-tam',
  'SV-TAI-MONG': 've-sinh-tai-mong',
};

export const SLUG_TO_SERVICE_CODE = Object.entries(SERVICE_CODE_TO_SLUG).reduce(
  (acc, [code, slug]) => {
    acc[slug] = code;
    return acc;
  },
  {}
);

export const getServiceSlug = (serviceCode, serviceName) => {
  if (serviceCode && SERVICE_CODE_TO_SLUG[String(serviceCode).toUpperCase()]) {
    return SERVICE_CODE_TO_SLUG[String(serviceCode).toUpperCase()];
  }
  return slugify(serviceName || serviceCode || '');
};

export default {
  slugify,
  SERVICE_CODE_TO_SLUG,
  SLUG_TO_SERVICE_CODE,
  getServiceSlug,
};
