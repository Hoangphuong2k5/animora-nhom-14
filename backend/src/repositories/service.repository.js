// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';
import {
  ServiceCategoryEntity,
  ServiceEntity,
  ServicePriceEntity,
  WeightTierEntity,
} from '../entities/service.entity.js';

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
export const hydrateServiceRow = (row, prices = []) => {
  if (!row) return null;
  const id = Number(row.service_id ?? row.id);
  const name = row.service_name ?? row.name;
  const categoryName = row.category_name ?? row.category ?? null;
  const categoryId = Number(row.service_category_id ?? row.categoryId ?? 0);
  const duration = Number(row.duration_minutes ?? row.duration ?? 30);
  const isWeightBased = Boolean(row.is_weight_based);
  const kind = (row.service_kind || inferServiceKind(categoryName)).toUpperCase();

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

  return {
    id,
    service_id: id,
    serviceId: id,
    service_code: row.service_code,
    serviceCode: row.service_code,
    name,
    service_name: name,
    serviceName: name,
    description: row.description || null,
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
    prices: prices.length > 0 ? prices : undefined,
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
} = {}, manager = null) => {
  const runner = manager || AppDataSource;
  const offset = (page - 1) * limit;

  const whereClauses = ['s.is_active = 1'];
  const params = [];
  let paramIdx = 0;

  if (search && search.trim()) {
    whereClauses.push(`(s.service_name LIKE @${paramIdx} OR s.service_code LIKE @${paramIdx} OR c.category_name LIKE @${paramIdx})`);
    params.push(`%${search.trim()}%`);
    paramIdx++;
  }

  if (service_category_id) {
    whereClauses.push(`s.service_category_id = @${paramIdx}`);
    params.push(Number(service_category_id));
    paramIdx++;
  } else if (category && String(category).trim()) {
    whereClauses.push(`c.category_name = @${paramIdx}`);
    params.push(String(category).trim());
    paramIdx++;
  }

  if (service_kind && String(service_kind).trim()) {
    whereClauses.push(`s.service_kind = @${paramIdx}`);
    params.push(String(service_kind).trim().toUpperCase());
    paramIdx++;
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(1) AS total
    FROM dbo.services s
    INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
    ${whereSql}
  `;
  const countRes = await runner.query(countSql, params);
  const totalItems = Number(countRes[0]?.total || 0);

  const querySql = `
    SELECT s.service_id, s.service_category_id, s.service_code, s.service_name, s.description,
           s.service_kind, s.is_weight_based, s.duration_minutes, s.is_active, s.created_at, s.updated_at,
           c.category_name
    FROM dbo.services s
    INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
    ${whereSql}
    ORDER BY s.service_id ASC
    OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY
  `;

  const rows = await runner.query(querySql, params);

  // Lấy giá kèm theo cho danh sách dịch vụ
  const serviceIds = rows.map((r) => Number(r.service_id));
  let pricesMap = new Map();

  if (serviceIds.length > 0) {
    const idList = serviceIds.join(',');
    const speciesFilter = species_id ? `AND sp.species_id = ${Number(species_id)}` : '';
    const pricesSql = `
      SELECT sp.service_price_id, sp.service_id, sp.species_id, sp.weight_tier_id, sp.price,
             spec.species_code, spec.species_name,
             wt.tier_name, wt.min_weight_kg, wt.max_weight_kg
      FROM dbo.service_prices sp
      INNER JOIN dbo.pet_species spec ON spec.species_id = sp.species_id
      LEFT JOIN dbo.weight_tiers wt ON wt.weight_tier_id = sp.weight_tier_id
      WHERE sp.service_id IN (${idList}) AND sp.is_active = 1 ${speciesFilter}
    `;
    const priceRows = await runner.query(pricesSql);
    for (const pr of priceRows) {
      const sId = Number(pr.service_id);
      if (!pricesMap.has(sId)) pricesMap.set(sId, []);
      pricesMap.get(sId).push(pr);
    }
  }

  const items = rows.map((r) => hydrateServiceRow(r, pricesMap.get(Number(r.service_id)) || []));
  return { items, totalItems };
};

/**
 * 📌 Lấy chi tiết dịch vụ kèm bảng giá theo loài & hạng cân
 */
export const findServiceById = async (serviceId, speciesId = null, manager = null) => {
  const runner = manager || AppDataSource;
  const rows = await runner.query(
    `SELECT s.service_id, s.service_category_id, s.service_code, s.service_name, s.description,
            s.service_kind, s.is_weight_based, s.duration_minutes, s.is_active, s.created_at, s.updated_at,
            c.category_name
     FROM dbo.services s
     INNER JOIN dbo.service_categories c ON c.service_category_id = s.service_category_id
     WHERE s.service_id = @0`,
    [Number(serviceId)]
  );

  if (!rows || rows.length === 0) return null;

  const speciesFilter = speciesId ? `AND sp.species_id = @1` : '';
  const priceParams = [Number(serviceId)];
  if (speciesId) priceParams.push(Number(speciesId));

  const prices = await runner.query(
    `SELECT sp.service_price_id, sp.service_id, sp.species_id, sp.weight_tier_id, sp.price,
            spec.species_code, spec.species_name,
            wt.tier_name, wt.min_weight_kg, wt.max_weight_kg
     FROM dbo.service_prices sp
     INNER JOIN dbo.pet_species spec ON spec.species_id = sp.species_id
     LEFT JOIN dbo.weight_tiers wt ON wt.weight_tier_id = sp.weight_tier_id
     WHERE sp.service_id = @0 AND sp.is_active = 1 ${speciesFilter}
     ORDER BY sp.species_id ASC, wt.sort_order ASC`,
    priceParams
  );

  return hydrateServiceRow(rows[0], prices);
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

export const createService = async (data, manager = null) => {
  const runner = manager || AppDataSource;
  const code = data.service_code || `SV-${Date.now().toString().slice(-6)}`;
  const insertSql = `
    INSERT INTO dbo.services (
      service_category_id, service_code, service_name, description,
      service_kind, is_weight_based, duration_minutes, is_active, updated_by_user_id,
      created_at, updated_at
    )
    OUTPUT INSERTED.service_id
    VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, SYSDATETIME(), SYSDATETIME())
  `;
  const result = await runner.query(insertSql, [
    Number(data.service_category_id || 1),
    code,
    data.name || data.service_name,
    data.description || null,
    (data.service_kind || 'CARE').toUpperCase(),
    data.is_weight_based ? 1 : 0,
    Number(data.duration_minutes || data.duration_min || 30),
    data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1,
    data.updated_by_user_id ? Number(data.updated_by_user_id) : null,
  ]);
  const newId = result[0]?.service_id;
  return await findServiceById(newId, null, manager);
};

export const updateService = async (serviceId, patch, manager = null) => {
  const runner = manager || AppDataSource;
  const setClauses = ['updated_at = SYSDATETIME()'];
  const params = [Number(serviceId)];
  let idx = 1;

  if (patch.name || patch.service_name) {
    setClauses.push(`service_name = @${idx}`);
    params.push(patch.name || patch.service_name);
    idx++;
  }
  if (patch.description !== undefined) {
    setClauses.push(`description = @${idx}`);
    params.push(patch.description);
    idx++;
  }
  if (patch.duration_minutes !== undefined || patch.duration_min !== undefined) {
    setClauses.push(`duration_minutes = @${idx}`);
    params.push(Number(patch.duration_minutes ?? patch.duration_min));
    idx++;
  }
  if (patch.service_kind !== undefined) {
    setClauses.push(`service_kind = @${idx}`);
    params.push(String(patch.service_kind).toUpperCase());
    idx++;
  }
  if (patch.is_active !== undefined) {
    setClauses.push(`is_active = @${idx}`);
    params.push(patch.is_active ? 1 : 0);
    idx++;
  }

  await runner.query(`UPDATE dbo.services SET ${setClauses.join(', ')} WHERE service_id = @0`, params);
  return await findServiceById(serviceId, null, manager);
};

export const deleteService = async (serviceId, manager = null) => {
  const runner = manager || AppDataSource;
  await runner.query(
    `UPDATE dbo.services SET is_active = 0, updated_at = SYSDATETIME() WHERE service_id = @0`,
    [Number(serviceId)]
  );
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
  deleteService,
  findAllCategories,
  calculateServicePrice,
};
