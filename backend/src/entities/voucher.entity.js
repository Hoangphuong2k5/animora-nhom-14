// Author: ToanNgoDev & Animora Team (Group 14)
import { EntitySchema } from 'typeorm';

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.vouchers (Tầng 4 - CSDL Animora v1.5)
 */
export const VoucherEntity = new EntitySchema({
  name: 'Voucher',
  tableName: 'vouchers',
  columns: {
    voucher_id: { type: 'bigint', primary: true, generated: 'increment' },
    voucher_code: { type: 'nvarchar', length: 40, unique: true, nullable: false },
    voucher_name: { type: 'nvarchar', length: 150, nullable: false },
    voucher_scope: { type: 'nvarchar', length: 20, default: 'ALL' }, // ALL | SERVICE | SHOP
    discount_type: { type: 'nvarchar', length: 20, nullable: false }, // PERCENTAGE | FIXED_AMOUNT
    discount_value: { type: 'decimal', precision: 15, scale: 2, nullable: false },
    max_discount_amount: { type: 'decimal', precision: 15, scale: 2, nullable: true },
    min_order_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    is_emergency_comp: { type: 'bit', default: false },
    usage_limit: { type: 'int', nullable: true },
    used_count: { type: 'int', default: 0 },
    start_at: { type: 'datetime2', precision: 0, nullable: false },
    end_at: { type: 'datetime2', precision: 0, nullable: false },
    is_active: { type: 'bit', default: true },
    row_version: { type: 'int', default: 1 },
    created_by_user_id: { type: 'bigint', nullable: false },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.user_vouchers (Khách hàng lưu / sở hữu voucher)
 */
export const UserVoucherEntity = new EntitySchema({
  name: 'UserVoucher',
  tableName: 'user_vouchers',
  columns: {
    user_voucher_id: { type: 'bigint', primary: true, generated: 'increment' },
    customer_id: { type: 'bigint', nullable: false },
    voucher_id: { type: 'bigint', nullable: false },
    voucher_status: { type: 'nvarchar', length: 20, default: 'UNUSED' }, // UNUSED | USED | EXPIRED
    saved_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

// Alias tương thích ngược
export const VoucherUsageHistoryEntity = UserVoucherEntity;

export default { VoucherEntity, UserVoucherEntity, VoucherUsageHistoryEntity };
