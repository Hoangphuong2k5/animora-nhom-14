// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';
import { CustomerEntity } from '../entities/user.entity.js';

class VoucherRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  getRepo(entity, manager = null) {
    return manager ? manager.getRepository(entity) : this.dataSource.getRepository(entity);
  }

  async resolveCustomerByUserId(userId, manager = null) {
    const custRepo = this.getRepo(CustomerEntity, manager);
    return await custRepo.findOne({ where: { user_id: Number(userId) } });
  }

  async findAll({ search = '', scope = null } = {}, manager = null) {
    const runner = manager || this.dataSource;
    const whereClauses = ['v.is_active = 1'];
    const params = [];
    let idx = 0;

    if (search && String(search).trim()) {
      whereClauses.push(`(LOWER(v.voucher_code) LIKE @${idx} OR LOWER(v.voucher_name) LIKE @${idx})`);
      params.push(`%${String(search).trim().toLowerCase()}%`);
      idx++;
    }

    if (scope && String(scope).trim()) {
      whereClauses.push(`(v.voucher_scope = @${idx} OR v.voucher_scope = N'ALL')`);
      params.push(String(scope).trim().toUpperCase());
      idx++;
    }

    const sql = `
      SELECT v.voucher_id, v.voucher_code, v.voucher_name, v.voucher_scope,
             v.discount_type, v.discount_value, v.max_discount_amount, v.min_order_amount,
             v.is_emergency_comp, v.usage_limit, v.used_count, v.start_at, v.end_at,
             v.is_active, v.created_at
      FROM dbo.vouchers v
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY v.created_at DESC
    `;

    return await runner.query(sql, params);
  }

  async findById(voucherId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT v.voucher_id, v.voucher_code, v.voucher_name, v.voucher_scope,
              v.discount_type, v.discount_value, v.max_discount_amount, v.min_order_amount,
              v.is_emergency_comp, v.usage_limit, v.used_count, v.start_at, v.end_at,
              v.is_active, v.created_at
       FROM dbo.vouchers v
       WHERE v.voucher_id = @0`,
      [Number(voucherId)]
    );
    return rows.length > 0 ? rows[0] : null;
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
    return rows.length > 0 ? rows[0] : null;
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
      String(data.code || data.voucher_code).toUpperCase(),
      data.name || data.voucher_name,
      data.voucher_scope || data.scope || 'ALL',
      data.discount_type || data.discountType,
      Number(data.discount_value ?? data.discountValue),
      data.max_discount_amount !== undefined ? Number(data.max_discount_amount) : (data.maxDiscount !== undefined ? Number(data.maxDiscount) : null),
      Number(data.min_order_amount ?? data.minOrderValue ?? 0),
      data.is_emergency_comp ? 1 : 0,
      data.usage_limit ? Number(data.usage_limit) : null,
      data.start_at || data.startAt,
      data.end_at || data.endAt,
      data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1,
      Number(data.created_by_user_id || 1),
    ]);
    return await this.findById(rows[0]?.voucher_id, manager);
  }

  async updateVoucher(voucherId, patch, manager = null) {
    const runner = manager || this.dataSource;
    const setClauses = [];
    const params = [Number(voucherId)];
    let idx = 1;

    if (patch.name || patch.voucher_name) {
      setClauses.push(`voucher_name = @${idx}`);
      params.push(patch.name || patch.voucher_name);
      idx++;
    }
    if (patch.discount_value !== undefined || patch.discountValue !== undefined) {
      setClauses.push(`discount_value = @${idx}`);
      params.push(Number(patch.discount_value ?? patch.discountValue));
      idx++;
    }
    if (patch.is_active !== undefined) {
      setClauses.push(`is_active = @${idx}`);
      params.push(patch.is_active ? 1 : 0);
      idx++;
    }

    if (setClauses.length > 0) {
      await runner.query(`UPDATE dbo.vouchers SET ${setClauses.join(', ')} WHERE voucher_id = @0`, params);
    }
    return await this.findById(voucherId, manager);
  }

  async deleteVoucher(voucherId, manager = null) {
    const runner = manager || this.dataSource;
    await runner.query(`UPDATE dbo.vouchers SET is_active = 0 WHERE voucher_id = @0`, [Number(voucherId)]);
    return { deleted: true, voucher_id: Number(voucherId) };
  }
}

export default new VoucherRepository();
