import { AppDataSource } from '../config/data-source.js';

const normalizeStaffRoleFilter = (role, type) => {
  const raw = String(role || type || '').trim().toUpperCase();
  if (!raw) return null;
  if (raw === 'BS' || raw === 'VET' || raw === 'DOCTOR') return 'BS';
  if (raw === 'NVCS' || raw === 'GROOMER' || raw === 'CARESTAFF' || raw === 'CARE_STAFF') return 'NVCS';
  return null;
};

const formatDoctorRow = (row) => ({
  id: Number(row.staff_id),
  staff_id: Number(row.staff_id),
  user_id: Number(row.user_id),
  staff_code: row.staff_code,
  full_name: row.full_name,
  fullName: row.full_name,
  staff_role: row.staff_role,
  type: row.staff_role === 'BS' ? 'vet' : 'groomer',
  specialization: row.specialization || null,
  biography: row.biography || null,
  bio: row.biography || null,
  avatar_url: row.avatar_url || null,
  avatar: row.avatar_url || null,
  hire_date: row.hire_date || null,
  rating_avg: row.rating_avg !== null && row.rating_avg !== undefined ? Number(Number(row.rating_avg).toFixed(2)) : 0,
  rating: row.rating_avg !== null && row.rating_avg !== undefined ? Number(Number(row.rating_avg).toFixed(2)) : 0,
  review_count: Number(row.review_count || 0),
  rating_count: Number(row.review_count || 0),
  completed_cases: Number(row.completed_cases || 0),
});

export const findPublicDoctors = async (
  { page = 1, limit = 20, role = null, type = null, search = '', min_rating = null, after_id = null } = {},
  manager = null
) => {
  const runner = manager || AppDataSource;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (pageNum - 1) * limitNum;

  const targetRole = normalizeStaffRoleFilter(role, type) || null;
  const trimmedSearch = search ? String(search).trim() : '';
  const searchLike = trimmedSearch ? '%' + trimmedSearch + '%' : null;
  const hasAfterId =
    after_id !== undefined &&
    after_id !== null &&
    String(after_id).trim() !== '' &&
    Number.isFinite(Number(after_id));
  const afterIdNum = hasAfterId ? Number(after_id) : null;
  const hasMinRating =
    min_rating !== undefined &&
    min_rating !== null &&
    String(min_rating).trim() !== '' &&
    Number.isFinite(Number(min_rating));
  const minRatingNum = hasMinRating ? Number(min_rating) : null;
  const effectiveOffset = hasAfterId ? 0 : offset;

  const countRows = await runner.query(
    `SELECT COUNT(1) AS total
     FROM dbo.staff_profiles sp
     INNER JOIN dbo.users u ON u.user_id = sp.user_id
     LEFT JOIN (
       SELECT staff_user_id,
              AVG(CAST(rating AS FLOAT)) AS rating_avg,
              COUNT(1) AS review_count
       FROM dbo.service_reviews
       WHERE review_status = N'PUBLISHED' AND staff_user_id IS NOT NULL
       GROUP BY staff_user_id
     ) rev ON rev.staff_user_id = sp.user_id
     LEFT JOIN (
       SELECT assigned_staff_user_id,
              COUNT(1) AS completed_cases
       FROM dbo.appointment_items
       WHERE item_status = N'COMPLETED'
       GROUP BY assigned_staff_user_id
     ) cc ON cc.assigned_staff_user_id = sp.user_id
     WHERE sp.staff_role IN (N'BS', N'NVCS')
       AND sp.is_active = 1
       AND u.account_status = N'ACTIVE'
       AND (@0 IS NULL OR sp.staff_role = @0)
       AND (@1 IS NULL OR u.full_name LIKE @1 OR sp.specialization LIKE @1 OR sp.staff_code LIKE @1)
       AND (@2 IS NULL OR sp.staff_id > @2)
       AND (@3 IS NULL OR ISNULL(rev.rating_avg, 0) >= @3)`,
    [targetRole, searchLike, afterIdNum, minRatingNum]
  );
  const totalItems = Number(countRows[0]?.total || 0);

  const rows = await runner.query(
    `SELECT sp.staff_id, sp.user_id, sp.staff_code, sp.staff_role, sp.employment_type,
            sp.specialization, sp.biography, sp.hire_date, sp.is_active,
            u.full_name, u.avatar_url,
            ISNULL(rev.rating_avg, 0) AS rating_avg,
            ISNULL(rev.review_count, 0) AS review_count,
            ISNULL(cc.completed_cases, 0) AS completed_cases
     FROM dbo.staff_profiles sp
     INNER JOIN dbo.users u ON u.user_id = sp.user_id
     LEFT JOIN (
       SELECT staff_user_id,
              AVG(CAST(rating AS FLOAT)) AS rating_avg,
              COUNT(1) AS review_count
       FROM dbo.service_reviews
       WHERE review_status = N'PUBLISHED' AND staff_user_id IS NOT NULL
       GROUP BY staff_user_id
     ) rev ON rev.staff_user_id = sp.user_id
     LEFT JOIN (
       SELECT assigned_staff_user_id,
              COUNT(1) AS completed_cases
       FROM dbo.appointment_items
       WHERE item_status = N'COMPLETED'
       GROUP BY assigned_staff_user_id
     ) cc ON cc.assigned_staff_user_id = sp.user_id
     WHERE sp.staff_role IN (N'BS', N'NVCS')
       AND sp.is_active = 1
       AND u.account_status = N'ACTIVE'
       AND (@0 IS NULL OR sp.staff_role = @0)
       AND (@1 IS NULL OR u.full_name LIKE @1 OR sp.specialization LIKE @1 OR sp.staff_code LIKE @1)
       AND (@2 IS NULL OR sp.staff_id > @2)
       AND (@3 IS NULL OR ISNULL(rev.rating_avg, 0) >= @3)
     ORDER BY sp.staff_id ASC
     OFFSET CAST(@4 AS INT) ROWS FETCH NEXT CAST(@5 AS INT) ROWS ONLY`,
    [targetRole, searchLike, afterIdNum, minRatingNum, effectiveOffset, limitNum]
  );

  return {
    items: rows.map(formatDoctorRow),
    page: pageNum,
    limit: limitNum,
    totalItems,
  };
};

