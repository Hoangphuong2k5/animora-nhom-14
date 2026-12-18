import { AppDataSource } from '../config/data-source.js';
import ApiError from '../utils/ApiError.js';
import notificationRepository from './notification.repository.js';
import settingsCacheService from '../services/settings-cache.service.js';

export const clinicDateSql = "CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS date)";

export function parseCalendarDate(value) {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') || Number.isNaN(parsed.getTime())
    || parsed.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, 'Ngày phải hợp lệ và có dạng YYYY-MM-DD', 'INVALID_DATE');
  }
  return parsed;
}

function formatStaffActorLabel(fullName, role) {
  const cleanName = String(fullName || '').trim();
  if (role === 'BS') return cleanName ? `BS. ${cleanName}` : 'Bác sĩ';
  if (role === 'LT') return cleanName ? `Lễ tân ${cleanName}` : 'Lễ tân';
  return cleanName ? `NVCS. ${cleanName}` : 'NV chăm sóc';
}

async function lockStaff(manager, staffUserId, role) {
  const [staff] = await manager.query(`
    SELECT sp.staff_role, u.full_name FROM dbo.staff_profiles sp WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.users u ON u.user_id = sp.user_id
    WHERE sp.user_id = @0 AND sp.staff_role = @1 AND sp.is_active = 1 AND u.account_status = N'ACTIVE'
  `, [staffUserId, role]);
  if (!staff) throw new ApiError(403, 'Tài khoản nhân sự không hoạt động', 'INACTIVE_STAFF');
  return staff;
}

export const MONTHLY_QUOTA_LEAVE_GROUPS = ['ROTATIONAL', 'EMERGENCY'];

export function normalizeLeaveReasonGroup(raw, fallback = 'ROTATIONAL') {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'SICK') return 'SICK';
  if (upper === 'UNPAID') return 'UNPAID';
  if (upper === 'SICK_UNPAID') return 'SICK_UNPAID';
  if (upper === 'EMERGENCY') return 'EMERGENCY';
  if (
    upper === 'ROTATIONAL' ||
    upper === 'PERSONAL' ||
    upper === 'PERSONAL_ANNUAL' ||
    upper === 'ANNUAL' ||
    upper === 'FAMILY' ||
    upper === 'OTHER'
  ) {
    return 'ROTATIONAL';
  }
  return fallback;
}

export function isMonthlyQuotaChargedGroup(group) {
  return MONTHLY_QUOTA_LEAVE_GROUPS.includes(normalizeLeaveReasonGroup(group));
}

