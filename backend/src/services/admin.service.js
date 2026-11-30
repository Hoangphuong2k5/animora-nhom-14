// Author: ToanNgoDev & Animora Team (Group 14)
import bcrypt from 'bcryptjs';
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';
import adminRepositoryInstance, { AdminRepository } from '../repositories/admin.repository.js';

export class AdminService {
  constructor(repo = adminRepositoryInstance) {
    this.repo = repo;
  }

  // ==========================================
  // MODULE 1: USER MANAGEMENT (7 ROLES)
  // ==========================================

  async getUsers(query) {
    const { roleId, accountStatus, search, limit, offset } = query;
    return await this.repo.findUsers({
      roleId: roleId ? Number(roleId) : undefined,
      accountStatus,
      search,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  async getUserById(userId) {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy tài khoản với ID: ${userId}`);
    }
    return user;
  }

  async createUser(data, currentUserId) {
    const {
      fullName,
      email,
      phoneNumber,
      password,
      roleCode,
      specialization,
      currentSalary,
      supplierName,
    } = data;

    // 1. Kiểm tra tính duy nhất của email
    const existingEmail = await this.repo.findUserByEmail(email);
    if (existingEmail) {
      throw new ApiError(StatusCodes.CONFLICT, 'Email này đã tồn tại trong hệ thống!');
    }

    // 2. Kiểm tra tính duy nhất của phone_number
    const existingPhone = await this.repo.findUserByPhone(phoneNumber);
    if (existingPhone) {
      throw new ApiError(StatusCodes.CONFLICT, 'Số điện thoại này đã tồn tại trong hệ thống!');
    }

    // 3. Kiểm tra vai trò trong dbo.roles
    const role = await this.repo.findRoleByCode(roleCode);
    if (!role) {
      throw new ApiError(StatusCodes.BAD_REQUEST, `Mã vai trò không hợp lệ: ${roleCode}`);
    }

    // 4. Mã hóa mật khẩu
    const passwordHash = await bcrypt.hash(password, 10);

    // 5. Sinh user_code chuẩn v1.5: USR-YYYYMMDD-XXXX
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const userCode = `USR-${dateStr}-${rand}`;

    // 6. Thực hiện tạo user và profile trong Transaction kèm Audit Log
    const result = await this.repo.runTransaction(async (mgr) => {
      const created = await this.repo.createUserWithProfile(
        {
          userCode,
          roleId: role.role_id,
          roleCode,
          fullName,
          email,
          phoneNumber,
          passwordHash,
          createdByUserId: currentUserId,
          specialization,
          currentSalary,
          supplierName,
        },
        mgr
      );

      // Ghi System Audit Log (HR_ADMIN)
      await this.repo.insertAuditLog(
        {
          actorUserId: currentUserId,
          actorRole: 'AD',
          auditGroup: 'HR_ADMIN',
          actionType: 'CREATE_USER',
          entityName: 'dbo.users',
          entityId: created.userId,
          newValues: {
            userId: created.userId,
            userCode,
            fullName,
            email,
            phoneNumber,
            roleCode,
            roleId: role.role_id,
          },
          reason: `Admin tạo tài khoản vai trò ${roleCode}`,
        },
        mgr
      );

      return created;
    });

    return await this.getUserById(result.userId);
  }

  async updateUser(userId, data, currentUserId) {
    const existingUser = await this.repo.findUserById(userId);
    if (!existingUser) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy tài khoản với ID: ${userId}`);
    }

    // Kiểm tra trùng email nếu thay đổi
    if (data.email && data.email !== existingUser.email) {
      const duplicate = await this.repo.findUserByEmail(data.email);
      if (duplicate) {
        throw new ApiError(StatusCodes.CONFLICT, 'Email mới đã tồn tại trong hệ thống!');
      }
    }

    // Kiểm tra trùng phone nếu thay đổi
    if (data.phoneNumber && data.phoneNumber !== existingUser.phone_number) {
      const duplicate = await this.repo.findUserByPhone(data.phoneNumber);
      if (duplicate) {
        throw new ApiError(StatusCodes.CONFLICT, 'Số điện thoại mới đã tồn tại trong hệ thống!');
      }
    }

    let roleId = undefined;
    if (data.roleCode) {
      const role = await this.repo.findRoleByCode(data.roleCode);
      if (!role) {
        throw new ApiError(StatusCodes.BAD_REQUEST, `Mã vai trò không hợp lệ: ${data.roleCode}`);
      }
      roleId = role.role_id;
    }

    return await this.repo.runTransaction(async (mgr) => {
      const updatedUser = await this.repo.updateUser(
        userId,
        {
          fullName: data.fullName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          roleId,
        },
        mgr
      );

      // Audit Log
      await this.repo.insertAuditLog(
        {
          actorUserId: currentUserId,
          actorRole: 'AD',
          auditGroup: 'HR_ADMIN',
          actionType: 'UPDATE_USER',
          entityName: 'dbo.users',
          entityId: userId,
          oldValues: {
            fullName: existingUser.full_name,
            email: existingUser.email,
            phoneNumber: existingUser.phone_number,
            roleCode: existingUser.role_code,
          },
          newValues: {
            fullName: data.fullName || existingUser.full_name,
            email: data.email || existingUser.email,
            phoneNumber: data.phoneNumber || existingUser.phone_number,
            roleCode: data.roleCode || existingUser.role_code,
          },
          reason: 'Admin cập nhật thông tin tài khoản',
        },
        mgr
      );

      return updatedUser;
    });
  }

  async updateUserStatus(userId, { accountStatus, reason }, currentUserId) {
    // 1. Guard Clause: Chặn tuyệt đối Admin tự khóa tài khoản của chính mình
    if (Number(userId) === Number(currentUserId)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Quy tắc bảo mật hệ thống: Admin không được phép tự khóa hoặc đổi trạng thái tài khoản của chính mình!'
      );
    }

    const existingUser = await this.repo.findUserById(userId);
    if (!existingUser) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy tài khoản với ID: ${userId}`);
    }

    if (existingUser.account_status === accountStatus) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Tài khoản hiện đã ở trạng thái ${accountStatus}!`
      );
    }

    return await this.repo.runTransaction(async (mgr) => {
      const updated = await this.repo.updateUserStatus(userId, accountStatus, mgr);

      // Audit Log
      await this.repo.insertAuditLog(
        {
          actorUserId: currentUserId,
          actorRole: 'AD',
          auditGroup: 'HR_ADMIN',
          actionType: 'USER_STATUS_CHANGE',
          entityName: 'dbo.users',
          entityId: userId,
          oldValues: { account_status: existingUser.account_status },
          newValues: { account_status: accountStatus },
          reason: reason || `Admin đổi trạng thái sang ${accountStatus}`,
        },
        mgr
      );

      return updated;
    });
  }

  // ==========================================
  // MODULE 2: SYSTEM AUDIT LOGS (APPEND-ONLY)
  // ==========================================

  async getAuditLogs(query) {
    const { auditGroup, actorUserId, entityName, entityId, startDate, endDate, limit, offset } = query;
    return await this.repo.findAuditLogs({
      auditGroup,
      actorUserId: actorUserId ? Number(actorUserId) : undefined,
      entityName,
      entityId,
      startDate,
      endDate,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  async getAuditLogById(auditLogId) {
    const log = await this.repo.findAuditLogById(auditLogId);
    if (!log) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy bản ghi Audit Log với ID: ${auditLogId}`);
    }
    return log;
  }

  // ==========================================
  // MODULE 3: SYSTEM SETTINGS
  // ==========================================

  async getSettings() {
    return await this.repo.findAllSettings();
  }

  async getSettingByKey(settingKey) {
    const setting = await this.repo.findSettingByKey(settingKey);
    if (!setting) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy tham số cấu hình với key: ${settingKey}`);
    }
    return setting;
  }

  async updateSetting(settingKey, { settingValue, description }, currentUserId) {
    const existing = await this.repo.findSettingByKey(settingKey);

    return await this.repo.runTransaction(async (mgr) => {
      const updated = await this.repo.upsertSetting(
        settingKey,
        settingValue,
        description,
        currentUserId,
        mgr
      );

      // Audit Log
      await this.repo.insertAuditLog(
        {
          actorUserId: currentUserId,
          actorRole: 'AD',
          auditGroup: 'HR_ADMIN',
          actionType: 'UPDATE_SYSTEM_SETTING',
          entityName: 'dbo.system_settings',
          entityId: settingKey,
          oldValues: existing ? { setting_value: existing.setting_value } : null,
          newValues: { setting_value: String(settingValue) },
          reason: description || 'Admin cập nhật tham số cấu hình hệ thống',
        },
        mgr
      );

      return updated;
    });
  }
}

export default new AdminService();