export const findPublicDoctorById = async (idOrCode, manager = null) => {
  const runner = manager || AppDataSource;
  const raw = String(idOrCode || '').trim();
  if (!raw) return null;

  const isNumeric = /^\d+$/.test(raw);
  const numericId = isNumeric ? Number(raw) : null;

  const rows = await runner.query(
    `SELECT TOP 1
            sp.staff_id, sp.user_id, sp.staff_code, sp.staff_role, sp.employment_type,
            sp.specialization, sp.biography, sp.hire_date, sp.is_active,
            u.full_name, u.avatar_url,
            ISNULL(rev.rating_avg, 0) AS rating_avg,
            ISNULL(rev.review_count, 0) AS review_count,
            ISNULL(cc.completed_cases, 0) AS completed_cases
     FROM dbo.staff_profiles sp
     INNER JOIN dbo.users u ON u.user_id = sp.user_id
     LEFT JOIN (
       SELECT staff_user_id,
              AVG(CAST(rating AS FLOAT)) AS rating_avg,
              COUNT(1) AS review_count
       FROM dbo.service_reviews
       WHERE review_status = N'PUBLISHED' AND staff_user_id IS NOT NULL
       GROUP BY staff_user_id
     ) rev ON rev.staff_user_id = sp.user_id
     LEFT JOIN (
       SELECT assigned_staff_user_id,
              COUNT(1) AS completed_cases
       FROM dbo.appointment_items
       WHERE item_status = N'COMPLETED'
       GROUP BY assigned_staff_user_id
     ) cc ON cc.assigned_staff_user_id = sp.user_id
     WHERE (
       (@0 IS NOT NULL AND (sp.staff_id = @0 OR sp.user_id = @0))
       OR (@0 IS NULL AND UPPER(sp.staff_code) = UPPER(@1))
     )
       AND sp.staff_role IN (N'BS', N'NVCS')
       AND sp.is_active = 1
       AND u.account_status = N'ACTIVE'`,
    [numericId, raw]
  );

  const row = rows?.[0];
  if (!row) return null;

  const reviewRows = await runner.query(
    `SELECT TOP 20
            sr.review_id, sr.appointment_id, sr.customer_id, sr.staff_user_id,
            sr.rating, sr.comment, sr.created_at,
            cu.full_name AS customer_name, cu.avatar_url AS customer_avatar,
            p.pet_name,
            (
              SELECT TOP 1 s.service_name
              FROM dbo.appointment_items ai
              INNER JOIN dbo.services s ON s.service_id = ai.service_id
              WHERE ai.appointment_id = sr.appointment_id
              ORDER BY ai.sequence_order ASC
            ) AS service_name
     FROM dbo.service_reviews sr
     INNER JOIN dbo.customers c ON c.customer_id = sr.customer_id
     INNER JOIN dbo.users cu ON cu.user_id = c.user_id
     INNER JOIN dbo.appointments a ON a.appointment_id = sr.appointment_id
     LEFT JOIN dbo.pets p ON p.pet_id = a.pet_id
     WHERE sr.staff_user_id = @0
       AND sr.review_status = N'PUBLISHED'
     ORDER BY sr.created_at DESC`,
    [Number(row.user_id)]
  );

  const reviews = reviewRows.map((rv) => ({
    review_id: Number(rv.review_id),
    id: Number(rv.review_id),
    appointment_id: Number(rv.appointment_id),
    booking_id: Number(rv.appointment_id),
    customer_id: Number(rv.customer_id),
    customer_name: rv.customer_name,
    customer_avatar: rv.customer_avatar || null,
    pet_name: rv.pet_name || null,
    service_name: rv.service_name || null,
    rating: Number(rv.rating),
    comment: rv.comment || null,
    created_at: rv.created_at,
  }));

  return {
    ...formatDoctorRow(row),
    reviews,
  };
};

