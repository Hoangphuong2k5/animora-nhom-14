import { AppDataSource } from '../config/data-source.js';
import {
  RoleEntity,
  UserEntity,
  CustomerEntity,
  CustomerProfileEntity,
  StaffProfileEntity,
  AddressEntity,
} from '../entities/user.entity.js';
import {
  hydrateUser,
  createUser as authCreateUser,
  findRoleByName,
} from './auth.repository.js';
import {
  ROLES,
  USER_STATUS,
  toDbRoleCode,
  toDbAccountStatus,
} from '../utils/constants.js';

const getRepo = (entity, manager = null) =>
  manager ? manager.getRepository(entity) : AppDataSource.getRepository(entity);

/**
 * Chuẩn hóa đối tượng Address từ CSDL v1.5 sang dữ liệu API cho Client
 */
const formatAddress = (addr, userId = null) => {
  if (!addr) return null;
  const addressId = Number(addr.address_id || addr.CustomerAddressID || addr.id);
  const customerId = Number(addr.customer_id || addr.CustomerID);

  return {
    id: addressId,
    address_id: addressId,
    customer_id: customerId,
    user_id: userId ? Number(userId) : undefined,
    address_label: addr.address_label || addr.AddressLabel || null,
    addressLabel: addr.address_label || addr.AddressLabel || null,
    recipient_name: addr.recipient_name || addr.RecipientName || '',
    receiverName: addr.recipient_name || addr.RecipientName || '',
    recipient_phone: addr.recipient_phone || addr.RecipientPhoneNumber || '',
    phone: addr.recipient_phone || addr.RecipientPhoneNumber || '',
    address_line: addr.address_line || addr.AddressLine || '',
    streetAddress: addr.address_line || addr.AddressLine || '',
    ward: addr.ward || addr.Ward || null,
    district: addr.district || addr.District || null,
    province: addr.province || addr.Province || '',
    city: addr.province || addr.Province || '',
    is_default: Boolean(addr.is_default !== undefined ? addr.is_default : addr.IsDefault),
    isDefault: Boolean(addr.is_default !== undefined ? addr.is_default : addr.IsDefault),
    is_active: Boolean(addr.is_active !== undefined ? addr.is_active : addr.IsActive),
    created_at: addr.created_at || addr.CreatedAt,
    updated_at: addr.updated_at || addr.UpdatedAt,
  };
};

/**
 * Đảm bảo tài khoản khách hàng luôn có bản ghi trong dbo.customers
 */
const ensureCustomerProfile = async (userId, manager = null) => {
  const customerRepo = getRepo(CustomerEntity, manager);
  let customer = await customerRepo.findOne({ where: { user_id: Number(userId) } });
  if (customer) return customer;

  const user = await getRepo(UserEntity, manager).findOne({ where: { user_id: Number(userId) } });
  if (!user) return null;

  customer = await customerRepo.save(
    customerRepo.create({
      user_id: Number(userId),
      is_walk_in: false,
      is_postpaid_locked: false,
    })
  );
  return customer;
};

// ==========================================
// 1. TRUY VẤN VÀ CẬP NHẬT USER PROFILE
// ==========================================

const findById = async (id, manager = null) => {
  const userRow = await getRepo(UserEntity, manager).findOne({
    where: { user_id: Number(id) },
  });
  return await hydrateUser(userRow, manager);
};

const findByEmail = async (email, manager = null) => {
  if (!email) return null;
  const userRow = await getRepo(UserEntity, manager).findOne({
    where: { email: email.toLowerCase().trim() },
  });
  return await hydrateUser(userRow, manager);
};

/**
 * [ACC-04] Cập nhật thông tin Profile cá nhân khách hàng (dbo.users + dbo.customers)
 */