export async function requestStaffLeave(dataSource, manager, { staffUserId, role, leaveDate, reason, group = 'ROTATIONAL' }) {
  const normalizedGroup = normalizeLeaveReasonGroup(group);
  const target = parseCalendarDate(leaveDate);
  if (target.getUTCDay() === 0) throw new ApiError(400, 'Phòng khám nghỉ cố định Chủ Nhật');
  const work = async (tx) => {
    const lockedStaff = await lockStaff(tx, staffUserId, role);
    const [window] = await tx.query(`
      DECLARE @clinic_today date = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS date);
      SELECT DATEDIFF(day, @clinic_today, CONVERT(date, @0)) AS days_until_leave,
        DATEADD(day, -(DATEDIFF(day, '19000101', @clinic_today) % 7), @clinic_today) AS week_start,
        COALESCE((SELECT TRY_CONVERT(int, setting_value) FROM dbo.system_settings
          WHERE setting_key=N'leave.planned_min_lead_days'), 2) AS lead_days,
        COALESCE((SELECT TRY_CONVERT(int, setting_value) FROM dbo.system_settings
          WHERE setting_key=N'leave.monthly_quota_days'), 4) AS quota
    `, [leaveDate]);
    const meetsLeadTime =
      role === 'LT'
        ? target >= new Date(window.week_start)
        : normalizedGroup === 'SICK'
          ? window.days_until_leave >= 0
          : window.days_until_leave >= window.lead_days;
    if (!meetsLeadTime) {
      throw new ApiError(400, 'Ngày nghỉ không đáp ứng thời hạn gửi đơn', 'LEAVE_LEAD_TIME');
    }
    const [usage] = await tx.query(`
      SELECT
        COUNT(CASE WHEN leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY') THEN 1 END) AS total,
        COUNT(CASE WHEN leave_date = CONVERT(date, @1) THEN 1 END) AS same_day
      FROM dbo.leave_requests WITH (UPDLOCK, HOLDLOCK)
      WHERE staff_user_id = @0 AND leave_status IN (N'PENDING', N'APPROVED')
        AND leave_date >= DATEFROMPARTS(YEAR(CONVERT(date, @1)), MONTH(CONVERT(date, @1)), 1)
        AND leave_date <= EOMONTH(CONVERT(date, @1))
    `, [staffUserId, leaveDate]);
    if (usage.same_day > 0) throw new ApiError(409, 'Đã có đơn nghỉ đang hiệu lực trong ngày', 'DUPLICATE_LEAVE_DATE');
    if (isMonthlyQuotaChargedGroup(normalizedGroup) && usage.total >= window.quota) {
      throw new ApiError(400, 'Đã hết quỹ nghỉ luân phiên trong tháng', 'LEAVE_QUOTA_EXCEEDED');
    }
    if (role !== 'LT') {
      const preferred = await tx.query(`
        SELECT TOP (1) i.appointment_item_id FROM dbo.appointment_items i WITH (UPDLOCK, HOLDLOCK)
        JOIN dbo.appointments a WITH (UPDLOCK, HOLDLOCK) ON a.appointment_id = i.appointment_id
        WHERE i.assigned_staff_user_id = @0 AND a.scheduled_date = @1 AND i.is_preferred_staff = 1
          AND i.item_status <> N'CANCELLED'
          AND a.appointment_status IN (N'HOLDING', N'CONFIRMED', N'CHECKED_IN', N'IN_PROGRESS', N'NEEDS_REASSIGNMENT')
          AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
      `, [staffUserId, leaveDate]);
      if (preferred.length) throw new ApiError(409, 'Đang có lịch hẹn chọn đích danh', 'PREFERRED_APPOINTMENT');
    }
    const leaveLabel =
      normalizedGroup === 'SICK'
        ? 'Nghỉ ốm'
        : normalizedGroup === 'UNPAID' || normalizedGroup === 'SICK_UNPAID'
          ? 'Nghỉ không lương'
          : 'Nghỉ luân phiên';
    const safeReason = String(reason || '').trim() || leaveLabel;
    const [leave] = await tx.query(`
      INSERT dbo.leave_requests (staff_user_id, staff_role, leave_date, leave_category, leave_reason_group,
        reason_detail, blocks_booking_slots, leave_status, created_by_user_id)
      VALUES (@0,@1,@2,N'PLANNED',@3,@4,@5,N'PENDING',@0);
      SELECT CONVERT(bigint, SCOPE_IDENTITY()) AS leave_request_id;
    `, [staffUserId, role, leaveDate, normalizedGroup, safeReason, role !== 'LT']);
    await notificationRepository.createAuditLog({
      actor_user_id: staffUserId, actor_role: role, audit_group: 'HR_ADMIN', action: 'REQUEST_PLANNED_LEAVE',
      entity_name: 'leave_requests', entity_id: leave.leave_request_id, new_values: { leaveDate, leaveReasonGroup: normalizedGroup, status: 'PENDING' }, reason: safeReason,
    }, tx);
    const [ly, lm, ld] = String(leaveDate).slice(0, 10).split('-');
    const leaveDateVn = ld && lm && ly ? `${ld}/${lm}/${ly}` : leaveDate;
    const staffDisplay = formatStaffActorLabel(lockedStaff?.full_name, role);
    if (role === 'LT') {
      await notificationRepository.notifyOperationalRoles(tx, {
        type: 'LT_COUNTER_EMPTY',
        title: `Trống quầy Lễ tân (${leaveLabel})`,
        content: `${staffDisplay} gửi đơn ${leaveLabel.toLowerCase()} ngày ${leaveDateVn}. Vui lòng bố trí người trực thay.`,
        referenceType: 'LEAVE_REQUEST',
        referenceId: leave.leave_request_id,
      });
    } else {
      await notificationRepository.notifyOperationalRoles(tx, {
        type: 'LEAVE_REQUEST_PENDING',
        severity: normalizedGroup === 'SICK' ? 'WARNING' : 'INFO',
        title: `Đơn ${leaveLabel.toLowerCase()} mới (${role === 'BS' ? 'Bác sĩ' : 'NV chăm sóc'})`,
        content: `${staffDisplay} gửi đơn ${leaveLabel.toLowerCase()} ngày ${leaveDateVn}.`,
        referenceType: 'LEAVE_REQUEST',
        referenceId: leave.leave_request_id,
      });
    }
    return Number(leave.leave_request_id);
  };
  return manager ? work(manager) : dataSource.transaction(work);
}

