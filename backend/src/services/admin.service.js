// Author: ToanNgoDev & Animora Team (Group 14)
import bcrypt from 'bcryptjs';
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';
import adminRepositoryInstance, { AdminRepository } from '../repositories/admin.repository.js';
import { invalidateUserAuthCache } from '../middlewares/auth.middleware.js';
import { invalidateSettingsCache } from './settings-cache.service.js';
import { invalidateAiPublicContextCache } from './ai-public-context.service.js';
import { AppDataSource } from '../config/data-source.js';
import payosProvider from '../providers/payos.provider.js';

const SECRET_KEY_PATTERN =
  /secret|api_key|apikey|checksum|password|token|private_key|payos_(client_id|api_key|checksum_key)/i;

export class AdminService {
  constructor(repo = adminRepositoryInstance) {
    this.repo = repo;
  }

  // ==========================================
  // MODULE 1: USER MANAGEMENT (7 ROLES)
  // ==========================================

  async getUsers(query) {
    const { roleId, roleCode, accountStatus, search, limit, offset } = query;
    const filterParams = {
      roleId: roleId ? Number(roleId) : undefined,
      accountStatus,
      search,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    };
    if (roleCode) {
      filterParams.roleCode = String(roleCode).trim().toUpperCase();
    }
    return await this.repo.findUsers(filterParams);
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
      licenseNumber,
      licenseVerifiedExternally,
      currentSalary,
      supplierName,
      supplierCode,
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

    // 3b. Guard CCHN cho Bác sĩ thú y (nếu trường licenseVerifiedExternally được truyền tường minh = false)
    if (roleCode === 'BS' && licenseVerifiedExternally === false) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Bác sĩ thú y bắt buộc xác nhận đã đối chiếu văn bằng & CCHN bản gốc thủ công ngoài hệ thống!'
      );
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
          licenseNumber,
          licenseVerifiedExternally,
          currentSalary,
          supplierName,
          supplierCode,
        },
        mgr
      );

      // Ghi System Audit Log (HR_ADMIN) — tuyệt đối không ghi password plaintext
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
            ...(licenseNumber ? { licenseNumber: String(licenseNumber).trim().toUpperCase() } : {}),
            ...(supplierCode ? { supplierCode: String(supplierCode).trim().toUpperCase() } : {}),
          },
          reason:
            roleCode === 'BS' && licenseNumber
              ? `Admin cấp tài khoản BS (${String(licenseNumber).trim().toUpperCase()} — đã xác minh CCHN thủ công)`
              : `Admin tạo tài khoản vai trò ${roleCode}`,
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
    let isRoleChanged = false;
    if (data.roleCode) {
      const currentRole = String(existingUser.role_code || '').toUpperCase();
      const targetRole = String(data.roleCode || '').toUpperCase();

      if (currentRole !== targetRole) {
        isRoleChanged = true;

        // Guard 1: Cấm tự đổi vai trò chính mình
        if (Number(userId) === Number(currentUserId)) {
          throw new ApiError(
            StatusCodes.BAD_REQUEST,
            'Quy tắc bảo mật hệ thống: Admin không được phép tự thay đổi vai trò của chính mình!'
          );
        }

        // Guard 2: Cấm hạ quyền/đổi vai trò Admin hoạt động cuối cùng (và bảo vệ vai trò AD/QL)
        if (currentRole === 'AD') {
          if (typeof this.repo.countActiveAdmins === 'function') {
            const activeAdmins = await this.repo.countActiveAdmins();
            if (activeAdmins <= 1) {
              throw new ApiError(
                StatusCodes.BAD_REQUEST,
                'Hệ thống bắt buộc duy trì ít nhất 1 tài khoản Admin đang hoạt động!'
              );
            }
          }
          throw new ApiError(
            StatusCodes.FORBIDDEN,
            'Quy tắc bảo mật v1.5: Không được phép hạ quyền trực tiếp tài khoản Quản trị viên (AD)!'
          );
        }

        // Guard 3: Cấm nâng quyền trực tiếp lên Admin (AD)
        if (targetRole === 'AD') {
          throw new ApiError(
            StatusCodes.FORBIDDEN,
            'Quy tắc bảo mật v1.5: Không cho phép nâng quyền trực tiếp tài khoản thường lên Quản trị viên (AD)!'
          );
        }

        // Guard 4: Cấm nâng quyền trực tiếp từ KH/SUP lên nội bộ (AD, QL, BS, NVCS, LT)
        if (['KH', 'SUP'].includes(currentRole) && ['AD', 'QL', 'BS', 'NVCS', 'LT'].includes(targetRole)) {
          throw new ApiError(
            StatusCodes.FORBIDDEN,
            `Quy tắc bảo mật v1.5: Không được phép nâng quyền trực tiếp tài khoản ${currentRole} lên vai trò nội bộ ${targetRole}!`
          );
        }

        // Guard 5: Cấm chuyển sang BS nếu tài khoản chưa có Số CCHN được xác minh
        if (targetRole === 'BS' && !existingUser.license_number && !data.licenseNumber) {
          throw new ApiError(
            StatusCodes.BAD_REQUEST,
            'Không thể chuyển sang Bác sĩ thú y (BS) khi chưa có Số CCHN đã xác minh thủ công. Vui lòng dùng luồng Cấp tài khoản BS mới!'
          );
        }

        // Guard 6: Cấm đổi vai trò BS/NVCS đang có lịch hẹn hiệu lực hoặc SUP có PO đang mở
        if (['BS', 'NVCS'].includes(currentRole) && typeof this.repo.countActiveStaffAppointments === 'function') {
          const activeCount = await this.repo.countActiveStaffAppointments(userId);
          if (activeCount > 0) {
            throw new ApiError(
              StatusCodes.CONFLICT,
              `Không thể đổi vai trò ${currentRole}: Nhân sự đang có ${activeCount} lịch hẹn hiệu lực chưa hoàn tất!`
            );
          }
        }
        if (currentRole === 'SUP' && typeof this.repo.countOpenSupplierPos === 'function') {
          const openPoCount = await this.repo.countOpenSupplierPos(userId);
          if (openPoCount > 0) {
            throw new ApiError(
              StatusCodes.CONFLICT,
              `Không thể đổi vai trò Nhà cung cấp: Đang có ${openPoCount} đơn nhập hàng (PO) đang mở!`
            );
          }
        }
      }

      const role = await this.repo.findRoleByCode(targetRole);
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
          actionType: isRoleChanged ? 'CHANGE_USER_ROLE' : 'UPDATE_USER',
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
          reason: data.reason?.trim() || (isRoleChanged ? 'Admin thay đổi phân quyền vai trò' : 'Admin cập nhật thông tin tài khoản'),
        },
        mgr
      );

      if (isRoleChanged) {
        invalidateUserAuthCache(userId);
      }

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

    if (
      String(existingUser.account_status || '').toUpperCase() === 'WALK_IN' ||
      Boolean(existingUser.is_walk_in)
    ) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Khách vãng lai chưa có tài khoản Web nên không áp dụng thao tác khóa/mở khóa tài khoản!'
      );
    }

    if (existingUser.account_status === accountStatus) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Tài khoản hiện đã ở trạng thái ${accountStatus}!`
      );
    }

    // 2. Guard v1.5: Cấm khóa Admin hoạt động cuối cùng; không khóa BS/NVCS có lịch hiệu lực hoặc SUP có PO mở
    if (accountStatus === 'LOCKED') {
      const roleCode = String(existingUser.role_code || '').toUpperCase();
      if (roleCode === 'AD' && typeof this.repo.countActiveAdmins === 'function') {
        const activeAdmins = await this.repo.countActiveAdmins();
        if (activeAdmins <= 1) {
          throw new ApiError(
            StatusCodes.BAD_REQUEST,
            'Hệ thống bắt buộc duy trì ít nhất 1 tài khoản Admin đang hoạt động!'
          );
        }
      }
      if (['BS', 'NVCS'].includes(roleCode) && typeof this.repo.countActiveStaffAppointments === 'function') {
        const activeCount = await this.repo.countActiveStaffAppointments(userId);
        if (activeCount > 0) {
          throw new ApiError(
            StatusCodes.CONFLICT,
            `Không thể khóa tài khoản ${roleCode}: Nhân sự đang có ${activeCount} lịch hẹn chưa hoàn tất!`
          );
        }
      }
      if (roleCode === 'SUP' && typeof this.repo.countOpenSupplierPos === 'function') {
        const openPoCount = await this.repo.countOpenSupplierPos(userId);
        if (openPoCount > 0) {
          throw new ApiError(
            StatusCodes.CONFLICT,
            `Không thể khóa tài khoản Nhà cung cấp: Đang có ${openPoCount} đơn nhập hàng (PO) đang mở!`
          );
        }
      }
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

      invalidateUserAuthCache(userId);

      return updated;
    });
  }

  async resetUserPassword(userId, { newPassword, reason }, currentUserId) {
    const existingUser = await this.repo.findUserById(userId);
    if (!existingUser) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy tài khoản với ID: ${userId}`);
    }

    if (
      String(existingUser.account_status || '').toUpperCase() === 'WALK_IN' ||
      Boolean(existingUser.is_walk_in)
    ) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Khách vãng lai chưa có tài khoản Web — không thể đặt lại mật khẩu!'
      );
    }

    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 5) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Lý do đặt lại mật khẩu bắt buộc có ít nhất 5 ký tự!'
      );
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);

    return await this.repo.runTransaction(async (mgr) => {
      const updated = await this.repo.updateUserPasswordAndRevokeSessions(userId, passwordHash, mgr);

      // Audit Log an toàn — tuyệt đối không lưu plaintext password
      await this.repo.insertAuditLog(
        {
          actorUserId: currentUserId,
          actorRole: 'AD',
          auditGroup: 'HR_ADMIN',
          actionType: 'RESET_PASSWORD',
          entityName: 'dbo.users',
          entityId: userId,
          oldValues: { password_status: 'MASKED' },
          newValues: { password_status: 'RESET_BY_ADMIN', sessions_revoked: true },
          reason: cleanReason,
        },
        mgr
      );

      invalidateUserAuthCache(userId);

      return {
        user_id: Number(updated?.user_id ?? userId),
        email: updated?.email ?? existingUser.email,
        full_name: updated?.full_name ?? existingUser.full_name,
        password_reset: true,
        sessions_revoked: true,
      };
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
    const rows = await this.repo.findAllSettings();
    return (rows || []).filter((r) => !SECRET_KEY_PATTERN.test(String(r.setting_key || '')));
  }

  async getSettingByKey(settingKey) {
    if (SECRET_KEY_PATTERN.test(String(settingKey || ''))) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Không được phép truy xuất khóa bảo mật nhạy cảm qua API!');
    }
    const setting = await this.repo.findSettingByKey(settingKey);
    if (!setting) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy tham số cấu hình với key: ${settingKey}`);
    }
    return setting;
  }

  async updateSetting(settingKey, { settingValue, description, reason }, currentUserId) {
    const cleanKey = String(settingKey || '').trim();
    if (SECRET_KEY_PATTERN.test(cleanKey)) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        `Khóa cấu hình [${cleanKey}] là khóa bí mật hệ thống (.env), không được lưu vào dbo.system_settings!`
      );
    }
    if (cleanKey === 'payment.allow_online_cash_prepay' && String(settingValue).toLowerCase() === 'true') {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Quy tắc khóa cứng Animora v1.5: Không bao giờ hỗ trợ tiền mặt nộp trước Online!'
      );
    }

    const existing = await this.repo.findSettingByKey(cleanKey);
    const nextValueStr = String(settingValue);
    if (existing && String(existing.setting_value ?? '').trim() === nextValueStr.trim()) {
      return existing;
    }

    return await this.repo.runTransaction(async (mgr) => {
      const updated = await this.repo.upsertSetting(
        cleanKey,
        nextValueStr,
        description !== undefined ? description : null,
        currentUserId,
        mgr
      );

      // Audit Log (chỉ ghi khi giá trị thực sự thay đổi)
      await this.repo.insertAuditLog(
        {
          actorUserId: currentUserId,
          actorRole: 'AD',
          auditGroup: 'HR_ADMIN',
          actionType: 'UPDATE_SYSTEM_SETTING',
          entityName: 'dbo.system_settings',
          entityId: cleanKey,
          oldValues: existing ? { setting_value: existing.setting_value } : null,
          newValues: { setting_value: nextValueStr },
          reason: reason?.trim() || description || 'Admin cập nhật tham số cấu hình hệ thống',
        },
        mgr
      );

      invalidateSettingsCache();
      invalidateAiPublicContextCache();

      return updated;
    });
  }

  async batchUpdateSettings({ items, reason }, currentUserId) {
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 5) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Lý do cập nhật cấu hình phải có ít nhất 5 ký tự!');
    }

    // 1. Validate tất cả key trước khi mở transaction
    const incomingMap = new Map();
    for (const item of items || []) {
      const key = String(item.settingKey || '').trim();
      const val = String(item.settingValue ?? '');
      if (SECRET_KEY_PATTERN.test(key)) {
        throw new ApiError(
          StatusCodes.FORBIDDEN,
          `Khóa cấu hình [${key}] là khóa bí mật hệ thống (.env), không được lưu vào dbo.system_settings!`
        );
      }
      if (key === 'payment.allow_online_cash_prepay' && val.toLowerCase() === 'true') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Quy tắc khóa cứng Animora v1.5: Không bao giờ hỗ trợ tiền mặt nộp trước Online!'
        );
      }
      incomingMap.set(key, { settingKey: key, settingValue: val, description: item.description });
    }

    // Guard: Không cho tắt đồng thời cả PayOS QR và Chuyển khoản ngân hàng
    if (
      incomingMap.has('payment.payos_qr_enabled') ||
      incomingMap.has('payment.bank_transfer_enabled')
    ) {
      const allCurrent = await this.repo.findAllSettings();
      const curMap = new Map((allCurrent || []).map((r) => [r.setting_key, String(r.setting_value)]));
      const payosVal = incomingMap.get('payment.payos_qr_enabled')?.settingValue ?? curMap.get('payment.payos_qr_enabled') ?? 'true';
      const bankVal = incomingMap.get('payment.bank_transfer_enabled')?.settingValue ?? curMap.get('payment.bank_transfer_enabled') ?? 'true';
      if (payosVal.toLowerCase() === 'false' && bankVal.toLowerCase() === 'false') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Không thể tắt đồng thời cả PayOS QR và Chuyển khoản ngân hàng — bắt buộc duy trì tối thiểu 1 kênh trả trước Online!'
        );
      }
    }

    return await this.repo.runTransaction(async (mgr) => {
      const updatedRows = [];
      for (const entry of incomingMap.values()) {
        const existing = await this.repo.findSettingByKey(entry.settingKey, mgr);
        if (
          existing &&
          String(existing.setting_value ?? '').trim() === String(entry.settingValue).trim()
        ) {
          continue;
        }
        const updated = await this.repo.upsertSetting(
          entry.settingKey,
          entry.settingValue,
          entry.description !== undefined ? entry.description : null,
          currentUserId,
          mgr
        );
        updatedRows.push(updated);

        await this.repo.insertAuditLog(
          {
            actorUserId: currentUserId,
            actorRole: 'AD',
            auditGroup: 'HR_ADMIN',
            actionType: 'UPDATE_SYSTEM_SETTING',
            entityName: 'dbo.system_settings',
            entityId: entry.settingKey,
            oldValues: existing ? { setting_value: existing.setting_value } : null,
            newValues: { setting_value: entry.settingValue },
            reason: cleanReason,
          },
          mgr
        );
      }
      if (updatedRows.length > 0) {
        invalidateSettingsCache();
        invalidateAiPublicContextCache();
      }
      return { updatedCount: updatedRows.length, items: updatedRows };
    });
  }

  async getScheduleConflicts(query = {}) {
    const workStart = String(query.workStart || '08:00').trim();
    const workEnd = String(query.workEnd || '17:00').trim();
    const lunchStart = String(query.lunchStart || '12:00').trim();
    const lunchEnd = String(query.lunchEnd || '13:00').trim();
    const hhmm = /^\d{2}:\d{2}$/;
    if (!hhmm.test(workStart) || !hhmm.test(workEnd) || !hhmm.test(lunchStart) || !hhmm.test(lunchEnd)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Định dạng khung giờ phải là HH:mm');
    }
    const rows = await this.repo.findFutureScheduleConflicts({
      workStart,
      workEnd,
      lunchStart,
      lunchEnd,
    });
    return rows.map((r) => {
      let conflictReason = 'Nằm ngoài khung giờ hoạt động mới';
      if (r.start_time < workStart) conflictReason = `Bắt đầu lúc ${r.start_time} (trước giờ mở cửa ${workStart})`;
      else if (r.end_time > workEnd) conflictReason = `Kết thúc lúc ${r.end_time} (sau giờ đóng cửa ${workEnd})`;
      else conflictReason = `Chồng lấn khung nghỉ trưa mới (${lunchStart}–${lunchEnd})`;
      return {
        appointmentId: Number(r.appointment_id),
        bookingCode: r.appointment_code || `DL-${r.appointment_id}`,
        date: r.scheduled_date,
        timeSlot: `${r.start_time} - ${r.end_time}`,
        customerName: r.customer_name || 'Khách hàng',
        petName: r.pet_name || 'Thú cưng',
        conflictReason,
      };
    });
  }

  async checkPayosHealth() {
    let dbConnected = false;
    if (AppDataSource.isInitialized) {
      try {
        await AppDataSource.query('SELECT 1 AS ok');
        dbConnected = true;
      } catch {
        dbConnected = false;
      }
    }

    const payos = await payosProvider.checkGatewayHealth();
    return {
      ...payos,
      database: dbConnected ? 'connected' : 'disconnected',
      ok: Boolean(payos.ok && dbConnected),
      status: !payos.ok ? payos.status : dbConnected ? 'connected' : 'degraded',
      message: !payos.ok
        ? payos.message
        : dbConnected
        ? `SQL Server (AnimoraDB) & ${payos.message}`
        : `PayOS xác thực thành công nhưng SQL Server chưa kết nối.`,
    };
  }
}

export default new AdminService();
