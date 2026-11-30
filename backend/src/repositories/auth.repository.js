import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import {
  RoleEntity,
  UserEntity,
  CustomerEntity,
  StaffProfileEntity,
  UserSessionEntity,
} from '../entities/user.entity.js';
import {
  ROLES,
  ROLE_IDS,
  ROLE_TITLES,
  toDbRoleCode,
  toDbAccountStatus,
} from '../utils/constants.js';

const getRepo = (entity, manager = null) =>
  manager ? manager.getRepository(entity) : AppDataSource.getRepository(entity);

const runInTransaction = async (manager, work) => {
  if (manager) return await work(manager);
  return await AppDataSource.transaction(work);
};

/**
 * Hydrate User row kèm thông tin hồ sơ theo vai trò (Customer / Staff / Supplier)
 */
export const hydrateUser = async (userRow, manager = null) => {
  if (!userRow) return null;

  const userId = Number(userRow.user_id);
  const roleRepo = getRepo(RoleEntity, manager);
  const roleRow = await roleRepo.findOne({ where: { role_id: Number(userRow.role_id) } });

  const roleCode = roleRow?.role_code || 'KH';
  const roleName = roleRow?.role_name || ROLE_TITLES[roleCode] || 'Khách hàng';

  let customerProfile = null;
  let staffProfile = null;
  let supplierProfile = null;

  if (roleCode === ROLES.KH) {
    customerProfile = await getRepo(CustomerEntity, manager).findOne({
      where: { user_id: userId },
    });
  } else if ([ROLES.BS, ROLES.NVCS, ROLES.LT, ROLES.QL].includes(roleCode)) {
    staffProfile = await getRepo(StaffProfileEntity, manager).findOne({
      where: { user_id: userId },
    });
  } else if (roleCode === ROLES.SUP) {
    try {
      const supplierRows = await AppDataSource.query(
        'SELECT * FROM dbo.suppliers WHERE user_id = @0',
        [userId]
      );
      supplierProfile = supplierRows?.[0] || null;
    } catch {
      supplierProfile = null;
    }
  }

  return {
    id: userId,
    user_id: userId,
    user_code: userRow.user_code,
    role_id: Number(userRow.role_id),
    role: roleCode,
    role_code: roleCode,
    role_name: roleName,
    full_name: userRow.full_name,
    fullName: userRow.full_name,
    email: userRow.email || null,
    phone: userRow.phone_number || null,
    phone_number: userRow.phone_number || null,
    password_hash: userRow.password_hash,
    avatar_url: userRow.avatar_url || null,
    avatar: userRow.avatar_url || null,
    status: userRow.account_status,
    account_status: userRow.account_status,
    is_email_verified: Boolean(userRow.is_email_verified),
    failed_login_attempts: Number(userRow.failed_login_attempts || 0),
    locked_until: userRow.locked_until,
    last_login_at: userRow.last_login_at,
    created_at: userRow.created_at,
    updated_at: userRow.updated_at,

    // Profile theo Role
    customer_id: customerProfile ? Number(customerProfile.customer_id) : null,
    is_postpaid_locked: Boolean(customerProfile?.is_postpaid_locked),
    is_walk_in: Boolean(customerProfile?.is_walk_in),
    date_of_birth: customerProfile?.date_of_birth || null,
    gender: customerProfile?.gender || null,
    default_address: customerProfile?.default_address || null,
    postpaid_lock_reason: customerProfile?.postpaid_lock_reason || null,

    staff_id: staffProfile ? Number(staffProfile.staff_id) : null,
    staff_code: staffProfile?.staff_code || null,
    staff_role: staffProfile?.staff_role || null,
    specialization: staffProfile?.specialization || null,
    current_salary: staffProfile?.current_salary ? Number(staffProfile.current_salary) : null,

    supplier_id: supplierProfile ? Number(supplierProfile.supplier_id) : null,
    supplier_code: supplierProfile?.supplier_code || null,
    supplier_name: supplierProfile?.supplier_name || null,
  };
};

export const findByEmail = async (email, manager = null) => {
  if (!email) return null;
  const userRow = await getRepo(UserEntity, manager).findOne({
    where: { email: email.toLowerCase().trim() },
  });
  return await hydrateUser(userRow, manager);
};

export const findByPhone = async (phone, manager = null) => {
  if (!phone) return null;
  const cleanPhone = phone.trim();
  const userRow = await getRepo(UserEntity, manager).findOne({
    where: { phone_number: cleanPhone },
  });
  return await hydrateUser(userRow, manager);
};

export const findById = async (id, manager = null) => {
  if (!id) return null;
  const userRow = await getRepo(UserEntity, manager).findOne({
    where: { user_id: Number(id) },
  });
  return await hydrateUser(userRow, manager);
};

export const findRoleByCode = async (roleCode, manager = null) => {
  const code = toDbRoleCode(roleCode);
  return await getRepo(RoleEntity, manager).findOne({
    where: { role_code: code },
  });
};

export const findRoleByName = findRoleByCode;

/**
 * Sinh mã người dùng ngẫu nhiên hợp lệ (VD: USR-20261124-0001)
 */
const generateUserCode = () => {
  const dateStr = dayjs().format('YYYYMMDD');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `USR-${dateStr}-${rand}`;
};

/**
 * Sinh mã nhân viên ngẫu nhiên (VD: STF-BS-1234)
 */
const generateStaffCode = (roleCode) => {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `STF-${roleCode}-${rand}`;
};

