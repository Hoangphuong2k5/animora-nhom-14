/**
 * Hằng số vai trò & trạng thái khớp 100% với Animora_v1.5 (1).sql và Animora_Tai_lieu_nghiep_vu_v1.5.md
 * Bao gồm đầy đủ 7 vai trò chuẩn:
 *   - KH:   Khách hàng (Customer)
 *   - BS:   Bác sĩ thú y (Doctor)
 *   - NVCS: Nhân viên chăm sóc (Care Staff)
 *   - LT:   Lễ tân (Receptionist)
 *   - QL:   Quản lý (Manager)
 *   - AD:   Admin
 *   - SUP:  Nhà cung cấp (Supplier)
 */

export const ROLES = {
  // 7 Role chuẩn theo CSDL v1.5 (dbo.roles.role_code)
  KH: 'KH',
  BS: 'BS',
  NVCS: 'NVCS',
  LT: 'LT',
  QL: 'QL',
  AD: 'AD',
  SUP: 'SUP',

  // Aliases tiếng Anh & tương thích ngược router / FE
  CUSTOMER: 'KH',
  customer: 'KH',

  DOCTOR: 'BS',
  doctor: 'BS',
  vet: 'BS',
  EXPERT: 'BS',
  expert: 'BS',

  CARE_STAFF: 'NVCS',
  care_staff: 'NVCS',
  carestaff: 'NVCS',
  nurse: 'NVCS',
  groomer: 'NVCS',
  trainer: 'NVCS',
  STAFF: 'NVCS',
  staff: 'NVCS',

  RECEPTIONIST: 'LT',
  receptionist: 'LT',
  reception: 'LT',
  letan: 'LT',
  frontdesk: 'LT',

  MANAGER: 'QL',
  manager: 'QL',
  WAREHOUSE: 'QL',
  warehouse: 'QL',

  ADMIN: 'AD',
  admin: 'AD',

  SUPPLIER: 'SUP',
  supplier: 'SUP',
};

export const DB_ROLES = {
  KH: 'KH',
  BS: 'BS',
  NVCS: 'NVCS',
  LT: 'LT',
  QL: 'QL',
  AD: 'AD',
  SUP: 'SUP',

  // Aliases tương thích ngược cho validators/services
  CUSTOMER: 'KH',
  DOCTOR: 'BS',
  CARE_STAFF: 'NVCS',
  RECEPTIONIST: 'LT',
  MANAGER: 'QL',
  ADMIN: 'AD',
  SUPPLIER: 'SUP',
};

export const ROLE_IDS = {
  KH: 1,
  BS: 2,
  NVCS: 3,
  LT: 4,
  QL: 5,
  AD: 6,
  SUP: 7,

  // Aliases
  customer: 1,
  doctor: 2,
  carestaff: 3,
  receptionist: 4,
  manager: 5,
  admin: 6,
  supplier: 7,
};

export const ROLE_NAMES = {
  1: 'KH',
  2: 'BS',
  3: 'NVCS',
  4: 'LT',
  5: 'QL',
  6: 'AD',
  7: 'SUP',
};

export const ROLE_TITLES = {
  KH: 'Khách hàng',
  BS: 'Bác sĩ thú y',
  NVCS: 'Nhân viên chăm sóc',
  LT: 'Lễ tân',
  QL: 'Quản lý',
  AD: 'Admin',
  SUP: 'Nhà cung cấp',
};

export const DEFAULT_REDIRECTS = {
  KH: '/customer',
  BS: '/doctor',
  NVCS: '/care',
  LT: '/counter',
  QL: '/manager',
  AD: '/admin',
  SUP: '/supplier',
};

export const DB_USER_STATUS = {
  ACTIVE: 'ACTIVE',
  LOCKED: 'LOCKED',
  INACTIVE: 'INACTIVE',
  PENDING_OTP: 'PENDING_OTP',
  WALK_IN: 'WALK_IN',
};

export const USER_STATUS = {
  ACTIVE: 'ACTIVE',
  LOCKED: 'LOCKED',
  INACTIVE: 'INACTIVE',
  PENDING_OTP: 'PENDING_OTP',
  WALK_IN: 'WALK_IN',
  BANNED: 'LOCKED',
  DELETED: 'INACTIVE',

  // Lowercase aliases
  active: 'ACTIVE',
  locked: 'LOCKED',
  inactive: 'INACTIVE',
  pending_otp: 'PENDING_OTP',
  walk_in: 'WALK_IN',
  banned: 'LOCKED',
  deleted: 'INACTIVE',
};

export const toDbRoleCode = (role) => {
  if (!role) return 'KH';
  const clean = String(role).trim();
  const upper = clean.toUpperCase();
  if (['KH', 'BS', 'NVCS', 'LT', 'QL', 'AD', 'SUP'].includes(upper)) {
    return upper;
  }
  const lower = clean.toLowerCase();
  return ROLES[lower] || 'KH';
};

export const toDbRoleName = toDbRoleCode;
export const toAppRoleName = (code) => toDbRoleCode(code);
export const toDbAccountStatus = (status) => {
  if (!status) return 'ACTIVE';
  const upper = String(status).trim().toUpperCase();
  if (['ACTIVE', 'LOCKED', 'INACTIVE', 'PENDING_OTP', 'WALK_IN'].includes(upper)) {
    return upper;
  }
  if (upper === 'BANNED') return 'LOCKED';
  if (upper === 'DELETED') return 'INACTIVE';
  return 'ACTIVE';
};
export const toAppAccountStatus = toDbAccountStatus;

export default {
  ROLES,
  DB_ROLES,
  ROLE_IDS,
  ROLE_NAMES,
  ROLE_TITLES,
  DEFAULT_REDIRECTS,
  DB_USER_STATUS,
  USER_STATUS,
  toDbRoleCode,
  toDbRoleName,
  toAppRoleName,
  toDbAccountStatus,
  toAppAccountStatus,
};
