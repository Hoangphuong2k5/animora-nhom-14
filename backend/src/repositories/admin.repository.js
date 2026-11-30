// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';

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

  async findUsers({ roleId, accountStatus, search, limit = 50, offset = 0 }, manager = null) {
    const mgr = manager || this.dataSource;
    let whereClauses = ['1=1'];
    let params = [];
    let pIdx = 0;

    if (roleId) {
      whereClauses.push(`u.role_id = @${pIdx++}`);
      params.push(roleId);
    }

    if (accountStatus) {
      whereClauses.push(`u.account_status = @${pIdx++}`);
      params.push(accountStatus);
    }

    if (search && search.trim()) {
      whereClauses.push(`(u.full_name LIKE @${pIdx} OR u.email LIKE @${pIdx} OR u.phone_number LIKE @${pIdx} OR u.user_code LIKE @${pIdx})`);
      params.push(`%${search.trim()}%`);
      pIdx++;
    }

    const whereStr = whereClauses.join(' AND ');

    const countQuery = `
      SELECT COUNT(1) AS total
      FROM dbo.users u
      WHERE ${whereStr}
    `;
    const countRes = await mgr.query(countQuery, params);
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
        u.updated_at
      FROM dbo.users u
      JOIN dbo.roles r ON u.role_id = r.role_id
      WHERE ${whereStr}
      ORDER BY u.user_id DESC
      OFFSET @${pIdx++} ROWS FETCH NEXT @${pIdx++} ROWS ONLY
    `;
    params.push(offset, limit);
    const users = await mgr.query(listQuery, params);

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
      currentSalary,
      supplierName,
    } = userData;

    // 1. Insert user
    const insertUserQuery = `
      INSERT INTO dbo.users (
        user_code, role_id, full_name, email, phone_number, password_hash,
        account_status, is_email_verified, failed_login_attempts, row_version,
        created_by_user_id, created_at, updated_at
      )
      OUTPUT INSERTED.user_id
      VALUES (
        @0, @1, @2, @3, @4, @5,
        N'ACTIVE', 1, 0, 1,
        @6, SYSDATETIME(), SYSDATETIME()
      )
    `;
    const userRes = await mgr.query(insertUserQuery, [
      userCode,
      roleId,
      fullName,
      email,
      phoneNumber,
      passwordHash,
      createdByUserId || null,
    ]);
    const newUserId = userRes[0]?.user_id;

    // 2. Map Profile according to roleCode
    let profileResult = null;
    if (['BS', 'NVCS', 'LT', 'QL'].includes(roleCode)) {
      const staffCode = `${roleCode}-${Date.now().toString().slice(-6)}`;
      const insertStaffQuery = `
        INSERT INTO dbo.staff_profiles (
          user_id, staff_code, staff_role, employment_type,
          specialization, current_salary, is_active, created_at, updated_at
        )
        OUTPUT INSERTED.staff_id, INSERTED.staff_code
        VALUES (
          @0, @1, @2, N'FULL_TIME',
          @3, @4, 1, SYSDATETIME(), SYSDATETIME()
        )
      `;
      const staffRes = await mgr.query(insertStaffQuery, [
        newUserId,
        staffCode,
        roleCode,
        specialization || null,
        currentSalary !== undefined && currentSalary !== null ? currentSalary : null,
      ]);
      profileResult = { type: 'staff', data: staffRes[0] };
    } else if (roleCode === 'SUP') {
      const supplierCode = `SUP-${Date.now().toString().slice(-6)}`;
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

    let updates = ['updated_at = SYSDATETIME()'];
    let params = [];
    let pIdx = 0;

    if (fullName !== undefined) {
      updates.push(`full_name = @${pIdx++}`);
      params.push(fullName);
    }
    if (email !== undefined) {
      updates.push(`email = @${pIdx++}`);
      params.push(email);
    }
    if (phoneNumber !== undefined) {
      updates.push(`phone_number = @${pIdx++}`);
      params.push(phoneNumber);
    }
    if (roleId !== undefined) {
      updates.push(`role_id = @${pIdx++}`);
      params.push(roleId);
    }

    params.push(userId);
    const query = `
      UPDATE dbo.users
      SET ${updates.join(', ')}
      WHERE user_id = @${pIdx}
    `;
    await mgr.query(query, params);
    return await this.findUserById(userId, mgr);
  }

  async updateUserStatus(userId, accountStatus, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      UPDATE dbo.users
      SET account_status = @0, updated_at = SYSDATETIME()
      WHERE user_id = @1
    `;
    await mgr.query(query, [accountStatus, userId]);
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
      ipAddress,
    ]);
    return res[0];
  }

  async findAuditLogs({ auditGroup, actorUserId, entityName, entityId, startDate, endDate, limit = 50, offset = 0 }, manager = null) {
    const mgr = manager || this.dataSource;
    let whereClauses = ['1=1'];
    let params = [];
    let pIdx = 0;

    if (auditGroup) {
      whereClauses.push(`sal.audit_group = @${pIdx++}`);
      params.push(auditGroup);
    }
    if (actorUserId) {
      whereClauses.push(`sal.actor_user_id = @${pIdx++}`);
      params.push(actorUserId);
    }
    if (entityName) {
      whereClauses.push(`sal.entity_name = @${pIdx++}`);
      params.push(entityName);
    }
    if (entityId) {
      whereClauses.push(`sal.entity_id = @${pIdx++}`);
      params.push(String(entityId));
    }
    if (startDate) {
      whereClauses.push(`sal.created_at >= @${pIdx++}`);
      params.push(`${startDate} 00:00:00`);
    }
    if (endDate) {
      whereClauses.push(`sal.created_at <= @${pIdx++}`);
      params.push(`${endDate} 23:59:59`);
    }

    const whereStr = whereClauses.join(' AND ');

    const countQuery = `
      SELECT COUNT(1) AS total
      FROM dbo.system_audit_logs sal
      WHERE ${whereStr}
    `;
    const countRes = await mgr.query(countQuery, params);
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
      WHERE ${whereStr}
      ORDER BY sal.audit_log_id DESC
      OFFSET @${pIdx++} ROWS FETCH NEXT @${pIdx++} ROWS ONLY
    `;
    params.push(offset, limit);
    const logs = await mgr.query(listQuery, params);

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
