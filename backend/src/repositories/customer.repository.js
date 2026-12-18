import { AppDataSource } from '../config/data-source.js';

/**
 * CustomerRepository — 100% SQL Server 2022 (`Animora.sql`):
 * `dbo.users`, `dbo.roles`, `dbo.customers`, `dbo.pets`, `dbo.appointments`, `dbo.shop_orders`, `dbo.customer_violations`.
 */
const findCustomersPaginated = async ({
  page = 1,
  limit = 10,
  search = '',
  status = 'all',
}) => {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
  const offset = (pageNum - 1) * limitNum;

  const normalizedStatus =
    !status || status === 'all'
      ? null
      : ['locked', 'banned'].includes(String(status).toLowerCase())
        ? 'LOCKED'
        : String(status).toUpperCase();
  const searchPattern = search && String(search).trim() ? `%${String(search).trim()}%` : null;

  const countRows = await AppDataSource.query(
    `SELECT COUNT(1) AS total
     FROM dbo.users u
     INNER JOIN dbo.roles r ON r.role_id = u.role_id
     LEFT JOIN dbo.customers c ON c.user_id = u.user_id
     WHERE r.role_code = N'KH'
       AND (@0 IS NULL OR u.account_status = @0)
       AND (
         @1 IS NULL
         OR u.email LIKE @1
         OR u.phone_number LIKE @1
         OR u.full_name LIKE @1
         OR u.user_code LIKE @1
       )`,
    [normalizedStatus, searchPattern]
  );
  const totalItems = Number(countRows?.[0]?.total || 0);

  const rows = await AppDataSource.query(
    `SELECT u.user_id, u.user_code, u.email, u.phone_number, u.full_name, u.avatar_url,
            u.account_status, u.created_at,
            c.customer_id, c.is_walk_in, c.is_postpaid_locked, c.violation_reset_at,
            (SELECT COUNT(1) FROM dbo.pets p WHERE p.customer_id = c.customer_id AND p.is_hidden = 0) AS pet_count,
            (SELECT COUNT(1) FROM dbo.appointments a WHERE a.customer_id = c.customer_id) AS bookings_count,
            (SELECT ISNULL(SUM(
               CASE
                 WHEN a.payment_status = N'PAID' THEN COALESCE(NULLIF(a.paid_amount, 0), a.final_total_amount)
                 WHEN a.payment_status = N'PARTIAL_FEE' THEN a.cancellation_fee
                 ELSE 0
               END
             ), 0)
             FROM dbo.appointments a
             WHERE a.customer_id = c.customer_id
               AND a.payment_status IN (N'PAID', N'PARTIAL_FEE')
               AND a.appointment_status NOT IN (N'HOLDING', N'HOLD_EXPIRED', N'NO_SHOW')) AS apt_spent,
            (SELECT ISNULL(SUM(o.total_amount), 0) FROM dbo.shop_orders o WHERE o.customer_id = c.customer_id AND o.order_status NOT IN (N'CANCELLED', N'RETURNED')) AS shop_spent,
            (SELECT COUNT(1) FROM dbo.customer_violations cv WHERE cv.customer_id = c.customer_id AND cv.is_reverted = 0) AS active_violations
     FROM dbo.users u
     INNER JOIN dbo.roles r ON r.role_id = u.role_id
     LEFT JOIN dbo.customers c ON c.user_id = u.user_id
     WHERE r.role_code = N'KH'
       AND (@0 IS NULL OR u.account_status = @0)
       AND (
         @1 IS NULL
         OR u.email LIKE @1
         OR u.phone_number LIKE @1
         OR u.full_name LIKE @1
         OR u.user_code LIKE @1
       )
     ORDER BY u.created_at DESC
     OFFSET CAST(@2 AS INT) ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
    [normalizedStatus, searchPattern, offset, limitNum]
  );

  const items = rows.map((row) => {
    const isLocked = String(row.account_status || '').toUpperCase() === 'LOCKED';
    return {
      id: `cus-${row.user_id}`,
      rawId: Number(row.user_id),
      user_id: Number(row.user_id),
      user_code: row.user_code,
      customerId: row.customer_id ? Number(row.customer_id) : null,
      customer_id: row.customer_id ? Number(row.customer_id) : null,
      fullName: row.full_name,
      full_name: row.full_name,
      avatar: row.avatar_url || null,
      email: row.email || null,
      phone: row.phone_number || '',
      phone_number: row.phone_number || '',
      registeredDate: row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : '',
      created_at: row.created_at || null,
      petCount: Number(row.pet_count || 0),
      bookingsCount: Number(row.bookings_count || 0),
      totalSpent: Number(row.apt_spent || 0) + Number(row.shop_spent || 0),
      isWalkIn: Boolean(row.is_walk_in),
      is_walk_in: Boolean(row.is_walk_in),
      isPostpaidLocked: Boolean(row.is_postpaid_locked),
      is_postpaid_locked: Boolean(row.is_postpaid_locked),
      activeViolations: Number(row.active_violations || 0),
      active_violations: Number(row.active_violations || 0),
      status: isLocked ? 'locked' : 'active',
      accountStatus: row.account_status,
      account_status: row.account_status,
    };
  });

  return { items, totalItems };
};

const findCustomerDetailById = async (idOrCusId) => {
  const numericId = Number(String(idOrCusId).replace(/^cus-/, ''));
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  const userRows = await AppDataSource.query(
    `SELECT TOP 1 u.user_id, u.user_code, u.email, u.phone_number, u.full_name, u.avatar_url,
            u.account_status, u.created_at,
            c.customer_id, c.is_walk_in, c.is_postpaid_locked, c.violation_reset_at
     FROM dbo.users u
     LEFT JOIN dbo.customers c ON c.user_id = u.user_id
     WHERE u.user_id = @0 OR c.customer_id = @0`,
    [numericId]
  );
  const row = userRows?.[0];
  if (!row) return null;

  const customerId = row.customer_id ? Number(row.customer_id) : null;
  let pets = [];
  let bookingHistory = [];
  let orderHistory = [];
  let totalSpent = 0;

  if (customerId) {
    const [petRows, aptRows, orderRows] = await Promise.all([
      AppDataSource.query(
        `SELECT p.pet_id, p.pet_code, p.pet_name, p.birth_date, p.weight_kg, p.avatar_url,
                s.species_name, b.breed_name, p.custom_breed_name, p.is_hidden
         FROM dbo.pets p
         LEFT JOIN dbo.pet_species s ON s.species_id = p.species_id
         LEFT JOIN dbo.pet_breeds b ON b.breed_id = p.breed_id
         WHERE p.customer_id = @0
         ORDER BY p.created_at DESC`,
        [customerId]
      ),
      AppDataSource.query(
        `SELECT a.appointment_id, a.appointment_code, a.scheduled_date, a.start_time,
                a.final_total_amount, a.paid_amount, a.cancellation_fee,
                a.payment_status, a.appointment_status, a.customer_note
         FROM dbo.appointments a
         WHERE a.customer_id = @0
         ORDER BY a.created_at DESC`,
        [customerId]
      ),
      AppDataSource.query(
        `SELECT o.shop_order_id, o.order_code, o.total_amount, o.order_status, o.created_at
         FROM dbo.shop_orders o
         WHERE o.customer_id = @0
         ORDER BY o.created_at DESC`,
        [customerId]
      ),
    ]);

    pets = petRows.map((p) => ({
      id: String(p.pet_id),
      pet_id: Number(p.pet_id),
      pet_code: p.pet_code,
      name: p.pet_name,
      species: p.species_name || 'Chó',
      breed: p.breed_name || p.custom_breed_name || 'Chưa rõ',
      age: p.birth_date
        ? `${Math.max(0, new Date().getFullYear() - new Date(p.birth_date).getFullYear())} tuổi`
        : 'Chưa rõ',
      weight: p.weight_kg ? `${Number(p.weight_kg)} kg` : null,
      avatar: p.avatar_url || null,
      isHidden: Boolean(p.is_hidden),
    }));

    bookingHistory = aptRows.map((b) => {
      const amt = Number(b.final_total_amount || 0);
      const payStatus = String(b.payment_status || '').toUpperCase();
      const aptStatus = String(b.appointment_status || '').toUpperCase();
      if (
        ['PAID', 'PARTIAL_FEE'].includes(payStatus) &&
        !['HOLDING', 'HOLD_EXPIRED', 'NO_SHOW'].includes(aptStatus)
      ) {
        totalSpent +=
          payStatus === 'PARTIAL_FEE'
            ? Number(b.cancellation_fee || 0)
            : Number(b.paid_amount || 0) || amt;
      }
      return {
        id: String(b.appointment_id),
        code: b.appointment_code,
        service: b.customer_note || 'Dịch vụ thú cưng',
        date: b.scheduled_date ? new Date(b.scheduled_date).toISOString().slice(0, 10) : '',
        total: amt,
        status: b.appointment_status,
        paymentStatus: b.payment_status,
      };
    });

    orderHistory = orderRows.map((o) => {
      const amt = Number(o.total_amount || 0);
      if (!['CANCELLED', 'RETURNED'].includes(String(o.order_status || '').toUpperCase())) {
        totalSpent += amt;
      }
      return {
        id: String(o.shop_order_id),
        code: o.order_code,
        date: o.created_at ? new Date(o.created_at).toISOString().slice(0, 10) : '',
        total: amt,
        status: o.order_status,
      };
    });
  }

  const isLocked = String(row.account_status || '').toUpperCase() === 'LOCKED';
  return {
    id: `cus-${row.user_id}`,
    rawId: Number(row.user_id),
    user_id: Number(row.user_id),
    customerId,
    customer_id: customerId,
    fullName: row.full_name,
    full_name: row.full_name,
    avatar: row.avatar_url || null,
    email: row.email || null,
    phone: row.phone_number || '',
    registeredDate: row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : '',
    petCount: pets.length,
    bookingsCount: bookingHistory.length,
    totalSpent,
    isWalkIn: Boolean(row.is_walk_in),
    isPostpaidLocked: Boolean(row.is_postpaid_locked),
    is_postpaid_locked: Boolean(row.is_postpaid_locked),
    status: isLocked ? 'locked' : 'active',
    accountStatus: row.account_status,
    pets,
    bookingHistory,
    orderHistory,
    reviews: [],
  };
};

const updateCustomerAccountStatus = async (idOrCusId, newStatus) => {
  const numericId = Number(String(idOrCusId).replace(/^cus-/, ''));
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  const lower = String(newStatus || '').toLowerCase();
  const nextStatus = lower === 'locked' || lower === 'banned' ? 'LOCKED' : 'ACTIVE';

  await AppDataSource.query(
    `UPDATE dbo.users SET account_status = @1, updated_at = SYSDATETIME() WHERE user_id = @0`,
    [numericId, nextStatus]
  );

  if (nextStatus === 'LOCKED') {
    await AppDataSource.query(
      `UPDATE dbo.user_sessions
       SET revoked_at = SYSDATETIME(),
           revoke_reason = N'ACCOUNT_LOCKED'
       WHERE user_id = @0 AND revoked_at IS NULL`,
      [numericId]
    );
  }

  return await findCustomerDetailById(numericId);
};

export {
  findCustomersPaginated,
  findCustomerDetailById,
  updateCustomerAccountStatus,
};
export default {
  findCustomersPaginated,
  findCustomerDetailById,
  updateCustomerAccountStatus,
};