export async function cancelStaffLeave(staffUserId, leaveId, dataSource = AppDataSource) {
  return dataSource.transaction(async (manager) => {
    const [leave] = await manager.query(`
      SELECT staff_role, leave_status, leave_category FROM dbo.leave_requests WITH (UPDLOCK, HOLDLOCK)
      WHERE leave_request_id = @0 AND staff_user_id = @1
    `, [leaveId, staffUserId]);
    if (!leave) throw new ApiError(404, 'Không tìm thấy đơn nghỉ của bạn', 'LEAVE_NOT_FOUND');
    if (leave.leave_status === 'CANCELLED') return { leaveRequestId: Number(leaveId), status: 'CANCELLED' };
    if (leave.leave_status !== 'PENDING' || leave.leave_category !== 'PLANNED') {
      throw new ApiError(409, 'Chỉ có thể hủy đơn nghỉ thường đang chờ duyệt', 'LEAVE_NOT_PENDING');
    }
    await manager.query(`
      UPDATE dbo.leave_requests SET leave_status = N'CANCELLED', updated_at = SYSDATETIME(), row_version = row_version + 1
      WHERE leave_request_id = @0
    `, [leaveId]);
    await notificationRepository.createAuditLog({
      actor_user_id: staffUserId, actor_role: leave.staff_role, audit_group: 'HR_ADMIN', action: 'CANCEL_PLANNED_LEAVE',
      entity_name: 'leave_requests', entity_id: leaveId, old_values: { status: 'PENDING' }, new_values: { status: 'CANCELLED' },
    }, manager);
    return { leaveRequestId: Number(leaveId), status: 'CANCELLED' };
  });
}

