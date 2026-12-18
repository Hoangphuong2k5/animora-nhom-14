// Author: ToanNgoDev & Animora Team (Group 14)
import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import ApiError from '../utils/ApiError.js';
import notificationRepository from './notification.repository.js';
import { isMonthlyQuotaChargedGroup } from './staff-leave.repository.js';
import { availableStaff, resolveEmergencyLeave } from './leave-coordination.repository.js';
import { getClientIp } from '../utils/traceContext.js';

function normalizeOriginalPrice(rawOriginalPrice, sellingPrice) {
  if (rawOriginalPrice === null || rawOriginalPrice === undefined || rawOriginalPrice === '') {
    return null;
  }
  const parsed = Number(rawOriginalPrice);
  const price = Number(sellingPrice || 0);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed <= price) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
}

function formatLeaveDateVn(dateStr) {
  const raw = String(dateStr || '').slice(0, 10);
  const [y, m, d] = raw.split('-');
  return d && m && y ? `${d}/${m}/${y}` : raw;
}

function formatStaffRoleDisplay(fullName, role) {
  const cleanName = String(fullName || '').trim();
  if (role === 'BS') return cleanName ? `BS. ${cleanName}` : 'Bác sĩ';
  if (role === 'LT') return cleanName ? `Lễ tân ${cleanName}` : 'Lễ tân';
  if (role === 'NVCS') return cleanName ? `NVCS. ${cleanName}` : 'NV chăm sóc';
  return cleanName || 'nhân sự';
}

function extractAffectedCount(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  const first = rows[0];
  if (Array.isArray(first)) {
    return Number(first[0]?.affected ?? rows[1] ?? 0);
  }
  return Number(first?.affected ?? 0);
}

export class ManagerRepository {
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

  async writeAuditLog(
    mgr,
    {
      actorUserId,
      actorRole = 'QL',
      auditGroup,
      actionType,
      entityName,
      entityId,
      oldValues = null,
      newValues = null,
      reason = null,
      ipAddress = null,
    }
  ) {
    const runner = mgr || this.dataSource;
    const oldJson =
      oldValues === null || oldValues === undefined
        ? null
        : typeof oldValues === 'string'
          ? oldValues
          : JSON.stringify(oldValues);
    const newJson =
      newValues === null || newValues === undefined
        ? null
        : typeof newValues === 'string'
          ? newValues
          : JSON.stringify(newValues);
    const rawIp = ipAddress ?? getClientIp();
    const resolvedIp = rawIp ? String(rawIp).trim().replace(/^::ffff:/i, '').slice(0, 45) : null;
    await runner.query(
      `INSERT INTO dbo.system_audit_logs (
         actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
         old_values, new_values, reason, ip_address, created_at
       )
       VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, SYSDATETIME())`,
      [
        Number(actorUserId),
        String(actorRole || 'QL'),
        String(auditGroup),
        String(actionType),
        String(entityName),
        String(entityId),
        oldJson,
        newJson,
        reason ? String(reason).slice(0, 1000) : null,
        resolvedIp,
      ]
    );
  }

  // ==========================================
  // MODULE 1: SUBORDINATE STAFF & SALARY
  // ==========================================

  async findSubordinateStaff(manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sp.staff_id,
        sp.user_id,
        sp.staff_code,
        sp.staff_role,
        sp.employment_type,
        sp.specialization,
        sp.license_number,
        sp.license_verified,
        sp.current_salary,
        sp.is_active,
        sp.created_at,
        u.full_name,
        u.email,
        u.phone_number,
        u.avatar_url,
        (
          SELECT COUNT(DISTINCT ai.appointment_id)
          FROM dbo.appointment_items ai
          JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
          WHERE ai.assigned_staff_user_id = sp.user_id
            AND a.appointment_status = N'COMPLETED'
            AND MONTH(a.scheduled_date) = MONTH(SYSDATETIME())
            AND YEAR(a.scheduled_date) = YEAR(SYSDATETIME())
        ) AS current_month_completed_shifts
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.staff_role IN (N'BS', N'NVCS', N'LT')
      ORDER BY sp.staff_role, sp.staff_code ASC;
    `;
    return await mgr.query(query);
  }

  async findStaffProfileByUserId(userId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sp.staff_id,
        sp.user_id,
        sp.staff_code,
        sp.staff_role,
        sp.employment_type,
        sp.specialization,
        sp.current_salary,
        sp.is_active,
        u.full_name,
        u.email,
        u.phone_number
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.user_id = @0;
    `;
    const rows = await mgr.query(query, [userId]);
    return rows[0] || null;
  }

