// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';
import {
  ServiceCategoryEntity,
  ServiceEntity,
  ServicePriceEntity,
  WeightTierEntity,
} from '../entities/service.entity.js';
import { getServiceSlug, SLUG_TO_SERVICE_CODE } from '../utils/slug.js';

export const inferServiceKind = (categoryName) => {
  if (!categoryName) return 'CARE';
  const upper = String(categoryName).toUpperCase();
  if (upper.includes('KHÁM') || upper.includes('ĐIỀU TRỊ') || upper.includes('TIÊM') || upper.includes('Y TẾ') || upper.includes('MEDICAL')) {
    return 'MEDICAL';
  }
  return 'CARE';
};

/**
 * 📌 CHỖ NÀY LÀM GÌ: Format dữ liệu dịch vụ chuẩn cho Frontend
 */
export const hydrateServiceRow = (row, prices = [], ratingSummary = null, reviews = undefined) => {
  if (!row) return null;
  const id = Number(row.service_id ?? row.id);
  const name = row.service_name ?? row.name;
  const categoryName = row.category_name ?? row.category ?? null;
  const categoryId = Number(row.service_category_id ?? row.categoryId ?? 0);
  const duration = Number(row.duration_minutes ?? row.duration ?? 30);
  const isWeightBased = Boolean(row.is_weight_based);
  const kind = (row.service_kind || inferServiceKind(categoryName)).toUpperCase();
  const slug = getServiceSlug(row.service_code, name);

  // Tính giá min/max hiển thị nếu có bảng giá
  let minPrice = null;
  let maxPrice = null;
  if (Array.isArray(prices) && prices.length > 0) {
    const numericPrices = prices.map((p) => Number(p.price)).filter((p) => !isNaN(p));
    if (numericPrices.length > 0) {
      minPrice = Math.min(...numericPrices);
      maxPrice = Math.max(...numericPrices);
    }
  }

  const basePrice = minPrice !== null ? minPrice : Number(row.base_price ?? 0);
  const ratingAvg = ratingSummary ? Number(Number(ratingSummary.rating_avg || 0).toFixed(2)) : 0;
  const reviewCount = ratingSummary ? Number(ratingSummary.review_count || 0) : 0;

  return {
    id,
    service_id: id,
    serviceId: id,
    service_code: row.service_code,
    serviceCode: row.service_code,
    slug,
    name,
    service_name: name,
    serviceName: name,
    description: row.description || null,
    thumbnail_url: row.thumbnail_url || null,
    thumbnailUrl: row.thumbnail_url || null,
    image: row.thumbnail_url || null,
    service_category_id: categoryId,
    serviceCategoryId: categoryId,
    category: categoryName,
    category_name: categoryName,
    categoryName: categoryName,
    service_kind: kind,
    serviceKind: kind,
    is_weight_based: isWeightBased,
    isWeightBased,
    duration_minutes: duration,
    durationMinutes: duration,
    duration,
    price: basePrice,
    base_price: basePrice,
    basePrice: basePrice,
    min_price: minPrice,
    max_price: maxPrice,
    prices: Array.isArray(prices) ? prices : [],
    rating_avg: ratingAvg,
    review_count: reviewCount,
    ...(reviews !== undefined ? { reviews } : {}),
    allow_postpay: kind === 'MEDICAL', // Dịch vụ khám cho phép trả sau nếu KH không bị khóa
    allow_pay_later: kind === 'MEDICAL',
    is_active: Boolean(row.is_active),
    isActive: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

/**
 * 📌 Lấy danh sách dịch vụ kèm phân trang, tìm kiếm, lọc danh mục (CSDL thật v1.5)
 */
export const findServicesPaginated = async ({
  page = 1,
  limit = 20,
  search = '',
  category = null,
  service_category_id = null,
  service_kind = null,
  species_id = null,
  is_active = undefined,
  include_inactive = false,
} = {}, manager = null) => {
  const runner = manager || AppDataSource;
  const safePage = Math.max(1, Math.trunc(Number(page) || 1));
  const safeLimit = Math.max(1, Math.trunc(Number(limit) || 20));
  const safeOffset = (safePage - 1) * safeLimit;

  let activeFilter = null;
  if (!include_inactive) {
    activeFilter = is_active === false ? 0 : 1;
  } else if (is_active === true) {
    activeFilter = 1;
  } else if (is_active === false) {
    activeFilter = 0;
  }

  const searchParam = search && String(search).trim() ? `%${String(search).trim()}%` : null;
  const categoryIdParam = service_category_id ? Number(service_category_id) : null;
  const categoryNameParam = !categoryIdParam && category && String(category).trim() ? String(category).trim() : null;
  const serviceKindParam =
    service_kind && String(service_kind).trim() ? String(service_kind).trim().toUpperCase() : null;

  const filterParams = [
    activeFilter,
    searchParam,
    categoryIdParam,
    categoryNameParam,
    serviceKindParam,
  ];

  const countSql = `
    SELECT COUNT(1) AS total
    FROM dbo.services s
    INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
    WHERE (@0 IS NULL OR s.is_active = @0)
      AND (@1 IS NULL OR s.service_name LIKE @1 OR s.service_code LIKE @1 OR c.category_name LIKE @1)
      AND (@2 IS NULL OR s.service_category_id = @2)
      AND (@3 IS NULL OR c.category_name = @3)
      AND (@4 IS NULL OR s.service_kind = @4)
  `;
  const countRes = await runner.query(countSql, filterParams);
  const totalItems = Number(countRes[0]?.total || 0);

  const querySql = `
    SELECT s.service_id, s.service_category_id, s.service_code, s.service_name, s.description, s.thumbnail_url,
           s.service_kind, s.is_weight_based, s.duration_minutes, s.is_active, s.created_at, s.updated_at,
           c.category_name
    FROM dbo.services s
    INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
    WHERE (@0 IS NULL OR s.is_active = @0)
      AND (@1 IS NULL OR s.service_name LIKE @1 OR s.service_code LIKE @1 OR c.category_name LIKE @1)
      AND (@2 IS NULL OR s.service_category_id = @2)
      AND (@3 IS NULL OR c.category_name = @3)
      AND (@4 IS NULL OR s.service_kind = @4)
    ORDER BY s.service_id ASC
    OFFSET CAST(@5 AS INT) ROWS FETCH NEXT CAST(@6 AS INT) ROWS ONLY
  `;

  const rows = await runner.query(querySql, [...filterParams, safeOffset, safeLimit]);

  // Lấy giá & thống kê đánh giá kèm theo cho danh sách dịch vụ (100% Static SQL)
  const serviceIds = rows.map((r) => Number(r.service_id));
  const pricesMap = new Map();
  const ratingMap = new Map();

  if (serviceIds.length > 0) {
    const idListCsv = serviceIds.join(',');
    const speciesIdParam = species_id ? Number(species_id) : null;

    const pricesSql = `
      SELECT sp.service_price_id, sp.service_id, sp.species_id, sp.weight_tier_id, sp.price,
             spec.species_code, spec.species_name,
             wt.tier_name, wt.min_weight_kg, wt.max_weight_kg, wt.sort_order
      FROM dbo.service_prices sp
      INNER JOIN STRING_SPLIT(@0, ',') ids ON sp.service_id = TRY_CAST(ids.value AS BIGINT)
      INNER JOIN dbo.pet_species spec ON spec.species_id = sp.species_id
      LEFT JOIN dbo.weight_tiers wt ON wt.weight_tier_id = sp.weight_tier_id
      WHERE sp.is_active = 1
        AND (@1 IS NULL OR sp.species_id = @1)
      ORDER BY sp.species_id ASC, wt.sort_order ASC
    `;
    const priceRows = await runner.query(pricesSql, [idListCsv, speciesIdParam]);
    for (const pr of priceRows) {
      const sId = Number(pr.service_id);
      if (!pricesMap.has(sId)) pricesMap.set(sId, []);
      pricesMap.get(sId).push({
        ...pr,
        service_price_id: Number(pr.service_price_id),
        service_id: Number(pr.service_id),
        species_id: Number(pr.species_id),
        weight_tier_id: pr.weight_tier_id !== null ? Number(pr.weight_tier_id) : null,
        price: Number(pr.price),
        min_weight_kg: pr.min_weight_kg !== null ? Number(pr.min_weight_kg) : null,
        max_weight_kg: pr.max_weight_kg !== null ? Number(pr.max_weight_kg) : null,
        sort_order: pr.sort_order !== null ? Number(pr.sort_order) : null,
      });
    }

    const ratingSql = `
      SELECT x.service_id,
             AVG(CAST(x.rating AS FLOAT)) AS rating_avg,
             COUNT(1) AS review_count
      FROM (
        SELECT DISTINCT ai.service_id, sr.review_id, sr.rating
        FROM dbo.service_reviews sr
        INNER JOIN dbo.appointment_items ai ON ai.appointment_id = sr.appointment_id
        INNER JOIN STRING_SPLIT(@0, ',') ids ON ai.service_id = TRY_CAST(ids.value AS BIGINT)
        WHERE sr.review_status = N'PUBLISHED'
      ) x
      GROUP BY x.service_id
    `;
    const ratingRows = await runner.query(ratingSql, [idListCsv]);
    for (const rr of ratingRows) {
      ratingMap.set(Number(rr.service_id), rr);
    }
  }

  const items = rows.map((r) =>
    hydrateServiceRow(
      r,
      pricesMap.get(Number(r.service_id)) || [],
      ratingMap.get(Number(r.service_id)) || null
    )
  );
  return { items, totalItems };
};

/**
 * 📌 Lấy chi tiết dịch vụ theo ID, service_code hoặc slug kèm bảng giá & đánh giá
 */
export const findServiceById = async (idOrSlug, speciesId = null, manager = null) => {
  const runner = manager || AppDataSource;
  const raw = String(idOrSlug || '').trim();
  if (!raw) return null;

  let serviceRow = null;
  if (/^\d+$/.test(raw)) {
    const rows = await runner.query(
      `SELECT s.service_id, s.service_category_id, s.service_code, s.service_name, s.description, s.thumbnail_url,
              s.service_kind, s.is_weight_based, s.duration_minutes, s.is_active, s.created_at, s.updated_at,
              c.category_name
       FROM dbo.services s
       INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
       WHERE s.service_id = @0`,
      [Number(raw)]
    );
    serviceRow = rows?.[0] || null;
  } else {
    const lower = raw.toLowerCase();
    const mappedCode = SLUG_TO_SERVICE_CODE[lower] || raw.toUpperCase();
    const byCodeRows = await runner.query(
      `SELECT s.service_id, s.service_category_id, s.service_code, s.service_name, s.description, s.thumbnail_url,
              s.service_kind, s.is_weight_based, s.duration_minutes, s.is_active, s.created_at, s.updated_at,
              c.category_name
       FROM dbo.services s
       INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
       WHERE UPPER(s.service_code) = @0`,
      [mappedCode]
    );
    serviceRow = byCodeRows?.[0] || null;

    if (!serviceRow) {
      const allRows = await runner.query(
        `SELECT s.service_id, s.service_category_id, s.service_code, s.service_name, s.description, s.thumbnail_url,
                s.service_kind, s.is_weight_based, s.duration_minutes, s.is_active, s.created_at, s.updated_at,
                c.category_name
         FROM dbo.services s
         INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id`
      );
      serviceRow =
        allRows.find((r) => getServiceSlug(r.service_code, r.service_name) === lower) || null;
    }
  }

  if (!serviceRow) return null;

  const resolvedId = Number(serviceRow.service_id);
  const speciesIdParam = speciesId ? Number(speciesId) : null;

  const [rawPrices, rawReviews] = await Promise.all([
    runner.query(
      `SELECT sp.service_price_id, sp.service_id, sp.species_id, sp.weight_tier_id, sp.price,
              spec.species_code, spec.species_name,
              wt.tier_name, wt.min_weight_kg, wt.max_weight_kg, wt.sort_order
       FROM dbo.service_prices sp
       INNER JOIN dbo.pet_species spec ON spec.species_id = sp.species_id
       LEFT JOIN dbo.weight_tiers wt ON wt.weight_tier_id = sp.weight_tier_id
       WHERE sp.service_id = @0
         AND sp.is_active = 1
         AND (@1 IS NULL OR sp.species_id = @1)
       ORDER BY sp.species_id ASC, wt.sort_order ASC`,
      [resolvedId, speciesIdParam]
    ),
    runner.query(
      `SELECT sr.review_id, sr.appointment_id, sr.customer_id, sr.staff_user_id,
              sr.rating, sr.comment, sr.created_at,
              cu.full_name AS customer_name, cu.avatar_url AS customer_avatar,
              su.full_name AS staff_name,
              p.pet_name
       FROM dbo.service_reviews sr
       INNER JOIN dbo.customers c ON c.customer_id = sr.customer_id
       INNER JOIN dbo.users cu ON cu.user_id = c.user_id
       INNER JOIN dbo.appointments a ON a.appointment_id = sr.appointment_id
       LEFT JOIN dbo.pets p ON p.pet_id = a.pet_id
       LEFT JOIN dbo.users su ON su.user_id = sr.staff_user_id
       WHERE sr.review_status = N'PUBLISHED'
         AND EXISTS (
           SELECT 1 FROM dbo.appointment_items ai
           WHERE ai.appointment_id = sr.appointment_id AND ai.service_id = @0
         )
       ORDER BY sr.created_at DESC`,
      [resolvedId]
    ),
  ]);

  const prices = rawPrices.map((pr) => ({
    ...pr,
    service_price_id: Number(pr.service_price_id),
    service_id: Number(pr.service_id),
    species_id: Number(pr.species_id),
    weight_tier_id: pr.weight_tier_id !== null ? Number(pr.weight_tier_id) : null,
    price: Number(pr.price),
    min_weight_kg: pr.min_weight_kg !== null ? Number(pr.min_weight_kg) : null,
    max_weight_kg: pr.max_weight_kg !== null ? Number(pr.max_weight_kg) : null,
    sort_order: pr.sort_order !== null ? Number(pr.sort_order) : null,
  }));

  const reviews = rawReviews.map((rv) => ({
    review_id: Number(rv.review_id),
    appointment_id: Number(rv.appointment_id),
    customer_id: Number(rv.customer_id),
    customer_name: rv.customer_name,
    customer_avatar: rv.customer_avatar || null,
    staff_user_id: rv.staff_user_id ? Number(rv.staff_user_id) : null,
    staff_name: rv.staff_name || null,
    pet_name: rv.pet_name || null,
    rating: Number(rv.rating),
    comment: rv.comment || null,
    created_at: rv.created_at,
  }));

  const ratingSummary =
    reviews.length > 0
      ? {
          rating_avg:
            reviews.reduce((sum, item) => sum + Number(item.rating), 0) / reviews.length,
          review_count: reviews.length,
        }
      : { rating_avg: 0, review_count: 0 };

  return hydrateServiceRow(serviceRow, prices, ratingSummary, reviews);
};

/**
 * 📌 Lấy toàn bộ 13 hạng cân theo loài (dbo.weight_tiers + dbo.pet_species)
 */
export const findWeightTiers = async ({ species_id = null, species_code = null } = {}, manager = null) => {
  const runner = manager || AppDataSource;
  const speciesIdParam = species_id ? Number(species_id) : null;
  const speciesCodeParam =
    species_code && String(species_code).trim() ? String(species_code).trim().toUpperCase() : null;

  const rows = await runner.query(
    `SELECT wt.weight_tier_id, wt.species_id, ps.species_code, ps.species_name,
            wt.tier_name, wt.min_weight_kg, wt.max_weight_kg, wt.sort_order, wt.is_active
     FROM dbo.weight_tiers wt
     INNER JOIN dbo.pet_species ps ON ps.species_id = wt.species_id
     WHERE wt.is_active = 1
       AND ps.is_active = 1
       AND (@0 IS NULL OR wt.species_id = @0)
       AND (@1 IS NULL OR ps.species_code = @1)
     ORDER BY wt.species_id ASC, wt.sort_order ASC`,
    [speciesIdParam, speciesCodeParam]
  );

  return rows.map((r) => ({
    weight_tier_id: Number(r.weight_tier_id),
    species_id: Number(r.species_id),
    species_code: r.species_code,
    species_name: r.species_name,
    tier_name: r.tier_name,
    min_weight_kg: Number(r.min_weight_kg),
    max_weight_kg: r.max_weight_kg !== null ? Number(r.max_weight_kg) : null,
    sort_order: Number(r.sort_order),
    is_active: Boolean(r.is_active),
  }));
};

/**
 * 📌 Lấy tất cả danh mục dịch vụ đang hoạt động
 */
export const findAllCategories = async (manager = null) => {
  const runner = manager || AppDataSource;
  return await runner.query(
    `SELECT service_category_id, category_name, description, is_active
     FROM dbo.service_categories
     WHERE is_active = 1
     ORDER BY service_category_id ASC`
  );
};

/**
 * 📌 Tính giá chính xác cho một dịch vụ dựa vào loài và cân nặng (Module 4 v1.5)
 */
export const calculateServicePrice = async (serviceId, speciesId, weightKg = null, manager = null) => {
  const runner = manager || AppDataSource;
  const serviceRows = await runner.query(
    `SELECT service_id, is_weight_based FROM dbo.services WHERE service_id = @0`,
    [Number(serviceId)]
  );

  if (!serviceRows || serviceRows.length === 0) return 0;
  const isWeightBased = Boolean(serviceRows[0].is_weight_based);

  if (!isWeightBased || weightKg === null || weightKg === undefined) {
    // Giá cố định (không phụ thuộc cân nặng)
    const priceRows = await runner.query(
      `SELECT TOP 1 price FROM dbo.service_prices
       WHERE service_id = @0 AND species_id = @1 AND weight_tier_id IS NULL AND is_active = 1`,
      [Number(serviceId), Number(speciesId)]
    );
    return priceRows.length > 0 ? Number(priceRows[0].price) : 0;
  }

  // Giá tính theo hạng cân: Tìm hạng cân phù hợp
  const tierRows = await runner.query(
    `SELECT TOP 1 weight_tier_id FROM dbo.weight_tiers
     WHERE species_id = @0 AND is_active = 1
       AND min_weight_kg <= @1
       AND (max_weight_kg IS NULL OR @1 < max_weight_kg)
     ORDER BY sort_order ASC`,
    [Number(speciesId), Number(weightKg)]
  );

  if (tierRows.length === 0) return 0;

  const tierId = Number(tierRows[0].weight_tier_id);
  const priceRows = await runner.query(
    `SELECT TOP 1 price FROM dbo.service_prices
     WHERE service_id = @0 AND species_id = @1 AND weight_tier_id = @2 AND is_active = 1`,
    [Number(serviceId), Number(speciesId), tierId]
  );

  return priceRows.length > 0 ? Number(priceRows[0].price) : 0;
};

export const findById = findServiceById;

export const findByName = async (name, manager = null) => {
  const runner = manager || AppDataSource;
  const rows = await runner.query(
    `SELECT s.service_id, s.service_category_id, s.service_code, s.service_name, s.description,
            s.service_kind, s.is_weight_based, s.duration_minutes, s.is_active, s.created_at, s.updated_at,
            c.category_name
     FROM dbo.services s
     INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
     WHERE s.service_name = @0`,
    [String(name).trim()]
  );
  return rows.length > 0 ? hydrateServiceRow(rows[0]) : null;
};

const syncServicePricesMatrix = async (
  serviceId,
  { isWeightBased = false, prices = null, flatPrice = undefined, updatedByUserId = null },
  runner
) => {
  if (Array.isArray(prices) && prices.length > 0) {
    const [speciesRows, tierRows] = await Promise.all([
      runner.query(`SELECT species_id, species_code FROM dbo.pet_species WHERE is_active = 1`),
      runner.query(`SELECT weight_tier_id, species_id, sort_order FROM dbo.weight_tiers WHERE is_active = 1`),
    ]);
    const speciesByCode = new Map(
      (speciesRows || []).map((s) => [String(s.species_code).toUpperCase(), Number(s.species_id)])
    );
    const tierBySpeciesOrder = new Map(
      (tierRows || []).map((t) => [`${Number(t.species_id)}:${Number(t.sort_order)}`, Number(t.weight_tier_id)])
    );

    // Tạm tắt các dòng giá cũ để tránh xung đột unique index (ux_service_prices_fixed / ux_service_prices_weighted)
    await runner.query(
      `UPDATE dbo.service_prices SET is_active = 0, updated_at = SYSDATETIME() WHERE service_id = @0 AND is_active = 1`,
      [Number(serviceId)]
    );

    const seenKeys = new Set();
    for (const entry of prices) {
      const speciesId = entry.species_id
        ? Number(entry.species_id)
        : speciesByCode.get(String(entry.species_code || '').toUpperCase());
      if (!speciesId) continue;

      let weightTierId = null;
      if (isWeightBased) {
        if (entry.weight_tier_id) {
          weightTierId = Number(entry.weight_tier_id);
        } else if (entry.sort_order) {
          weightTierId = tierBySpeciesOrder.get(`${speciesId}:${Number(entry.sort_order)}`) ?? null;
        }
        if (!weightTierId) continue;
      }

      const dedupKey = `${speciesId}:${weightTierId ?? 'NULL'}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      const priceNum = Math.max(0, Number(entry.price ?? 0));
      const existing = weightTierId === null
        ? await runner.query(
            `SELECT TOP 1 service_price_id FROM dbo.service_prices WHERE service_id = @0 AND species_id = @1 AND weight_tier_id IS NULL`,
            [Number(serviceId), speciesId]
          )
        : await runner.query(
            `SELECT TOP 1 service_price_id FROM dbo.service_prices WHERE service_id = @0 AND species_id = @1 AND weight_tier_id = @2`,
            [Number(serviceId), speciesId, weightTierId]
          );

      if (existing?.length > 0) {
        await runner.query(
          `UPDATE dbo.service_prices
           SET price = @1, is_active = 1, updated_by_user_id = @2, updated_at = SYSDATETIME()
           WHERE service_price_id = @0`,
          [Number(existing[0].service_price_id), priceNum, updatedByUserId ? Number(updatedByUserId) : null]
        );
      } else {
        await runner.query(
          `INSERT INTO dbo.service_prices (service_id, species_id, weight_tier_id, price, is_active, updated_by_user_id, updated_at)
           VALUES (@0, @1, @2, @3, 1, @4, SYSDATETIME())`,
          [Number(serviceId), speciesId, weightTierId, priceNum, updatedByUserId ? Number(updatedByUserId) : null]
        );
      }
    }
    return;
  }

  // Fallback legacy flat price khi caller chỉ truyền `price`
  if (flatPrice !== undefined && flatPrice !== null && Number(flatPrice) >= 0) {
    const existingPrices = await runner.query(
      `SELECT service_price_id FROM dbo.service_prices WHERE service_id = @0 AND is_active = 1`,
      [Number(serviceId)]
    );
    if (existingPrices?.length > 0) {
      await runner.query(
        `UPDATE dbo.service_prices SET price = @1, updated_by_user_id = COALESCE(@2, updated_by_user_id), updated_at = SYSDATETIME() WHERE service_id = @0 AND is_active = 1`,
        [Number(serviceId), Number(flatPrice), updatedByUserId ? Number(updatedByUserId) : null]
      );
    } else {
      const speciesRows = await runner.query(
        `SELECT species_id FROM dbo.pet_species WHERE is_active = 1 ORDER BY species_id ASC`
      );
      for (const sp of speciesRows || []) {
        await runner.query(
          `INSERT INTO dbo.service_prices (service_id, species_id, weight_tier_id, price, is_active, updated_by_user_id, updated_at)
           VALUES (@0, @1, NULL, @2, 1, @3, SYSDATETIME())`,
          [Number(serviceId), Number(sp.species_id), Number(flatPrice), updatedByUserId ? Number(updatedByUserId) : null]
        );
      }
    }
  }
};

export const createService = async (data, manager = null) => {
  const runner = manager || AppDataSource;
  const code = data.service_code || `SV-${Date.now().toString().slice(-6)}`;
  let categoryId = data.service_category_id ? Number(data.service_category_id) : null;
  if (!categoryId && data.category) {
    const catRows = await runner.query(
      `SELECT TOP 1 service_category_id FROM dbo.service_categories WHERE category_name = @0`,
      [String(data.category).trim()]
    );
    if (catRows?.length > 0) categoryId = Number(catRows[0].service_category_id);
  }
  if (!categoryId) {
    const kindUpper = String(data.service_kind || 'CARE').toUpperCase();
    const fallbackCats = await runner.query(
      `SELECT TOP 1 service_category_id
       FROM dbo.service_categories
       ORDER BY CASE WHEN category_name LIKE @0 THEN 0 ELSE 1 END, service_category_id ASC`,
      [kindUpper === 'MEDICAL' ? '%Y tế%' : '%Spa%']
    );
    if (!fallbackCats?.length) {
      throw new Error('Không tìm thấy danh mục dịch vụ hợp lệ trong dbo.service_categories.');
    }
    categoryId = Number(fallbackCats[0].service_category_id);
  }

  const isWeightBased = Boolean(data.is_weight_based);
  const cleanThumb =
    data.thumbnail_url !== undefined && data.thumbnail_url !== null && String(data.thumbnail_url).trim()
      ? String(data.thumbnail_url).trim()
      : null;
  const insertSql = `
    INSERT INTO dbo.services (
      service_category_id, service_code, service_name, description, thumbnail_url,
      service_kind, is_weight_based, duration_minutes, is_active, updated_by_user_id,
      created_at, updated_at
    )
    OUTPUT INSERTED.service_id
    VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, SYSDATETIME(), SYSDATETIME())
  `;
  const result = await runner.query(insertSql, [
    categoryId,
    code,
    data.name || data.service_name,
    data.description || null,
    cleanThumb,
    (data.service_kind || 'CARE').toUpperCase(),
    isWeightBased ? 1 : 0,
    Number(data.duration_minutes || data.duration_min || 30),
    data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1,
    data.updated_by_user_id ? Number(data.updated_by_user_id) : null,
  ]);
  const newId = Number(result[0]?.service_id);

  await syncServicePricesMatrix(
    newId,
    {
      isWeightBased,
      prices: Array.isArray(data.prices) ? data.prices : null,
      flatPrice: data.price ?? data.base_price,
      updatedByUserId: data.updated_by_user_id || null,
    },
    runner
  );

  return await findServiceById(newId, null, manager);
};

export const updateService = async (serviceId, patch, manager = null) => {
  const runner = manager || AppDataSource;
  const hasName = Boolean(patch.name || patch.service_name);
  const hasDesc = patch.description !== undefined;
  const hasThumb = patch.thumbnail_url !== undefined;
  const cleanThumb =
    hasThumb && patch.thumbnail_url !== null && String(patch.thumbnail_url).trim()
      ? String(patch.thumbnail_url).trim()
      : null;
  const hasDuration = patch.duration_minutes !== undefined || patch.duration_min !== undefined;
  const hasKind = patch.service_kind !== undefined;
  const hasWeightBased = patch.is_weight_based !== undefined;
  const hasActive = patch.is_active !== undefined;
  const hasUpdatedBy = patch.updated_by_user_id !== undefined && patch.updated_by_user_id !== null;

  await runner.query(
    `UPDATE dbo.services
     SET service_name = CASE WHEN @1 = 1 THEN @2 ELSE service_name END,
         description = CASE WHEN @3 = 1 THEN @4 ELSE description END,
         thumbnail_url = CASE WHEN @5 = 1 THEN @6 ELSE thumbnail_url END,
         duration_minutes = CASE WHEN @7 = 1 THEN @8 ELSE duration_minutes END,
         service_kind = CASE WHEN @9 = 1 THEN @10 ELSE service_kind END,
         is_weight_based = CASE WHEN @11 = 1 THEN @12 ELSE is_weight_based END,
         is_active = CASE WHEN @13 = 1 THEN @14 ELSE is_active END,
         updated_by_user_id = CASE WHEN @15 = 1 THEN @16 ELSE updated_by_user_id END,
         updated_at = SYSDATETIME()
     WHERE service_id = @0`,
    [
      Number(serviceId),
      hasName ? 1 : 0,
      hasName ? patch.name || patch.service_name : null,
      hasDesc ? 1 : 0,
      hasDesc ? patch.description : null,
      hasThumb ? 1 : 0,
      cleanThumb,
      hasDuration ? 1 : 0,
      hasDuration ? Number(patch.duration_minutes ?? patch.duration_min) : null,
      hasKind ? 1 : 0,
      hasKind ? String(patch.service_kind).toUpperCase() : null,
      hasWeightBased ? 1 : 0,
      hasWeightBased ? (patch.is_weight_based ? 1 : 0) : null,
      hasActive ? 1 : 0,
      hasActive ? (patch.is_active ? 1 : 0) : null,
      hasUpdatedBy ? 1 : 0,
      hasUpdatedBy ? Number(patch.updated_by_user_id) : null,
    ]
  );

  if (Array.isArray(patch.prices) && patch.prices.length > 0) {
    const currentRows = await runner.query(
      `SELECT is_weight_based FROM dbo.services WHERE service_id = @0`,
      [Number(serviceId)]
    );
    const effectiveWeightBased =
      patch.is_weight_based !== undefined
        ? Boolean(patch.is_weight_based)
        : Boolean(currentRows?.[0]?.is_weight_based);

    await syncServicePricesMatrix(
      serviceId,
      {
        isWeightBased: effectiveWeightBased,
        prices: patch.prices,
        updatedByUserId: patch.updated_by_user_id || null,
      },
      runner
    );
  } else if ((patch.price ?? patch.base_price) !== undefined) {
    await syncServicePricesMatrix(
      serviceId,
      {
        isWeightBased: false,
        prices: null,
        flatPrice: patch.price ?? patch.base_price,
        updatedByUserId: patch.updated_by_user_id || null,
      },
      runner
    );
  }

  return await findServiceById(serviceId, null, manager);
};

export const countActiveServices = async (manager = null) => {
  const runner = manager || AppDataSource;
  if (!manager && !runner?.isInitialized) {
    throw new Error('Database connection is not initialized for countActiveServices');
  }
  const rows = await runner.query(`SELECT COUNT(1) AS cnt FROM dbo.services WHERE is_active = 1`);
  return Number(rows?.[0]?.cnt ?? 0);
};

export const countAppointmentReferences = async (serviceId, manager = null) => {
  const runner = manager || AppDataSource;
  if (!manager && !runner?.isInitialized) return 0;
  const rows = await runner.query(
    `SELECT COUNT(*) AS cnt FROM dbo.appointment_items WHERE service_id = @0`,
    [Number(serviceId)]
  );
  return Number(rows?.[0]?.cnt ?? 0);
};

export const bulkAdjustPrices = async ({ scope = 'all', percent, updatedByUserId = null }, manager = null) => {
  const runner = manager || AppDataSource;
  const scopeLower = String(scope || 'all').toLowerCase();
  const kindParam =
    scopeLower === 'vet' || scopeLower === 'medical'
      ? 'MEDICAL'
      : scopeLower === 'spa' || scopeLower === 'care'
        ? 'CARE'
        : null;

  const countRows = await runner.query(
    `SELECT COUNT(DISTINCT s.service_id) AS svc_cnt, COUNT(sp.service_price_id) AS price_cnt
     FROM dbo.services s
     INNER JOIN dbo.service_prices sp ON sp.service_id = s.service_id AND sp.is_active = 1
     WHERE (@0 IS NULL OR s.service_kind = @0)`,
    [kindParam]
  );

  await runner.query(
    `UPDATE sp
     SET sp.price = CASE
           WHEN ROUND((CAST(sp.price AS FLOAT) * (1.0 + CAST(@0 AS FLOAT) / 100.0)) / 10000.0, 0) * 10000 < 50000
             THEN 50000
           ELSE ROUND((CAST(sp.price AS FLOAT) * (1.0 + CAST(@0 AS FLOAT) / 100.0)) / 10000.0, 0) * 10000
         END,
         sp.updated_by_user_id = COALESCE(@1, sp.updated_by_user_id),
         sp.updated_at = SYSDATETIME()
     FROM dbo.service_prices sp
     INNER JOIN dbo.services s ON s.service_id = sp.service_id
     WHERE sp.is_active = 1
       AND (@2 IS NULL OR s.service_kind = @2)`,
    [Number(percent), updatedByUserId ? Number(updatedByUserId) : null, kindParam]
  );

  return {
    scope: scopeLower,
    percent: Number(percent),
    affectedServices: Number(countRows?.[0]?.svc_cnt ?? 0),
    affectedPriceRows: Number(countRows?.[0]?.price_cnt ?? 0),
  };
};

export const deleteService = async (serviceId, manager = null) => {
  const runner = manager || AppDataSource;
  // Xóa vật lý khi đã xác nhận không có lịch hẹn tham chiếu (appointment_items = 0)
  await runner.query(`DELETE FROM dbo.service_prices WHERE service_id = @0`, [Number(serviceId)]);
  await runner.query(`DELETE FROM dbo.services WHERE service_id = @0`, [Number(serviceId)]);
  return { deleted: true, service_id: Number(serviceId) };
};

export default {
  inferServiceKind,
  hydrateServiceRow,
  findServicesPaginated,
  findServiceById,
  findById,
  findByName,
  createService,
  updateService,
  countActiveServices,
  countAppointmentReferences,
  bulkAdjustPrices,
  deleteService,
  findAllCategories,
  findWeightTiers,
  calculateServicePrice,
};
