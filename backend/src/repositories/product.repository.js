import { AppDataSource } from '../config/data-source.js';
import { slugify } from '../utils/slug.js';

const CATEGORY_KEY_TO_NAME = {
  food: 'Thức ăn',
  'thuc-an': 'Thức ăn',
  drink: 'Đồ uống & Dinh dưỡng',
  nutrition: 'Đồ uống & Dinh dưỡng',
  'do-uong-dinh-duong': 'Đồ uống & Dinh dưỡng',
  accessory: 'Phụ kiện',
  accessories: 'Phụ kiện',
  'phu-kien': 'Phụ kiện',
  care: 'Chăm sóc & Vệ sinh',
  hygiene: 'Chăm sóc & Vệ sinh',
  'cham-soc-ve-sinh': 'Chăm sóc & Vệ sinh',
  medicine: 'Thuốc thú y',
  rx: 'Thuốc thú y',
  'thuoc-thu-y': 'Thuốc thú y',
  vaccine: 'Vắc-xin',
  'vac-xin': 'Vắc-xin',
};

const parseSpeciesCodes = (raw) => {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
};

const normalizeSpeciesFilter = (species) => {
  if (!species) return null;
  const upper = String(species).trim().toUpperCase();
  if (upper === 'HAMSTER') return 'RODENT';
  if (['DOG', 'CAT', 'RODENT', 'RABBIT'].includes(upper)) return upper;
  const map = {
    CHO: 'DOG',
    MEO: 'CAT',
    CHUOT: 'RODENT',
    THO: 'RABBIT',
  };
  return map[slugify(species).toUpperCase()] || upper;
};

export const formatPublicProduct = (row, reviews = undefined) => {
  const id = Number(row.product_id);
  const price = Number(row.unit_price || 0);
  const rawOriginalPrice =
    row.original_price !== null && row.original_price !== undefined
      ? Number(row.original_price)
      : null;
  const hasDiscount = rawOriginalPrice !== null && rawOriginalPrice > price;
  const oldPrice = hasDiscount ? rawOriginalPrice : undefined;
  const discountPercent = hasDiscount
    ? Math.max(1, Math.round(((rawOriginalPrice - price) / rawOriginalPrice) * 100))
    : undefined;
  const stock = Number(row.stock_quantity || 0);
  const requiresRx = Boolean(row.requires_prescription);
  const ratingAvg =
    row.rating_avg !== null && row.rating_avg !== undefined
      ? Number(Number(row.rating_avg).toFixed(2))
      : 0;
  const reviewCount = Number(row.review_count || 0);
  const petTypes = parseSpeciesCodes(row.target_species_codes);

  return {
    id,
    product_id: id,
    slug: slugify(row.product_name || row.product_code || String(id)),
    sku: row.sku,
    product_code: row.product_code,
    name: row.product_name,
    product_name: row.product_name,
    price,
    unit_price: price,
    original_price: hasDiscount ? rawOriginalPrice : null,
    originalPrice: hasDiscount ? rawOriginalPrice : null,
    oldPrice,
    discountPercent,
    discount_percent: discountPercent ?? 0,
    category: row.category_name,
    category_name: row.category_name,
    product_category_id: Number(row.product_category_id),
    brand: row.brand || null,
    unit_name: row.unit_name,
    spec: row.unit_name,
    product_type: row.product_type,
    image: row.thumbnail_url || null,
    thumbnail_url: row.thumbnail_url || null,
    stock,
    stock_quantity: stock,
    requires_prescription: requiresRx,
    requiresPrescription: requiresRx,
    target_species_codes: row.target_species_codes || null,
    petTypes,
    description: row.description || null,
    rating: ratingAvg,
    rating_avg: ratingAvg,
    review_count: reviewCount,
    reviewCount,
    created_at: row.created_at,
    updated_at: row.updated_at,
    ...(reviews !== undefined ? { reviews } : {}),
  };
};

