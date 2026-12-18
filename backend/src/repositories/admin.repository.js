// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';
import { getClientIp } from '../utils/traceContext.js';
import { resolveDefaultStaffAvatar } from '../utils/defaultMedia.js';

export class AdminRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async runTransaction(callback) {
    if (typeof this.dataSource?.createQueryRunner === 'function') {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();
      try {
        const result = await callback(queryRunner.manager);
        await queryRunner.commitTransaction();
        return result;
      } catch (err) {
        if (queryRunner.isTransactionActive) {
          await queryRunner.rollbackTransaction();
        }
        throw err;
      } finally {
        await queryRunner.release();
      }
    }
    return await this.dataSource.transaction(callback);
  }

  // ==========================================
  // MODULE 1: USER MANAGEMENT (7 ROLES)
  // ==========================================

  async findRoleByCode(roleCode, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT role_id, role_code, role_name
      FROM dbo.roles
      WHERE role_code = @0
    `;
    const res = await mgr.query(query, [roleCode]);
    return res[0] || null;
  }

  async findRoleById(roleId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT role_id, role_code, role_name
      FROM dbo.roles
      WHERE role_id = @0
    `;
    const res = await mgr.query(query, [roleId]);
    return res[0] || null;
  }

  async findUserByEmail(email, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT user_id, user_code, role_id, full_name, email, phone_number, account_status
      FROM dbo.users
      WHERE email = @0
    `;
    const res = await mgr.query(query, [email]);
    return res[0] || null;
  }

  async findUserByPhone(phoneNumber, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT user_id, user_code, role_id, full_name, email, phone_number, account_status
      FROM dbo.users
      WHERE phone_number = @0
    `;
    const res = await mgr.query(query, [phoneNumber]);
    return res[0] || null;
  }

  async findUsers({ roleId, roleCode, accountStatus, search, limit = 50, offset = 0 }, manager = null) {
    const mgr = manager || this.dataSource;
    const roleIdParam = roleId ? Number(roleId) : null;
    const roleCodeParam = roleCode && String(roleCode).trim() ? String(roleCode).trim().toUpperCase() : null;
    const statusParam = accountStatus && String(accountStatus).trim() ? String(accountStatus).trim() : null;
    const searchParam = search && String(search).trim() ? `%${String(search).trim()}%` : null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 50)));

    const countQuery = `
      SELECT COUNT(1) AS total
      FROM dbo.users u
      JOIN dbo.roles r ON u.role_id = r.role_id
      LEFT JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
      LEFT JOIN dbo.suppliers sup ON u.user_id = sup.user_id
      WHERE (@0 IS NULL OR u.role_id = @0)
        AND (@1 IS NULL OR r.role_code = @1)
        AND (@2 IS NULL OR u.account_status = @2)
        AND (
          @3 IS NULL
          OR u.full_name LIKE @3
          OR u.email LIKE @3
          OR u.phone_number LIKE @3
          OR u.user_code LIKE @3
          OR sp.staff_code LIKE @3
          OR sp.license_number LIKE @3
          OR sup.supplier_code LIKE @3
          OR sup.supplier_name LIKE @3
        )
    `;
    const countRes = await mgr.query(countQuery, [roleIdParam, roleCodeParam, statusParam, searchParam]);
    const total = Number(countRes[0]?.total || 0);

    const listQuery = `
      SELECT 
        u.user_id,
        u.user_code,
        u.role_id,
        r.role_code,
        r.role_name,
        u.full_name,
        u.email,
        u.phone_number,
        u.account_status,
        u.is_email_verified,
        u.last_login_at,
        u.created_at,
        u.updated_at,
        sp.staff_id,
        sp.staff_code,
        sp.staff_role,
        sp.specialization,
        sp.license_number,
        sp.license_verified,
        sp.current_salary,
        c.customer_id,
        c.is_walk_in,
        c.is_postpaid_locked,
        sup.supplier_id,
        sup.supplier_code,
        sup.supplier_name
      FROM dbo.users u
      JOIN dbo.roles r ON u.role_id = r.role_id
      LEFT JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
      LEFT JOIN dbo.customers c ON u.user_id = c.user_id
      LEFT JOIN dbo.suppliers sup ON u.user_id = sup.user_id
      WHERE (@0 IS NULL OR u.role_id = @0)
        AND (@1 IS NULL OR r.role_code = @1)
        AND (@2 IS NULL OR u.account_status = @2)
        AND (
          @3 IS NULL
          OR u.full_name LIKE @3
          OR u.email LIKE @3
          OR u.phone_number LIKE @3
          OR u.user_code LIKE @3
          OR sp.staff_code LIKE @3
          OR sp.license_number LIKE @3
          OR sup.supplier_code LIKE @3
          OR sup.supplier_name LIKE @3
        )
      ORDER BY u.user_id DESC
      OFFSET CAST(@4 AS INT) ROWS FETCH NEXT CAST(@5 AS INT) ROWS ONLY
    `;
    const users = await mgr.query(listQuery, [
      roleIdParam,
      roleCodeParam,
      statusParam,
      searchParam,
      safeOffset,
      safeLimit,
    ]);

    return { total, users, limit, offset };
  }

  async findUserById(userId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        u.user_id,
        u.user_code,
        u.role_id,
        r.role_code,
        r.role_name,
        u.full_name,
        u.email,
        u.phone_number,
        u.account_status,
        u.is_email_verified,
        u.avatar_url,
        u.last_login_at,
        u.created_at,
        u.updated_at,
        -- Staff profile if exists
        sp.staff_id,
        sp.staff_code,
        sp.staff_role,
        sp.employment_type,
        sp.specialization,
        sp.license_number,
        sp.license_verified,
        sp.current_salary,
        sp.is_active AS staff_is_active,
        -- Customer profile if exists
        c.customer_id,
        c.is_walk_in,
        c.is_postpaid_locked,
        c.postpaid_lock_reason,
        -- Supplier profile if exists
        sup.supplier_id,
        sup.supplier_code,
        sup.supplier_name,
        sup.tax_code,
        sup.is_active AS supplier_is_active
      FROM dbo.users u
      JOIN dbo.roles r ON u.role_id = r.role_id
      LEFT JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
      LEFT JOIN dbo.customers c ON u.user_id = c.user_id
      LEFT JOIN dbo.suppliers sup ON u.user_id = sup.user_id
      WHERE u.user_id = @0
    `;
    const res = await mgr.query(query, [userId]);
    return res[0] || null;
  }

  async createUserWithProfile(userData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      userCode,
      roleId,
      roleCode,
      fullName,
      email,
      phoneNumber,
      passwordHash,
      createdByUserId,
      specialization,
      licenseNumber,
      licenseVerifiedExternally,
      currentSalary,
      supplierName,
      supplierCode: customSupplierCode,
      avatarUrl,
    } = userData;

    const resolvedAvatarUrl =
      (avatarUrl && String(avatarUrl).trim()) ||
      resolveDefaultStaffAvatar(roleCode, `${userCode}:${email || fullName}`);

    // 1. Insert user
    const insertUserQuery = `
      INSERT INTO dbo.users (
        user_code, role_id, full_name, email, phone_number, password_hash, avatar_url,
        account_status, is_email_verified, failed_login_attempts, row_version,
        created_by_user_id, created_at, updated_at
      )
      OUTPUT INSERTED.user_id
      VALUES (
        @0, @1, @2, @3, @4, @5, @6,
        N'ACTIVE', 1, 0, 1,
        @7, SYSDATETIME(), SYSDATETIME()
      )
    `;
    const userRes = await mgr.query(insertUserQuery, [
      userCode,
      roleId,
      fullName,
      email,
      phoneNumber,
      passwordHash,
      resolvedAvatarUrl,
      createdByUserId || null,
    ]);
    const newUserId = userRes[0]?.user_id;

    // 2. Map Profile according to roleCode
    let profileResult = null;
    if (['BS', 'NVCS', 'LT', 'QL'].includes(roleCode)) {
      const staffCode = `${roleCode}-${Date.now().toString().slice(-6)}`;
      const cleanLicense = licenseNumber ? String(licenseNumber).trim().toUpperCase() : null;
      const licVerifiedBit = roleCode === 'BS' && (licenseVerifiedExternally || Boolean(cleanLicense)) ? 1 : 0;
      const insertStaffQuery = `
        INSERT INTO dbo.staff_profiles (
          user_id, staff_code, staff_role, employment_type,
          specialization, license_number, license_verified, current_salary, is_active, created_at, updated_at
        )
        OUTPUT INSERTED.staff_id, INSERTED.staff_code
        VALUES (
          @0, @1, @2, N'FULL_TIME',
          @3, @4, @5, @6, 1, SYSDATETIME(), SYSDATETIME()
        )
      `;
      const staffRes = await mgr.query(insertStaffQuery, [
        newUserId,
        staffCode,
        roleCode,
        specialization || null,
        cleanLicense,
        licVerifiedBit,
        currentSalary !== undefined && currentSalary !== null ? currentSalary : null,
      ]);
      profileResult = { type: 'staff', data: staffRes[0] };
    } else if (roleCode === 'SUP') {
      const normalizedCustomCode = customSupplierCode
        ? String(customSupplierCode).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
        : '';
      const supplierCode = normalizedCustomCode || `SUP-${Date.now().toString().slice(-6)}`;
      const insertSupQuery = `
        INSERT INTO dbo.suppliers (
          user_id, supplier_code, supplier_name, phone_number, email,
          is_default_pharma, is_active, created_at, updated_at
        )
        OUTPUT INSERTED.supplier_id, INSERTED.supplier_code
        VALUES (
          @0, @1, @2, @3, @4,
          0, 1, SYSDATETIME(), SYSDATETIME()
        )
      `;
      const supRes = await mgr.query(insertSupQuery, [
        newUserId,
        supplierCode,
        supplierName || fullName,
        phoneNumber,
        email,
      ]);
      profileResult = { type: 'supplier', data: supRes[0] };
    } else if (roleCode === 'KH') {
      const insertCusQuery = `
        INSERT INTO dbo.customers (
          user_id, is_walk_in, is_postpaid_locked, created_at, updated_at
        )
        OUTPUT INSERTED.customer_id
        VALUES (
          @0, 0, 0, SYSDATETIME(), SYSDATETIME()
        )
      `;
      const cusRes = await mgr.query(insertCusQuery, [newUserId]);
      profileResult = { type: 'customer', data: cusRes[0] };
    }

    return { userId: newUserId, userCode, profile: profileResult };
  }

  async updateUser(userId, updateData, manager = null) {
    const mgr = manager || this.dataSource;
    const { fullName, email, phoneNumber, roleId } = updateData;

    const query = `
      UPDATE dbo.users
      SET full_name = CASE WHEN @0 = 1 THEN @1 ELSE full_name END,
          email = CASE WHEN @2 = 1 THEN @3 ELSE email END,
          phone_number = CASE WHEN @4 = 1 THEN @5 ELSE phone_number END,
          role_id = CASE WHEN @6 = 1 THEN @7 ELSE role_id END,
          updated_at = SYSDATETIME()
      WHERE user_id = @8
    `;
    await mgr.query(query, [
      fullName !== undefined ? 1 : 0,
      fullName !== undefined ? fullName : null,
      email !== undefined ? 1 : 0,
      email !== undefined ? email : null,
      phoneNumber !== undefined ? 1 : 0,
      phoneNumber !== undefined ? phoneNumber : null,
      roleId !== undefined ? 1 : 0,
      roleId !== undefined ? roleId : null,
      userId,
    ]);
    return await this.findUserById(userId, mgr);
  }

  async countActiveStaffAppointments(userId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT COUNT(1) AS cnt
       FROM dbo.appointment_items ai
       INNER JOIN dbo.appointments a ON a.appointment_id = ai.appointment_id
       WHERE ai.assigned_staff_user_id = @0
         AND a.appointment_status IN (N'HOLDING', N'CONFIRMED', N'CHECKED_IN', N'IN_PROGRESS')`,
      [Number(userId)]
    );
    return Number(rows?.[0]?.cnt || 0);
  }

  async countOpenSupplierPos(userId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT COUNT(1) AS cnt
       FROM dbo.purchase_orders po
       INNER JOIN dbo.suppliers s ON s.supplier_id = po.supplier_id
       WHERE s.user_id = @0
         AND po.po_status IN (N'SENT', N'SUPPLIER_CONFIRMED', N'SUPPLIER_ADJUSTED', N'SHIPPING', N'RECEIVED', N'PARTIALLY_STOCKED')`,
      [Number(userId)]
    );
    return Number(rows?.[0]?.cnt || 0);
  }

  async countActiveAdmins(manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT COUNT(1) AS cnt
       FROM dbo.users u
       INNER JOIN dbo.roles r ON r.role_id = u.role_id
       WHERE r.role_code = N'AD' AND u.account_status = N'ACTIVE'`
    );
    return Number(rows?.[0]?.cnt || 0);
  }

  async updateUserPasswordAndRevokeSessions(userId, passwordHash, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.users
       SET password_hash = @0,
           failed_login_attempts = 0,
           locked_until = NULL,
           updated_at = SYSDATETIME()
       WHERE user_id = @1`,
      [passwordHash, Number(userId)]
    );
    await mgr.query(
      `UPDATE dbo.user_sessions
       SET revoked_at = SYSDATETIME(),
           revoke_reason = N'ADMIN_PASSWORD_RESET'
       WHERE user_id = @0 AND revoked_at IS NULL`,
      [Number(userId)]
    );
    return await this.findUserById(userId, mgr);
  }

  async findFutureScheduleConflicts({ workStart, workEnd, lunchStart, lunchEnd }, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT
         a.appointment_id,
         a.appointment_code,
         CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
         LEFT(CONVERT(VARCHAR(8), a.start_time, 108), 5) AS start_time,
         LEFT(CONVERT(VARCHAR(8), a.end_time, 108), 5) AS end_time,
         a.appointment_status,
         cu.full_name AS customer_name,
         p.pet_name
       FROM dbo.appointments a
       LEFT JOIN dbo.customers c ON c.customer_id = a.customer_id
       LEFT JOIN dbo.users cu ON cu.user_id = c.user_id
       LEFT JOIN dbo.pets p ON p.pet_id = a.pet_id
       WHERE a.scheduled_date >= CAST(GETDATE() AS DATE)
         AND a.appointment_status IN (N'HOLDING', N'CONFIRMED', N'CHECKED_IN')
         AND (
           a.start_time < CAST(@0 AS TIME)
           OR a.end_time > CAST(@1 AS TIME)
           OR (a.start_time < CAST(@3 AS TIME) AND a.end_time > CAST(@2 AS TIME))
         )
       ORDER BY a.scheduled_date ASC, a.start_time ASC`,
      [workStart, workEnd, lunchStart, lunchEnd]
    );
    return rows || [];
  }

  async updateUserStatus(userId, accountStatus, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      UPDATE dbo.users
      SET account_status = @0, updated_at = SYSDATETIME()
      WHERE user_id = @1
    `;
    await mgr.query(query, [accountStatus, userId]);

    const normalized = String(accountStatus || '').toUpperCase();
    if (normalized === 'LOCKED' || normalized === 'INACTIVE') {
      await mgr.query(
        `UPDATE dbo.user_sessions
         SET revoked_at = SYSDATETIME(),
             revoke_reason = @1
         WHERE user_id = @0 AND revoked_at IS NULL`,
        [Number(userId), normalized === 'LOCKED' ? 'ACCOUNT_LOCKED' : 'ACCOUNT_DISABLED']
      );
    }

    return await this.findUserById(userId, mgr);
  }

  // ==========================================
  // MODULE 2: SYSTEM AUDIT LOGS (APPEND-ONLY)
  // ==========================================

  async insertAuditLog(logData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      actorUserId,
      actorRole = 'AD',
      auditGroup = 'HR_ADMIN',
      actionType,
      entityName,
      entityId,
      oldValues = null,
      newValues = null,
      reason = null,
      ipAddress = null,
    } = logData;

    const oldJson = oldValues && typeof oldValues === 'object' ? JSON.stringify(oldValues) : (typeof oldValues === 'string' ? oldValues : null);
    const newJson = newValues && typeof newValues === 'object' ? JSON.stringify(newValues) : (typeof newValues === 'string' ? newValues : null);
    const rawIp = ipAddress ?? getClientIp();
    const resolvedIp = rawIp ? String(rawIp).trim().replace(/^::ffff:/i, '').slice(0, 45) : null;

    const query = `
      INSERT INTO dbo.system_audit_logs (
        actor_user_id, actor_role, audit_group, action_type,
        entity_name, entity_id, old_values, new_values, reason,
        ip_address, created_at
      )
      OUTPUT INSERTED.audit_log_id, INSERTED.created_at
      VALUES (
        @0, @1, @2, @3,
        @4, @5, @6, @7, @8,
        @9, SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [
      actorUserId || null,
      actorRole,
      auditGroup,
      actionType,
      entityName,
      String(entityId),
      oldJson,
      newJson,
      reason,
      resolvedIp,
    ]);
    return res[0];
  }

  async findAuditLogs({ auditGroup, actorUserId, entityName, entityId, startDate, endDate, limit = 50, offset = 0 }, manager = null) {
    const mgr = manager || this.dataSource;
    const auditGroupParam = auditGroup ? String(auditGroup).trim() : null;
    const actorUserIdParam = actorUserId ? Number(actorUserId) : null;
    const entityNameParam = entityName ? String(entityName).trim() : null;
    const entityIdParam = entityId !== undefined && entityId !== null && String(entityId).trim() ? String(entityId).trim() : null;
    const startDateParam = startDate ? `${startDate} 00:00:00` : null;
    const endDateParam = endDate ? `${endDate} 23:59:59` : null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 50)));

    const countQuery = `
      SELECT COUNT(1) AS total
      FROM dbo.system_audit_logs sal
      WHERE (@0 IS NULL OR sal.audit_group = @0)
        AND (@1 IS NULL OR sal.actor_user_id = @1)
        AND (@2 IS NULL OR sal.entity_name = @2)
        AND (@3 IS NULL OR sal.entity_id = @3)
        AND (@4 IS NULL OR sal.created_at >= @4)
        AND (@5 IS NULL OR sal.created_at <= @5)
    `;
    const countRes = await mgr.query(countQuery, [
      auditGroupParam,
      actorUserIdParam,
      entityNameParam,
      entityIdParam,
      startDateParam,
      endDateParam,
    ]);
    const total = Number(countRes[0]?.total || 0);

    const listQuery = `
      SELECT 
        sal.audit_log_id,
        sal.actor_user_id,
        u.full_name AS actor_name,
        u.email AS actor_email,
        sal.actor_role,
        sal.audit_group,
        sal.action_type,
        sal.entity_name,
        sal.entity_id,
        sal.old_values,
        sal.new_values,
        sal.reason,
        sal.ip_address,
        sal.created_at
      FROM dbo.system_audit_logs sal
      LEFT JOIN dbo.users u ON sal.actor_user_id = u.user_id
      WHERE (@0 IS NULL OR sal.audit_group = @0)
        AND (@1 IS NULL OR sal.actor_user_id = @1)
        AND (@2 IS NULL OR sal.entity_name = @2)
        AND (@3 IS NULL OR sal.entity_id = @3)
        AND (@4 IS NULL OR sal.created_at >= @4)
        AND (@5 IS NULL OR sal.created_at <= @5)
      ORDER BY sal.audit_log_id DESC
      OFFSET CAST(@6 AS INT) ROWS FETCH NEXT CAST(@7 AS INT) ROWS ONLY
    `;
    const logs = await mgr.query(listQuery, [
      auditGroupParam,
      actorUserIdParam,
      entityNameParam,
      entityIdParam,
      startDateParam,
      endDateParam,
      safeOffset,
      safeLimit,
    ]);

    return { total, logs, limit, offset };
  }

  async findAuditLogById(auditLogId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sal.audit_log_id,
        sal.actor_user_id,
        u.full_name AS actor_name,
        u.email AS actor_email,
        sal.actor_role,
        sal.audit_group,
        sal.action_type,
        sal.entity_name,
        sal.entity_id,
        sal.old_values,
        sal.new_values,
        sal.reason,
        sal.ip_address,
        sal.created_at
      FROM dbo.system_audit_logs sal
      LEFT JOIN dbo.users u ON sal.actor_user_id = u.user_id
      WHERE sal.audit_log_id = @0
    `;
    const res = await mgr.query(query, [auditLogId]);
    return res[0] || null;
  }

  // ==========================================
  // MODULE 3: SYSTEM SETTINGS
  // ==========================================

  async findAllSettings(manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        ss.setting_id,
        ss.setting_key,
        ss.setting_value,
        ss.description,
        ss.updated_by_user_id,
        u.full_name AS updated_by_name,
        ss.updated_at
      FROM dbo.system_settings ss
      LEFT JOIN dbo.users u ON ss.updated_by_user_id = u.user_id
      ORDER BY ss.setting_key ASC
    `;
    return await mgr.query(query);
  }

  async findSettingByKey(settingKey, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        ss.setting_id,
        ss.setting_key,
        ss.setting_value,
        ss.description,
        ss.updated_by_user_id,
        u.full_name AS updated_by_name,
        ss.updated_at
      FROM dbo.system_settings ss
      LEFT JOIN dbo.users u ON ss.updated_by_user_id = u.user_id
      WHERE ss.setting_key = @0
    `;
    const res = await mgr.query(query, [settingKey]);
    return res[0] || null;
  }

  async upsertSetting(settingKey, settingValue, description = null, updatedByUserId = null, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      MERGE dbo.system_settings AS target
      USING (SELECT @0 AS setting_key) AS src
      ON (target.setting_key = src.setting_key)
      WHEN MATCHED THEN
        UPDATE SET 
          setting_value = @1,
          description = COALESCE(@2, target.description),
          updated_by_user_id = @3,
          updated_at = SYSDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (setting_key, setting_value, description, updated_by_user_id, updated_at)
        VALUES (@0, @1, @2, @3, SYSDATETIME());
    `;
    await mgr.query(query, [settingKey, String(settingValue), description, updatedByUserId]);
    return await this.findSettingByKey(settingKey, mgr);
  }
}

export default new AdminRepository();