const updateProfile = async (id, updateData, manager = null) => {
  const userId = Number(id);
  const run = async (trxManager) => {
    const userRepo = getRepo(UserEntity, trxManager);
    const userRow = await userRepo.findOne({ where: { user_id: userId } });
    if (!userRow) return null;

    // 1. Cập nhật bảng dbo.users
    const userPatch = { updated_at: new Date() };
    const fullName = updateData.full_name ?? updateData.fullName;
    const phone = updateData.phone ?? updateData.phone_number;
    const avatar = updateData.avatar ?? updateData.avatar_url;

    if (fullName !== undefined) userPatch.full_name = fullName.trim();
    if (phone !== undefined) userPatch.phone_number = phone.trim();
    if (avatar !== undefined) userPatch.avatar_url = avatar;

    await userRepo.update({ user_id: userId }, userPatch);

    // 2. Cập nhật bảng dbo.customers nếu người dùng là Khách hàng
    const customerRepo = getRepo(CustomerEntity, trxManager);
    let customer = await customerRepo.findOne({ where: { user_id: userId } });
    if (customer) {
      const customerPatch = { updated_at: new Date() };
      const dob = updateData.date_of_birth ?? updateData.dateOfBirth;
      const gender = updateData.gender;
      const defAddress = updateData.default_address ?? updateData.defaultAddress;

      if (dob !== undefined) customerPatch.date_of_birth = dob ? new Date(dob) : null;
      if (gender !== undefined) customerPatch.gender = gender;
      if (defAddress !== undefined) customerPatch.default_address = defAddress;

      if (Object.keys(customerPatch).length > 1) {
        await customerRepo.update({ user_id: userId }, customerPatch);
      }
    }

    // 3. Cập nhật bảng dbo.staff_profiles nếu là Nhân sự
    const staffRepo = getRepo(StaffProfileEntity, trxManager);
    const staff = await staffRepo.findOne({ where: { user_id: userId } });
    if (staff) {
      const staffPatch = { updated_at: new Date() };
      if (updateData.specialization !== undefined) {
        staffPatch.specialization = updateData.specialization;
      }
      const biography = updateData.biography ?? updateData.bio;
      if (biography !== undefined) {
        staffPatch.biography = biography;
      }
      if (Object.keys(staffPatch).length > 1) {
        await staffRepo.update({ user_id: userId }, staffPatch);
      }
    }

    return await findById(userId, trxManager);
  };

  return manager ? await run(manager) : await AppDataSource.transaction(run);
};

// ==========================================
// 2. [ACC-05] QUẢN LÝ SỔ ĐỊA CHỈ GIAO HÀNG (dbo.customer_addresses)
// ==========================================

/**
 * Lấy danh sách địa chỉ nhận hàng của khách
 */
const findAddressesByUserId = async (userId, manager = null) => {
  const customer = await getRepo(CustomerEntity, manager).findOne({
    where: { user_id: Number(userId) },
  });
  if (!customer) return [];

  const rows = await getRepo(AddressEntity, manager).find({
    where: {
      customer_id: Number(customer.customer_id),
      is_active: true,
    },
    order: {
      is_default: 'DESC',
      created_at: 'DESC',
    },
  });

  return rows.map((row) => formatAddress(row, userId));
};

/**
 * Lấy chi tiết một địa chỉ theo ID
 */
const findAddressById = async (id, manager = null) => {
  const row = await getRepo(AddressEntity, manager).findOne({
    where: {
      address_id: Number(id),
      is_active: true,
    },
  });
  if (!row) return null;

  const customer = await getRepo(CustomerEntity, manager).findOne({
    where: { customer_id: Number(row.customer_id) },
  });

  return formatAddress(row, customer ? Number(customer.user_id) : null);
};

/**
 * Xóa trạng thái mặc định của các địa chỉ cũ khi gán địa chỉ mới làm mặc định
 */
const clearDefaultAddresses = async (userId, exceptId = null, manager = null) => {
  const customer = await getRepo(CustomerEntity, manager).findOne({
    where: { user_id: Number(userId) },
  });
  if (!customer) return;

  const qb = getRepo(AddressEntity, manager)
    .createQueryBuilder()
    .update(AddressEntity)
    .set({ is_default: false, updated_at: new Date() })
    .where('customer_id = :customerId', { customerId: Number(customer.customer_id) })
    .andWhere('is_active = 1');

  if (exceptId) {
    qb.andWhere('address_id != :exceptId', { exceptId: Number(exceptId) });
  }

  await qb.execute();
};

/**
 * Đếm số lượng địa chỉ hiện tại của khách
 */