export const findPublicPublishedReviews = async ({ limit = 12 } = {}, manager = null) => {
  const runner = manager || AppDataSource;
  const safeLimit = Math.min(30, Math.max(1, Math.trunc(Number(limit) || 12)));

  const [summaryRows, rows] = await Promise.all([
    runner.query(
      `SELECT COUNT(1) AS total_reviews,
              ISNULL(AVG(CAST(rating AS FLOAT)), 0) AS average_rating
       FROM dbo.service_reviews
       WHERE review_status = N'PUBLISHED'`
    ),
    runner.query(
      `SELECT sr.review_id, sr.appointment_id, sr.rating, sr.comment, sr.created_at,
              cu.full_name AS customer_name, cu.avatar_url AS customer_avatar,
              p.pet_name, p.avatar_url AS pet_avatar,
              ps.species_name, pb.breed_name, p.custom_breed_name,
              su.full_name AS staff_name, sp.staff_role,
              (
                SELECT TOP 1 s.service_name
                FROM dbo.appointment_items ai
                INNER JOIN dbo.services s ON s.service_id = ai.service_id
                WHERE ai.appointment_id = sr.appointment_id
                ORDER BY ai.sequence_order ASC
              ) AS service_name
       FROM dbo.service_reviews sr
       INNER JOIN dbo.customers c ON c.customer_id = sr.customer_id
       INNER JOIN dbo.users cu ON cu.user_id = c.user_id
       INNER JOIN dbo.appointments a ON a.appointment_id = sr.appointment_id
       LEFT JOIN dbo.pets p ON p.pet_id = a.pet_id
       LEFT JOIN dbo.pet_species ps ON ps.species_id = p.species_id
       LEFT JOIN dbo.pet_breeds pb ON pb.breed_id = p.breed_id
       LEFT JOIN dbo.users su ON su.user_id = sr.staff_user_id
       LEFT JOIN dbo.staff_profiles sp ON sp.user_id = sr.staff_user_id
       WHERE sr.review_status = N'PUBLISHED'
         AND sr.comment IS NOT NULL
         AND LEN(LTRIM(RTRIM(sr.comment))) > 0
       ORDER BY sr.rating DESC, sr.created_at DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@0 AS INT) ROWS ONLY`,
      [safeLimit]
    ),
  ]);

  const summary = summaryRows?.[0] || {};
  return {
    total_reviews: Number(summary.total_reviews || 0),
    average_rating:
      summary.average_rating !== null && summary.average_rating !== undefined
        ? Number(Number(summary.average_rating).toFixed(2))
        : 0,
    items: (rows || []).map((rv) => ({
      review_id: Number(rv.review_id),
      appointment_id: Number(rv.appointment_id),
      rating: Number(rv.rating),
      comment: rv.comment || '',
      created_at: rv.created_at || null,
      customer_name: rv.customer_name || 'Khách hàng Animora',
      customer_avatar: rv.customer_avatar || null,
      pet_name: rv.pet_name || 'Thú cưng Animora',
      pet_avatar: rv.pet_avatar || null,
      species_name: rv.species_name || null,
      breed_name: rv.breed_name || rv.custom_breed_name || null,
      staff_name: rv.staff_name || null,
      staff_role: rv.staff_role || null,
      service_name: rv.service_name || 'Dịch vụ thú cưng Animora',
    })),
  };
};

export default {
  findPublicDoctors,
  findPublicDoctorById,
  findPublicPublishedReviews,
};
