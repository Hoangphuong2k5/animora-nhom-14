// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';

function normalizeDiscountType(raw) {
  const upper = String(raw || 'PERCENTAGE').trim().toUpperCase();
  if (upper === 'FIXEDAMOUNT' || upper === 'FIXED_AMOUNT' || upper === 'FIXED') {
    return 'FIXED_AMOUNT';
  }
  return 'PERCENTAGE';
}

function normalizeScope(raw) {
  const upper = String(raw || 'SHOP').trim().toUpperCase();
  if (upper === 'ALL' || upper === 'SERVICE' || upper === 'SHOP') return upper;
  return 'SHOP';
}

function hydrateVoucherRow(row) {
  if (!row) return null;
  return {
    ...row,
    VoucherID: Number(row.voucher_id),
    VoucherCode: row.voucher_code,
    VoucherName: row.voucher_name,
    VoucherScope: row.voucher_scope,
    DiscountType: row.discount_type === 'FIXED_AMOUNT' ? 'FixedAmount' : 'Percentage',
    DiscountValue: Number(row.discount_value),
    MaximumDiscountAmount:
      row.max_discount_amount !== null && row.max_discount_amount !== undefined
        ? Number(row.max_discount_amount)
        : null,
    MinimumOrderAmount: Number(row.min_order_amount ?? 0),
    UsageLimit:
      row.usage_limit !== null && row.usage_limit !== undefined ? Number(row.usage_limit) : null,
    UsedCount: Number(row.used_count ?? 0),
    StartAt: row.start_at,
    EndAt: row.end_at,
    IsActive: Boolean(row.is_active),
  };
}

class VoucherRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async resolveCustomerByUserId(userId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT c.customer_id, c.customer_id AS CustomerID, c.user_id, c.user_id AS UserID,
              c.is_walk_in, c.is_postpaid_locked, u.phone_number
       FROM dbo.customers c
       LEFT JOIN dbo.users u ON u.user_id = c.user_id
       WHERE c.user_id = @0`,
      [Number(userId)]
    );
    return rows?.[0] || null;
  }

  async resolveCustomerByPhone(phone, manager = null) {
    const cleanPhone = String(phone || '').replace(/\s+/g, '').trim();
    if (!cleanPhone) return null;
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT TOP 1 c.customer_id, c.customer_id AS CustomerID, c.user_id, c.user_id AS UserID,
              c.is_walk_in, c.is_postpaid_locked, u.phone_number
       FROM dbo.customers c
       JOIN dbo.users u ON u.user_id = c.user_id
       WHERE REPLACE(ISNULL(u.phone_number, N''), N' ', N'') = @0`,
      [cleanPhone]
    );
    return rows?.[0] || null;
  }

  async findUsedVoucherIdsByCustomer(customerId, manager = null) {
    if (!customerId) return new Set();
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT DISTINCT voucher_id
       FROM dbo.shop_orders
       WHERE customer_id = @0 AND voucher_id IS NOT NULL AND order_status NOT IN (N'CANCELLED', N'RETURNED')
       UNION
       SELECT DISTINCT voucher_id
       FROM dbo.appointments
       WHERE customer_id = @0 AND voucher_id IS NOT NULL AND appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED')`,
      [Number(customerId)]
    );
    return new Set((rows || []).map((r) => Number(r.voucher_id)));
  }

  async findAll({ search = '', scope = null, activeOnly = false } = {}, manager = null) {
    const runner = manager || this.dataSource;
    const activeOnlyFlag = activeOnly ? 1 : 0;
    const searchPattern = search && String(search).trim()
      ? `%${String(search).trim().toLowerCase()}%`
      : null;
    const scopeUpper = scope && String(scope).trim()
      ? String(scope).trim().toUpperCase()
      : null;

    const sql = `
      SELECT v.voucher_id, v.voucher_code, v.voucher_name, v.voucher_scope,
             v.discount_type, v.discount_value, v.max_discount_amount, v.min_order_amount,
             v.is_emergency_comp, v.usage_limit, v.used_count, v.start_at, v.end_at,
             v.is_active, v.created_at,
             (SELECT TOP 1 u.phone_number
              FROM dbo.user_vouchers uv
              JOIN dbo.customers c ON c.customer_id = uv.customer_id
              JOIN dbo.users u ON u.user_id = c.user_id
              WHERE uv.voucher_id = v.voucher_id
              ORDER BY uv.user_voucher_id ASC) AS target_customer_phone,
             (SELECT TOP 1 a.appointment_code
              FROM dbo.emergency_leave_reassignments elr
              JOIN dbo.appointments a ON a.appointment_id = elr.appointment_id
              WHERE elr.compensation_voucher_id = v.voucher_id
              ORDER BY elr.reassignment_id DESC) AS source_booking_code
      FROM dbo.vouchers v
      WHERE (@0 = 0 OR v.is_active = 1)
        AND (@1 IS NULL OR LOWER(v.voucher_code) LIKE @1 OR LOWER(v.voucher_name) LIKE @1)
        AND (@2 IS NULL OR @2 = N'ALL' OR v.voucher_scope = @2 OR v.voucher_scope = N'ALL')
      ORDER BY v.created_at DESC
    `;

    const rows = await runner.query(sql, [activeOnlyFlag, searchPattern, scopeUpper]);
    return rows.map(hydrateVoucherRow);
  }

  async findById(voucherId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT v.voucher_id, v.voucher_code, v.voucher_name, v.voucher_scope,
              v.discount_type, v.discount_value, v.max_discount_amount, v.min_order_amount,
              v.is_emergency_comp, v.usage_limit, v.used_count, v.start_at, v.end_at,
              v.is_active, v.created_at,
              (SELECT TOP 1 u.phone_number
               FROM dbo.user_vouchers uv
               JOIN dbo.customers c ON c.customer_id = uv.customer_id
               JOIN dbo.users u ON u.user_id = c.user_id
               WHERE uv.voucher_id = v.voucher_id
               ORDER BY uv.user_voucher_id ASC) AS target_customer_phone,
              (SELECT TOP 1 a.appointment_code
               FROM dbo.emergency_leave_reassignments elr
               JOIN dbo.appointments a ON a.appointment_id = elr.appointment_id
               WHERE elr.compensation_voucher_id = v.voucher_id
               ORDER BY elr.reassignment_id DESC) AS source_booking_code
       FROM dbo.vouchers v
       WHERE v.voucher_id = @0`,
      [Number(voucherId)]
    );
    return rows.length > 0 ? hydrateVoucherRow(rows[0]) : null;
  }

  async findCustomerOwnedVoucher(voucherId, customerId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT TOP 1 user_voucher_id, customer_id, voucher_id, voucher_status
       FROM dbo.user_vouchers
       WHERE voucher_id = @0 AND customer_id = @1 AND voucher_status = N'UNUSED'`,
      [Number(voucherId), Number(customerId)]
    );
    return rows?.[0] || null;
  }

  async findByCode(code, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT v.voucher_id, v.voucher_code, v.voucher_name, v.voucher_scope,
              v.discount_type, v.discount_value, v.max_discount_amount, v.min_order_amount,
              v.is_emergency_comp, v.usage_limit, v.used_count, v.start_at, v.end_at,
              v.is_active, v.created_at
       FROM dbo.vouchers v
       WHERE UPPER(v.voucher_code) = @0`,
      [String(code).trim().toUpperCase()]
    );
    return rows.length > 0 ? hydrateVoucherRow(rows[0]) : null;
  }

  async findUserVouchers(customerId, manager = null) {
    const runner = manager || this.dataSource;
    return await runner.query(
      `SELECT uv.user_voucher_id, uv.customer_id, uv.voucher_id, uv.voucher_status, uv.saved_at,
              v.voucher_code, v.voucher_name, v.voucher_scope, v.discount_type, v.discount_value,
              v.max_discount_amount, v.min_order_amount, v.is_emergency_comp, v.usage_limit, v.used_count,
              v.start_at, v.end_at, v.is_active
       FROM dbo.user_vouchers uv
       INNER JOIN dbo.vouchers v ON v.voucher_id = uv.voucher_id
       WHERE uv.customer_id = @0
       ORDER BY uv.saved_at DESC`,
      [Number(customerId)]
    );
  }

  async findUserVoucher(customerId, voucherId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT uv.user_voucher_id, uv.customer_id, uv.voucher_id, uv.voucher_status, uv.saved_at
       FROM dbo.user_vouchers uv
       WHERE uv.customer_id = @0 AND uv.voucher_id = @1`,
      [Number(customerId), Number(voucherId)]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  async findActiveUsageByCustomer(voucherId, customerId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT TOP 1 shop_order_id AS usage_id
       FROM dbo.shop_orders
       WHERE voucher_id = @0 AND customer_id = @1 AND order_status <> N'CANCELLED'
       UNION ALL
       SELECT TOP 1 appointment_id AS usage_id
       FROM dbo.appointments
       WHERE voucher_id = @0 AND customer_id = @1 AND appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED')`,
      [Number(voucherId), Number(customerId)]
    );
    return rows?.[0] || null;
  }

  async hasOrderReference(voucherId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT TOP 1 1 AS ref_exists FROM (
         SELECT voucher_id FROM dbo.shop_orders WHERE voucher_id = @0
         UNION ALL
         SELECT voucher_id FROM dbo.appointments WHERE voucher_id = @0
       ) t`,
      [Number(voucherId)]
    );
    return Boolean(rows?.length > 0);
  }

  async findOrderById(orderId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT shop_order_id, shop_order_id AS OrderID, customer_id, customer_id AS CustomerID,
              order_code, order_code AS OrderCode, subtotal_amount, subtotal_amount AS SubtotalAmount,
              voucher_id, voucher_id AS VoucherID, discount_amount, total_amount, order_status
       FROM dbo.shop_orders
       WHERE shop_order_id = @0`,
      [Number(orderId)]
    );
    return rows?.[0] || null;
  }

  async incrementUsedCountAtomically(voucherId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `UPDATE dbo.vouchers
       SET used_count = used_count + 1, row_version = row_version + 1
       OUTPUT INSERTED.voucher_id, INSERTED.used_count
       WHERE voucher_id = @0
         AND is_active = 1
         AND (usage_limit IS NULL OR used_count < usage_limit)`,
      [Number(voucherId)]
    );
    return rows?.length > 0;
  }

  async claimVoucher(customerId, voucherId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `INSERT INTO dbo.user_vouchers (customer_id, voucher_id, voucher_status, saved_at)
       OUTPUT INSERTED.user_voucher_id, INSERTED.customer_id, INSERTED.voucher_id, INSERTED.voucher_status, INSERTED.saved_at
       VALUES (@0, @1, N'UNUSED', SYSDATETIME())`,
      [Number(customerId), Number(voucherId)]
    );
    return rows[0];
  }

  async createVoucher(data, manager = null) {
    const runner = manager || this.dataSource;
    const code = String(data.VoucherCode || data.code || data.voucher_code || '').trim().toUpperCase();
    const name = String(data.VoucherName || data.name || data.voucher_name || code).trim();
    const scope = normalizeScope(data.VoucherScope || data.voucher_scope || data.scope || data.applicableScope || 'SHOP');
    const discountType = normalizeDiscountType(data.DiscountType || data.discount_type || data.discountType);
    const discountValue = Number(data.DiscountValue ?? data.discount_value ?? data.discountValue);
    const rawMax = data.MaximumDiscountAmount ?? data.max_discount_amount ?? data.maxDiscount;
    const maxDiscount = rawMax !== null && rawMax !== undefined && rawMax !== '' ? Number(rawMax) : null;
    const minOrder = Number(data.MinimumOrderAmount ?? data.min_order_amount ?? data.minOrderValue ?? 0);
    const rawLimit = data.UsageLimit ?? data.usage_limit ?? data.usageLimit;
    const usageLimit = rawLimit !== null && rawLimit !== undefined && rawLimit !== '' ? Number(rawLimit) : null;
    const startAt = data.StartAt || data.start_at || data.startAt;
    const endAt = data.EndAt || data.end_at || data.endAt;
    const isActiveRaw = data.IsActive !== undefined ? data.IsActive : data.is_active;
    const isActive = isActiveRaw !== undefined ? (isActiveRaw ? 1 : 0) : 1;
    const createdBy = Number(data.created_by_user_id || data.CreatedByUserID || 1);

    const insertSql = `
      INSERT INTO dbo.vouchers (
        voucher_code, voucher_name, voucher_scope, discount_type, discount_value,
        max_discount_amount, min_order_amount, is_emergency_comp, usage_limit,
        used_count, start_at, end_at, is_active, created_by_user_id, created_at
      )
      OUTPUT INSERTED.voucher_id
      VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, 0, @9, @10, @11, @12, SYSDATETIME())
    `;
    const rows = await runner.query(insertSql, [
      code,
      name,
      scope,
      discountType,
      discountValue,
      maxDiscount,
      minOrder,
      data.is_emergency_comp ? 1 : 0,
      usageLimit,
      startAt,
      endAt,
      isActive,
      createdBy,
    ]);
    return await this.findById(rows[0]?.voucher_id, manager);
  }

  async updateVoucher(voucherId, patch, manager = null) {
    const runner = manager || this.dataSource;
    const code = patch.VoucherCode ?? patch.code ?? patch.voucher_code;
    const name = patch.VoucherName ?? patch.name ?? patch.voucher_name;
    const scope = patch.VoucherScope ?? patch.voucher_scope ?? patch.scope ?? patch.applicableScope;
    const discountType = patch.DiscountType ?? patch.discount_type ?? patch.discountType;
    const discountVal = patch.DiscountValue ?? patch.discount_value ?? patch.discountValue;
    const hasMax =
      patch.MaximumDiscountAmount !== undefined ||
      patch.max_discount_amount !== undefined ||
      patch.maxDiscount !== undefined;
    const rawMax = patch.MaximumDiscountAmount ?? patch.max_discount_amount ?? patch.maxDiscount;
    const minOrder = patch.MinimumOrderAmount ?? patch.min_order_amount ?? patch.minOrderValue;
    const hasLimit =
      patch.UsageLimit !== undefined ||
      patch.usage_limit !== undefined ||
      patch.usageLimit !== undefined;
    const rawLimit = patch.UsageLimit ?? patch.usage_limit ?? patch.usageLimit;
    const startAt = patch.StartAt ?? patch.start_at ?? patch.startAt;
    const endAt = patch.EndAt ?? patch.end_at ?? patch.endAt;
    const isActiveRaw = patch.IsActive !== undefined ? patch.IsActive : patch.is_active;

    const hasAnyUpdate =
      code !== undefined ||
      name !== undefined ||
      scope !== undefined ||
      discountType !== undefined ||
      discountVal !== undefined ||
      hasMax ||
      minOrder !== undefined ||
      hasLimit ||
      startAt !== undefined ||
      endAt !== undefined ||
      isActiveRaw !== undefined;

    if (hasAnyUpdate) {
      await runner.query(
        `UPDATE dbo.vouchers
         SET row_version = row_version + 1,
             voucher_code = CASE WHEN @1 = 1 THEN @2 ELSE voucher_code END,
             voucher_name = CASE WHEN @3 = 1 THEN @4 ELSE voucher_name END,
             voucher_scope = CASE WHEN @5 = 1 THEN @6 ELSE voucher_scope END,
             discount_type = CASE WHEN @7 = 1 THEN @8 ELSE discount_type END,
             discount_value = CASE WHEN @9 = 1 THEN CAST(@10 AS DECIMAL(15,2)) ELSE discount_value END,
             max_discount_amount = CASE WHEN @11 = 1 THEN CAST(@12 AS DECIMAL(15,2)) ELSE max_discount_amount END,
             min_order_amount = CASE WHEN @13 = 1 THEN CAST(@14 AS DECIMAL(15,2)) ELSE min_order_amount END,
             usage_limit = CASE WHEN @15 = 1 THEN CAST(@16 AS INT) ELSE usage_limit END,
             start_at = CASE WHEN @17 = 1 THEN TRY_CONVERT(DATETIME2(0), @18) ELSE start_at END,
             end_at = CASE WHEN @19 = 1 THEN TRY_CONVERT(DATETIME2(0), @20) ELSE end_at END,
             is_active = CASE WHEN @21 = 1 THEN CAST(@22 AS BIT) ELSE is_active END
         WHERE voucher_id = @0`,
        [
          Number(voucherId),
          code !== undefined ? 1 : 0,
          code !== undefined ? String(code).trim().toUpperCase() : null,
          name !== undefined ? 1 : 0,
          name !== undefined ? String(name).trim() : null,
          scope !== undefined ? 1 : 0,
          scope !== undefined ? normalizeScope(scope) : null,
          discountType !== undefined ? 1 : 0,
          discountType !== undefined ? normalizeDiscountType(discountType) : null,
          discountVal !== undefined ? 1 : 0,
          discountVal !== undefined ? Number(discountVal) : null,
          hasMax ? 1 : 0,
          hasMax && rawMax !== null && rawMax !== '' ? Number(rawMax) : null,
          minOrder !== undefined ? 1 : 0,
          minOrder !== undefined ? Number(minOrder) : null,
          hasLimit ? 1 : 0,
          hasLimit && rawLimit !== null && rawLimit !== '' ? Number(rawLimit) : null,
          startAt !== undefined ? 1 : 0,
          startAt !== undefined ? startAt : null,
          endAt !== undefined ? 1 : 0,
          endAt !== undefined ? endAt : null,
          isActiveRaw !== undefined ? 1 : 0,
          isActiveRaw !== undefined ? (isActiveRaw ? 1 : 0) : null,
        ]
      );
    }
    return await this.findById(voucherId, manager);
  }

  async findUsageHistory({ limit = 100 } = {}, manager = null) {
    const runner = manager || this.dataSource;
    const safeLimit = Math.min(200, Math.max(1, Math.trunc(Number(limit) || 100)));
    return await runner.query(
      `SELECT TOP (@0) * FROM (
         SELECT
           CONCAT('ORD-', so.shop_order_id) AS id,
           v.voucher_id,
           v.voucher_code,
           'shop' AS scope,
           so.order_code AS reference_code,
           u.full_name AS customer_name,
           u.phone_number AS customer_phone,
           so.subtotal_amount AS order_amount,
           so.discount_amount,
           CASE WHEN so.order_status IN (N'CANCELLED', N'RETURNED') THEN 'reverted' ELSE 'applied' END AS status,
           so.created_at AS used_at,
           CASE WHEN so.order_status IN (N'CANCELLED', N'RETURNED') THEN so.updated_at ELSE NULL END AS reverted_at,
           so.cancel_reason AS note
         FROM dbo.shop_orders so
         JOIN dbo.vouchers v ON v.voucher_id = so.voucher_id
         JOIN dbo.customers c ON c.customer_id = so.customer_id
         JOIN dbo.users u ON u.user_id = c.user_id
         WHERE so.voucher_id IS NOT NULL
         UNION ALL
         SELECT
           CONCAT('APT-', a.appointment_id) AS id,
           v.voucher_id,
           v.voucher_code,
           'service' AS scope,
           a.appointment_code AS reference_code,
           u.full_name AS customer_name,
           u.phone_number AS customer_phone,
           a.subtotal_amount AS order_amount,
           a.voucher_discount_amount AS discount_amount,
           CASE WHEN a.appointment_status IN (N'CANCELLED', N'HOLD_EXPIRED') THEN 'reverted' ELSE 'applied' END AS status,
           a.created_at AS used_at,
           CASE WHEN a.appointment_status IN (N'CANCELLED', N'HOLD_EXPIRED') THEN a.updated_at ELSE NULL END AS reverted_at,
           a.cancel_reason AS note
         FROM dbo.appointments a
         JOIN dbo.vouchers v ON v.voucher_id = a.voucher_id
         JOIN dbo.customers c ON c.customer_id = a.customer_id
         JOIN dbo.users u ON u.user_id = c.user_id
         WHERE a.voucher_id IS NOT NULL
       ) combined
       ORDER BY combined.used_at DESC`,
      [safeLimit]
    );
  }

  async findVoucherAuditLogs({ limit = 100 } = {}, manager = null) {
    const runner = manager || this.dataSource;
    const safeLimit = Math.min(200, Math.max(1, Math.trunc(Number(limit) || 100)));
    return await runner.query(
      `SELECT TOP (@0)
         al.audit_log_id, al.actor_user_id, al.actor_role, al.audit_group,
         al.action_type, al.entity_name, al.entity_id,
         al.old_values, al.new_values, al.reason, al.created_at,
         u.full_name AS actor_name
       FROM dbo.system_audit_logs al
       LEFT JOIN dbo.users u ON u.user_id = al.actor_user_id
       WHERE LOWER(al.entity_name) LIKE N'%voucher%'
          OR UPPER(al.action_type) LIKE N'VOUCHER%'
       ORDER BY al.created_at DESC, al.audit_log_id DESC`,
      [safeLimit]
    );
  }

  async deleteVoucher(voucherId, manager = null) {
    const runner = manager || this.dataSource;
    await runner.query(`DELETE FROM dbo.user_vouchers WHERE voucher_id = @0`, [Number(voucherId)]);
    await runner.query(`DELETE FROM dbo.vouchers WHERE voucher_id = @0`, [Number(voucherId)]);
    return { deleted: true, voucher_id: Number(voucherId) };
  }
}

export default new VoucherRepository();