const countAddressesByUserId = async (userId, manager = null) => {
  const customer = await getRepo(CustomerEntity, manager).findOne({
    where: { user_id: Number(userId) },
  });
  if (!customer) return 0;

  return await getRepo(AddressEntity, manager).count({
    where: {
      customer_id: Number(customer.customer_id),
      is_active: true,
    },
  });
};

/**
 * Thêm địa chỉ nhận hàng mới
 */
const createAddress = async (addressData, manager = null) => {
  const userId = Number(addressData.user_id ?? addressData.userId);
  const customer = await ensureCustomerProfile(userId, manager);
  if (!customer) {
    throw new Error('Không tìm thấy hồ sơ khách hàng để tạo địa chỉ');
  }

  const isDefault = Boolean(addressData.is_default ?? addressData.isDefault);
  if (isDefault) {
    await clearDefaultAddresses(userId, null, manager);
  }

  const repo = getRepo(AddressEntity, manager);
  const saved = await repo.save(
    repo.create({
      customer_id: Number(customer.customer_id),
      address_label: addressData.addressLabel || addressData.address_label || null,
      recipient_name: addressData.receiver_name ?? addressData.receiverName,
      recipient_phone: addressData.phone ?? addressData.recipient_phone,
      address_line: addressData.street_address ?? addressData.streetAddress ?? addressData.address_line,
      ward: addressData.ward || null,
      district: addressData.district || null,
      province: addressData.city ?? addressData.province,
      is_default: isDefault,
      is_active: true,
    })
  );

  // Nếu là mặc định, đồng bộ vào default_address của dbo.customers
  if (isDefault) {
    const fullText = [saved.address_line, saved.ward, saved.district, saved.province].filter(Boolean).join(', ');
    await getRepo(CustomerEntity, manager).update(
      { customer_id: Number(customer.customer_id) },
      { default_address: fullText, updated_at: new Date() }
    );
  }

  return formatAddress(saved, userId);
};

/**
 * Cập nhật thông tin địa chỉ nhận hàng
 */
const updateAddress = async (id, addressData, manager = null) => {
  const addressId = Number(id);
  const patch = { updated_at: new Date() };

  if (addressData.receiver_name !== undefined || addressData.receiverName !== undefined) {
    patch.recipient_name = addressData.receiver_name ?? addressData.receiverName;
  }
  if (addressData.phone !== undefined || addressData.recipient_phone !== undefined) {
    patch.recipient_phone = addressData.phone ?? addressData.recipient_phone;
  }
  if (addressData.street_address !== undefined || addressData.streetAddress !== undefined || addressData.address_line !== undefined) {
    patch.address_line = addressData.street_address ?? addressData.streetAddress ?? addressData.address_line;
  }
  if (addressData.ward !== undefined) patch.ward = addressData.ward;
  if (addressData.district !== undefined) patch.district = addressData.district;
  if (addressData.city !== undefined || addressData.province !== undefined) {
    patch.province = addressData.city ?? addressData.province;
  }
  if (addressData.addressLabel !== undefined || addressData.address_label !== undefined) {
    patch.address_label = addressData.addressLabel ?? addressData.address_label;
  }
  if (addressData.is_default !== undefined || addressData.isDefault !== undefined) {
    patch.is_default = Boolean(addressData.is_default ?? addressData.isDefault);
  }

  await getRepo(AddressEntity, manager).update({ address_id: addressId }, patch);
  const updatedRow = await getRepo(AddressEntity, manager).findOne({
    where: { address_id: addressId, is_active: true },
  });

  if (updatedRow && patch.is_default === true) {
    const fullText = [
      updatedRow.address_line,
      updatedRow.ward,
      updatedRow.district,
      updatedRow.province,
    ]
      .filter(Boolean)
      .join(', ');
    await getRepo(CustomerEntity, manager).update(
      { customer_id: Number(updatedRow.customer_id) },
      { default_address: fullText, updated_at: new Date() }
    );
  }

  return await findAddressById(addressId, manager);
};

/**
 * Xóa mềm địa chỉ (đánh dấu is_active = false)
 */
const deleteAddress = async (id, manager = null) => {
  return await getRepo(AddressEntity, manager).update(
    { address_id: Number(id) },
    { is_active: false, is_default: false, updated_at: new Date() }
  );
};