export async function readStaffLeaveQuota(userId, month, dataSource = AppDataSource) {
  if (month) parseCalendarDate(`${month}-01`);
  const [result] = await dataSource.query(`
    DECLARE @clinic_today date = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS date);
    DECLARE @month_start date = COALESCE(CONVERT(date, @1), DATEADD(day, 1, EOMONTH(@clinic_today, -1)));
    DECLARE @quota int = COALESCE((SELECT TRY_CONVERT(int, setting_value)
      FROM dbo.system_settings WHERE setting_key=N'leave.monthly_quota_days'), 4);
    SELECT CONVERT(char(7), @month_start, 126) AS month, @quota AS quota,
      COUNT(CASE WHEN leave_reason_group = N'ROTATIONAL' THEN 1 END) AS rotational,
      COUNT(CASE WHEN leave_reason_group = N'SICK' THEN 1 END) AS sick,
      COUNT(CASE WHEN leave_reason_group = N'UNPAID' THEN 1 END) AS unpaid,
      COUNT(CASE WHEN leave_reason_group IN (N'SICK', N'UNPAID', N'SICK_UNPAID') THEN 1 END) AS sickUnpaid,
      COUNT(CASE WHEN leave_reason_group = N'EMERGENCY' THEN 1 END) AS emergency,
      COUNT(CASE WHEN leave_status = N'PENDING' THEN 1 END) AS pending,
      COUNT(CASE WHEN is_over_quota_unpaid = 1 THEN 1 END) AS overQuotaUnpaid,
      CASE
        WHEN COUNT(CASE WHEN leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY') THEN 1 END) < @quota
        THEN @quota - COUNT(CASE WHEN leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY') THEN 1 END)
        ELSE 0
      END AS remaining
    FROM dbo.leave_requests WHERE staff_user_id = @0
      AND leave_date >= @month_start AND leave_date < DATEADD(month, 1, @month_start)
      AND leave_status IN (N'PENDING', N'APPROVED')
  `, [userId, month ? `${month}-01` : null]);
  return result;
}

export async function readStaffWeek(userId, from, dataSource = AppDataSource) {
  const start = parseCalendarDate(from);
  const to = new Date(start.getTime() + 6 * 86_400_000).toISOString().slice(0, 10);
  const rows = await dataSource.query(`
    SELECT CONVERT(char(10), a.scheduled_date, 23) AS date,
      CONVERT(char(8), i.item_start_time, 108) AS start_time,
      CONVERT(char(8), i.item_end_time, 108) AS end_time,
      i.appointment_item_id, a.appointment_code, i.item_status
    FROM dbo.appointment_items i JOIN dbo.appointments a ON a.appointment_id = i.appointment_id
    WHERE i.assigned_staff_user_id = @0 AND a.scheduled_date BETWEEN @1 AND @2 AND i.item_status <> N'CANCELLED'
      AND a.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW', N'HOLD_EXPIRED')
      AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
    ORDER BY a.scheduled_date, i.item_start_time, i.appointment_item_id
  `, [userId, from, to]);
  const shifts = await dataSource.query(`
    SELECT extra_shift_id, CONVERT(char(10), work_date, 23) AS date,
      CONVERT(char(8), start_time, 108) AS start_time, CONVERT(char(8), end_time, 108) AS end_time, reason
    FROM dbo.extra_shifts WHERE staff_user_id = @0 AND work_date BETWEEN @1 AND @2 ORDER BY work_date, start_time
  `, [userId, from, to]);
  const leave = await dataSource.query(`
    SELECT leave_request_id, CONVERT(char(10), leave_date, 23) AS date, leave_status, leave_category, blocks_booking_slots
    FROM dbo.leave_requests WHERE staff_user_id = @0 AND leave_date BETWEEN @1 AND @2
      AND leave_status IN (N'PENDING', N'APPROVED') ORDER BY leave_date
  `, [userId, from, to]);
  const settings = await settingsCacheService.getSystemSettings({ manager: dataSource });
  const lunchStartSql = `${settings.clinicLunchStartTime}:00`;
  const lunchEndSql = `${settings.clinicLunchEndTime}:00`;
  const conflicts = [];
  for (const [index, item] of rows.entries()) {
    if (item.start_time < lunchEndSql && item.end_time > lunchStartSql) {
      conflicts.push({ appointmentItemId: item.appointment_item_id, code: 'LUNCH_BREAK' });
    }
    if (rows.slice(0, index).some((other) => other.date === item.date
      && other.start_time < item.end_time && other.end_time > item.start_time)) {
      conflicts.push({ appointmentItemId: item.appointment_item_id, code: 'OVERLAPPING_APPOINTMENT' });
    }
  }
  return {
    from,
    to,
    workDays: [1, 2, 3, 4, 5, 6],
    workPeriods: [
      [settings.clinicWorkStartTime, settings.clinicLunchStartTime],
      [settings.clinicLunchEndTime, settings.clinicWorkEndTime],
    ],
    appointments: rows,
    shifts,
    leave,
    conflicts,
  };
}

