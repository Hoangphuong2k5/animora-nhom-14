import { EntitySchema } from 'typeorm';

/**
 * 1. Danh mục 7 vai trò (dbo.roles)
 */
export const RoleEntity = new EntitySchema({
  name: 'Role',
  tableName: 'roles',
  columns: {
    role_id: { type: 'int', primary: true, generated: 'increment' },
    role_code: { type: 'nvarchar', length: 10, unique: true, nullable: false }, // KH, BS, NVCS, LT, QL, AD, SUP
    role_name: { type: 'nvarchar', length: 100, nullable: false },
    description: { type: 'nvarchar', length: 300, nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

/**
 * 2. Tài khoản người dùng trung tâm (dbo.users)
 */
export const UserEntity = new EntitySchema({
  name: 'User',
  tableName: 'users',
  columns: {
    user_id: { type: 'bigint', primary: true, generated: 'increment' },
    user_code: { type: 'nvarchar', length: 30, unique: true, nullable: false }, // VD: USR-20261122-0001
    role_id: { type: 'int', nullable: false },
    full_name: { type: 'nvarchar', length: 150, nullable: false },
    email: { type: 'nvarchar', length: 255, nullable: true },
    phone_number: { type: 'nvarchar', length: 15, nullable: true },
    password_hash: { type: 'nvarchar', length: 500, nullable: true },
    avatar_url: { type: 'nvarchar', length: 1000, nullable: true },
    account_status: { type: 'nvarchar', length: 20, default: 'ACTIVE' }, // WALK_IN, PENDING_OTP, ACTIVE, LOCKED, INACTIVE
    is_email_verified: { type: 'bit', default: false },
    failed_login_attempts: { type: 'int', default: 0 },
    locked_until: { type: 'datetime2', precision: 0, nullable: true },
    last_login_at: { type: 'datetime2', precision: 0, nullable: true },
    row_version: { type: 'int', default: 1 },
    created_by_user_id: { type: 'bigint', nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

/**
 * 3. Hồ sơ khách hàng (dbo.customers)
 */
export const CustomerEntity = new EntitySchema({
  name: 'Customer',
  tableName: 'customers',
  columns: {
    customer_id: { type: 'bigint', primary: true, generated: 'increment' },
    user_id: { type: 'bigint', unique: true, nullable: false },
    is_walk_in: { type: 'bit', default: false },
    upgraded_to_web_at: { type: 'datetime2', precision: 0, nullable: true },
    date_of_birth: { type: 'date', nullable: true },
    gender: { type: 'nvarchar', length: 20, nullable: true }, // MALE, FEMALE, OTHER
    default_address: { type: 'nvarchar', length: 500, nullable: true },
    is_postpaid_locked: { type: 'bit', default: false },
    postpaid_locked_at: { type: 'datetime2', precision: 0, nullable: true },
    postpaid_lock_reason: { type: 'nvarchar', length: 300, nullable: true },
    violation_reset_at: { type: 'datetime2', precision: 0, nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

// Alias tương thích ngược
export const CustomerProfileEntity = CustomerEntity;

/**
 * 4. Hồ sơ nhân viên vận hành (dbo.staff_profiles) - BS, NVCS, LT, QL
 */
export const StaffProfileEntity = new EntitySchema({
  name: 'StaffProfile',
  tableName: 'staff_profiles',
  columns: {
    staff_id: { type: 'bigint', primary: true, generated: 'increment' },
    user_id: { type: 'bigint', unique: true, nullable: false },
    staff_code: { type: 'nvarchar', length: 30, unique: true, nullable: false },
    staff_role: { type: 'nvarchar', length: 10, nullable: false }, // BS, NVCS, LT, QL
    employment_type: { type: 'nvarchar', length: 20, default: 'FULL_TIME' },
    specialization: { type: 'nvarchar', length: 200, nullable: true },
    biography: { type: 'nvarchar', length: 2000, nullable: true },
    hire_date: { type: 'date', nullable: true },
    current_salary: { type: 'decimal', precision: 15, scale: 2, nullable: true },
    is_active: { type: 'bit', default: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

/**
 * 5. Địa chỉ nhận hàng của khách (dbo.customer_addresses)
 */
export const AddressEntity = new EntitySchema({
  name: 'Address',
  tableName: 'customer_addresses',
  columns: {
    address_id: { type: 'bigint', primary: true, generated: 'increment' },
    customer_id: { type: 'bigint', nullable: false },
    address_label: { type: 'nvarchar', length: 50, nullable: true },
    recipient_name: { type: 'nvarchar', length: 150, nullable: false },
    recipient_phone: { type: 'nvarchar', length: 15, nullable: false },
    address_line: { type: 'nvarchar', length: 500, nullable: false },
    ward: { type: 'nvarchar', length: 150, nullable: true },
    district: { type: 'nvarchar', length: 150, nullable: true },
    province: { type: 'nvarchar', length: 150, nullable: false },
    is_default: { type: 'bit', default: false },
    is_active: { type: 'bit', default: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

/**
 * 6. Phiên đăng nhập người dùng (dbo.user_sessions)
 */
export const UserSessionEntity = new EntitySchema({
  name: 'UserSession',
  tableName: 'user_sessions',
  columns: {
    session_id: { type: 'uniqueidentifier', primary: true, default: () => 'NEWID()' },
    user_id: { type: 'bigint', nullable: false },
    refresh_token_hash: { type: 'nvarchar', length: 500, unique: true, nullable: false },
    device_info: { type: 'nvarchar', length: 300, nullable: true },
    ip_address: { type: 'nvarchar', length: 45, nullable: true },
    last_active_at: { type: 'datetime2', precision: 0, default: () => 'SYSDATETIME()' },
    expires_at: { type: 'datetime2', precision: 0, nullable: false },
    revoked_at: { type: 'datetime2', precision: 0, nullable: true },
    revoke_reason: { type: 'nvarchar', length: 50, nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

/**
 * 7. Xác thực OTP (dbo.otp_verifications)
 */
export const OtpVerificationEntity = new EntitySchema({
  name: 'OtpVerification',
  tableName: 'otp_verifications',
  columns: {
    otp_id: { type: 'bigint', primary: true, generated: 'increment' },
    user_id: { type: 'bigint', nullable: true },
    target_contact: { type: 'nvarchar', length: 255, nullable: false },
    otp_code_hash: { type: 'nvarchar', length: 255, nullable: false },
    purpose: { type: 'nvarchar', length: 30, nullable: false }, // REGISTER, UPGRADE_WALKIN, RESET_PASSWORD
    attempt_count: { type: 'int', default: 0 },
    is_used: { type: 'bit', default: false },
    expires_at: { type: 'datetime2', precision: 0, nullable: false },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

export const PasswordResetTokenEntity = OtpVerificationEntity;

/**
 * Tương thích ngược
 */
export const RescueStationProfileEntity = new EntitySchema({
  name: 'RescueStationProfilePlaceholder',
  tableName: 'roles', // dummy trỏ về bảng có sẵn
  columns: {
    role_id: { type: 'int', primary: true },
  },
});

export default {
  RoleEntity,
  UserEntity,
  CustomerEntity,
  CustomerProfileEntity,
  StaffProfileEntity,
  AddressEntity,
  UserSessionEntity,
  OtpVerificationEntity,
  PasswordResetTokenEntity,
  RescueStationProfileEntity,
};