// ==========================================
// 3. [ACC-08] QUẢN TRỊ TÀI KHOẢN (ADMIN)
// ==========================================

const findUsersPaginated = async ({ page = 1, limit = 10, search = '', role, status }) => {
  const qb = AppDataSource.createQueryBuilder()
    .select([
      'u.user_id AS user_id',
      'u.user_code AS user_code',
      'u.role_id AS role_id',
      'r.role_code AS role_code',
      'r.role_name AS role_name',
      'u.full_name AS full_name',
      'u.email AS email',
      'u.phone_number AS phone_number',
      'u.account_status AS account_status',
      'u.is_email_verified AS is_email_verified',
      'u.avatar_url AS avatar_url',
      'u.last_login_at AS last_login_at',
      'u.created_at AS created_at',
      'u.updated_at AS updated_at',
    ])
    .from(UserEntity, 'u')
    .innerJoin(RoleEntity, 'r', 'r.role_id = u.role_id');

  if (search) {
    qb.andWhere(
      '(u.email LIKE :search OR u.phone_number LIKE :search OR u.full_name LIKE :search OR u.user_code LIKE :search)',
      { search: `%${search}%` }
    );
  }

  if (role) {
    qb.andWhere('r.role_code = :roleCode', { roleCode: toDbRoleCode(role) });
  }

  if (status) {
    qb.andWhere('u.account_status = :accountStatus', { accountStatus: toDbAccountStatus(status) });
  } else {
    qb.andWhere('u.account_status != :inactiveStatus', {
      inactiveStatus: 'INACTIVE',
    });
  }

  const totalItems = await qb.getCount();
  const rows = await qb
    .orderBy('u.created_at', 'DESC')
    .offset((Number(page) - 1) * Number(limit))
    .limit(Number(limit))
    .getRawMany();

  const items = rows.map((row) => ({
    id: Number(row.user_id),
    user_id: Number(row.user_id),
    user_code: row.user_code,
    role_id: Number(row.role_id),
    role: row.role_code,
    role_code: row.role_code,
    role_name: row.role_name,
    email: row.email,
    phone: row.phone_number || null,
    full_name: row.full_name,
    fullName: row.full_name,
    avatar: row.avatar_url || null,
    status: row.account_status,
    account_status: row.account_status,
    is_email_verified: Boolean(row.is_email_verified),
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));

  return { items, totalItems };
};

const createUser = async (userData, manager = null) => {
  return await authCreateUser(userData, manager);
};

const updateUser = async (id, updateData, manager = null) => {
  const userId = Number(id);
  const run = async (trxManager) => {
    const userRepo = getRepo(UserEntity, trxManager);
    const existing = await userRepo.findOne({ where: { user_id: userId } });
    if (!existing) return null;

    const userPatch = { updated_at: new Date() };
    if (updateData.phone !== undefined) userPatch.phone_number = updateData.phone;
    if (updateData.status !== undefined) {
      userPatch.account_status = toDbAccountStatus(updateData.status);
    }
    if (updateData.role !== undefined) {
      const roleRow = await findRoleByName(updateData.role, trxManager);
      if (roleRow) {
        userPatch.role_id = Number(roleRow.role_id);
      }
    }

    await userRepo.update({ user_id: userId }, userPatch);
    await updateProfile(userId, updateData, trxManager);
    return await findById(userId, trxManager);
  };

  return manager ? await run(manager) : await AppDataSource.transaction(run);
};

const softDeleteUser = async (id, manager = null) => {
  await getRepo(UserEntity, manager).update(
    { user_id: Number(id) },
    { account_status: 'INACTIVE', updated_at: new Date() }
  );
  return true;
};

export {
  findById,
  findByEmail,
  updateProfile,
  findUsersPaginated,
  createUser,
  updateUser,
  softDeleteUser,
  findAddressesByUserId,
  findAddressById,
  countAddressesByUserId,
  clearDefaultAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
};

export default {
  findById,
  findByEmail,
  updateProfile,
  findUsersPaginated,
  createUser,
  updateUser,
  softDeleteUser,
  findAddressesByUserId,
  findAddressById,
  countAddressesByUserId,
  clearDefaultAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
};