export async function readStaffReviews(staffUserId = null, dataSource = AppDataSource) {
  const targetStaffId =
    staffUserId === null || staffUserId === undefined || staffUserId === ''
      ? null
      : Number(staffUserId);
  const rows = await dataSource.query(
    `SELECT
       sr.review_id,
       sr.appointment_id,
       a.appointment_code,
       sr.customer_id,
       u.full_name AS customer_name,
       u.phone_number AS customer_phone,
       sr.staff_user_id,
       su.full_name AS staff_name,
       sp.staff_role,
       svc.service_id,
       svc.service_name,
       sr.rating,
       sr.comment,
       sr.review_status,
       sr.is_reported,
       sr.reported_by_user_id,
       sr.report_reason,
       sr.moderated_by_user_id,
       sr.moderated_at,
       sr.created_at
     FROM dbo.service_reviews sr
     JOIN dbo.appointments a ON a.appointment_id = sr.appointment_id
     LEFT JOIN dbo.customers c ON c.customer_id = sr.customer_id
     LEFT JOIN dbo.users u ON u.user_id = c.user_id
     LEFT JOIN dbo.users su ON su.user_id = sr.staff_user_id
     LEFT JOIN dbo.staff_profiles sp ON sp.user_id = sr.staff_user_id
     OUTER APPLY (
       SELECT TOP (1) ai.service_id, s.service_name
       FROM dbo.appointment_items ai
       JOIN dbo.services s ON s.service_id = ai.service_id
       WHERE ai.appointment_id = a.appointment_id
         AND (ai.assigned_staff_user_id = sr.staff_user_id OR sr.staff_user_id IS NULL)
       ORDER BY ai.sequence_order ASC
     ) svc
     WHERE (@0 IS NULL OR sr.staff_user_id = @0)
     ORDER BY sr.is_reported DESC, sr.created_at DESC, sr.review_id DESC`,
    [targetStaffId]
  );
  return rows || [];
}

export async function reportStaffReview(staffUserId, reviewId, reason, actorRole = 'BS', dataSource = AppDataSource) {
  return dataSource.transaction(async (manager) => {
    const [existing] = await manager.query(
      `SELECT review_id, staff_user_id, is_reported, report_reason, review_status
       FROM dbo.service_reviews WITH (UPDLOCK, HOLDLOCK)
       WHERE review_id = @0`,
      [Number(reviewId)]
    );
    if (!existing) {
      throw new ApiError(404, 'Không tìm thấy đánh giá dịch vụ cần báo cáo', 'REVIEW_NOT_FOUND');
    }
    if (Number(existing.staff_user_id) !== Number(staffUserId)) {
      throw new ApiError(403, 'Bạn chỉ có thể báo cáo đánh giá gắn với ca làm việc của chính mình', 'FORBIDDEN');
    }
    const cleanReason = String(reason || '').trim();
    await manager.query(
      `UPDATE dbo.service_reviews
       SET is_reported = 1,
           reported_by_user_id = @0,
           report_reason = @1
       WHERE review_id = @2`,
      [Number(staffUserId), cleanReason, Number(reviewId)]
    );
    await notificationRepository.createAuditLog(
      {
        actor_user_id: staffUserId,
        actor_role: actorRole,
        audit_group: 'CLINICAL_CARE',
        action: 'REPORT_SERVICE_REVIEW',
        entity_name: 'service_reviews',
        entity_id: Number(reviewId),
        old_values: { is_reported: Boolean(existing.is_reported) },
        new_values: { is_reported: true, report_reason: cleanReason },
        reason: cleanReason,
      },
      manager
    );
    return {
      review_id: Number(reviewId),
      is_reported: true,
      report_reason: cleanReason,
    };
  });
}