  async updateStaffSalary(targetUserId, newSalary, reason, changedByUserId) {
    return await this.runTransaction(async (mgr) => {
      // 1. Lấy thông tin lương cũ
      const oldRes = await mgr.query(
        `SELECT current_salary, staff_role 
         FROM dbo.staff_profiles WITH (UPDLOCK, ROWLOCK)
         WHERE user_id = @0`,
        [targetUserId]
      );

      if (!oldRes || !oldRes.length) {
        throw new Error('STAFF_PROFILE_NOT_FOUND');
      }

      const oldSalary = oldRes[0].current_salary;

      // 2. Cập nhật current_salary trong staff_profiles
      await mgr.query(
        `UPDATE dbo.staff_profiles
         SET current_salary = @0,
             updated_at = SYSDATETIME()
         WHERE user_id = @1`,
        [newSalary, targetUserId]
      );

      // 3. Ghi nhật ký vào salary_audit_logs (bảo vệ bằng constraint target_user_id <> changed_by_user_id)
      const auditRes = await mgr.query(
        `INSERT INTO dbo.salary_audit_logs (
           target_user_id,
           old_salary,
           new_salary,
           reason,
           changed_by_user_id,
           created_at
         )
         OUTPUT INSERTED.salary_log_id, INSERTED.created_at
         VALUES (@0, @1, @2, @3, @4, SYSDATETIME())`,
        [targetUserId, oldSalary, newSalary, reason, changedByUserId]
      );

      await mgr.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type,
           entity_name, entity_id, old_values, new_values, reason, ip_address, created_at
         )
         VALUES (@0, N'QL', N'HR_ADMIN', N'UPDATE_STAFF_SALARY', N'staff_profiles', @1, @2, @3, @4, @5, SYSDATETIME())`,
        [
          Number(changedByUserId),
          String(targetUserId),
          JSON.stringify({ current_salary: oldSalary }),
          JSON.stringify({ current_salary: newSalary }),
          reason || 'Quản lý điều chỉnh mức lương nhân sự',
          getClientIp(),
        ]
      );

      return {
        salaryLogId: auditRes[0]?.salary_log_id,
        targetUserId,
        oldSalary,
        newSalary,
        reason,
        changedByUserId,
        createdAt: auditRes[0]?.created_at,
      };
    });
  }

  async getSalaryAuditLogs(targetUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sal.salary_log_id,
        sal.target_user_id,
        sal.old_salary,
        sal.new_salary,
        sal.reason,
        sal.changed_by_user_id,
        sal.created_at,
        target_u.full_name AS target_name,
        actor_u.full_name AS changed_by_name
      FROM dbo.salary_audit_logs sal
      JOIN dbo.users target_u ON sal.target_user_id = target_u.user_id
      JOIN dbo.users actor_u ON sal.changed_by_user_id = actor_u.user_id
      WHERE sal.target_user_id = @0
      ORDER BY sal.created_at DESC;
    `;
    return await mgr.query(query, [targetUserId]);
  }

  async getAllSalaryAuditLogs(manager = null) {
    const mgr = manager || this.dataSource;
    return await mgr.query(
      `SELECT TOP (200)
        sal.salary_log_id,
        sal.target_user_id,
        sal.old_salary,
        sal.new_salary,
        sal.reason,
        sal.changed_by_user_id,
        sal.created_at,
        target_u.full_name AS target_name,
        sp.staff_role AS target_role,
        actor_u.full_name AS changed_by_name
      FROM dbo.salary_audit_logs sal
      JOIN dbo.users target_u ON sal.target_user_id = target_u.user_id
      LEFT JOIN dbo.staff_profiles sp ON sp.user_id = sal.target_user_id
      JOIN dbo.users actor_u ON sal.changed_by_user_id = actor_u.user_id
      ORDER BY sal.created_at DESC;`
    );
  }

  // ==========================================
  // MODULE 2: EXTRA SHIFTS, LEAVE & EMERGENCY REASSIGNMENT
  // ==========================================

  async findExtraShifts({ staffUserId, fromDate, toDate } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const staffIdParam = staffUserId ? Number(staffUserId) : null;
    const fromDateParam = fromDate && String(fromDate).trim() ? String(fromDate).trim() : null;
    const toDateParam = toDate && String(toDate).trim() ? String(toDate).trim() : null;

    return await mgr.query(
      `SELECT es.extra_shift_id, es.staff_user_id,
              CONVERT(VARCHAR(10), es.work_date, 23) AS work_date,
              CONVERT(VARCHAR(5), es.start_time, 108) AS start_time,
              CONVERT(VARCHAR(5), es.end_time, 108) AS end_time,
              ISNULL(es.shift_kind, N'EXTRA_SHIFT') AS shift_kind,
              es.reason, es.created_by_user_id, es.created_at,
              u.full_name AS staff_name, sp.staff_code, sp.staff_role
       FROM dbo.extra_shifts es
       JOIN dbo.users u ON u.user_id = es.staff_user_id
       LEFT JOIN dbo.staff_profiles sp ON sp.user_id = es.staff_user_id
       WHERE (@0 IS NULL OR es.staff_user_id = @0)
         AND (@1 IS NULL OR es.work_date >= TRY_CONVERT(DATE, @1))
         AND (@2 IS NULL OR es.work_date <= TRY_CONVERT(DATE, @2))
       ORDER BY es.work_date DESC, es.start_time ASC`,
      [staffIdParam, fromDateParam, toDateParam]
    );
  }

  async createExtraShift({ staffUserId, workDate, startTime, endTime, shiftKind = 'EXTRA_SHIFT', reason, createdByUserId }, manager = null) {
    if (!manager) return this.runTransaction((tx) =>
      this.createExtraShift({ staffUserId, workDate, startTime, endTime, shiftKind, reason, createdByUserId }, tx));
    const mgr = manager;
    const normalizedKind =
      String(shiftKind || 'EXTRA_SHIFT').trim().toUpperCase() === 'TEMP_LOCK'
        ? 'TEMP_LOCK'
        : 'EXTRA_SHIFT';

    const overlaps = await mgr.query(`
      SELECT TOP (1) 1 AS occupied FROM dbo.extra_shifts WITH (UPDLOCK, HOLDLOCK)
      WHERE staff_user_id=@0 AND work_date=@1 AND start_time<CONVERT(time(0),@3) AND end_time>CONVERT(time(0),@2)
      UNION ALL
      SELECT TOP (1) 1 FROM dbo.leave_requests WITH (UPDLOCK, HOLDLOCK)
      WHERE staff_user_id=@0 AND leave_date=@1 AND leave_status IN (N'PENDING',N'APPROVED')
    `, [staffUserId, workDate, startTime, endTime]);
    if (overlaps.length) {
      throw new ApiError(
        409,
        normalizedKind === 'TEMP_LOCK'
          ? 'Khung khóa tạm trùng với ca bổ sung/khóa tạm khác hoặc ngày nghỉ của nhân sự'
          : 'Ca bổ sung trùng ca khác hoặc ngày nghỉ',
        'SHIFT_CONFLICT'
      );
    }

    // EC-STF-06: Khi tạo Khóa khung giờ tạm (TEMP_LOCK), chặn nếu nhân sự đã có lịch hẹn hiệu lực chồng lấn
    if (normalizedKind === 'TEMP_LOCK') {
      const aptConflicts = await mgr.query(
        `SELECT TOP (1) a.appointment_code
         FROM dbo.appointment_items ai WITH (UPDLOCK, HOLDLOCK)
         JOIN dbo.appointments a WITH (UPDLOCK, HOLDLOCK) ON a.appointment_id = ai.appointment_id
         WHERE ai.assigned_staff_user_id = @0
           AND a.scheduled_date = @1
           AND ai.item_status NOT IN (N'CANCELLED')
           AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
           AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
           AND ai.item_start_time < CONVERT(time(0), @3)
           AND ai.item_end_time > CONVERT(time(0), @2)`,
        [Number(staffUserId), workDate, startTime, endTime]
      );
      if (aptConflicts.length > 0) {
        throw new ApiError(
          409,
          `Không thể khóa khung giờ tạm: Nhân sự đã có lịch hẹn hiệu lực (${aptConflicts[0].appointment_code}) chồng lấn trong khung giờ này (EC-STF-06)!`,
          'TEMP_LOCK_APPOINTMENT_CONFLICT'
        );
      }
    }

    const res = await mgr.query(
      `INSERT INTO dbo.extra_shifts (
         staff_user_id, work_date, start_time, end_time, shift_kind, reason, created_by_user_id, created_at
       )
       VALUES (@0, @1, @2, @3, @4, @5, @6, SYSDATETIME());
       SELECT SCOPE_IDENTITY() AS extra_shift_id;`,
      [Number(staffUserId), workDate, startTime, endTime, normalizedKind, reason, Number(createdByUserId)]
    );
    const extraShiftId = Number(res[0]?.extra_shift_id);
    await this.writeAuditLog(mgr, {
      actorUserId: createdByUserId,
      auditGroup: 'HR_ADMIN',
      actionType: normalizedKind === 'TEMP_LOCK' ? 'TEMP_LOCK_CREATE' : 'EXTRA_SHIFT_CREATE',
      entityName: 'dbo.extra_shifts',
      entityId: extraShiftId,
      newValues: {
        staff_user_id: Number(staffUserId),
        work_date: workDate,
        start_time: startTime.slice(0, 5),
        end_time: endTime.slice(0, 5),
        shift_kind: normalizedKind,
      },
      reason,
    });
    const shiftDateVn = formatLeaveDateVn(workDate);
    const slotText = `${startTime.slice(0, 5)} – ${endTime.slice(0, 5)}`;
    const cleanReason = reason && String(reason).trim() ? String(reason).trim() : '';
    await notificationRepository.createNotification(
      {
        recipient_user_id: Number(staffUserId),
        severity: normalizedKind === 'TEMP_LOCK' ? 'WARNING' : 'INFO',
        notification_type: normalizedKind === 'TEMP_LOCK' ? 'TEMP_LOCK_CREATED' : 'EXTRA_SHIFT_ASSIGNED',
        title: normalizedKind === 'TEMP_LOCK' ? 'Đã khóa khung giờ tạm thời' : 'Được phân công ca bổ sung',
        content:
          normalizedKind === 'TEMP_LOCK'
            ? `Khung giờ ${slotText} ngày ${shiftDateVn} được tạm khóa.${cleanReason ? ` Lý do: ${cleanReason}` : ''}`
            : `Bạn có ca bổ sung ${slotText} ngày ${shiftDateVn}.${cleanReason ? ` Ghi chú: ${cleanReason}` : ''}`,
        reference_type: 'EXTRA_SHIFT',
        reference_id: String(extraShiftId),
      },
      mgr
    );
    return {
      extra_shift_id: extraShiftId,
      extraShiftId,
      staff_user_id: Number(staffUserId),
      work_date: workDate,
      start_time: startTime.slice(0, 5),
      end_time: endTime.slice(0, 5),
      shift_kind: normalizedKind,
      shiftKind: normalizedKind,
      reason,
    };
  }

  async deleteExtraShift(extraShiftId, deletedByUserId = null, manager = null) {
    const mgr = manager || this.dataSource;
    const existing = await mgr.query(
      `SELECT extra_shift_id, staff_user_id, CONVERT(VARCHAR(10), work_date, 23) AS work_date,
              CONVERT(VARCHAR(5), start_time, 108) AS start_time,
              CONVERT(VARCHAR(5), end_time, 108) AS end_time, reason
       FROM dbo.extra_shifts WHERE extra_shift_id = @0`,
      [Number(extraShiftId)]
    );
    const rows = await mgr.query(
      `DELETE FROM dbo.extra_shifts WHERE extra_shift_id = @0;
       SELECT @@ROWCOUNT AS affected;`,
      [Number(extraShiftId)]
    );
    const affected = extractAffectedCount(rows) > 0;
    if (affected) {
      if (deletedByUserId) {
        await this.writeAuditLog(mgr, {
          actorUserId: deletedByUserId,
          auditGroup: 'HR_ADMIN',
          actionType: 'EXTRA_SHIFT_DELETE',
          entityName: 'dbo.extra_shifts',
          entityId: extraShiftId,
          oldValues: existing?.[0] || null,
          reason: 'Quản lý hủy ca bổ sung',
        });
      }
      if (existing?.[0]?.staff_user_id) {
        const shiftDateVn = formatLeaveDateVn(existing[0].work_date);
        await notificationRepository.createNotification(
          {
            recipient_user_id: Number(existing[0].staff_user_id),
            severity: 'WARNING',
            notification_type: 'SHIFT_REMOVED',
            title: 'Đã hủy ca bổ sung / khóa khung giờ',
            content: `Quản lý đã hủy khung giờ ${existing[0].start_time} – ${existing[0].end_time} ngày ${shiftDateVn}.`,
            reference_type: 'EXTRA_SHIFT',
            reference_id: String(extraShiftId),
          },
          mgr
        );
      }
    }
    return affected;
  }

  async findLeaveRequests({ category, status, limit = 50, offset = 0 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const categoryParam = category && String(category).trim() ? String(category).trim() : null;
    const statusParam = status && String(status).trim() ? String(status).trim() : null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(1000, Math.max(1, Math.trunc(Number(limit) || 50)));

    const query = `
      SELECT 
        lr.leave_request_id,
        lr.staff_user_id,
        lr.staff_role,
        CONVERT(VARCHAR(10), lr.leave_date, 23) AS leave_date,
        lr.leave_category,
        lr.leave_reason_group,
        lr.reason_detail,
        lr.is_over_quota_unpaid,
        lr.blocks_booking_slots,
        lr.leave_status,
        lr.affected_appointments_count,
        lr.review_note,
        lr.replacement_staff_note,
        lr.created_by_user_id,
        lr.reviewed_by_user_id,
        lr.reviewed_at,
        lr.created_at,
        u.full_name AS staff_name,
        u.email AS staff_email,
        creator.full_name AS created_by_name,
        reviewer.full_name AS reviewed_by_name
      FROM dbo.leave_requests lr
      JOIN dbo.users u ON lr.staff_user_id = u.user_id
      JOIN dbo.users creator ON lr.created_by_user_id = creator.user_id
      LEFT JOIN dbo.users reviewer ON lr.reviewed_by_user_id = reviewer.user_id
      WHERE (@0 IS NULL OR lr.leave_category = @0)
        AND (@1 IS NULL OR lr.leave_status = @1)
      ORDER BY lr.created_at DESC
      OFFSET CAST(@2 AS INT) ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY;
    `;
    return await mgr.query(query, [categoryParam, statusParam, safeOffset, safeLimit]);
  }

  async findEmergencyReassignments({ status = null, limit = 100 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const statusParam = status && String(status).trim() ? String(status).trim().toUpperCase() : null;
    const safeLimit = Math.min(300, Math.max(1, Math.trunc(Number(limit) || 100)));
    return await mgr.query(
      `SELECT
         elr.reassignment_id, elr.leave_request_id, elr.appointment_id, elr.appointment_item_id,
         elr.original_staff_user_id, elr.is_preferred_staff, elr.resolution_option,
         elr.replacement_staff_id, elr.compensation_voucher_id,
         elr.waived_surcharge_amount, elr.extra_discount_amount,
         elr.customer_deadline_at, elr.handled_by_user_id, elr.handled_at, elr.notes, elr.created_at,
         a.appointment_code, CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
         CONVERT(VARCHAR(5), a.start_time, 108) AS start_time,
         a.appointment_status,
         orig_u.full_name AS original_staff_name,
         rep_u.full_name AS replacement_staff_name,
         v.voucher_code AS compensation_voucher_code
       FROM dbo.emergency_leave_reassignments elr
       JOIN dbo.appointments a ON a.appointment_id = elr.appointment_id
       JOIN dbo.users orig_u ON orig_u.user_id = elr.original_staff_user_id
       LEFT JOIN dbo.users rep_u ON rep_u.user_id = elr.replacement_staff_id
       LEFT JOIN dbo.vouchers v ON v.voucher_id = elr.compensation_voucher_id
       WHERE (@0 IS NULL OR elr.resolution_option = @0)
       ORDER BY elr.created_at DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@1 AS INT) ROWS ONLY`,
      [statusParam, safeLimit]
    );
  }

  async findLeaveRequestById(id, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        lr.*,
        u.full_name AS staff_name,
        u.email AS staff_email
      FROM dbo.leave_requests lr
      JOIN dbo.users u ON lr.staff_user_id = u.user_id
      WHERE lr.leave_request_id = @0;
    `;
    const rows = await mgr.query(query, [id]);
    return rows[0] || null;
  }

  async countStaffApprovedLeavesInMonth(staffUserId, year, month, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT COUNT(1) AS approved_days
      FROM dbo.leave_requests
      WHERE staff_user_id = @0
        AND leave_status = N'APPROVED'
        AND leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY')
        AND YEAR(leave_date) = @1
        AND MONTH(leave_date) = @2;
    `;
    const rows = await mgr.query(query, [staffUserId, year, month]);
    return rows[0]?.approved_days || 0;
  }

  async findAvailablePeersForDate(role, dateStr, excludeUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sp.user_id,
        sp.staff_code,
        u.full_name,
        (
          SELECT COUNT(1)
          FROM dbo.appointment_items ai
          JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
          WHERE ai.assigned_staff_user_id = sp.user_id
            AND a.scheduled_date = @1
            AND a.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW')
        ) AS current_shifts_count
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.staff_role = @0
        AND sp.is_active = 1
        AND sp.user_id <> @2
        AND sp.user_id NOT IN (
          SELECT staff_user_id 
          FROM dbo.leave_requests 
          WHERE leave_date = @1 
            AND leave_status = N'APPROVED'
        )
      ORDER BY current_shifts_count ASC, sp.staff_code ASC;
    `;
    return await mgr.query(query, [role, dateStr, excludeUserId]);
  }

  async approvePlannedLeave(leaveRequestId, qlUserId, reviewNote) {
    return await this.runTransaction(async (mgr) => {
      await mgr.query(`
        SELECT user_id FROM dbo.staff_profiles WITH (UPDLOCK, HOLDLOCK)
        WHERE user_id = (SELECT staff_user_id FROM dbo.leave_requests WHERE leave_request_id=@0)
      `, [leaveRequestId]);
      const leaveRes = await mgr.query(
        `SELECT lr.*, CONVERT(VARCHAR(10), lr.leave_date, 23) AS leave_date_str, u.full_name AS staff_full_name
         FROM dbo.leave_requests lr WITH (UPDLOCK, ROWLOCK)
         LEFT JOIN dbo.users u ON u.user_id = lr.staff_user_id
         WHERE lr.leave_request_id = @0`,
        [leaveRequestId]
      );

      if (!leaveRes || !leaveRes.length) throw new Error('LEAVE_REQUEST_NOT_FOUND');
      const leave = leaveRes[0];
      if (leave.leave_status !== 'PENDING') throw new Error('LEAVE_NOT_PENDING');

      const leaveDateStr = leave.leave_date_str || String(leave.leave_date).slice(0, 10);
      const [yStr, mStr] = leaveDateStr.split('-');
      if (isMonthlyQuotaChargedGroup(leave.leave_reason_group)) {
        const approvedCountRes = await mgr.query(
          `SELECT COUNT(1) AS approved_days,
            COALESCE((SELECT TRY_CONVERT(int,setting_value) FROM dbo.system_settings
              WHERE setting_key=N'leave.monthly_quota_days'),4) AS quota
           FROM dbo.leave_requests
           WHERE staff_user_id = @0
             AND leave_status = N'APPROVED'
             AND leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY')
             AND YEAR(leave_date) = @1
             AND MONTH(leave_date) = @2`,
          [leave.staff_user_id, Number(yStr), Number(mStr)]
        );
        if (Number(approvedCountRes[0].approved_days) >= Number(approvedCountRes[0].quota)) {
          throw new Error('MONTHLY_LEAVE_QUOTA_EXCEEDED');
        }
      }

      // 1. Kiểm tra các ca tự gán (is_preferred_staff = 0) của nhân sự trong ngày nghỉ
      const items = !leave.blocks_booking_slots ? [] : await mgr.query(
        `SELECT 
           ai.appointment_item_id,
           ai.appointment_id,
           a.appointment_code,
           ai.assigned_staff_user_id,
           ai.is_preferred_staff,
           CONVERT(VARCHAR(8), ai.item_start_time, 108) AS item_start_time,
           CONVERT(VARCHAR(8), ai.item_end_time, 108) AS item_end_time
         FROM dbo.appointment_items ai WITH (UPDLOCK, HOLDLOCK)
         JOIN dbo.appointments a WITH (UPDLOCK, HOLDLOCK) ON ai.appointment_id = a.appointment_id
         WHERE ai.assigned_staff_user_id = @0
           AND a.scheduled_date = @1
           AND ai.item_status = N'WAITING'
           AND a.appointment_status IN (N'HOLDING', N'CONFIRMED', N'NEEDS_REASSIGNMENT')
           AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())`,
        [leave.staff_user_id, leaveDateStr]
      );

      const preferredItems = items.filter((it) => it.is_preferred_staff);
      if (preferredItems.length > 0) {
        throw new Error('HAS_PREFERRED_STAFF_APPOINTMENT');
      }

      let reallocatedCount = 0;
      const reassignedPeerMap = new Map();
      for (const item of items) {
        const peer = await availableStaff(mgr, {
          date: leaveDateStr, from: item.item_start_time, to: item.item_end_time,
          role: leave.staff_role, appointmentId: item.appointment_id, exclude: leave.staff_user_id,
        });
        if (!peer) throw new Error('NO_AVAILABLE_PEER_TO_REALLOCATE');
        await mgr.query('UPDATE dbo.appointment_items SET assigned_staff_user_id=@0 WHERE appointment_item_id=@1',
          [peer.user_id, item.appointment_item_id]);
        const peerId = Number(peer.user_id);
        if (!reassignedPeerMap.has(peerId)) reassignedPeerMap.set(peerId, []);
        reassignedPeerMap.get(peerId).push({
          appointmentId: item.appointment_id,
          code: item.appointment_code || `DL-${item.appointment_id}`,
          slot: `${String(item.item_start_time || '').slice(0, 5)}-${String(item.item_end_time || '').slice(0, 5)}`,
        });
        reallocatedCount++;
      }

      // EC-STF-05: Vô hiệu hóa ca bổ sung cùng ngày khi đơn nghỉ được duyệt
      const extraDelRes = await mgr.query(
        `DELETE FROM dbo.extra_shifts WHERE staff_user_id = @0 AND work_date = @1;
         SELECT @@ROWCOUNT AS affected;`,
        [leave.staff_user_id, leaveDateStr]
      );
      const invalidatedExtraShifts = extractAffectedCount(extraDelRes);

      // 3. Cập nhật trạng thái APPROVED cho leave_requests
      await mgr.query(
        `UPDATE dbo.leave_requests
         SET leave_status = N'APPROVED',
             affected_appointments_count = @0,
             reviewed_by_user_id = @1,
             reviewed_at = SYSDATETIME(),
             review_note = @2,
             updated_at = SYSDATETIME()
         WHERE leave_request_id = @3`,
        [reallocatedCount, qlUserId, reviewNote || null, leaveRequestId]
      );

      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'HR_ADMIN',
        actionType: 'LEAVE_APPROVE',
        entityName: 'dbo.leave_requests',
        entityId: leaveRequestId,
        oldValues: { leave_status: 'PENDING', leave_date: leaveDateStr },
        newValues: {
          leave_status: 'APPROVED',
          reallocated_count: reallocatedCount,
          invalidated_extra_shifts: invalidatedExtraShifts,
        },
        reason: reviewNote || 'Quản lý duyệt đơn xin nghỉ phép',
      });

      const leaveDateVn = formatLeaveDateVn(leaveDateStr);
      const cleanApproveNote = reviewNote && String(reviewNote).trim() ? String(reviewNote).trim() : '';
      const baseApprovalContent =
        reallocatedCount > 0
          ? `Đơn nghỉ ngày ${leaveDateVn} đã được duyệt. Hệ thống đã tự chuyển ${reallocatedCount} lịch tự phân công cho đồng nghiệp rảnh.`
          : `Đơn nghỉ ngày ${leaveDateVn} đã được duyệt.`;
      await notificationRepository.createNotification(
        {
          recipient_user_id: Number(leave.staff_user_id),
          severity: 'INFO',
          notification_type: 'LEAVE_APPROVED',
          title: 'Đơn xin nghỉ phép đã được duyệt',
          content: cleanApproveNote
            ? `${baseApprovalContent} Ghi chú: ${cleanApproveNote}`
            : baseApprovalContent,
          reference_type: 'LEAVE_REQUEST',
          reference_id: String(leaveRequestId),
        },
        mgr
      );

      const leaveStaffLabel = formatStaffRoleDisplay(leave.staff_full_name, leave.staff_role);
      for (const [peerUserId, assignedList] of reassignedPeerMap.entries()) {
        const summary = assignedList.map((it) => `${it.code} (${it.slot})`).join(', ');
        await notificationRepository.createNotification(
          {
            recipient_user_id: peerUserId,
            severity: 'INFO',
            notification_type: 'APPOINTMENT_REASSIGNED',
            title: 'Nhận điều phối lịch hẹn tự phân công',
            content: `Bạn được điều phối phụ trách ${summary} ngày ${leaveDateVn} thay ${leaveStaffLabel} nghỉ phép.`,
            reference_type: 'APPOINTMENT',
            reference_id: String(assignedList[0]?.appointmentId || ''),
          },
          mgr
        );
      }

      return { success: true, reallocatedCount, invalidatedExtraShifts };
    });
  }

  async rejectPlannedLeave(leaveRequestId, qlUserId, reviewNote) {
    return this.runTransaction(async (manager) => {
      const res = await manager.query(
        `UPDATE dbo.leave_requests
         SET leave_status = N'REJECTED',
             reviewed_by_user_id = @0,
             reviewed_at = SYSDATETIME(),
             review_note = @1,
             updated_at = SYSDATETIME()
         WHERE leave_request_id = @2
           AND leave_status = N'PENDING';
         SELECT @@ROWCOUNT AS affected;`,
        [qlUserId, reviewNote || null, leaveRequestId]
      );
      const affected = extractAffectedCount(res) > 0;
      if (affected) {
        await this.writeAuditLog(manager, {
          actorUserId: qlUserId,
          auditGroup: 'HR_ADMIN',
          actionType: 'LEAVE_REJECT',
          entityName: 'dbo.leave_requests',
          entityId: leaveRequestId,
          oldValues: { leave_status: 'PENDING' },
          newValues: { leave_status: 'REJECTED' },
          reason: reviewNote || 'Quản lý từ chối đơn xin nghỉ phép',
        });

        const leaveMetaRows = await manager.query(
          `SELECT staff_user_id, CONVERT(VARCHAR(10), leave_date, 23) AS leave_date_str
           FROM dbo.leave_requests
           WHERE leave_request_id = @0`,
          [leaveRequestId]
        );
        const rejectedLeave = leaveMetaRows?.[0];
        if (rejectedLeave?.staff_user_id) {
          const leaveDateVn = formatLeaveDateVn(rejectedLeave.leave_date_str);
          const cleanNote = reviewNote && String(reviewNote).trim() ? String(reviewNote).trim() : '';
          await notificationRepository.createNotification(
            {
              recipient_user_id: Number(rejectedLeave.staff_user_id),
              severity: 'WARNING',
              notification_type: 'LEAVE_REJECTED',
              title: 'Đơn xin nghỉ phép bị từ chối',
              content: cleanNote
                ? `Đơn nghỉ ngày ${leaveDateVn} không được duyệt. Lý do: ${cleanNote}`
                : `Đơn nghỉ ngày ${leaveDateVn} chưa được Quản lý phê duyệt.`,
              reference_type: 'LEAVE_REQUEST',
              reference_id: String(leaveRequestId),
            },
            manager
          );
        }
      }
      return affected;
    });
  }

  async createEmergencyLeaveAggregate({
    staffUserId,
    staffRole,
    leaveDate,
    leaveReasonGroup,
    reasonDetail,
    replacementStaffNote = null,
    isOverQuotaUnpaid,
    blocksBookingSlots,
    createdByUserId,
  }) {
    return await this.runTransaction(async (mgr) => {
      const staffMetaRows = await mgr.query(
        `SELECT sp.user_id, u.full_name
         FROM dbo.staff_profiles sp WITH (UPDLOCK, HOLDLOCK)
         LEFT JOIN dbo.users u ON u.user_id = sp.user_id
         WHERE sp.user_id = @0`,
        [staffUserId]
      );
      const emergencyStaffLabel = formatStaffRoleDisplay(staffMetaRows?.[0]?.full_name, staffRole);
      const [usage] = await mgr.query(`
        SELECT COUNT(*) AS approved_days, COALESCE((SELECT TRY_CONVERT(int,setting_value) FROM dbo.system_settings
          WHERE setting_key=N'leave.monthly_quota_days'),4) AS quota
        FROM dbo.leave_requests WHERE staff_user_id=@0 AND leave_status=N'APPROVED'
          AND leave_date >= DATEFROMPARTS(YEAR(CONVERT(date,@1)), MONTH(CONVERT(date,@1)), 1)
          AND leave_date <= EOMONTH(CONVERT(date,@1))
      `, [staffUserId, leaveDate]);
      isOverQuotaUnpaid = Number(usage.approved_days) >= Number(usage.quota);
      // EC-STF-03: Nếu nhân sự đang có đơn PENDING cùng ngày -> gộp trực tiếp thành EMERGENCY APPROVED (chỉ tính 1 ngày quỹ)
      const pendingSameDay = await mgr.query(
        `SELECT TOP 1 leave_request_id, leave_status
         FROM dbo.leave_requests WITH (UPDLOCK, HOLDLOCK)
         WHERE staff_user_id = @0
           AND leave_date = @1
           AND leave_status IN (N'PENDING', N'APPROVED')
         ORDER BY leave_request_id DESC`,
        [staffUserId, leaveDate]
      );
      if (pendingSameDay[0]?.leave_status === 'APPROVED') {
        throw new ApiError(409, 'Nhân sự đã có đơn nghỉ được duyệt trong ngày', 'DUPLICATE_LEAVE_DATE');
      }

      let leaveRequestId = null;
      let mergedPendingLeave = false;

      if (pendingSameDay && pendingSameDay.length > 0) {
        leaveRequestId = Number(pendingSameDay[0].leave_request_id);
        mergedPendingLeave = true;
        await mgr.query(
          `UPDATE dbo.leave_requests
           SET leave_category = N'EMERGENCY',
               leave_reason_group = @0,
               reason_detail = @1,
               is_over_quota_unpaid = @2,
               blocks_booking_slots = @3,
               replacement_staff_note = @6,
               leave_status = N'APPROVED',
               reviewed_by_user_id = @4,
               reviewed_at = SYSDATETIME(),
               review_note = N'Tự động gộp từ đơn nghỉ thường PENDING sang Nghỉ đột xuất (EC-STF-03)',
               updated_at = SYSDATETIME()
           WHERE leave_request_id = @5`,
          [
            leaveReasonGroup,
            reasonDetail,
            isOverQuotaUnpaid ? 1 : 0,
            blocksBookingSlots ? 1 : 0,
            createdByUserId,
            leaveRequestId,
            replacementStaffNote || null,
          ]
        );
      } else {
        // 1. Tạo bản ghi leave_requests (không dùng bare OUTPUT do dbo.leave_requests có trigger)
        const leaveRes = await mgr.query(
          `INSERT INTO dbo.leave_requests (
             staff_user_id,
             staff_role,
             leave_date,
             leave_category,
             leave_reason_group,
             reason_detail,
             replacement_staff_note,
             is_over_quota_unpaid,
             blocks_booking_slots,
             leave_status,
             affected_appointments_count,
             created_by_user_id,
             reviewed_by_user_id,
             reviewed_at,
             created_at,
             updated_at
           )
           VALUES (@0, @1, @2, N'EMERGENCY', @3, @4, @8, @5, @6, N'APPROVED', 0, @7, @7, SYSDATETIME(), SYSDATETIME(), SYSDATETIME());
           SELECT SCOPE_IDENTITY() AS leave_request_id;`,
          [
            staffUserId,
            staffRole,
            leaveDate,
            leaveReasonGroup,
            reasonDetail,
            isOverQuotaUnpaid ? 1 : 0,
            blocksBookingSlots ? 1 : 0,
            createdByUserId,
            replacementStaffNote || null,
          ]
        );
        leaveRequestId = Number(leaveRes[0]?.leave_request_id);
      }

      // EC-STF-05: Vô hiệu hóa toàn bộ extra_shifts của nhân sự trong ngày nghỉ đột xuất
      const extraDelRes = await mgr.query(
        `DELETE FROM dbo.extra_shifts WHERE staff_user_id = @0 AND work_date = @1;
         SELECT @@ROWCOUNT AS affected;`,
        [staffUserId, leaveDate]
      );
      const invalidatedExtraShifts = extractAffectedCount(extraDelRes);

      // 2. Tìm tất cả items trong ngày của staff
      const items = !blocksBookingSlots ? [] : await mgr.query(
        `SELECT 
           ai.appointment_item_id,
           ai.appointment_id,
           ai.assigned_staff_user_id,
           ai.is_preferred_staff,
           ai.line_final_amount,
           CONVERT(VARCHAR(8), ai.item_start_time, 108) AS item_start_time,
           CONVERT(VARCHAR(8), ai.item_end_time, 108) AS item_end_time,
           a.customer_id,
           a.appointment_code,
           u.full_name AS customer_name,
           u.phone_number AS customer_phone,
           p.pet_name,
           sv.service_name
         FROM dbo.appointment_items ai WITH (UPDLOCK, HOLDLOCK)
         JOIN dbo.appointments a WITH (UPDLOCK, HOLDLOCK) ON ai.appointment_id = a.appointment_id
         JOIN dbo.customers c ON c.customer_id = a.customer_id
         JOIN dbo.users u ON u.user_id = c.user_id
         JOIN dbo.pets p ON p.pet_id = a.pet_id
         JOIN dbo.services sv ON sv.service_id = ai.service_id
         WHERE ai.assigned_staff_user_id = @0
           AND a.scheduled_date = @1
           AND ai.item_status = N'WAITING'
           AND a.appointment_status IN (N'HOLDING', N'CONFIRMED', N'CHECKED_IN', N'NEEDS_REASSIGNMENT')
           AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
         ORDER BY ai.item_start_time, ai.appointment_item_id`,
        [staffUserId, leaveDate]
      );

      const reassignments = [];
      const autoReassigned = [];
      const needsCoordination = [];
      const reassignedPeerMap = new Map();

      for (const item of items) {
        const peer = item.is_preferred_staff ? null : await availableStaff(mgr, {
          date: leaveDate, from: item.item_start_time, to: item.item_end_time,
          role: staffRole, appointmentId: item.appointment_id, exclude: staffUserId,
        });
        const replacementId = peer?.user_id ?? null;
        const replacementName = peer?.full_name ?? null;
        const option = peer ? 'AUTO_REASSIGNED' : 'PENDING_DECISION';
        if (peer) {
          await mgr.query('UPDATE dbo.appointment_items SET assigned_staff_user_id=@0 WHERE appointment_item_id=@1',
            [peer.user_id, item.appointment_item_id]);
          const peerId = Number(peer.user_id);
          if (!reassignedPeerMap.has(peerId)) reassignedPeerMap.set(peerId, []);
          reassignedPeerMap.get(peerId).push({
            appointmentId: item.appointment_id,
            code: item.appointment_code || `DL-${item.appointment_id}`,
            slot: `${String(item.item_start_time || '').slice(0, 5)}-${String(item.item_end_time || '').slice(0, 5)}`,
          });
        }

        if (option === 'PENDING_DECISION') {
          await mgr.query(
            `UPDATE dbo.appointments
             SET appointment_status = N'NEEDS_REASSIGNMENT',
                 updated_at = SYSDATETIME()
             WHERE appointment_id = @0
               AND appointment_status IN (N'HOLDING', N'CONFIRMED', N'CHECKED_IN')`,
            [item.appointment_id]
          );
        }

        const reassignRes = await mgr.query(
          `INSERT INTO dbo.emergency_leave_reassignments (
             leave_request_id,
             appointment_id,
             appointment_item_id,
             original_staff_user_id,
             is_preferred_staff,
             resolution_option,
             replacement_staff_id,
             customer_deadline_at,
             created_at
           )
           OUTPUT INSERTED.reassignment_id
           VALUES (@0, @1, @2, @3, @4, @5, @6, CASE WHEN @6 IS NULL THEN DATEADD(hour,
             COALESCE((SELECT TRY_CONVERT(int, setting_value) FROM dbo.system_settings
               WHERE setting_key=N'leave.emergency_customer_timeout_hours'), 24), SYSDATETIME()) END, SYSDATETIME())`,
          [
            leaveRequestId,
            item.appointment_id,
            item.appointment_item_id,
            staffUserId,
            item.is_preferred_staff ? 1 : 0,
            option,
            replacementId,
          ]
        );

        const rId = Number(reassignRes[0]?.reassignment_id);
        if (option === 'PENDING_DECISION') await notificationRepository.notifyOperationalRoles(mgr, {
          type: 'EMERGENCY_LEAVE', title: 'Lịch hẹn cần điều phối',
          content: `Vui lòng điều phối lịch hẹn ${item.appointment_code} do ${emergencyStaffLabel} nghỉ đột xuất.`,
          referenceType: 'EMERGENCY_REASSIGNMENT', referenceId: rId, includeReceptionist: true,
        });
        reassignments.push({
          reassignmentId: rId,
          appointmentId: item.appointment_id,
          appointmentItemId: item.appointment_item_id,
          isPreferredStaff: Boolean(item.is_preferred_staff),
          resolutionOption: option,
          replacementStaffId: replacementId,
          replacementStaffName: replacementName,
        });

        const summaryEntry = {
          reassignmentId: rId,
          bookingId: String(item.appointment_id),
          bookingCode: item.appointment_code || `DL-${item.appointment_id}`,
          customerName: item.customer_name || 'Khách hàng',
          customerPhone: item.customer_phone || '',
          petName: item.pet_name || '',
          serviceName: item.service_name || '',
          timeSlot: `${String(item.item_start_time || '').slice(0, 5)} - ${String(item.item_end_time || '').slice(0, 5)}`,
          newStaffName: replacementName,
          reason: item.is_preferred_staff
            ? 'Khách chọn đích danh (+10%)'
            : 'Không còn đồng nghiệp rảnh cùng khung giờ',
        };
        if (option === 'AUTO_REASSIGNED') {
          autoReassigned.push(summaryEntry);
        } else {
          needsCoordination.push(summaryEntry);
        }
      }

      await mgr.query(
        `UPDATE dbo.leave_requests 
         SET affected_appointments_count = @0 
         WHERE leave_request_id = @1`,
        [new Set(items.map((item) => item.appointment_id)).size, leaveRequestId]
      );

      await this.writeAuditLog(mgr, {
        actorUserId: createdByUserId,
        auditGroup: 'HR_ADMIN',
        actionType: 'EMERGENCY_LEAVE_CREATE',
        entityName: 'dbo.leave_requests',
        entityId: leaveRequestId,
        newValues: {
          staff_user_id: Number(staffUserId),
          staff_role: staffRole,
          leave_date: leaveDate,
          replacement_staff_note: replacementStaffNote || null,
          is_over_quota_unpaid: Boolean(isOverQuotaUnpaid),
          merged_pending_leave: mergedPendingLeave,
          invalidated_extra_shifts: invalidatedExtraShifts,
          affected_count: items.length,
          auto_reassigned_count: autoReassigned.length,
          needs_coordination_count: needsCoordination.length,
        },
        reason: reasonDetail,
      });

      const emergencyDateVn = formatLeaveDateVn(leaveDate);
      await notificationRepository.createNotification(
        {
          recipient_user_id: Number(staffUserId),
          severity: 'WARNING',
          notification_type: 'LEAVE_APPROVED',
          title: mergedPendingLeave
            ? 'Đơn nghỉ chuyển sang nghỉ đột xuất đã duyệt'
            : 'Lịch nghỉ đột xuất đã được duyệt',
          content: `Bạn có lịch nghỉ đột xuất ngày ${emergencyDateVn}${autoReassigned.length > 0 ? ` (${autoReassigned.length} lịch hẹn đã chuyển tự động cho đồng nghiệp rảnh)` : ''}.`,
          reference_type: 'LEAVE_REQUEST',
          reference_id: String(leaveRequestId),
        },
        mgr
      );

      for (const [peerUserId, assignedList] of reassignedPeerMap.entries()) {
        const summary = assignedList.map((it) => `${it.code} (${it.slot})`).join(', ');
        await notificationRepository.createNotification(
          {
            recipient_user_id: peerUserId,
            severity: 'INFO',
            notification_type: 'APPOINTMENT_REASSIGNED',
            title: 'Nhận điều phối lịch hẹn khẩn cấp',
            content: `Bạn được tự phân công phụ trách ${summary} ngày ${emergencyDateVn} thay ${emergencyStaffLabel} nghỉ đột xuất.`,
            reference_type: 'APPOINTMENT',
            reference_id: String(assignedList[0]?.appointmentId || ''),
          },
          mgr
        );
      }

      return {
        leaveRequestId,
        staffUserId,
        staffRole,
        leaveDate,
        replacementStaffNote: replacementStaffNote || null,
        isOverQuotaUnpaid,
        mergedPendingLeave,
        invalidatedExtraShifts,
        affectedCount: items.length,
        autoReassigned,
        needsCoordination,
        reassignments,
      };
    });
  }

  async resolveReassignment(options) {
    return this.runTransaction((manager) => resolveEmergencyLeave(manager, options));
  }

  async processExpiredReassignments(limit = 30) {
    const expired = await this.dataSource.query(`
      SELECT TOP (@0) reassignment_id FROM dbo.emergency_leave_reassignments
      WHERE resolution_option=N'PENDING_DECISION' AND customer_deadline_at<=SYSDATETIME()
      ORDER BY customer_deadline_at, reassignment_id
    `, [limit]);
    for (const row of expired) {
      try {
        await this.resolveReassignment({ reassignmentId: row.reassignment_id, resolutionOption: 'DEFAULT',
          notes: 'Tự điều phối khi hết hạn chờ khách phản hồi' });
      } catch (error) {
        if (!['REASSIGNMENT_ALREADY_RESOLVED', 'REASSIGNMENT_NOT_FOUND'].includes(error.message)) throw error;
      }
    }
  }

  // ==========================================
  // MODULE 3: BOOKINGS, PETS DIRECTORY, SUPPLIERS, INVOICES & RESTORE HIDDEN PETS
  // ==========================================

  async findAllBookings({ status, fromDate, toDate, limit = 200 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const statusParam = status && String(status).trim() ? String(status).trim().toUpperCase() : null;
    const fromDateParam = fromDate && String(fromDate).trim() ? String(fromDate).trim() : null;
    const toDateParam = toDate && String(toDate).trim() ? String(toDate).trim() : null;
    const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 200)));
    return await mgr.query(
      `SELECT
              a.appointment_id, a.appointment_code, a.customer_id, a.pet_id,
              a.booking_channel, a.counter_mode,
              CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
              CONVERT(VARCHAR(8), a.start_time, 108) AS start_time,
              CONVERT(VARCHAR(8), a.end_time, 108) AS end_time,
              a.total_duration_minutes, a.appointment_status, a.payment_timing, a.payment_status,
              a.hold_expires_at, a.checked_in_at, a.delayed_30m_count, a.delayed_30m_at,
              a.reschedule_count, a.no_show_marked_at, a.no_show_reverted_at, a.no_show_revert_reason,
              a.counter_weighed_at, a.weight_adjustment_delta,
              a.subtotal_amount, a.preferred_surcharge_total, a.voucher_discount_amount, a.emergency_discount_amount,
              a.booked_weight_kg, a.counter_actual_weight_kg,
              a.final_total_amount, a.paid_amount, a.cancellation_fee, a.refunded_amount,
              a.cancelled_at, a.cancel_source, a.cancel_reason, a.customer_note, a.internal_note, a.created_at, a.updated_at,
              (SELECT MIN(ai6.started_at) FROM dbo.appointment_items ai6 WHERE ai6.appointment_id = a.appointment_id) AS started_at,
              (SELECT MAX(ai7.completed_at) FROM dbo.appointment_items ai7 WHERE ai7.appointment_id = a.appointment_id) AS completed_at,
              (SELECT MAX(ai8.care_step_stage) FROM dbo.appointment_items ai8 WHERE ai8.appointment_id = a.appointment_id) AS care_step_stage,
              u.full_name AS customer_name, u.phone_number AS customer_phone, u.email AS customer_email,
              p.pet_name, p.weight_kg AS pet_weight_kg,
              CASE WHEN p.weight_source = N'MEDICAL' OR p.medical_locked = 1 THEN p.weight_kg ELSE NULL END AS medical_weight_kg,
              ps.species_code, ps.species_name,
              (SELECT TOP 1 sv.service_name FROM dbo.appointment_items ai2 JOIN dbo.services sv ON sv.service_id = ai2.service_id WHERE ai2.appointment_id = a.appointment_id ORDER BY ai2.sequence_order ASC) AS service_name,
              (SELECT TOP 1 st.full_name FROM dbo.appointment_items ai3 JOIN dbo.users st ON st.user_id = ai3.assigned_staff_user_id WHERE ai3.appointment_id = a.appointment_id ORDER BY ai3.sequence_order ASC) AS staff_name,
              (SELECT TOP 1 ai4.assigned_staff_user_id FROM dbo.appointment_items ai4 WHERE ai4.appointment_id = a.appointment_id ORDER BY ai4.sequence_order ASC) AS staff_user_id,
              (SELECT TOP 1 sp4.staff_role FROM dbo.appointment_items ai4 JOIN dbo.staff_profiles sp4 ON sp4.user_id = ai4.assigned_staff_user_id WHERE ai4.appointment_id = a.appointment_id ORDER BY ai4.sequence_order ASC) AS staff_role,
              (SELECT MAX(CAST(ai5.is_preferred_staff AS INT)) FROM dbo.appointment_items ai5 WHERE ai5.appointment_id = a.appointment_id) AS is_preferred_staff,
              (SELECT TOP 1 elr.reassignment_id FROM dbo.emergency_leave_reassignments elr WHERE elr.appointment_id = a.appointment_id AND elr.resolution_option = N'PENDING_DECISION' ORDER BY elr.reassignment_id DESC) AS pending_reassignment_id,
              (SELECT TOP 1 elr.customer_deadline_at FROM dbo.emergency_leave_reassignments elr WHERE elr.appointment_id = a.appointment_id ORDER BY elr.reassignment_id DESC) AS customer_deadline_at,
              (SELECT TOP 1 elr.resolution_option FROM dbo.emergency_leave_reassignments elr WHERE elr.appointment_id = a.appointment_id ORDER BY elr.reassignment_id DESC) AS emergency_resolution_option,
              (SELECT TOP 1 v.voucher_code FROM dbo.emergency_leave_reassignments elr JOIN dbo.vouchers v ON v.voucher_id = elr.compensation_voucher_id WHERE elr.appointment_id = a.appointment_id ORDER BY elr.reassignment_id DESC) AS compensation_voucher_code
       FROM dbo.appointments a
       JOIN dbo.customers c ON c.customer_id = a.customer_id
       JOIN dbo.users u ON u.user_id = c.user_id
       JOIN dbo.pets p ON p.pet_id = a.pet_id
       JOIN dbo.pet_species ps ON ps.species_id = p.species_id
       WHERE (@0 IS NULL OR a.appointment_status = @0)
         AND (@1 IS NULL OR a.scheduled_date >= TRY_CONVERT(DATE, @1))
         AND (@2 IS NULL OR a.scheduled_date <= TRY_CONVERT(DATE, @2))
       ORDER BY a.scheduled_date DESC, a.start_time DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
      [statusParam, fromDateParam, toDateParam, safeLimit]
    );
  }

  async findAllPets({ includeHidden = true, limit = 200 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const includeHiddenFlag = includeHidden ? 1 : 0;
    const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 200)));
    return await mgr.query(
      `SELECT
              p.pet_id, p.pet_code, p.customer_id, p.pet_name, p.species_id,
              ps.species_code, ps.species_name, p.breed_id, pb.breed_name, p.custom_breed_name,
              p.gender, p.birth_date, p.estimated_age_months, p.weight_kg, p.weight_source,
              p.allergies, p.special_behaviors, p.neutered_status, p.medical_locked,
              p.is_hidden, p.hidden_reason, p.hidden_at, p.created_at, p.updated_at,
              u.full_name AS customer_name, u.phone_number AS customer_phone, u.email AS customer_email,
              c.is_walk_in
       FROM dbo.pets p
       JOIN dbo.customers c ON c.customer_id = p.customer_id
       JOIN dbo.users u ON u.user_id = c.user_id
       JOIN dbo.pet_species ps ON ps.species_id = p.species_id
       LEFT JOIN dbo.pet_breeds pb ON pb.breed_id = p.breed_id
       WHERE (@0 = 1 OR p.is_hidden = 0)
       ORDER BY p.pet_id DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@1 AS INT) ROWS ONLY`,
      [includeHiddenFlag, safeLimit]
    );
  }

  async findAllSuppliers(manager = null) {
    const mgr = manager || this.dataSource;
    return await mgr.query(
      `SELECT s.*, u.full_name AS owner_name, u.account_status,
              (SELECT COUNT(*) FROM dbo.purchase_orders po WHERE po.supplier_id = s.supplier_id) AS total_pos,
              (SELECT COUNT(*) FROM dbo.products p WHERE p.default_supplier_id = s.supplier_id AND p.is_hidden = 0) AS product_count,
              ISNULL((SELECT CAST(ROUND(AVG(CAST(sci.lead_time_days AS FLOAT)), 0) AS INT)
                      FROM dbo.supplier_catalog_items sci
                      WHERE sci.supplier_id = s.supplier_id), 3) AS avg_lead_time_days
       FROM dbo.suppliers s
       JOIN dbo.users u ON u.user_id = s.user_id
       ORDER BY s.supplier_id ASC`
    );
  }

  async findAllInvoices({ limit = 200 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
    return await mgr.query(
      `SELECT inv.*, a.appointment_code, a.booking_channel, a.payment_timing,
              u.full_name AS customer_name, u.phone_number AS customer_phone,
              p.pet_name, sp.species_name,
              svc.service_name,
              pay.payment_method,
              issuer.full_name AS issued_by_name
       FROM dbo.invoices inv
       JOIN dbo.appointments a ON a.appointment_id = inv.appointment_id
       JOIN dbo.customers c ON c.customer_id = inv.customer_id
       JOIN dbo.users u ON u.user_id = c.user_id
       LEFT JOIN dbo.pets p ON p.pet_id = a.pet_id
       LEFT JOIN dbo.pet_species sp ON sp.species_id = p.species_id
       LEFT JOIN dbo.users issuer ON issuer.user_id = inv.issued_by_user_id
       OUTER APPLY (
         SELECT TOP 1 s.service_name
         FROM dbo.appointment_items ai
         JOIN dbo.services s ON s.service_id = ai.service_id
         WHERE ai.appointment_id = a.appointment_id
         ORDER BY ai.sequence_order ASC
       ) svc
       OUTER APPLY (
         SELECT TOP 1 ap.payment_method
         FROM dbo.appointment_payments ap
         WHERE ap.appointment_id = a.appointment_id
           AND ap.payment_tx_status = N'SUCCESS'
         ORDER BY ap.paid_at DESC, ap.payment_id DESC
       ) pay
       ORDER BY inv.issued_at DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@0 AS INT) ROWS ONLY`,
      [safeLimit]
    );
  }

  async findAllManualLedgers({ limit = 200 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
    return await mgr.query(
      `SELECT ap.payment_id, ap.payment_code, ap.appointment_id,
              a.appointment_code,
              cu.full_name AS customer_name, cu.phone_number AS customer_phone,
              ap.transaction_direction, ap.payment_method, ap.amount,
              ap.payment_tx_status, ap.reason,
              op.full_name AS operator_name,
              ap.paid_at, ap.created_at
       FROM dbo.appointment_payments ap
       JOIN dbo.appointments a ON a.appointment_id = ap.appointment_id
       JOIN dbo.customers c ON c.customer_id = a.customer_id
       JOIN dbo.users cu ON cu.user_id = c.user_id
       LEFT JOIN dbo.users op ON op.user_id = ap.operator_user_id
       WHERE ap.transaction_direction IN (N'WEIGHT_TOPUP', N'REFUND')
         AND ap.payment_tx_status = N'SUCCESS'
       ORDER BY COALESCE(ap.paid_at, ap.created_at) DESC, ap.payment_id DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@0 AS INT) ROWS ONLY`,
      [safeLimit]
    );
  }

  async findHiddenPets(manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        p.pet_id,
        p.customer_id,
        p.pet_name,
        p.species_id,
        ps.species_name,
        p.breed_id,
        pb.breed_name,
        p.gender,
        p.weight_kg,
        p.hidden_at,
        p.hidden_by_user_id,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone
      FROM dbo.pets p
      JOIN dbo.customers c ON p.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      LEFT JOIN dbo.pet_species ps ON p.species_id = ps.species_id
      LEFT JOIN dbo.pet_breeds pb ON p.breed_id = pb.breed_id
      WHERE p.is_hidden = 1
      ORDER BY p.hidden_at DESC;
    `;
    return await mgr.query(query);
  }

  async restorePet(petId, qlUserId, reason = null, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `UPDATE dbo.pets
       SET is_hidden = 0,
           restored_by_user_id = @0,
           restored_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE pet_id = @1
         AND is_hidden = 1;
       SELECT @@ROWCOUNT AS affected;`,
      [qlUserId, petId]
    );
    const affected = Boolean(rows && rows[0]?.affected > 0);
    if (affected) {
      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'PROFILE',
        actionType: 'RESTORE_HIDDEN_PET',
        entityName: 'dbo.pets',
        entityId: petId,
        oldValues: { is_hidden: true },
        newValues: { is_hidden: false },
        reason: reason || 'Quản lý khôi phục hồ sơ thú cưng đã ẩn',
      });
    }
    return affected;
  }

  async findCustomerInternalNotes(customerId, manager = null) {
    const mgr = manager || this.dataSource;
    return await mgr.query(
      `SELECT TOP (50)
         al.audit_log_id AS note_id,
         al.entity_id AS customer_id,
         al.reason AS note,
         al.created_at,
         al.actor_user_id,
         u.full_name AS actor_name,
         al.actor_role
       FROM dbo.system_audit_logs al
       LEFT JOIN dbo.users u ON u.user_id = al.actor_user_id
       WHERE al.audit_group = N'PROFILE'
         AND al.action_type = N'CUSTOMER_INTERNAL_NOTE'
         AND al.entity_name = N'dbo.customers'
         AND al.entity_id = @0
       ORDER BY al.created_at DESC`,
      [String(customerId)]
    );
  }

  async addCustomerInternalNote({ customerId, note, qlUserId }, manager = null) {
    const mgr = manager || this.dataSource;
    await this.writeAuditLog(mgr, {
      actorUserId: qlUserId,
      auditGroup: 'PROFILE',
      actionType: 'CUSTOMER_INTERNAL_NOTE',
      entityName: 'dbo.customers',
      entityId: customerId,
      newValues: { customer_id: Number(customerId), note },
      reason: note,
    });
    const rows = await this.findCustomerInternalNotes(customerId, mgr);
    return rows?.[0] || { customer_id: String(customerId), note, created_at: new Date().toISOString() };
  }

  async findManagerAuditLogs({ auditGroup = null, entityName = null, limit = 100 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const ALLOWED_AUDIT_GROUPS = [
      'HR_ADMIN',
      'WAREHOUSE_SHOP_PO',
      'CLINICAL_CARE',
      'BOOKING_POS',
      'PROFILE',
    ];
    const groups =
      auditGroup && String(auditGroup).trim()
        ? [
            ...new Set(
              String(auditGroup)
                .split(',')
                .map((g) => g.trim().toUpperCase())
                .filter((g) => ALLOWED_AUDIT_GROUPS.includes(g))
            ),
          ]
        : [];
    const hasGroups = groups.length > 0 ? 1 : 0;
    const g0 = groups[0] ?? null;
    const g1 = groups[1] ?? g0;
    const g2 = groups[2] ?? g0;
    const g3 = groups[3] ?? g0;
    const g4 = groups[4] ?? g0;
    const entityPattern =
      entityName && String(entityName).trim()
        ? `%${String(entityName).trim().toLowerCase()}%`
        : null;
    const safeLimit = Math.min(300, Math.max(1, Math.trunc(Number(limit) || 100)));

    return await mgr.query(
      `SELECT
         al.audit_log_id, al.actor_user_id, al.actor_role, al.audit_group,
         al.action_type, al.entity_name, al.entity_id,
         al.old_values, al.new_values, al.reason, al.created_at,
         u.full_name AS actor_name, u.email AS actor_email
       FROM dbo.system_audit_logs al
       LEFT JOIN dbo.users u ON u.user_id = al.actor_user_id
       WHERE (@0 = 0 OR al.audit_group IN (@1, @2, @3, @4, @5))
         AND (@6 IS NULL OR LOWER(al.entity_name) LIKE @6)
       ORDER BY al.created_at DESC, al.audit_log_id DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@7 AS INT) ROWS ONLY`,
      [hasGroups, g0, g1, g2, g3, g4, entityPattern, safeLimit]
    );
  }

  // ==========================================
  // MODULE 4: WAREHOUSE PROPOSALS & PURCHASE ORDERS
  // ==========================================

  async findProposals({ status, limit = 50, offset = 0 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const statusParam = status && String(status).trim() ? String(status).trim() : null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(1000, Math.max(1, Math.trunc(Number(limit) || 50)));

    const query = `
      SELECT 
        wp.*,
        p.product_name,
        p.stock_quantity,
        p.min_stock_threshold,
        p.unit_name,
        p.default_supplier_id,
        s.supplier_name,
        po.po_code AS linked_po_code,
        doc.full_name AS doctor_name,
        ql.full_name AS reviewer_name
      FROM dbo.warehouse_proposals wp
      LEFT JOIN dbo.products p ON wp.product_id = p.product_id
      LEFT JOIN dbo.suppliers s ON s.supplier_id = COALESCE(wp.suggested_supplier_id, p.default_supplier_id)
      LEFT JOIN dbo.purchase_orders po ON po.po_id = wp.linked_po_id
      JOIN dbo.users doc ON wp.proposed_by_doctor_id = doc.user_id
      LEFT JOIN dbo.users ql ON wp.reviewed_by_ql_id = ql.user_id
      WHERE (@0 IS NULL OR wp.proposal_status = @0)
      ORDER BY wp.created_at DESC
      OFFSET CAST(@1 AS INT) ROWS FETCH NEXT CAST(@2 AS INT) ROWS ONLY;
    `;
    return await mgr.query(query, [statusParam, safeOffset, safeLimit]);
  }

  async findProposalById(proposalId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT wp.*, p.default_supplier_id, p.cost_price, p.unit_price, p.product_name, p.stock_quantity
       FROM dbo.warehouse_proposals wp
       LEFT JOIN dbo.products p ON wp.product_id = p.product_id
       WHERE wp.proposal_id = @0`,
      [Number(proposalId)]
    );
    return rows?.[0] || null;
  }

  async linkProposalToPo(proposalId, poId, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.warehouse_proposals
       SET linked_po_id = @0
       WHERE proposal_id = @1`,
      [Number(poId), Number(proposalId)]
    );
  }

  async linkApprovedProposalsForProducts(productIds = [], poId, manager = null) {
    if (!productIds.length || !poId) return 0;
    const mgr = manager || this.dataSource;
    const uniqueIds = [...new Set(productIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (!uniqueIds.length) return 0;
    const rows = await mgr.query(
      `UPDATE dbo.warehouse_proposals
       SET linked_po_id = @0
       WHERE proposal_type = N'RESTOCK'
         AND proposal_status = N'APPROVED'
         AND linked_po_id IS NULL
         AND product_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@1) j);
       SELECT @@ROWCOUNT AS affected;`,
      [Number(poId), JSON.stringify(uniqueIds)]
    );
    return Number(rows?.[0]?.affected || 0);
  }

  async findManagerProducts(manager = null) {
    const mgr = manager || this.dataSource;
    return await mgr.query(
      `SELECT
         p.product_id,
         p.sku,
         p.product_code,
         p.product_category_id,
         pc.category_name,
         p.product_name,
         p.brand,
         p.unit_name,
         p.product_type,
         p.description,
         p.thumbnail_url,
         p.unit_price,
         p.original_price,
         p.cost_price,
         p.requires_prescription,
         p.target_species_codes,
         p.stock_quantity,
         p.defective_quantity,
         p.default_supplier_id,
         s.supplier_name,
         ISNULL(s.is_active, 0) AS supplier_is_active,
         ISNULL(sci.lead_time_days, p.lead_time_days) AS lead_time_days,
         p.safety_stock_days,
         p.min_stock_threshold,
         ISNULL(sci.available_stock, 0) AS supplier_available_stock,
         ISNULL(sci.supplier_unit_cost, ISNULL(p.cost_price, ROUND(p.unit_price * 0.65, 0))) AS supplier_unit_cost,
         ISNULL(sci.supply_status, N'AVAILABLE') AS supply_status,
         sci.supplier_note,
         p.is_hidden,
         p.created_at,
         p.updated_at
       FROM dbo.products p
       INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
       LEFT JOIN dbo.suppliers s ON s.supplier_id = p.default_supplier_id
       LEFT JOIN dbo.supplier_catalog_items sci
         ON sci.supplier_id = p.default_supplier_id AND sci.product_id = p.product_id
       WHERE p.in_clinic_catalog = 1
       ORDER BY p.is_hidden ASC, p.stock_quantity ASC, p.product_id ASC`
    );
  }

  async findSupplierOfferings({ supplierId = null } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const supplierIdParam =
      supplierId !== null && supplierId !== undefined && Number(supplierId) > 0
        ? Number(supplierId)
        : null;

    return await mgr.query(
      `SELECT
         p.product_id,
         p.sku,
         p.product_code,
         p.product_category_id,
         pc.category_name,
         p.product_name,
         p.brand,
         p.unit_name,
         p.product_type,
         p.description,
         p.thumbnail_url,
         p.unit_price,
         p.original_price,
         p.cost_price,
         p.requires_prescription,
         p.target_species_codes,
         p.stock_quantity,
         p.min_stock_threshold,
         p.safety_stock_days,
         p.default_supplier_id,
         s.supplier_name,
         s.supplier_code,
         ISNULL(s.is_active, 1) AS supplier_is_active,
         ISNULL(sci.available_stock, 0) AS supplier_available_stock,
         ISNULL(sci.supplier_unit_cost, ISNULL(p.cost_price, ROUND(p.unit_price * 0.65, 0))) AS supplier_unit_cost,
         ISNULL(sci.lead_time_days, p.lead_time_days) AS lead_time_days,
         ISNULL(sci.supply_status, N'AVAILABLE') AS supply_status,
         sci.supplier_note,
         p.created_at
       FROM dbo.products p
       INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
       INNER JOIN dbo.suppliers s ON s.supplier_id = p.default_supplier_id
       LEFT JOIN dbo.supplier_catalog_items sci
         ON sci.supplier_id = p.default_supplier_id AND sci.product_id = p.product_id
       WHERE p.in_clinic_catalog = 0
         AND ISNULL(s.is_active, 1) = 1
         AND (@0 IS NULL OR p.default_supplier_id = @0)
       ORDER BY s.supplier_name ASC, p.product_id DESC`,
      [supplierIdParam]
    );
  }

  async adoptSupplierProduct({ payload, qlUserId }) {
    return await this.runTransaction(async (mgr) => {
      const productId = Number(payload.productId);
      const rows = await mgr.query(
        `SELECT p.*,
                ISNULL(sci.supply_status, N'AVAILABLE') AS supply_status,
                ISNULL(sci.supplier_unit_cost, ISNULL(p.cost_price, 0)) AS catalog_unit_cost,
                ISNULL(sci.lead_time_days, p.lead_time_days) AS catalog_lead_time
         FROM dbo.products p WITH (UPDLOCK, ROWLOCK)
         LEFT JOIN dbo.supplier_catalog_items sci
           ON sci.supplier_id = p.default_supplier_id AND sci.product_id = p.product_id
         WHERE p.product_id = @0`,
        [productId]
      );
      if (!rows || !rows.length) {
        throw new Error('PRODUCT_NOT_FOUND');
      }
      const existing = rows[0];
      if (Boolean(existing.in_clinic_catalog)) {
        throw new Error('PRODUCT_ALREADY_IN_CATALOG');
      }
      if (String(existing.supply_status || '').toUpperCase() === 'DISCONTINUED') {
        throw new Error('SUPPLIER_PRODUCT_DISCONTINUED');
      }

      const isPharma =
        String(existing.product_type || '').toUpperCase() === 'MEDICINE' ||
        String(existing.product_type || '').toUpperCase() === 'VACCINE';
      const unitPrice = Math.max(0, Number(payload.unitPrice));
      const originalPrice = normalizeOriginalPrice(
        payload.originalPrice !== undefined ? payload.originalPrice : existing.original_price,
        unitPrice
      );
      const unitName = payload.unitName ? String(payload.unitName).trim() : existing.unit_name;
      const safetyStockDays = Math.max(1, Math.trunc(Number(payload.safetyStockDays ?? existing.safety_stock_days ?? 7)));
      const minStockThreshold =
        payload.minStockThreshold !== undefined && payload.minStockThreshold !== null
          ? Math.max(0, Math.trunc(Number(payload.minStockThreshold)))
          : isPharma
            ? 5
            : 3;
      const requiresPrescription =
        payload.requiresPrescription !== undefined
          ? Boolean(payload.requiresPrescription) || isPharma
          : Boolean(existing.requires_prescription) || isPharma;
      const targetSpeciesCodes =
        payload.targetSpeciesCodes !== undefined && payload.targetSpeciesCodes !== null && String(payload.targetSpeciesCodes).trim()
          ? String(payload.targetSpeciesCodes).trim()
          : existing.target_species_codes || 'DOG,CAT';
      const isHidden = payload.isHidden ? 1 : 0;

      await mgr.query(
        `UPDATE dbo.products
         SET in_clinic_catalog = 1,
             unit_price = @0,
             original_price = @1,
             cost_price = @2,
             unit_name = @3,
             lead_time_days = @4,
             safety_stock_days = @5,
             min_stock_threshold = @6,
             requires_prescription = @7,
             target_species_codes = @8,
             is_hidden = @9,
             updated_at = SYSDATETIME()
         WHERE product_id = @10`,
        [
          unitPrice,
          originalPrice,
          Number(existing.catalog_unit_cost || existing.cost_price || 0),
          unitName,
          Number(existing.catalog_lead_time || existing.lead_time_days || 3),
          safetyStockDays,
          minStockThreshold,
          requiresPrescription ? 1 : 0,
          targetSpeciesCodes,
          isHidden,
          productId,
        ]
      );

      await mgr.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (
           @0, N'QL', N'WAREHOUSE_SHOP_PO', N'ADOPT_SUPPLIER_PRODUCT', N'dbo.products', @1,
           @2, @3, @4, @5, SYSDATETIME()
         )`,
        [
          Number(qlUserId),
          String(productId),
          JSON.stringify({
            in_clinic_catalog: false,
            is_hidden: Boolean(existing.is_hidden),
            unit_price: Number(existing.unit_price || 0),
            original_price: existing.original_price !== null && existing.original_price !== undefined ? Number(existing.original_price) : null,
          }),
          JSON.stringify({
            in_clinic_catalog: true,
            is_hidden: Boolean(isHidden),
            unit_price: unitPrice,
            original_price: originalPrice,
            min_stock_threshold: minStockThreshold,
            safety_stock_days: safetyStockDays,
            requires_prescription: requiresPrescription,
            stock_quantity: Number(existing.stock_quantity || 0),
          }),
          payload.reason || 'Quản lý đưa sản phẩm từ danh mục NCC vào kho Animora',
          getClientIp(),
        ]
      );

      const all = await this.findManagerProducts(mgr);
      return all.find((p) => Number(p.product_id) === productId) || null;
    });
  }

  async createManagerProduct({ payload, qlUserId }) {
    return await this.runTransaction(async (mgr) => {
      const productName = String(payload.productName || '').trim();
      const lowerName = productName.toLowerCase();
      const catKey = String(payload.categoryKey || 'food').toLowerCase();

      let productCategoryId = payload.productCategoryId ? Number(payload.productCategoryId) : null;
      if (productCategoryId) {
        const catCheck = await mgr.query(
          `SELECT product_category_id FROM dbo.product_categories WHERE product_category_id = @0`,
          [productCategoryId]
        );
        if (!catCheck || !catCheck.length) {
          throw new Error('CATEGORY_NOT_FOUND');
        }
      } else {
        const categories = await mgr.query(
          `SELECT product_category_id, category_name FROM dbo.product_categories WHERE is_active = 1 ORDER BY product_category_id ASC`
        );
        const findCat = (pred) => categories.find((c) => pred(String(c.category_name || '').toLowerCase()));
        let matched = null;
        if (catKey === 'medicine') {
          const isVac = lowerName.includes('vắc-xin') || lowerName.includes('vaccine') || lowerName.includes('vac-xin');
          matched = isVac
            ? findCat((n) => n.includes('vắc-xin') || n.includes('vaccine')) || findCat((n) => n.includes('thuốc'))
            : findCat((n) => n.includes('thuốc')) || findCat((n) => n.includes('vắc-xin'));
        } else if (catKey === 'hygiene' || catKey === 'care') {
          matched = findCat((n) => n.includes('chăm sóc') || n.includes('vệ sinh'));
        } else if (catKey === 'accessories' || catKey === 'toys') {
          matched = findCat((n) => n.includes('phụ kiện') || n.includes('đồ chơi'));
        } else {
          matched = findCat((n) => n.includes('thức ăn')) || findCat((n) => n.includes('dinh dưỡng'));
        }
        productCategoryId = Number(matched?.product_category_id || categories?.[0]?.product_category_id || 1);
      }

      let productType = payload.productType ? String(payload.productType).toUpperCase() : null;
      if (!productType) {
        if (catKey === 'medicine') {
          productType =
            lowerName.includes('vắc-xin') || lowerName.includes('vaccine') || lowerName.includes('vac-xin')
              ? 'VACCINE'
              : 'MEDICINE';
        } else {
          productType = 'RETAIL';
        }
      }
      const isPharma = productType === 'MEDICINE' || productType === 'VACCINE';
      const requiresPrescription = payload.requiresPrescription !== undefined
        ? Boolean(payload.requiresPrescription) || isPharma
        : isPharma;

      const defaultSupplierId = payload.defaultSupplierId ? Number(payload.defaultSupplierId) : null;
      let resolvedLeadTime = payload.leadTimeDays !== undefined ? Number(payload.leadTimeDays) : 3;
      if (defaultSupplierId) {
        const supRows = await mgr.query(
          `SELECT s.supplier_id,
                  (SELECT TOP 1 sci.lead_time_days FROM dbo.supplier_catalog_items sci WHERE sci.supplier_id = s.supplier_id ORDER BY sci.updated_at DESC) AS default_lead
           FROM dbo.suppliers s
           WHERE s.supplier_id = @0`,
          [defaultSupplierId]
        );
        if (!supRows || !supRows.length) {
          throw new Error('SUPPLIER_NOT_FOUND');
        }
        if (payload.leadTimeDays === undefined && supRows[0]?.default_lead) {
          resolvedLeadTime = Number(supRows[0].default_lead);
        }
      }

      const unitPrice = Math.max(0, Number(payload.unitPrice ?? 0));
      const originalPrice = normalizeOriginalPrice(payload.originalPrice, unitPrice);
      const costPrice =
        payload.costPrice !== undefined && payload.costPrice !== null
          ? Math.max(0, Number(payload.costPrice))
          : Math.round(unitPrice * 0.65);
      const stockQuantity = Math.max(0, Math.trunc(Number(payload.stockQuantity ?? 0)));
      const safetyStockDays = Math.max(1, Math.trunc(Number(payload.safetyStockDays ?? 7)));
      const minStockThreshold =
        payload.minStockThreshold !== undefined && payload.minStockThreshold !== null
          ? Math.max(0, Math.trunc(Number(payload.minStockThreshold)))
          : isPharma
            ? 5
            : 3;
      const unitName = String(payload.unitName || 'Đơn vị chuẩn').trim() || 'Đơn vị chuẩn';
      const brand = payload.brand ? String(payload.brand).trim() : null;
      const description =
        payload.description?.trim() ||
        'Sản phẩm chính hãng thuộc danh mục Cửa hàng & Kho phòng khám Animora.';
      const thumbnailUrl =
        payload.thumbnailUrl?.trim() || '/assets/aistudio/cute_dog_transparent.png';
      const targetSpeciesCodes = payload.targetSpeciesCodes?.trim() || 'DOG,CAT';
      const isHidden = payload.isHidden ? 1 : 0;

      const stamp = Date.now().toString().slice(-6);
      const rand = Math.floor(100 + Math.random() * 900);
      const prefix = isPharma ? 'RX' : 'PRD';
      const sku = `SKU-${prefix}-${stamp}${rand}`;
      const productCode = `${prefix}-${stamp}${rand}`;

      const insertRows = await mgr.query(
        `INSERT INTO dbo.products (
           sku, product_code, product_category_id, product_name, brand, unit_name, product_type,
           description, thumbnail_url, unit_price, original_price, cost_price, requires_prescription, target_species_codes,
           stock_quantity, defective_quantity, default_supplier_id, lead_time_days, safety_stock_days,
           min_stock_threshold, is_hidden, created_at, updated_at
         )
         OUTPUT INSERTED.product_id
         VALUES (
           @0, @1, @2, @3, @4, @5, @6,
           @7, @8, @9, @10, @11, @12, @13,
           @14, 0, @15, @16, @17,
           @18, @19, SYSDATETIME(), SYSDATETIME()
         )`,
        [
          sku,
          productCode,
          productCategoryId,
          productName,
          brand,
          unitName,
          productType,
          description,
          thumbnailUrl,
          unitPrice,
          originalPrice,
          costPrice,
          requiresPrescription ? 1 : 0,
          targetSpeciesCodes,
          stockQuantity,
          defaultSupplierId,
          resolvedLeadTime,
          safetyStockDays,
          minStockThreshold,
          isHidden,
        ]
      );
      const newProductId = Number(insertRows?.[0]?.product_id);

      if (defaultSupplierId && newProductId) {
        await mgr.query(
          `INSERT INTO dbo.supplier_catalog_items (
             supplier_id, product_id, available_stock, supplier_unit_cost, lead_time_days,
             supply_status, supplier_note, updated_by_user_id, created_at, updated_at
           )
           VALUES (
             @0, @1, 100, @2, @3,
             N'AVAILABLE', N'Khởi tạo tự động khi Quản lý thêm sản phẩm mới', @4, SYSDATETIME(), SYSDATETIME()
           )`,
          [defaultSupplierId, newProductId, costPrice, resolvedLeadTime, Number(qlUserId)]
        );
      }

      if (stockQuantity > 0 && newProductId) {
        await mgr.query(
          `INSERT INTO dbo.stock_movements (
             product_id, movement_type, quantity_delta, defective_quantity_delta,
             stock_before, stock_after, reference_type, reason, created_by_user_id, created_at
           )
           VALUES (
             @0, N'ADJUSTMENT', @1, 0,
             0, @1, N'MANUAL_ADJUSTMENT', N'Khởi tạo tồn kho ban đầu khi tạo sản phẩm mới', @2, SYSDATETIME()
           )`,
          [newProductId, stockQuantity, Number(qlUserId)]
        );
      }

      await mgr.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (
           @0, N'QL', N'WAREHOUSE_SHOP_PO', N'CREATE_PRODUCT', N'dbo.products', @1,
           NULL, @2, N'Quản lý thêm sản phẩm mới vào kho chung', @3, SYSDATETIME()
         )`,
        [
          Number(qlUserId),
          String(newProductId),
          JSON.stringify({
            sku,
            product_code: productCode,
            product_name: productName,
            product_type: productType,
            unit_price: unitPrice,
            cost_price: costPrice,
            stock_quantity: stockQuantity,
            default_supplier_id: defaultSupplierId,
            min_stock_threshold: minStockThreshold,
            safety_stock_days: safetyStockDays,
            requires_prescription: requiresPrescription,
            is_hidden: Boolean(isHidden),
          }),
          getClientIp(),
        ]
      );

      const all = await this.findManagerProducts(mgr);
      return all.find((p) => Number(p.product_id) === newProductId) || { product_id: newProductId, sku, product_code: productCode, product_name: productName };
    });
  }

  async updateManagerProduct({ productId, patch, reason, qlUserId }) {
    return await this.runTransaction(async (mgr) => {
      const existingRows = await mgr.query(
        `SELECT * FROM dbo.products WITH (UPDLOCK, ROWLOCK) WHERE product_id = @0`,
        [Number(productId)]
      );
      if (!existingRows || !existingRows.length) {
        throw new Error('PRODUCT_NOT_FOUND');
      }
      const existing = existingRows[0];

      const nextName = patch.productName !== undefined ? patch.productName : existing.product_name;
      const nextUnitPrice = patch.unitPrice !== undefined ? Number(patch.unitPrice) : Number(existing.unit_price);
      const nextOriginalPrice = normalizeOriginalPrice(
        patch.originalPrice !== undefined ? patch.originalPrice : existing.original_price,
        nextUnitPrice
      );
      const nextCostPrice =
        patch.costPrice !== undefined
          ? Number(patch.costPrice)
          : existing.cost_price !== null && existing.cost_price !== undefined
            ? Number(existing.cost_price)
            : null;
      const nextUnitName = patch.unitName !== undefined ? patch.unitName : existing.unit_name;
      const nextSupplierId =
        patch.defaultSupplierId !== undefined ? patch.defaultSupplierId : existing.default_supplier_id;
      const nextLeadTime =
        patch.leadTimeDays !== undefined ? Number(patch.leadTimeDays) : Number(existing.lead_time_days || 3);
      const nextSafetyDays =
        patch.safetyStockDays !== undefined ? Number(patch.safetyStockDays) : Number(existing.safety_stock_days || 7);
      const nextMinFloor =
        patch.minStockThreshold !== undefined
          ? Number(patch.minStockThreshold)
          : Number(existing.min_stock_threshold ?? 3);
      const nextRx =
        patch.requiresPrescription !== undefined
          ? patch.requiresPrescription
            ? 1
            : 0
          : existing.requires_prescription
            ? 1
            : 0;
      const nextSpecies =
        patch.targetSpeciesCodes !== undefined ? patch.targetSpeciesCodes : existing.target_species_codes;
      const nextHidden =
        patch.isHidden !== undefined ? (patch.isHidden ? 1 : 0) : existing.is_hidden ? 1 : 0;

      if (nextSupplierId) {
        const supRows = await mgr.query(
          `SELECT supplier_id FROM dbo.suppliers WHERE supplier_id = @0`,
          [Number(nextSupplierId)]
        );
        if (!supRows || !supRows.length) {
          throw new Error('SUPPLIER_NOT_FOUND');
        }
      }

      await mgr.query(
        `UPDATE dbo.products
         SET product_name = @0,
             unit_price = @1,
             original_price = @2,
             cost_price = @3,
             unit_name = @4,
             default_supplier_id = @5,
             lead_time_days = @6,
             safety_stock_days = @7,
             min_stock_threshold = @8,
             requires_prescription = @9,
             target_species_codes = @10,
             is_hidden = @11,
             updated_at = SYSDATETIME()
         WHERE product_id = @12`,
        [
          nextName,
          nextUnitPrice,
          nextOriginalPrice,
          nextCostPrice,
          nextUnitName,
          nextSupplierId ? Number(nextSupplierId) : null,
          nextLeadTime,
          nextSafetyDays,
          nextMinFloor,
          nextRx,
          nextSpecies || null,
          nextHidden,
          Number(productId),
        ]
      );

      // Bảo đảm có dòng supplier_catalog_items nếu gắn NCC mặc định
      if (nextSupplierId) {
        const catRows = await mgr.query(
          `SELECT supplier_catalog_id FROM dbo.supplier_catalog_items WHERE supplier_id = @0 AND product_id = @1`,
          [Number(nextSupplierId), Number(productId)]
        );
        if (!catRows || !catRows.length) {
          await mgr.query(
            `INSERT INTO dbo.supplier_catalog_items (
               supplier_id, product_id, available_stock, supplier_unit_cost, lead_time_days, supply_status, supplier_note, updated_by_user_id
             )
             VALUES (@0, @1, 80, @2, @3, N'AVAILABLE', N'Khởi tạo tự động khi gắn NCC mặc định', @4)`,
            [
              Number(nextSupplierId),
              Number(productId),
              nextCostPrice ?? Math.round(nextUnitPrice * 0.65),
              nextLeadTime,
              Number(qlUserId),
            ]
          );
        } else if (patch.costPrice !== undefined || patch.leadTimeDays !== undefined) {
          await mgr.query(
            `UPDATE dbo.supplier_catalog_items
             SET supplier_unit_cost = COALESCE(@0, supplier_unit_cost),
                 lead_time_days = COALESCE(@1, lead_time_days),
                 updated_at = SYSDATETIME()
             WHERE supplier_id = @2 AND product_id = @3`,
            [
              patch.costPrice !== undefined ? Number(patch.costPrice) : null,
              patch.leadTimeDays !== undefined ? Number(patch.leadTimeDays) : null,
              Number(nextSupplierId),
              Number(productId),
            ]
          );
        }
      }

      await mgr.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (
           @0, N'QL', N'WAREHOUSE_SHOP_PO', N'UPDATE_PRODUCT_CONFIG', N'dbo.products', @1,
           @2, @3, @4, @5, SYSDATETIME()
         )`,
        [
          Number(qlUserId),
          String(productId),
          JSON.stringify({
            product_name: existing.product_name,
            unit_price: Number(existing.unit_price),
            original_price: existing.original_price !== null && existing.original_price !== undefined ? Number(existing.original_price) : null,
            cost_price: existing.cost_price !== null ? Number(existing.cost_price) : null,
            default_supplier_id: existing.default_supplier_id,
            lead_time_days: existing.lead_time_days,
            safety_stock_days: existing.safety_stock_days,
            min_stock_threshold: existing.min_stock_threshold,
            is_hidden: Boolean(existing.is_hidden),
          }),
          JSON.stringify({
            product_name: nextName,
            unit_price: nextUnitPrice,
            original_price: nextOriginalPrice,
            cost_price: nextCostPrice,
            default_supplier_id: nextSupplierId,
            lead_time_days: nextLeadTime,
            safety_stock_days: nextSafetyDays,
            min_stock_threshold: nextMinFloor,
            is_hidden: Boolean(nextHidden),
          }),
          reason || 'Quản lý cập nhật thông tin & định mức gợi ý nhập SKU',
          getClientIp(),
        ]
      );

      const all = await this.findManagerProducts(mgr);
      return all.find((p) => Number(p.product_id) === Number(productId)) || null;
    });
  }

  async findSupplierCatalogForValidation(supplierId, productIds = [], manager = null) {
    const mgr = manager || this.dataSource;
    const supRows = await mgr.query(
      `SELECT supplier_id, supplier_name, is_active FROM dbo.suppliers WHERE supplier_id = @0`,
      [Number(supplierId)]
    );
    const supplier = supRows?.[0] || null;
    if (!supplier) return { supplier: null, catalogMap: new Map() };

    if (!productIds.length) return { supplier, catalogMap: new Map() };
    const uniqueIds = [...new Set(productIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (!uniqueIds.length) return { supplier, catalogMap: new Map() };
    const rows = await mgr.query(
      `SELECT product_id, available_stock, supplier_unit_cost, lead_time_days, supply_status
       FROM dbo.supplier_catalog_items
       WHERE supplier_id = @0
         AND product_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@1) j)`,
      [Number(supplierId), JSON.stringify(uniqueIds)]
    );
    return {
      supplier,
      catalogMap: new Map(rows.map((r) => [Number(r.product_id), r])),
    };
  }

  async createNewDrugProductFromProposal(proposal, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const catRows = await mgr.query(
      `SELECT TOP 1 product_category_id FROM dbo.product_categories
       WHERE category_name LIKE N'%Thuốc%' ORDER BY product_category_id ASC`
    );
    const supRows = await mgr.query(
      `SELECT TOP 1 supplier_id FROM dbo.suppliers
       ORDER BY CASE WHEN is_default_pharma = 1 THEN 0 ELSE 1 END, supplier_id ASC`
    );
    const categoryId = Number(catRows?.[0]?.product_category_id || 1);
    const supplierId = Number(proposal.suggested_supplier_id || supRows?.[0]?.supplier_id || 1);
    const suffix = Date.now().toString().slice(-6);
    const sku = `SKU-RX-NEW-${suffix}`;
    const productCode = `PRD-RX-${suffix}`;
    const productName = String(proposal.proposed_product_name || 'Thuốc thú y mới').trim();

    const prodRes = await mgr.query(
      `INSERT INTO dbo.products (
         sku, product_code, product_category_id, product_name, brand, unit_name, product_type,
         description, unit_price, cost_price, requires_prescription, target_species_codes,
         stock_quantity, defective_quantity, default_supplier_id, lead_time_days, safety_stock_days, min_stock_threshold, is_hidden
       )
       OUTPUT INSERTED.product_id, INSERTED.sku, INSERTED.product_name
       VALUES (
         @0, @1, @2, @3, N'VetBio Care', N'Hộp', N'MEDICINE',
         @4, 150000, 95000, 1, N'DOG,CAT',
         0, 0, @5, 2, 7, 5, 0
       )`,
      [sku, productCode, categoryId, productName, proposal.reason || 'Khởi tạo từ đề xuất thuốc mới của Bác sĩ', supplierId]
    );
    const created = prodRes?.[0];
    if (created?.product_id) {
      await mgr.query(
        `INSERT INTO dbo.supplier_catalog_items (
           supplier_id, product_id, available_stock, supplier_unit_cost, lead_time_days, supply_status, supplier_note, updated_by_user_id
         )
         VALUES (@0, @1, 100, 95000, 2, N'AVAILABLE', N'Tự tạo khi QL duyệt đề xuất thuốc mới của BS', @2)`,
        [supplierId, Number(created.product_id), Number(qlUserId)]
      );
      await mgr.query(
        `UPDATE dbo.warehouse_proposals SET product_id = @0 WHERE proposal_id = @1`,
        [Number(created.product_id), Number(proposal.proposal_id)]
      );
    }
    return created || null;
  }

  async hideProductForDiscontinueProposal(productId, reason, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const pid = Number(productId);
    const [openOrders, openPos] = await Promise.all([
      mgr.query(
        `SELECT COUNT(DISTINCT so.shop_order_id) AS cnt
         FROM dbo.shop_order_items soi
         JOIN dbo.shop_orders so ON so.shop_order_id = soi.shop_order_id
         WHERE soi.product_id = @0
           AND so.order_status IN (N'PENDING', N'PACKING', N'SHIPPING')`,
        [pid]
      ),
      mgr.query(
        `SELECT COUNT(DISTINCT po.po_id) AS cnt
         FROM dbo.purchase_order_items poi
         JOIN dbo.purchase_orders po ON po.po_id = poi.po_id
         WHERE poi.product_id = @0
           AND po.po_status IN (N'DRAFT', N'SENT', N'SUPPLIER_CONFIRMED', N'SUPPLIER_ADJUSTED', N'SHIPPING', N'RECEIVED', N'PARTIALLY_STOCKED')`,
        [pid]
      ),
    ]);
    const openOrderCount = Number(openOrders?.[0]?.cnt || 0);
    const openPoCount = Number(openPos?.[0]?.cnt || 0);
    if (openOrderCount > 0 || openPoCount > 0) {
      const err = new Error('PRODUCT_HAS_ACTIVE_DEPENDENCIES');
      err.code = 'PRODUCT_HAS_ACTIVE_DEPENDENCIES';
      err.detail = `Không thể ngừng kinh doanh sản phẩm #${pid}: đang có ${openOrderCount} đơn hàng Shop đang xử lý và ${openPoCount} đơn nhập hàng PO đang mở.`;
      throw err;
    }

    await mgr.query(
      `UPDATE dbo.products SET is_hidden = 1, updated_at = SYSDATETIME() WHERE product_id = @0`,
      [pid]
    );
    await this.writeAuditLog(mgr, {
      actorUserId: qlUserId,
      auditGroup: 'WAREHOUSE_SHOP_PO',
      actionType: 'DISCONTINUE_PRODUCT',
      entityName: 'dbo.products',
      entityId: pid,
      oldValues: { is_hidden: false },
      newValues: { is_hidden: true },
      reason: reason || 'Ngừng kinh doanh theo đề xuất Bác sĩ',
    });
  }

  async findProductsByIds(productIds = [], manager = null) {
    if (!productIds.length) return [];
    const mgr = manager || this.dataSource;
    const uniqueIds = [...new Set(productIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (!uniqueIds.length) return [];
    return await mgr.query(
      `SELECT product_id, product_code, product_name, is_hidden, in_clinic_catalog, stock_quantity, cost_price, default_supplier_id
       FROM dbo.products
       WHERE product_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)`,
      [JSON.stringify(uniqueIds)]
    );
  }

  async findStockMovements({ productId, movementType, limit = 50, offset = 0 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const productIdParam = productId ? Number(productId) : null;
    const movementTypeParam =
      movementType && String(movementType).trim() ? String(movementType).trim().toUpperCase() : null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(1000, Math.max(1, Math.trunc(Number(limit) || 50)));

    return await mgr.query(
      `SELECT sm.*, p.product_name, p.sku, u.full_name AS created_by_name
       FROM dbo.stock_movements sm
       JOIN dbo.products p ON p.product_id = sm.product_id
       LEFT JOIN dbo.users u ON u.user_id = sm.created_by_user_id
       WHERE (@0 IS NULL OR sm.product_id = @0)
         AND (@1 IS NULL OR sm.movement_type = @1)
       ORDER BY sm.movement_id DESC
       OFFSET CAST(@2 AS INT) ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
      [productIdParam, movementTypeParam, safeOffset, safeLimit]
    );
  }

  async createManualStockAdjustment({ productId, changeQty, reason, qlUserId }) {
    return await this.runTransaction(async (mgr) => {
      const prodRows = await mgr.query(
        `SELECT product_id, product_name, sku, stock_quantity
         FROM dbo.products WITH (UPDLOCK, ROWLOCK)
         WHERE product_id = @0`,
        [Number(productId)]
      );
      if (!prodRows || !prodRows.length) {
        throw new Error('PRODUCT_NOT_FOUND');
      }
      const stockBefore = Number(prodRows[0].stock_quantity || 0);
      const stockAfter = stockBefore + Number(changeQty);
      if (stockAfter < 0) {
        throw new Error('NEGATIVE_STOCK_NOT_ALLOWED');
      }

      const movRes = await mgr.query(
        `INSERT INTO dbo.stock_movements (
           product_id, movement_type, quantity_delta, defective_quantity_delta,
           stock_before, stock_after, reference_type, reference_id,
           reason, created_by_user_id, created_at
         )
         VALUES (
           @0, N'ADJUSTMENT', @1, 0,
           @2, @3, N'MANUAL_ADJUSTMENT', NULL,
           @4, @5, SYSDATETIME()
         );
         SELECT SCOPE_IDENTITY() AS movement_id;`,
        [Number(productId), Number(changeQty), stockBefore, stockAfter, reason, Number(qlUserId)]
      );

      await mgr.query(
        `UPDATE dbo.products
         SET stock_quantity = @0, updated_at = SYSDATETIME()
         WHERE product_id = @1`,
        [stockAfter, Number(productId)]
      );

      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'WAREHOUSE_SHOP_PO',
        actionType: 'STOCK_ADJUSTMENT',
        entityName: 'dbo.products',
        entityId: productId,
        oldValues: { stock_quantity: stockBefore },
        newValues: { stock_quantity: stockAfter, quantity_delta: Number(changeQty) },
        reason,
      });

      return {
        movement_id: Number(movRes[0]?.movement_id),
        product_id: Number(productId),
        quantity_delta: Number(changeQty),
        stock_before: stockBefore,
        stock_after: stockAfter,
        reference_type: 'MANUAL_ADJUSTMENT',
        reason,
      };
    });
  }

  async findWarehouseUsageByDoctor({ doctorId = null, productId = null, limit = 50, offset = 0 } = {}) {
    return this.dataSource.query(`
      SELECT product_id, sku, product_name, common_stock_quantity, doctor_user_id,
        doctor_code, doctor_name, usage_transactions, total_quantity_used, last_used_at
      FROM dbo.vw_warehouse_usage_by_doctor
      WHERE (@0 IS NULL OR doctor_user_id=@0) AND (@1 IS NULL OR product_id=@1)
      ORDER BY last_used_at DESC, doctor_user_id, product_id OFFSET @2 ROWS FETCH NEXT @3 ROWS ONLY
    `, [doctorId, productId, offset, limit]);
  }

  async findPurchaseOrders({ status, supplierId, limit = 50, offset = 0 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const statusParam = status && String(status).trim() ? String(status).trim().toUpperCase() : null;
    const supplierIdParam = supplierId ? Number(supplierId) : null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(1000, Math.max(1, Math.trunc(Number(limit) || 50)));

    const rows = await mgr.query(
      `SELECT po.po_id, po.po_code, po.supplier_id, po.created_by_ql_id, po.po_status,
              CONVERT(VARCHAR(10), po.expected_delivery_date, 23) AS expected_delivery_date,
              po.total_amount, po.supplier_has_adjustment, po.supplier_note,
              po.ql_accepted_adjustment_by, po.ql_accepted_adjustment_at,
              po.sent_at, po.supplier_responded_at, po.shipped_at, po.received_at, po.stocked_at,
              po.short_delivery_resolution, po.notes, po.row_version, po.created_at, po.updated_at,
              s.supplier_name, s.supplier_code, u.full_name AS created_by_name,
              (SELECT COUNT(*) FROM dbo.purchase_order_items poi WHERE poi.po_id = po.po_id) AS item_count
       FROM dbo.purchase_orders po
       JOIN dbo.suppliers s ON s.supplier_id = po.supplier_id
       LEFT JOIN dbo.users u ON u.user_id = po.created_by_ql_id
       WHERE (@0 IS NULL OR po.po_status = @0)
         AND (@1 IS NULL OR po.supplier_id = @1)
       ORDER BY po.created_at DESC
       OFFSET CAST(@2 AS INT) ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
      [statusParam, supplierIdParam, safeOffset, safeLimit]
    );

    if (!rows || !rows.length) return [];

    const poIds = [...new Set(rows.map((r) => Number(r.po_id)).filter((id) => Number.isInteger(id) && id > 0))];
    if (poIds.length > 0) {
      const poIdsJson = JSON.stringify(poIds);
      const [allItems, allHistory] = await Promise.all([
        mgr.query(
          `SELECT poi.*, p.product_code, p.sku, p.product_name, p.unit_name
           FROM dbo.purchase_order_items poi
           JOIN dbo.products p ON p.product_id = poi.product_id
           WHERE poi.po_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
           ORDER BY poi.po_item_id ASC`,
          [poIdsJson]
        ),
        mgr.query(
          `SELECT h.*, u.full_name AS changed_by_name, r.role_code AS changed_by_role
           FROM dbo.purchase_order_status_history h
           LEFT JOIN dbo.users u ON u.user_id = h.changed_by_user_id
           LEFT JOIN dbo.roles r ON r.role_id = u.role_id
           WHERE h.po_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
           ORDER BY h.changed_at ASC`,
          [poIdsJson]
        ),
      ]);

      const itemsByPo = new Map();
      for (const it of allItems || []) {
        const key = Number(it.po_id);
        if (!itemsByPo.has(key)) itemsByPo.set(key, []);
        itemsByPo.get(key).push(it);
      }

      const historyByPo = new Map();
      for (const h of allHistory || []) {
        const key = Number(h.po_id);
        if (!historyByPo.has(key)) historyByPo.set(key, []);
        historyByPo.get(key).push(h);
      }

      for (const row of rows) {
        const key = Number(row.po_id);
        row.items = itemsByPo.get(key) || [];
        row.history = historyByPo.get(key) || [];
      }
    }

    return rows;
  }

  async findPurchaseOrderById(poId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT po.po_id, po.po_code, po.supplier_id, po.created_by_ql_id, po.po_status,
              CONVERT(VARCHAR(10), po.expected_delivery_date, 23) AS expected_delivery_date,
              po.total_amount, po.supplier_has_adjustment, po.supplier_note,
              po.ql_accepted_adjustment_by, po.ql_accepted_adjustment_at,
              po.sent_at, po.supplier_responded_at, po.shipped_at, po.received_at, po.stocked_at,
              po.short_delivery_resolution, po.notes, po.row_version, po.created_at, po.updated_at,
              s.supplier_name, s.supplier_code, u.full_name AS created_by_name
       FROM dbo.purchase_orders po
       JOIN dbo.suppliers s ON s.supplier_id = po.supplier_id
       LEFT JOIN dbo.users u ON u.user_id = po.created_by_ql_id
       WHERE po.po_id = @0`,
      [Number(poId)]
    );
    if (!rows || !rows.length) return null;
    const po = rows[0];
    po.items = await mgr.query(
      `SELECT poi.*, p.product_code, p.sku, p.product_name, p.unit_name
       FROM dbo.purchase_order_items poi
       JOIN dbo.products p ON p.product_id = poi.product_id
       WHERE poi.po_id = @0
       ORDER BY poi.po_item_id ASC`,
      [Number(poId)]
    );
    po.history = await mgr.query(
      `SELECT h.*, u.full_name AS changed_by_name, r.role_code AS changed_by_role
       FROM dbo.purchase_order_status_history h
       LEFT JOIN dbo.users u ON u.user_id = h.changed_by_user_id
       LEFT JOIN dbo.roles r ON r.role_id = u.role_id
       WHERE h.po_id = @0
       ORDER BY h.changed_at ASC`,
      [Number(poId)]
    );
    return po;
  }

  async reviewProposal(proposalId, status, reviewNote, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `UPDATE dbo.warehouse_proposals
       SET proposal_status = @0,
           reviewed_by_ql_id = @1,
           reviewed_at = SYSDATETIME(),
           review_note = @2
       WHERE proposal_id = @3
         AND proposal_status = N'PENDING';
       SELECT @@ROWCOUNT AS affected;`,
      [status, qlUserId, reviewNote || null, proposalId]
    );
    const affected = Boolean(rows && rows[0]?.affected > 0);
    if (affected) {
      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'WAREHOUSE_SHOP_PO',
        actionType: 'PROPOSAL_REVIEW',
        entityName: 'dbo.warehouse_proposals',
        entityId: proposalId,
        oldValues: { proposal_status: 'PENDING' },
        newValues: { proposal_status: status },
        reason: reviewNote || `Quản lý ${status === 'APPROVED' ? 'duyệt' : 'từ chối'} đề xuất kho thuốc BS`,
      });
    }
    return affected;
  }

  async createPurchaseOrderAggregate({
    supplierId,
    expectedDeliveryDate,
    items,
    note,
    submitMode = 'SENT',
    qlUserId
  }) {
    return await this.runTransaction(async (mgr) => {
      const poCode = `PO-${Date.now().toString().slice(-8)}`;
      const initialStatus = String(submitMode || 'SENT').toUpperCase() === 'DRAFT' ? 'DRAFT' : 'SENT';
      let totalAmount = 0;

      for (const item of items) {
        totalAmount += Number(item.orderedQuantity) * Number(item.unitCost);
      }

      const poRes = await mgr.query(
        `INSERT INTO dbo.purchase_orders (
           po_code,
           supplier_id,
           created_by_ql_id,
           po_status,
           expected_delivery_date,
           total_amount,
           notes,
           sent_at,
           created_at,
           updated_at
         )
         OUTPUT INSERTED.po_id, INSERTED.po_code
         VALUES (
           @0, @1, @2, @3, @4, @5, @6,
           CASE WHEN @3 = N'SENT' THEN SYSDATETIME() ELSE NULL END,
           SYSDATETIME(), SYSDATETIME()
         )`,
        [poCode, supplierId, qlUserId, initialStatus, expectedDeliveryDate || null, totalAmount, note || null]
      );

      const poId = poRes[0]?.po_id;

      for (const it of items) {
        const lineTotal = Number(it.orderedQuantity) * Number(it.unitCost);
        await mgr.query(
          `INSERT INTO dbo.purchase_order_items (
             po_id,
             product_id,
             ordered_quantity,
             unit_cost,
             line_total,
             item_note
           )
           VALUES (@0, @1, @2, @3, @4, @5)`,
          [poId, it.productId, it.orderedQuantity, it.unitCost, lineTotal, it.itemNote || null]
        );
        // Nếu QL đặt nhập SP mới từ danh mục NCC (in_clinic_catalog = 0), tự động đưa vào danh mục kho Animora
        await mgr.query(
          `UPDATE dbo.products
           SET in_clinic_catalog = 1,
               is_hidden = 0,
               updated_at = SYSDATETIME()
           WHERE product_id = @0 AND in_clinic_catalog = 0`,
          [Number(it.productId)]
        );
      }

      await mgr.query(
        `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
         VALUES (@0, NULL, @1, @2, @3, SYSDATETIME())`,
        [
          poId,
          initialStatus,
          qlUserId,
          note || (initialStatus === 'SENT' ? 'Khởi tạo và gửi trực tiếp PO tới Nhà cung cấp' : 'Khởi tạo PO bản nháp'),
        ]
      );

      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'WAREHOUSE_SHOP_PO',
        actionType: 'PO_CREATE',
        entityName: 'dbo.purchase_orders',
        entityId: poId,
        newValues: {
          po_code: poCode,
          supplier_id: Number(supplierId),
          po_status: initialStatus,
          total_amount: totalAmount,
          item_count: items.length,
        },
        reason: note || `Khởi tạo đơn nhập hàng ${poCode}`,
      });

      return {
        poId,
        po_id: poId,
        poCode,
        po_code: poCode,
        supplierId,
        totalAmount,
        poStatus: initialStatus,
        po_status: initialStatus,
        itemCount: items.length,
      };
    });
  }

  async deleteDraftPurchaseOrder(poId, qlUserId) {
    return await this.runTransaction(async (mgr) => {
      const poRows = await mgr.query(
        `SELECT po_id, po_code, po_status FROM dbo.purchase_orders WITH (UPDLOCK, ROWLOCK) WHERE po_id = @0`,
        [Number(poId)]
      );
      if (!poRows || !poRows.length) throw new Error('PO_NOT_FOUND');
      const po = poRows[0];
      if (po.po_status !== 'DRAFT') throw new Error('PO_NOT_DRAFT');

      await mgr.query(`UPDATE dbo.warehouse_proposals SET linked_po_id = NULL WHERE linked_po_id = @0`, [Number(poId)]);
      await mgr.query(`DELETE FROM dbo.purchase_order_status_history WHERE po_id = @0`, [Number(poId)]);
      await mgr.query(`DELETE FROM dbo.purchase_order_items WHERE po_id = @0`, [Number(poId)]);
      await mgr.query(`DELETE FROM dbo.purchase_orders WHERE po_id = @0`, [Number(poId)]);

      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'WAREHOUSE_SHOP_PO',
        actionType: 'PO_DELETE_DRAFT',
        entityName: 'dbo.purchase_orders',
        entityId: poId,
        oldValues: { po_code: po.po_code, po_status: 'DRAFT' },
        reason: `Quản lý xóa đơn nhập hàng nháp ${po.po_code}`,
      });
      return true;
    });
  }

  async cancelPurchaseOrder(poId, reason, qlUserId) {
    return await this.runTransaction(async (mgr) => {
      const poRows = await mgr.query(
        `SELECT po_id, po_code, po_status FROM dbo.purchase_orders WITH (UPDLOCK, ROWLOCK) WHERE po_id = @0`,
        [Number(poId)]
      );
      if (!poRows || !poRows.length) throw new Error('PO_NOT_FOUND');
      const po = poRows[0];
      if (!['DRAFT', 'SENT', 'SUPPLIER_ADJUSTED'].includes(String(po.po_status).toUpperCase())) {
        throw new Error('PO_CANNOT_CANCEL');
      }

      await mgr.query(
        `UPDATE dbo.purchase_orders
         SET po_status = N'CANCELLED',
             notes = CASE WHEN notes IS NULL OR LEN(LTRIM(RTRIM(notes))) = 0 THEN @1 ELSE notes + N' | Hủy: ' + @1 END,
             updated_at = SYSDATETIME()
         WHERE po_id = @0`,
        [Number(poId), String(reason).slice(0, 450)]
      );

      await mgr.query(
        `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
         VALUES (@0, @1, N'CANCELLED', @2, @3, SYSDATETIME())`,
        [Number(poId), po.po_status, Number(qlUserId), reason]
      );

      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'WAREHOUSE_SHOP_PO',
        actionType: 'PO_CANCEL',
        entityName: 'dbo.purchase_orders',
        entityId: poId,
        oldValues: { po_code: po.po_code, po_status: po.po_status },
        newValues: { po_code: po.po_code, po_status: 'CANCELLED' },
        reason,
      });

      return {
        success: true,
        poId: Number(poId),
        poCode: po.po_code,
        status: 'CANCELLED',
        poStatus: 'CANCELLED',
      };
    });
  }

  async sendPurchaseOrder(poId, qlUserId) {
    return await this.runTransaction(async (mgr) => {
      const rows = await mgr.query(
        `UPDATE dbo.purchase_orders
         SET po_status = N'SENT',
             sent_at = SYSDATETIME(),
             updated_at = SYSDATETIME()
         WHERE po_id = @0
           AND po_status = N'DRAFT';
         SELECT @@ROWCOUNT AS affected;`,
        [poId]
      );
      const affected = rows && rows[0]?.affected > 0;
      if (affected) {
        await mgr.query(
          `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
           VALUES (@0, N'DRAFT', N'SENT', @1, N'Quản lý gửi đơn nhập hàng (PO) tới Nhà cung cấp', SYSDATETIME())`,
          [poId, qlUserId]
        );
        await mgr.query(
          `INSERT INTO dbo.system_audit_logs (
             actor_user_id, actor_role, audit_group, action_type,
             entity_name, entity_id, old_values, new_values, reason, ip_address, created_at
           )
           VALUES (@0, N'QL', N'WAREHOUSE_SHOP_PO', N'PO_SEND', N'purchase_orders', @1, @2, @3, N'Quản lý gửi đơn nhập hàng (PO) tới Nhà cung cấp', @4, SYSDATETIME())`,
          [
            Number(qlUserId),
            String(poId),
            JSON.stringify({ po_status: 'DRAFT' }),
            JSON.stringify({ po_status: 'SENT' }),
            getClientIp(),
          ]
        );
      }
      return affected;
    });
  }

  async acceptSupplierAdjustment(poId, qlUserId, manager = null) {
    const accept = async (mgr) => {
      const [po] = await mgr.query(
        `SELECT po_status, supplier_has_adjustment, ql_accepted_adjustment_at
         FROM dbo.purchase_orders WITH (UPDLOCK, ROWLOCK) WHERE po_id = @0`, [poId]
      );
      if (po?.po_status !== 'SUPPLIER_ADJUSTED' || !po.supplier_has_adjustment) return false;
      if (po.ql_accepted_adjustment_at) return true;
      await mgr.query(
        `UPDATE dbo.purchase_orders SET ql_accepted_adjustment_by=@0,
           ql_accepted_adjustment_at=SYSDATETIME(), updated_at=SYSDATETIME(), row_version=row_version+1
         WHERE po_id=@1`, [qlUserId, poId]
      );
      await mgr.query(
        `INSERT dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note)
         VALUES (@0,N'SUPPLIER_ADJUSTED',N'SUPPLIER_ADJUSTED',@1,N'Quản lý chấp nhận điều chỉnh của NCC')`,
        [poId, qlUserId]
      );
      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId, auditGroup: 'WAREHOUSE_SHOP_PO', actionType: 'PO_ACCEPT_ADJUSTMENT',
        entityName: 'dbo.purchase_orders', entityId: poId, newValues: { adjustment_accepted: true },
      });
      return true;
    };
    return manager ? accept(manager) : this.runTransaction(accept);
  }

  async receivePurchaseOrder(poId, qlUserId) {
    return await this.runTransaction(async (mgr) => {
      const oldRows = await mgr.query(
        `SELECT po_status FROM dbo.purchase_orders WITH (UPDLOCK, ROWLOCK) WHERE po_id = @0`,
        [poId]
      );
      const oldStatus = oldRows?.[0]?.po_status || null;
      if (oldStatus === 'RECEIVED') return true;
      if (oldStatus !== 'SHIPPING') return false;
      const rows = await mgr.query(
        `UPDATE dbo.purchase_orders
         SET po_status = N'RECEIVED',
             received_at = SYSDATETIME(),
             updated_at = SYSDATETIME()
         WHERE po_id = @0
           AND po_status = N'SHIPPING';
         SELECT @@ROWCOUNT AS affected;`,
        [poId]
      );
      const affected = rows && rows[0]?.affected > 0;
      if (affected) {
        await mgr.query(
          `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
           VALUES (@0, @1, N'RECEIVED', @2, N'Quản lý xác nhận đã nhận hàng tại phòng khám', SYSDATETIME())`,
          [poId, oldStatus, qlUserId]
        );
        await this.writeAuditLog(mgr, {
          actorUserId: qlUserId, auditGroup: 'WAREHOUSE_SHOP_PO', actionType: 'PO_RECEIVE',
          entityName: 'dbo.purchase_orders', entityId: poId,
          oldValues: { po_status: oldStatus }, newValues: { po_status: 'RECEIVED' },
        });
      }
      return affected;
    });
  }

  async stockPurchaseOrder(poId, itemsData, qlUserId, shortDeliveryResolution = null) {
    return await this.runTransaction(async (mgr) => {
      const poRes = await mgr.query(
        `SELECT po_status, po_code FROM dbo.purchase_orders WITH (UPDLOCK, ROWLOCK) WHERE po_id = @0`,
        [poId]
      );

      if (!poRes || !poRes.length) throw new Error('PO_NOT_FOUND');
      const po = poRes[0];
      if (po.po_status !== 'RECEIVED') throw new Error('PO_NOT_RECEIVED');

      const existingItems = await mgr.query(
        `SELECT product_id, ordered_quantity, supplier_confirmed_quantity,
                ISNULL(received_good_quantity, 0) AS received_good_quantity,
                ISNULL(received_defective_quantity, 0) AS received_defective_quantity
         FROM dbo.purchase_order_items WITH (UPDLOCK, ROWLOCK)
         WHERE po_id = @0`,
        [poId]
      );
      const poItemMap = new Map(existingItems.map((it) => [Number(it.product_id), it]));

      const productIds = new Set();
      for (const item of itemsData) {
        const productId = Number(item.productId);
        if (!poItemMap.has(productId)) throw new Error('PO_ITEM_NOT_FOUND');
        if (productIds.has(productId)) throw new Error('PO_DUPLICATE_ITEM');
        productIds.add(productId);
      }
      for (const item of [...itemsData].sort((a, b) => Number(a.productId) - Number(b.productId))) {
        const goodQty = Number(item.receivedGoodQuantity || 0);
        const defectiveQty = Number(item.receivedDefectiveQuantity || 0);
        const existingLine = poItemMap.get(Number(item.productId));
        const expected = Number(existingLine.supplier_confirmed_quantity ?? existingLine.ordered_quantity ?? 0);
        const alreadyHandled = Number(existingLine.received_good_quantity || 0) + Number(existingLine.received_defective_quantity || 0);
        const remaining = Math.max(0, expected - alreadyHandled);
        if (goodQty + defectiveQty > remaining) {
          const err = new Error('PO_OVER_RECEIVE');
          err.code = 'PO_OVER_RECEIVE';
          err.detail = `Sản phẩm #${item.productId}: tổng Đạt (${goodQty}) + Lỗi (${defectiveQty}) vượt phần còn lại cần nhận (${remaining}).`;
          throw err;
        }

        await mgr.query(
          `UPDATE dbo.purchase_order_items
           SET received_good_quantity = ISNULL(received_good_quantity, 0) + @0,
               received_defective_quantity = ISNULL(received_defective_quantity, 0) + @1,
               item_note = COALESCE(@2, item_note)
           WHERE po_id = @3 AND product_id = @4`,
          [goodQty, defectiveQty, item.itemNote || null, poId, item.productId]
        );

        // Lấy tồn hiện tại
        const prod = await mgr.query(
          'SELECT stock_quantity, defective_quantity FROM dbo.products WITH (UPDLOCK, ROWLOCK) WHERE product_id = @0',
          [item.productId]
        );
        let currentStock = Number(prod[0]?.stock_quantity || 0);

        if (goodQty > 0) {
          const stockBefore = currentStock;
          const stockAfter = stockBefore + goodQty;

          await mgr.query(
            `INSERT INTO dbo.stock_movements (
               product_id,
               movement_type,
               quantity_delta,
               defective_quantity_delta,
               stock_before,
               stock_after,
               reference_type,
               reference_id,
               reason,
               created_by_user_id,
               created_at
             )
             VALUES (@0, N'IMPORT', @1, 0, @2, @3, N'PURCHASE_ORDER', @4, N'Nhập kho PO ' + @5, @6, SYSDATETIME())`,
            [item.productId, goodQty, stockBefore, stockAfter, poId, po.po_code, qlUserId]
          );

          await mgr.query(
            `UPDATE dbo.products 
             SET stock_quantity = @0, updated_at = SYSDATETIME() 
             WHERE product_id = @1`,
            [stockAfter, item.productId]
          );

          currentStock = stockAfter;
        }

        if (defectiveQty > 0) {
          await mgr.query(
            `INSERT INTO dbo.stock_movements (
               product_id,
               movement_type,
               quantity_delta,
               defective_quantity_delta,
               stock_before,
               stock_after,
               reference_type,
               reference_id,
               reason,
               created_by_user_id,
               created_at
             )
             VALUES (@0, N'DEFECTIVE_RETURN', 0, @1, @2, @2, N'PURCHASE_ORDER', @3, N'Hàng lỗi từ PO ' + @4, @5, SYSDATETIME())`,
            [item.productId, defectiveQty, currentStock, poId, po.po_code, qlUserId]
          );

          await mgr.query(
            `UPDATE dbo.products
             SET defective_quantity = ISNULL(defective_quantity, 0) + @0, updated_at = SYSDATETIME()
             WHERE product_id = @1`,
            [defectiveQty, item.productId]
          );
        }
      }

      // Kiểm tra giao đủ hay giao thiếu (PARTIALLY_STOCKED vs STOCKED)
      const remainingRows = await mgr.query(
        `SELECT COUNT(1) AS short_cnt
         FROM dbo.purchase_order_items
         WHERE po_id = @0
           AND (ISNULL(received_good_quantity, 0) + ISNULL(received_defective_quantity, 0)) < ISNULL(supplier_confirmed_quantity, ordered_quantity)`,
        [poId]
      );
      const isShortDelivery = Number(remainingRows?.[0]?.short_cnt || 0) > 0;
      const effectiveResolution = isShortDelivery ? (shortDeliveryResolution || 'WAIT_REMAINING') : null;
      const finalStatus = !isShortDelivery
        ? 'STOCKED'
        : effectiveResolution === 'CLOSED_SHORT'
          ? 'CLOSED_SHORT'
          : 'PARTIALLY_STOCKED';

      await mgr.query(
        `UPDATE dbo.purchase_orders 
         SET po_status = @0,
             short_delivery_resolution = @1,
             stocked_at = CASE WHEN @0 IN (N'STOCKED', N'CLOSED_SHORT') THEN SYSDATETIME() ELSE stocked_at END,
             updated_at = SYSDATETIME() 
         WHERE po_id = @2`,
        [finalStatus, effectiveResolution, poId]
      );

      await mgr.query(
        `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
         VALUES (@0, N'RECEIVED', @1, @2, N'Kiểm đếm và ghi sổ nhập kho', SYSDATETIME())`,
        [poId, finalStatus, qlUserId]
      );

      await this.writeAuditLog(mgr, {
        actorUserId: qlUserId,
        auditGroup: 'WAREHOUSE_SHOP_PO',
        actionType: 'PO_STOCK_COUNT',
        entityName: 'dbo.purchase_orders',
        entityId: poId,
        oldValues: { po_code: po.po_code, po_status: 'RECEIVED' },
        newValues: {
          po_code: po.po_code,
          po_status: finalStatus,
          short_delivery_resolution: effectiveResolution,
        },
        reason: `Kiểm đếm và chốt trạng thái ${finalStatus} cho đơn ${po.po_code}`,
      });

      return {
        success: true,
        poId: Number(poId),
        status: finalStatus,
        poStatus: finalStatus,
        po_status: finalStatus,
      };
    });
  }

  // ==========================================
  // MODULE 5: 3 CORE DASHBOARDS
  // ==========================================

  async getServiceRevenueReport({ startDate, endDate } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const startDateParam = startDate && String(startDate).trim() ? String(startDate).trim() : null;
    const endDateParam = endDate && String(endDate).trim() ? String(endDate).trim() : null;

    const query = `
      SELECT 
        a.booking_channel,
        COUNT(DISTINCT inv.invoice_id) AS total_invoices,
        SUM(inv.grand_total) AS total_revenue
      FROM dbo.invoices inv
      JOIN dbo.appointments a ON inv.appointment_id = a.appointment_id
      WHERE (@0 IS NULL OR CAST(inv.issued_at AS DATE) >= TRY_CONVERT(DATE, @0))
        AND (@1 IS NULL OR CAST(inv.issued_at AS DATE) <= TRY_CONVERT(DATE, @1))
      GROUP BY a.booking_channel;
    `;
    const rows = await mgr.query(query, [startDateParam, endDateParam]);

    let onlineRevenue = 0;
    let counterRevenue = 0;

    for (const row of rows) {
      if (row.booking_channel === 'ONLINE') onlineRevenue = Number(row.total_revenue || 0);
      if (row.booking_channel === 'COUNTER') counterRevenue = Number(row.total_revenue || 0);
    }

    return {
      onlineRevenue,
      counterRevenue,
      totalRevenue: onlineRevenue + counterRevenue,
      details: rows,
    };
  }

  async getDoctorPerformanceReport({ month, year } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const m = month || new Date().getMonth() + 1;
    const y = year || new Date().getFullYear();

    const query = `
      SELECT 
        sp.user_id,
        sp.staff_code,
        sp.staff_role,
        u.full_name,
        COUNT(CASE WHEN a.appointment_status = N'COMPLETED' THEN 1 END) AS completed_appointments_count,
        COUNT(CASE WHEN a.appointment_status = N'NO_SHOW' THEN 1 END) AS no_show_count,
        COUNT(a.appointment_id) AS total_assigned_count
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      LEFT JOIN dbo.appointment_items ai ON sp.user_id = ai.assigned_staff_user_id
      LEFT JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id 
        AND MONTH(a.scheduled_date) = @0 
        AND YEAR(a.scheduled_date) = @1
      WHERE sp.staff_role IN (N'BS', N'NVCS')
      GROUP BY sp.user_id, sp.staff_code, sp.staff_role, u.full_name
      ORDER BY sp.staff_role, completed_appointments_count DESC;
    `;
    return await mgr.query(query, [m, y]);
  }

  async getInventoryReorderInputs(periodDays = 14, manager = null) {
    const mgr = manager || this.dataSource;
    const lookback = Math.max(7, Math.min(60, Math.trunc(Number(periodDays) || 14))) + 2;

    const [products, movements, openPoItems, openDraftPoItems, approvedProposals, settingsRows] =
      await Promise.all([
        mgr.query(
          `SELECT
             p.product_id,
             p.sku,
             p.product_code,
             p.product_name,
             pc.category_name,
             p.unit_name,
             p.product_type,
             p.unit_price,
             p.cost_price,
             p.requires_prescription,
             p.is_hidden,
             p.stock_quantity,
             p.defective_quantity,
             p.min_stock_threshold,
             p.lead_time_days,
             p.safety_stock_days,
             p.default_supplier_id,
             s.supplier_name,
             ISNULL(s.is_active, 0) AS supplier_is_active,
             sci.lead_time_days AS catalog_lead_time_days,
             ISNULL(sci.available_stock, 0) AS supplier_available_stock,
             ISNULL(sci.supplier_unit_cost, ISNULL(p.cost_price, ROUND(p.unit_price * 0.65, 0))) AS supplier_unit_cost,
             ISNULL(sci.supply_status, N'AVAILABLE') AS supply_status
           FROM dbo.products p
           INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
           LEFT JOIN dbo.suppliers s ON s.supplier_id = p.default_supplier_id
           LEFT JOIN dbo.supplier_catalog_items sci
             ON sci.supplier_id = p.default_supplier_id AND sci.product_id = p.product_id
           WHERE p.in_clinic_catalog = 1`
        ),
        mgr.query(
          `SELECT product_id, movement_type, quantity_delta, stock_before, stock_after, created_at
           FROM dbo.stock_movements
           WHERE created_at >= DATEADD(DAY, -@0, SYSDATETIME())
           ORDER BY created_at ASC, movement_id ASC`,
          [lookback]
        ),
        mgr.query(
          `SELECT poi.product_id, poi.ordered_quantity, poi.supplier_confirmed_quantity,
                  poi.received_good_quantity, poi.received_defective_quantity, po.po_status
           FROM dbo.purchase_order_items poi
           INNER JOIN dbo.purchase_orders po ON po.po_id = poi.po_id
           WHERE po.po_status IN (N'SENT', N'SUPPLIER_CONFIRMED', N'SUPPLIER_ADJUSTED', N'SHIPPING', N'RECEIVED', N'PARTIALLY_STOCKED')`
        ),
        mgr.query(
          `SELECT po.po_id, po.po_code, po.supplier_id, poi.product_id, poi.ordered_quantity
           FROM dbo.purchase_order_items poi
           INNER JOIN dbo.purchase_orders po ON po.po_id = poi.po_id
           WHERE po.po_status = N'DRAFT'
           ORDER BY po.po_id DESC`
        ),
        mgr.query(
          `SELECT wp.proposal_id, wp.proposal_code, wp.proposal_type, wp.proposal_status,
                  wp.product_id, wp.proposed_quantity, wp.reason, wp.linked_po_id,
                  u.full_name AS doctor_name
           FROM dbo.warehouse_proposals wp
           LEFT JOIN dbo.users u ON u.user_id = wp.proposed_by_doctor_id
           WHERE wp.proposal_type = N'RESTOCK'
             AND wp.proposal_status = N'APPROVED'
             AND wp.linked_po_id IS NULL
             AND wp.product_id IS NOT NULL`
        ),
        mgr.query(
          `SELECT setting_key, setting_value
           FROM dbo.system_settings
           WHERE setting_key LIKE N'inventory.%'`
        ),
      ]);

    return {
      products,
      movements,
      openPoItems,
      openDraftPoItems,
      approvedProposals,
      settingsRows,
    };
  }

  async createBatchPurchaseOrdersAtomic({
    batches,
    submitMode = 'SENT',
    draftConflictMode = 'MERGE_EXISTING_DRAFT',
    globalNote = null,
    qlUserId,
  }) {
    return await this.runTransaction(async (mgr) => {
      const results = [];
      const validationErrors = [];
      const resolvedBatches = [];

      // 1. Validate toàn bộ các dòng trong 1 transaction trước khi ghi (EC-SHP-05 / EC-RST-07 / EC-RST-11)
      for (const batch of batches) {
        const supplierId = Number(batch.supplierId);
        const productIds = [...new Set(batch.items.map((it) => Number(it.productId)))];
        const [{ supplier, catalogMap }, prodRows] = await Promise.all([
          this.findSupplierCatalogForValidation(supplierId, productIds, mgr),
          this.findProductsByIds(productIds, mgr),
        ]);
        const prodMap = new Map(prodRows.map((p) => [Number(p.product_id), p]));

        if (!supplier || !supplier.is_active) {
          validationErrors.push({
            supplierId,
            message: `Nhà cung cấp #${supplierId} không tồn tại hoặc đang bị khóa.`,
          });
          continue;
        }

        let maxLeadTime = 3;
        const cleanItems = [];

        for (const it of batch.items) {
          const pid = Number(it.productId);
          const qty = Math.trunc(Number(it.orderedQuantity));
          const prod = prodMap.get(pid);
          if (!prod) {
            validationErrors.push({
              supplierId,
              productId: pid,
              message: `Sản phẩm ID ${pid} không tồn tại trong kho.`,
            });
            continue;
          }
          if (Boolean(prod.is_hidden)) {
            validationErrors.push({
              supplierId,
              productId: pid,
              message: `Sản phẩm "${prod.product_name}" đã ngừng kinh doanh, không thể đặt nhập.`,
            });
            continue;
          }
          const cat = catalogMap.get(pid);
          if (cat) {
            const st = String(cat.supply_status || 'AVAILABLE').toUpperCase();
            const avail = Math.max(0, Number(cat.available_stock || 0));
            if (st === 'DISCONTINUED') {
              validationErrors.push({
                supplierId,
                productId: pid,
                availableStock: avail,
                message: `NCC "${supplier.supplier_name}" đang tạm ngưng cung cấp "${prod.product_name}".`,
              });
              continue;
            }
            if (qty > avail) {
              validationErrors.push({
                supplierId,
                productId: pid,
                availableStock: avail,
                message: `"${prod.product_name}": SL đặt (${qty}) vượt tồn sẵn có tại NCC "${supplier.supplier_name}" (${avail}).`,
              });
              continue;
            }
            maxLeadTime = Math.max(maxLeadTime, Number(cat.lead_time_days || 3));
          }

          const unitCost =
            it.unitCost !== undefined && it.unitCost !== null && Number(it.unitCost) > 0
              ? Number(it.unitCost)
              : Number(cat?.supplier_unit_cost ?? prod.cost_price ?? 50000);

          cleanItems.push({
            productId: pid,
            orderedQuantity: qty,
            unitCost,
            itemNote: it.itemNote || null,
          });
        }

        if (cleanItems.length > 0) {
          // Tính ngày giao dự kiến theo UTC+7 nếu FE không truyền
          const nowUtc7 = new Date(Date.now() + 7 * 60 * 60 * 1000);
          nowUtc7.setUTCDate(nowUtc7.getUTCDate() + maxLeadTime);
          const autoExpectedDate = nowUtc7.toISOString().slice(0, 10);

          resolvedBatches.push({
            supplierId,
            supplierName: supplier.supplier_name,
            expectedDeliveryDate: batch.expectedDeliveryDate || autoExpectedDate,
            note: batch.note || globalNote || 'Gom đơn tự động từ Gợi ý nhập kho',
            items: cleanItems,
          });
        }
      }

      if (validationErrors.length > 0) {
        const err = new Error(validationErrors[0].message);
        err.code = 'BATCH_PO_VALIDATION_FAILED';
        err.details = validationErrors;
        throw err;
      }

      // 2. Tạo mới hoặc gộp vào PO DRAFT sẵn có (BR-RST-08 / BR-RST-09 / EC-RST-12)
      for (const batch of resolvedBatches) {
        let existingDraft = null;
        if (submitMode === 'DRAFT' && draftConflictMode === 'MERGE_EXISTING_DRAFT') {
          const draftRows = await mgr.query(
            `SELECT TOP 1 po_id, po_code, expected_delivery_date
             FROM dbo.purchase_orders WITH (UPDLOCK, ROWLOCK)
             WHERE supplier_id = @0 AND po_status = N'DRAFT'
             ORDER BY po_id DESC`,
            [batch.supplierId]
          );
          existingDraft = draftRows?.[0] || null;
        }

        let targetPoId;
        let targetPoCode;
        let actionTaken = 'CREATED';

        if (existingDraft) {
          targetPoId = Number(existingDraft.po_id);
          targetPoCode = existingDraft.po_code;
          actionTaken = 'MERGED_DRAFT';

          for (const it of batch.items) {
            const existItemRows = await mgr.query(
              `SELECT po_item_id, ordered_quantity FROM dbo.purchase_order_items
               WHERE po_id = @0 AND product_id = @1`,
              [targetPoId, it.productId]
            );
            const lineTotal = it.orderedQuantity * it.unitCost;
            if (existItemRows && existItemRows.length > 0) {
              await mgr.query(
                `UPDATE dbo.purchase_order_items
                 SET ordered_quantity = @0,
                     unit_cost = @1,
                     line_total = @2,
                     item_note = COALESCE(@3, item_note)
                 WHERE po_item_id = @4`,
                [it.orderedQuantity, it.unitCost, lineTotal, it.itemNote, Number(existItemRows[0].po_item_id)]
              );
            } else {
              await mgr.query(
                `INSERT INTO dbo.purchase_order_items (
                   po_id, product_id, ordered_quantity, unit_cost, line_total, item_note
                 )
                 VALUES (@0, @1, @2, @3, @4, @5)`,
                [targetPoId, it.productId, it.orderedQuantity, it.unitCost, lineTotal, it.itemNote]
              );
            }
          }

          await mgr.query(
            `UPDATE dbo.purchase_orders
             SET total_amount = (SELECT ISNULL(SUM(line_total), 0) FROM dbo.purchase_order_items WHERE po_id = @0),
                 expected_delivery_date = COALESCE(@1, expected_delivery_date),
                 notes = @2,
                 updated_at = SYSDATETIME()
             WHERE po_id = @0`,
            [targetPoId, batch.expectedDeliveryDate, batch.note]
          );

          await mgr.query(
            `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
             VALUES (@0, N'DRAFT', N'DRAFT', @1, @2, SYSDATETIME())`,
            [targetPoId, Number(qlUserId), `Gộp/cập nhật ${batch.items.length} dòng từ Gợi ý nhập kho`]
          );
        } else {
          const totalAmount = batch.items.reduce(
            (sum, it) => sum + it.orderedQuantity * it.unitCost,
            0
          );
          const randomHex = Math.floor(1000 + Math.random() * 9000);
          const poCode = `PO-${Date.now().toString().slice(-6)}-${randomHex}`;
          const initialStatus = submitMode === 'SENT' ? 'SENT' : 'DRAFT';

          const poRes = await mgr.query(
            `INSERT INTO dbo.purchase_orders (
               po_code, supplier_id, created_by_ql_id, po_status,
               expected_delivery_date, total_amount, sent_at, notes, created_at, updated_at
             )
             OUTPUT INSERTED.po_id, INSERTED.po_code
             VALUES (
               @0, @1, @2, @3,
               @4, @5, CASE WHEN @3 = N'SENT' THEN SYSDATETIME() ELSE NULL END, @6, SYSDATETIME(), SYSDATETIME()
             )`,
            [
              poCode,
              batch.supplierId,
              Number(qlUserId),
              initialStatus,
              batch.expectedDeliveryDate,
              totalAmount,
              batch.note,
            ]
          );
          targetPoId = Number(poRes[0].po_id);
          targetPoCode = poRes[0].po_code;

          for (const it of batch.items) {
            await mgr.query(
              `INSERT INTO dbo.purchase_order_items (
                 po_id, product_id, ordered_quantity, unit_cost, line_total, item_note
               )
               VALUES (@0, @1, @2, @3, @4, @5)`,
              [targetPoId, it.productId, it.orderedQuantity, it.unitCost, it.orderedQuantity * it.unitCost, it.itemNote]
            );
          }

          await mgr.query(
            `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
             VALUES (@0, NULL, @1, @2, @3, SYSDATETIME())`,
            [targetPoId, initialStatus, Number(qlUserId), batch.note]
          );
        }

        // Auto-link các đề xuất BS RESTOCK đã duyệt cho các SKU vừa lên PO (BR-RST-07)
        const linkedProposalsCount = await this.linkApprovedProposalsForProducts(
          batch.items.map((it) => it.productId),
          targetPoId,
          mgr
        );

        await mgr.query(
          `INSERT INTO dbo.system_audit_logs (
             actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
             old_values, new_values, reason, ip_address, created_at
           )
           VALUES (
             @0, N'QL', N'WAREHOUSE_SHOP_PO', @1, N'dbo.purchase_orders', @2,
             NULL, @3, @4, @5, SYSDATETIME()
           )`,
          [
            Number(qlUserId),
            actionTaken === 'MERGED_DRAFT' ? 'MERGE_DRAFT_PO_FROM_REORDER' : 'CREATE_PO_FROM_REORDER',
            String(targetPoId),
            JSON.stringify({
              po_code: targetPoCode,
              supplier_id: batch.supplierId,
              submit_mode: submitMode,
              item_count: batch.items.length,
              linked_proposals_count: linkedProposalsCount,
            }),
            batch.note,
            getClientIp(),
          ]
        );

        results.push({
          poId: targetPoId,
          po_id: targetPoId,
          poCode: targetPoCode,
          po_code: targetPoCode,
          supplierId: batch.supplierId,
          supplierName: batch.supplierName,
          action: actionTaken,
          status: submitMode === 'SENT' ? 'SENT' : 'DRAFT',
          itemCount: batch.items.length,
          linkedProposalsCount,
        });
      }

      return results;
    });
  }

  async getInventoryReorderReport(manager = null) {
    const mgr = manager || this.dataSource;
    return await mgr.query(`SELECT * FROM dbo.vw_warehouse_reorder_suggestions ORDER BY suggested_reorder_qty DESC, stock_quantity ASC;`);
  }
}

export const managerRepository = new ManagerRepository();
export default managerRepository;