export const findPublicCategories = async (manager = null) => {
  const runner = manager || AppDataSource;
  const rows = await runner.query(
    `SELECT pc.product_category_id, pc.category_name, pc.description, pc.is_active,
            COUNT(CASE WHEN p.is_hidden = 0 THEN 1 END) AS product_count,
            COUNT(CASE WHEN p.is_hidden = 0 AND p.requires_prescription = 0 THEN 1 END) AS public_product_count
     FROM dbo.product_categories pc
     LEFT JOIN dbo.products p ON p.product_category_id = pc.product_category_id
     WHERE pc.is_active = 1
     GROUP BY pc.product_category_id, pc.category_name, pc.description, pc.is_active
     ORDER BY pc.product_category_id ASC`
  );

  return rows.map((row) => ({
    id: Number(row.product_category_id),
    product_category_id: Number(row.product_category_id),
    slug: slugify(row.category_name),
    category_name: row.category_name,
    name: row.category_name,
    description: row.description || null,
    is_active: Boolean(row.is_active),
    product_count: Number(row.product_count || 0),
    public_product_count: Number(row.public_product_count || 0),
  }));
};

export const findPublicProducts = async (
  {
    page = 1,
    limit = 20,
    category = null,
    product_category_id = null,
    species = null,
    search = '',
    sort = '',
    include_rx = undefined,
    in_stock = undefined,
    product_type = null,
  } = {},
  manager = null
) => {
  const runner = manager || AppDataSource;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (pageNum - 1) * limitNum;

  const excludeRxParam = include_rx === false || include_rx === 'false' || include_rx === '0' ? 1 : 0;
  const inStockFilter =
    in_stock === true || in_stock === 'true' || in_stock === '1'
      ? 1
      : in_stock === false || in_stock === 'false' || in_stock === '0'
        ? 0
        : null;
  const productTypeParam =
    product_type && String(product_type).trim() ? String(product_type).trim().toUpperCase() : null;
  const categoryIdParam =
    product_category_id !== null && product_category_id !== undefined && String(product_category_id) !== ''
      ? Number(product_category_id)
      : null;
  const rawCat = !categoryIdParam && category && String(category).trim() ? String(category).trim() : null;
  const mappedCatParam = rawCat ? CATEGORY_KEY_TO_NAME[rawCat.toLowerCase()] || rawCat : null;
  const mappedCatLikeParam = mappedCatParam ? `%${mappedCatParam}%` : null;
  const normalizedSpecies = normalizeSpeciesFilter(species);
  const speciesLikeParam =
    normalizedSpecies && normalizedSpecies !== 'ALL' ? `%,${normalizedSpecies},%` : null;
  const searchLikeParam = search && String(search).trim() ? `%${String(search).trim()}%` : null;
  const sortKey = String(sort || '').trim().toLowerCase();
  const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
  const safeLimit = Math.max(1, Math.trunc(Number(limitNum) || 20));

  const filterParams = [
    excludeRxParam,
    inStockFilter,
    productTypeParam,
    categoryIdParam,
    mappedCatParam,
    mappedCatLikeParam,
    speciesLikeParam,
    searchLikeParam,
  ];

  const countRows = await runner.query(
    `SELECT COUNT(1) AS total
     FROM dbo.products p
     INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
     WHERE p.in_clinic_catalog = 1
       AND p.is_hidden = 0
       AND (@0 = 0 OR p.requires_prescription = 0)
       AND (@1 IS NULL OR (@1 = 1 AND p.stock_quantity > 0) OR (@1 = 0 AND p.stock_quantity = 0))
       AND (@2 IS NULL OR p.product_type = @2)
       AND (@3 IS NULL OR p.product_category_id = @3)
       AND (@4 IS NULL OR pc.category_name = @4 OR pc.category_name LIKE @5)
       AND (@6 IS NULL OR (',' + REPLACE(ISNULL(p.target_species_codes, ''), ' ', '') + ',') LIKE @6)
       AND (
         @7 IS NULL
         OR p.product_name LIKE @7
         OR p.product_code LIKE @7
         OR p.sku LIKE @7
         OR p.brand LIKE @7
         OR p.description LIKE @7
       )`,
    filterParams
  );
  const totalItems = Number(countRows[0]?.total || 0);

  const rows = await runner.query(
    `SELECT p.product_id, p.sku, p.product_code, p.product_category_id, p.product_name,
            p.brand, p.unit_name, p.product_type, p.description, p.thumbnail_url,
            p.unit_price, p.original_price, p.requires_prescription, p.target_species_codes,
            p.stock_quantity, p.is_hidden, p.created_at, p.updated_at,
            pc.category_name,
            ISNULL(rev.rating_avg, 0) AS rating_avg,
            ISNULL(rev.review_count, 0) AS review_count
     FROM dbo.products p
     INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
     LEFT JOIN (
       SELECT product_id,
              AVG(CAST(rating AS FLOAT)) AS rating_avg,
              COUNT(1) AS review_count
       FROM dbo.product_reviews
       WHERE review_status = N'PUBLISHED'
       GROUP BY product_id
     ) rev ON rev.product_id = p.product_id
     WHERE p.in_clinic_catalog = 1
       AND p.is_hidden = 0
       AND (@0 = 0 OR p.requires_prescription = 0)
       AND (@1 IS NULL OR (@1 = 1 AND p.stock_quantity > 0) OR (@1 = 0 AND p.stock_quantity = 0))
       AND (@2 IS NULL OR p.product_type = @2)
       AND (@3 IS NULL OR p.product_category_id = @3)
       AND (@4 IS NULL OR pc.category_name = @4 OR pc.category_name LIKE @5)
       AND (@6 IS NULL OR (',' + REPLACE(ISNULL(p.target_species_codes, ''), ' ', '') + ',') LIKE @6)
       AND (
         @7 IS NULL
         OR p.product_name LIKE @7
         OR p.product_code LIKE @7
         OR p.sku LIKE @7
         OR p.brand LIKE @7
         OR p.description LIKE @7
       )
     ORDER BY
       CASE WHEN @8 = 'price_asc' THEN p.unit_price END ASC,
       CASE WHEN @8 = 'price_desc' THEN p.unit_price END DESC,
       CASE WHEN @8 = 'rating_desc' THEN ISNULL(rev.rating_avg, 0) END DESC,
       CASE WHEN @8 = 'rating_desc' THEN ISNULL(rev.review_count, 0) END DESC,
       CASE WHEN @8 = 'newest' THEN p.created_at END DESC,
       CASE WHEN @8 = 'newest' THEN p.product_id END DESC,
       p.product_id ASC
     OFFSET CAST(@9 AS INT) ROWS FETCH NEXT CAST(@10 AS INT) ROWS ONLY`,
    [...filterParams, sortKey, safeOffset, safeLimit]
  );

  return {
    items: rows.map((r) => formatPublicProduct(r)),
    page: pageNum,
    limit: limitNum,
    totalItems,
  };
};