/**
 * Tạo tài khoản người dùng và hồ sơ tương ứng theo Role trong 1 Transaction
 */
export const createUser = async (userData, manager = null) => {
  return await runInTransaction(manager, async (trx) => {
    const roleCode = toDbRoleCode(userData.role || userData.role_code || 'KH');
    const roleRow = await findRoleByCode(roleCode, trx);
    const roleId = roleRow?.role_id || ROLE_IDS[roleCode] || 1;

    const userCode = userData.user_code || generateUserCode();
    const fullName = (userData.fullName || userData.full_name || 'Người dùng').trim();
    const email = userData.email ? userData.email.toLowerCase().trim() : null;
    const phone = userData.phone || userData.phone_number || null;
    const status = toDbAccountStatus(userData.status || userData.account_status || 'ACTIVE');

    const userRepo = getRepo(UserEntity, trx);
    const newUser = userRepo.create({
      user_code: userCode,
      role_id: Number(roleId),
      full_name: fullName,
      email,
      phone_number: phone,
      password_hash: userData.password_hash || null,
      avatar_url: userData.avatar_url || userData.avatar || null,
      account_status: status,
      is_email_verified: Boolean(userData.is_email_verified),
      failed_login_attempts: 0,
      created_by_user_id: userData.created_by_user_id ? Number(userData.created_by_user_id) : null,
    });

    const savedUser = await userRepo.save(newUser);
    const userId = Number(savedUser.user_id);

    // Tạo hồ sơ liên quan tương ứng với Role
    if (roleCode === ROLES.KH) {
      const customerRepo = getRepo(CustomerEntity, trx);
      await customerRepo.save(
        customerRepo.create({
          user_id: userId,
          is_walk_in: Boolean(userData.is_walk_in),
          date_of_birth: userData.date_of_birth || null,
          gender: userData.gender || null,
          default_address: userData.address || null,
          is_postpaid_locked: false,
        })
      );
    } else if ([ROLES.BS, ROLES.NVCS, ROLES.LT, ROLES.QL].includes(roleCode)) {
      const staffRepo = getRepo(StaffProfileEntity, trx);
      await staffRepo.save(
        staffRepo.create({
          user_id: userId,
          staff_code: userData.staff_code || generateStaffCode(roleCode),
          staff_role: roleCode,
          employment_type: userData.employment_type || 'FULL_TIME',
          specialization: userData.specialization || null,
          biography: userData.biography || null,
          current_salary: userData.current_salary !== undefined ? Number(userData.current_salary) : null,
          is_active: true,
        })
      );
    } else if (roleCode === ROLES.SUP) {
      const supplierCode = userData.supplier_code || `SUP-${Math.floor(1000 + Math.random() * 9000)}`;
      await trx.query(
        `INSERT INTO dbo.suppliers (user_id, supplier_code, supplier_name, contact_person, phone_number, email, is_active)
         VALUES (@0, @1, @2, @3, @4, @5, 1)`,
        [
          userId,
          supplierCode,
          userData.supplier_name || fullName,
          userData.contact_person || fullName,
          phone,
          email,
        ]
      );
    }

    return await hydrateUser(savedUser, trx);
  });
};

/**
 * Cập nhật thời gian đăng nhập gần nhất & reset số lần đăng nhập sai
 */
export const updateLastLogin = async (userId, manager = null) => {
  const repo = getRepo(UserEntity, manager);
  return await repo.update(
    { user_id: Number(userId) },
    {
      last_login_at: new Date(),
      failed_login_attempts: 0,
      locked_until: null,
    }
  );
};

/**
 * Ghi nhận số lần đăng nhập sai và khóa tài khoản tạm thời nếu quá 5 lần
 */
export const incrementFailedAttempts = async (userId, currentAttempts = 0, manager = null) => {
  const newAttempts = currentAttempts + 1;
  const updateData = { failed_login_attempts: newAttempts };

  if (newAttempts >= 5) {
    updateData.account_status = 'LOCKED';
    updateData.locked_until = dayjs().add(30, 'minute').toDate(); // Khóa tạm 30 phút
  }

  const repo = getRepo(UserEntity, manager);
  await repo.update({ user_id: Number(userId) }, updateData);
  return updateData;
};

/**
 * Quản lý phiên đăng nhập (dbo.user_sessions)
 */
export const createSession = async ({ user_id, refresh_token_hash, device_info, ip_address, expires_at }, manager = null) => {
  const repo = getRepo(UserSessionEntity, manager);
  const session = repo.create({
    user_id: Number(user_id),
    refresh_token_hash,
    device_info: device_info || 'Unknown Device',
    ip_address: ip_address || '127.0.0.1',
    expires_at,
    last_active_at: new Date(),
  });
  return await repo.save(session);
};

export const revokeSession = async (refreshTokenHash, reason = 'USER_LOGOUT', manager = null) => {
  const repo = getRepo(UserSessionEntity, manager);
  return await repo.update(
    { refresh_token_hash: refreshTokenHash },
    {
      revoked_at: new Date(),
      revoke_reason: reason,
    }
  );
};

export const updatePassword = async (userId, newPasswordHash, manager = null) => {
  const repo = getRepo(UserEntity, manager);
  return await repo.update(
    { user_id: Number(userId) },
    {
      password_hash: newPasswordHash,
      updated_at: new Date(),
    }
  );
};

export default {
  findByEmail,
  findByPhone,
  findById,
  findRoleByCode,
  createUser,
  updateLastLogin,
  incrementFailedAttempts,
  createSession,
  revokeSession,
  updatePassword,
};