export const findPublicProductByIdOrSlug = async (idOrSlug, manager = null) => {
  const runner = manager || AppDataSource;
  const raw = String(idOrSlug || '').trim();
  if (!raw) return null;

  let row = null;
  if (/^\d+$/.test(raw)) {
    const rows = await runner.query(
      `SELECT p.product_id, p.sku, p.product_code, p.product_category_id, p.product_name,
              p.brand, p.unit_name, p.product_type, p.description, p.thumbnail_url,
              p.unit_price, p.original_price, p.requires_prescription, p.target_species_codes,
              p.stock_quantity, p.is_hidden, p.created_at, p.updated_at,
              pc.category_name,
              ISNULL(rev.rating_avg, 0) AS rating_avg,
              ISNULL(rev.review_count, 0) AS review_count
       FROM dbo.products p
       INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
       LEFT JOIN (
         SELECT product_id,
                AVG(CAST(rating AS FLOAT)) AS rating_avg,
                COUNT(1) AS review_count
         FROM dbo.product_reviews
         WHERE review_status = N'PUBLISHED'
         GROUP BY product_id
       ) rev ON rev.product_id = p.product_id
       WHERE p.product_id = @0 AND p.is_hidden = 0 AND p.in_clinic_catalog = 1`,
      [Number(raw)]
    );
    row = rows?.[0] || null;
  } else {
    const directRows = await runner.query(
      `SELECT p.product_id, p.sku, p.product_code, p.product_category_id, p.product_name,
              p.brand, p.unit_name, p.product_type, p.description, p.thumbnail_url,
              p.unit_price, p.original_price, p.requires_prescription, p.target_species_codes,
              p.stock_quantity, p.is_hidden, p.created_at, p.updated_at,
              pc.category_name,
              ISNULL(rev.rating_avg, 0) AS rating_avg,
              ISNULL(rev.review_count, 0) AS review_count
       FROM dbo.products p
       INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
       LEFT JOIN (
         SELECT product_id,
                AVG(CAST(rating AS FLOAT)) AS rating_avg,
                COUNT(1) AS review_count
         FROM dbo.product_reviews
         WHERE review_status = N'PUBLISHED'
         GROUP BY product_id
       ) rev ON rev.product_id = p.product_id
       WHERE p.is_hidden = 0 AND p.in_clinic_catalog = 1
         AND (UPPER(p.product_code) = UPPER(@0) OR UPPER(p.sku) = UPPER(@0))`,
      [raw]
    );
    row = directRows?.[0] || null;

    if (!row) {
      const targetSlug = raw.toLowerCase();
      const allActive = await runner.query(
        `SELECT p.product_id, p.sku, p.product_code, p.product_category_id, p.product_name,
                p.brand, p.unit_name, p.product_type, p.description, p.thumbnail_url,
                p.unit_price, p.original_price, p.requires_prescription, p.target_species_codes,
                p.stock_quantity, p.is_hidden, p.created_at, p.updated_at,
                pc.category_name,
                ISNULL(rev.rating_avg, 0) AS rating_avg,
                ISNULL(rev.review_count, 0) AS review_count
         FROM dbo.products p
         INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
         LEFT JOIN (
           SELECT product_id,
                  AVG(CAST(rating AS FLOAT)) AS rating_avg,
                  COUNT(1) AS review_count
           FROM dbo.product_reviews
           WHERE review_status = N'PUBLISHED'
           GROUP BY product_id
         ) rev ON rev.product_id = p.product_id
         WHERE p.is_hidden = 0`
      );
      row =
        allActive.find(
          (item) => slugify(item.product_name || item.product_code) === targetSlug
        ) || null;
    }
  }

  if (!row) return null;

  const reviewRows = await runner.query(
    `SELECT pr.product_review_id, pr.shop_order_item_id, pr.product_id, pr.customer_id,
            pr.rating, pr.comment, pr.created_at,
            u.full_name AS customer_name, u.avatar_url AS customer_avatar
     FROM dbo.product_reviews pr
     INNER JOIN dbo.customers c ON c.customer_id = pr.customer_id
     INNER JOIN dbo.users u ON u.user_id = c.user_id
     WHERE pr.product_id = @0
       AND pr.review_status = N'PUBLISHED'
     ORDER BY pr.created_at DESC`,
    [Number(row.product_id)]
  );

  const reviews = reviewRows.map((rv) => ({
    product_review_id: Number(rv.product_review_id),
    id: Number(rv.product_review_id),
    product_id: Number(rv.product_id),
    customer_id: Number(rv.customer_id),
    customer_name: rv.customer_name,
    customer_avatar: rv.customer_avatar || null,
    rating: Number(rv.rating),
    comment: rv.comment || null,
    created_at: rv.created_at,
  }));

  return formatPublicProduct(row, reviews);
};

// Phương (ghép 18/12/2026): tìm sản phẩm theo id cho đơn thuốc / đề xuất kho,
// không lọc ẩn/hiển thị như bản public.
export const findProductById = async (productId, manager = null) => {
  const runner = manager || AppDataSource;
  const rows = await runner.query(
    `SELECT product_id, sku, product_code, product_category_id, product_name,
            brand, unit_name, unit_price, stock_quantity, is_hidden
     FROM dbo.products
     WHERE product_id = @0`,
    [Number(productId)]
  );
  return rows?.[0] || null;
};

export default {
  findPublicCategories,
  findPublicProducts,
  findPublicProductByIdOrSlug,
  formatPublicProduct,
  findProductById,
};
