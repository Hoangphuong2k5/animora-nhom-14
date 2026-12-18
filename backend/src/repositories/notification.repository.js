import { AppDataSource } from '../config/data-source.js';
import logger from '../utils/logger.js';
import { getClientIp } from '../utils/traceContext.js';

const ALLOWED_AUDIT_GROUPS = new Set([
  'PROFILE',
  'BOOKING_POS',
  'CLINICAL_CARE',
  'WAREHOUSE_SHOP_PO',
  'HR_ADMIN',
]);

function inferAuditGroup(entityName = '', action = '') {
  const key = `${entityName} ${action}`.toUpperCase();
  if (key.includes('VOUCHER') || key.includes('ORDER') || key.includes('PRODUCT') || key.includes('STOCK') || key.includes('RETURN') || key.includes('PO')) {
    return 'WAREHOUSE_SHOP_PO';
  }
  if (key.includes('BOOKING') || key.includes('APPOINTMENT') || key.includes('PAYMENT') || key.includes('INVOICE')) {
    return 'BOOKING_POS';
  }
  if (key.includes('MEDICAL') || key.includes('PRESCRIPTION') || key.includes('CARE')) {
    return 'CLINICAL_CARE';
  }
  if (key.includes('PET') || key.includes('USER') || key.includes('PROFILE') || key.includes('ADDRESS')) {
    return 'PROFILE';
  }
  return 'HR_ADMIN';
}

function hydrateNotificationRow(row) {
  if (!row) return null;
  return {
    notification_id: Number(row.notification_id),
    NotificationID: Number(row.notification_id),
    id: Number(row.notification_id),
    recipient_user_id: Number(row.recipient_user_id),
    UserID: Number(row.recipient_user_id),
    severity: row.severity || 'INFO',
    notification_type: row.notification_type,
    NotificationType: row.notification_type,
    title: row.title,
    Title: row.title,
    content: row.content,
    MessageContent: row.content,
    reference_type: row.reference_type || null,
    RelatedEntityType: row.reference_type || null,
    reference_id: row.reference_id || null,
    RelatedEntityID: row.reference_id || null,
    is_read: Boolean(row.is_read),
    IsRead: Boolean(row.is_read),
    read_at: row.read_at || null,
    ReadAt: row.read_at || null,
    created_at: row.created_at,
    SentAt: row.created_at,
  };
}

/**
 * NotificationRepository — 100% SQL Server `dbo.system_notifications`, `dbo.system_audit_logs`,
 * `dbo.pet_health_schedules`, `dbo.appointments`.
 */
class NotificationRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async createNotification(data, manager = null) {
    const runner = manager || this.dataSource;
    const recipientId = Number(data.recipient_user_id ?? data.UserID ?? data.user_id);
    const severityRaw = String(data.severity || 'INFO').toUpperCase();
    const severity = ['INFO', 'WARNING', 'URGENT'].includes(severityRaw) ? severityRaw : 'INFO';
    const notifType = String(data.notification_type ?? data.NotificationType ?? data.type ?? 'SYSTEM').slice(0, 60);
    const title = String(data.title ?? data.Title ?? 'Thông báo Animora').slice(0, 250);
    const content = String(data.content ?? data.MessageContent ?? '').slice(0, 1500);
    const refType = data.reference_type ?? data.RelatedEntityType ?? data.ref_type ?? null;
    const refIdRaw = data.reference_id ?? data.RelatedEntityID ?? data.ref_id ?? null;
    const refId = refIdRaw !== null && refIdRaw !== undefined ? String(refIdRaw).slice(0, 50) : null;

    try {
      const rows = await runner.query(
        `INSERT INTO dbo.system_notifications
           (recipient_user_id, severity, notification_type, title, content, reference_type, reference_id, is_read)
         OUTPUT INSERTED.*
         VALUES (@0, @1, @2, @3, @4, @5, @6, 0)`,
        [recipientId, severity, notifType, title, content, refType, refId]
      );
      return hydrateNotificationRow(rows?.[0]);
    } catch (error) {
      logger.error('createNotification failed', { errorName: error.name, message: error.message });
      throw error;
    }
  }

  async bulkCreateNotifications(list, manager = null) {
    if (!list || list.length === 0) return [];
    const results = [];
    for (const item of list) {
      results.push(await this.createNotification(item, manager));
    }
    return results;
  }

  /**
   * Non-blocking helper to notify a customer (by userId, customerId, or appointmentId).
   * Silently skips walk-in customers without an ACTIVE user account and never throws into parent transactions.
   */
  async notifyCustomerSafe(data, manager = null) {
    const runner = manager || this.dataSource;
    if (!runner || (!manager && runner.isInitialized === false)) return null;
    try {
      let resolvedUserId = Number(data.userId ?? data.recipient_user_id ?? data.user_id ?? 0);
      if ((!Number.isInteger(resolvedUserId) || resolvedUserId <= 0) && data.customerId) {
        const custRows = await runner.query(
          `SELECT TOP (1) u.user_id
           FROM dbo.customers c
           INNER JOIN dbo.users u ON u.user_id = c.user_id
           WHERE c.customer_id = @0 AND u.account_status = N'ACTIVE'`,
          [Number(data.customerId)]
        );
        resolvedUserId = Number(custRows?.[0]?.user_id || 0);
      } else if ((!Number.isInteger(resolvedUserId) || resolvedUserId <= 0) && data.appointmentId) {
        const aptRows = await runner.query(
          `SELECT TOP (1) u.user_id
           FROM dbo.appointments a
           INNER JOIN dbo.customers c ON c.customer_id = a.customer_id
           INNER JOIN dbo.users u ON u.user_id = c.user_id
           WHERE a.appointment_id = @0 AND u.account_status = N'ACTIVE'`,
          [Number(data.appointmentId)]
        );
        resolvedUserId = Number(aptRows?.[0]?.user_id || 0);
      }
      if (!Number.isInteger(resolvedUserId) || resolvedUserId <= 0) return null;

      const notifType = String(data.type ?? data.notification_type ?? 'SYSTEM').slice(0, 60);
      const refIdRaw = data.refId ?? data.reference_id ?? null;
      const refId = refIdRaw !== null && refIdRaw !== undefined ? String(refIdRaw).slice(0, 50) : null;

      if (data.dedupeByTypeAndRef && refId !== null) {
        const existing = await runner.query(
          `SELECT TOP (1) notification_id
           FROM dbo.system_notifications WITH (UPDLOCK, HOLDLOCK)
           WHERE recipient_user_id = @0 AND notification_type = @1 AND reference_id = @2`,
          [resolvedUserId, notifType, refId]
        );
        if (existing?.length) return null;
      }

      return await this.createNotification(
        {
          recipient_user_id: resolvedUserId,
          severity: data.severity || 'INFO',
          notification_type: notifType,
          title: data.title,
          content: data.content,
          reference_type: data.refType ?? data.reference_type ?? null,
          reference_id: refId,
        },
        manager
      );
    } catch (error) {
      logger.warn('notifyCustomerSafe skipped', {
        message: error?.message,
        type: data?.type ?? data?.notification_type,
      });
      return null;
    }
  }

  async createAuditLog(data, manager = null) {
    const runner = manager || this.dataSource;
    const entityName = String(data.entity_name ?? data.EntityName ?? data.entity_type ?? 'SYSTEM').slice(0, 100);
    const actionCode = String(data.action_code ?? data.Action ?? data.action ?? 'UPDATE').slice(0, 100);
    const rawGroup = String(data.audit_group || '').toUpperCase();
    const auditGroup = ALLOWED_AUDIT_GROUPS.has(rawGroup) ? rawGroup : inferAuditGroup(entityName, actionCode);
    const actorId = (data.actor_user_id ?? data.ActorUserID ?? data.actor_id)
      ? Number(data.actor_user_id ?? data.ActorUserID ?? data.actor_id)
      : null;
    const actorRole = String(
      data.actor_role ?? data.actor_role_code ?? data.actorRole ?? (actorId ? 'QL' : 'SYSTEM')
    ).slice(0, 20);
    const rawEntityId = data.entity_id ?? data.EntityID ?? '0';
    const entityId = String(rawEntityId).slice(0, 100);
    const oldRaw = data.old_values_json ?? data.OldValues ?? data.old_values ?? null;
    const newRaw = data.new_values_json ?? data.NewValues ?? data.new_values ?? null;
    const oldJson = oldRaw !== null && typeof oldRaw === 'object' ? JSON.stringify(oldRaw) : oldRaw;
    const newJson = newRaw !== null && typeof newRaw === 'object' ? JSON.stringify(newRaw) : newRaw;
    const reason = (data.reason ?? data.Reason) ? String(data.reason ?? data.Reason).slice(0, 1000) : null;
    const rawIp = data.ip_address ?? data.IPAddress ?? getClientIp();
    const ip = rawIp ? String(rawIp).trim().replace(/^::ffff:/i, '').slice(0, 45) : null;

    try {
      const inserted = await runner.query(
        `INSERT INTO dbo.system_audit_logs
           (actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
            old_values, new_values, reason, ip_address)
         VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9);
         SELECT SCOPE_IDENTITY() AS audit_log_id;`,
        [actorId, actorRole, auditGroup, actionCode.slice(0, 80), entityName, entityId, oldJson, newJson, reason, ip]
      );
      return { audit_log_id: Number(inserted?.[0]?.audit_log_id || 0) };
    } catch (error) {
      logger.error('createAuditLog failed', { errorName: error.name, message: error.message });
      throw error;
    }
  }

  async findByUser(userId, { is_read, after_id, page = 1, limit = 20 } = {}) {
    const uid = Number(userId);
    const lim = Math.max(1, Math.min(Math.trunc(Number(limit)) || 20, 100));
    const pg = Math.max(1, Math.trunc(Number(page)) || 1);
    const isReadFilter = is_read === undefined ? null : (is_read ? 1 : 0);

    const countRows = await this.dataSource.query(
      `SELECT COUNT(*) AS total
       FROM dbo.system_notifications
       WHERE recipient_user_id = @0
         AND (@1 IS NULL OR is_read = @1)`,
      [uid, isReadFilter]
    );
    const total = Number(countRows?.[0]?.total ?? 0);

    let rows = [];
    if (after_id) {
      rows = await this.dataSource.query(
        `SELECT *
         FROM dbo.system_notifications
         WHERE recipient_user_id = @0
           AND (@1 IS NULL OR is_read = @1)
           AND notification_id < @2
         ORDER BY notification_id DESC
         OFFSET 0 ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
        [uid, isReadFilter, Number(after_id), lim]
      );
    } else {
      const offset = (pg - 1) * lim;
      rows = await this.dataSource.query(
        `SELECT *
         FROM dbo.system_notifications
         WHERE recipient_user_id = @0
           AND (@1 IS NULL OR is_read = @1)
         ORDER BY notification_id DESC
         OFFSET CAST(@2 AS INT) ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
        [uid, isReadFilter, offset, lim]
      );
    }

    const items = rows.map(hydrateNotificationRow);
    const nextCursor = items.length > 0 ? items[items.length - 1].notification_id : null;
    return { items, total, page: pg, limit: lim, nextCursor };
  }

  async countUnread(userId) {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*) AS cnt FROM dbo.system_notifications WHERE recipient_user_id = @0 AND is_read = 0`,
      [Number(userId)]
    );
    return Number(rows?.[0]?.cnt ?? 0);
  }

  async markAsRead(id, userId) {
    const rows = await this.dataSource.query(
      `UPDATE dbo.system_notifications
       SET is_read = 1, read_at = COALESCE(read_at, SYSDATETIME())
       OUTPUT INSERTED.notification_id
       WHERE notification_id = @0 AND recipient_user_id = @1`,
      [Number(id), Number(userId)]
    );
    return rows?.length || 0;
  }

  async markAllAsRead(userId) {
    const rows = await this.dataSource.query(
      `UPDATE dbo.system_notifications
       SET is_read = 1, read_at = SYSDATETIME()
       OUTPUT INSERTED.notification_id
       WHERE recipient_user_id = @0 AND is_read = 0`,
      [Number(userId)]
    );
    return rows?.length || 0;
  }

  async existsRecentByTitle(userId, title, sinceDate) {
    const rows = await this.dataSource.query(
      `SELECT TOP 1 notification_id FROM dbo.system_notifications
       WHERE recipient_user_id = @0 AND title = @1 AND created_at >= @2`,
      [Number(userId), title, sinceDate]
    );
    return Boolean(rows?.length);
  }

  async insertDueHealthScheduleReminders(limit = 50, manager = null) {
    const runner = manager || this.dataSource;
    const capped = Math.max(1, Math.min(Math.trunc(Number(limit)) || 50, 200));
    return runner.query(
      `INSERT INTO dbo.system_notifications
        (recipient_user_id, notification_type, title, content, reference_type, reference_id)
       OUTPUT INSERTED.notification_id
       SELECT TOP (@0) c.user_id, N'CARE_REMINDER', LEFT(s.title, 250),
         CONCAT(N'Đến lịch chăm sóc cho ', p.pet_name, N' ngày ', CONVERT(char(10), s.next_due_date, 23), N'.'),
         N'PET_HEALTH_SCHEDULE', event.ref
       FROM dbo.pet_health_schedules s
       INNER JOIN dbo.pets p ON p.pet_id = s.pet_id
       INNER JOIN dbo.customers c ON c.customer_id = p.customer_id
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       CROSS APPLY (SELECT CONCAT(s.health_schedule_id, ':', CONVERT(char(10), s.next_due_date, 23)) AS ref) event
       WHERE s.reminder_status = N'PENDING'
         AND u.account_status = N'ACTIVE' AND p.is_hidden = 0
         AND s.next_due_date <= DATEADD(day, 3, CAST(CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2) AS date))
         AND NOT EXISTS (
           SELECT 1 FROM dbo.system_notifications n WITH (UPDLOCK, HOLDLOCK)
           WHERE n.recipient_user_id = c.user_id AND n.notification_type = N'CARE_REMINDER'
             AND n.reference_id = event.ref
         )
       ORDER BY s.next_due_date, s.health_schedule_id`, [capped]
    );
  }

  async insertUpcomingAppointmentReminders(manager = null) {
    const runner = manager || this.dataSource;
    return runner.query(
      `WITH upcoming AS (
         SELECT a.appointment_id, a.appointment_code, a.scheduled_date, a.start_time, c.user_id
         FROM dbo.appointments a JOIN dbo.customers c ON c.customer_id = a.customer_id
         WHERE a.appointment_status = N'CONFIRMED'
           AND a.scheduled_date BETWEEN CAST(CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2) AS date) AND CAST(DATEADD(hour, 2, CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2)) AS date)
         UNION
         SELECT a.appointment_id, a.appointment_code, a.scheduled_date, a.start_time, i.assigned_staff_user_id
         FROM dbo.appointments a JOIN dbo.appointment_items i ON i.appointment_id = a.appointment_id
         WHERE a.appointment_status = N'CONFIRMED' AND i.item_status = N'WAITING'
           AND a.scheduled_date BETWEEN CAST(CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2) AS date) AND CAST(DATEADD(hour, 2, CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2)) AS date)
       )
       INSERT INTO dbo.system_notifications
         (recipient_user_id, notification_type, title, content, reference_type, reference_id)
       SELECT a.user_id, N'APPOINTMENT_REMINDER',
              CONCAT(N'Nhắc lịch hẹn sắp tới: ', a.appointment_code),
              CONCAT(N'Lịch hẹn lúc ', LEFT(CONVERT(char(8), a.start_time, 108), 5), N'.'),
              N'APPOINTMENT', event.ref
       FROM upcoming a JOIN dbo.users u ON u.user_id = a.user_id
       CROSS APPLY (SELECT DATEADD(second, DATEDIFF(second, CAST('00:00:00' AS time), a.start_time),
         CAST(a.scheduled_date AS datetime2)) AS start_at) slot
       CROSS APPLY (SELECT CONCAT(a.appointment_id, ':', CONVERT(char(19), slot.start_at, 126)) AS ref) event
       WHERE u.account_status = N'ACTIVE'
         AND slot.start_at BETWEEN CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2) AND DATEADD(hour, 2, CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2))
         AND NOT EXISTS (
           SELECT 1 FROM dbo.system_notifications n WITH (UPDLOCK, HOLDLOCK)
           WHERE n.recipient_user_id = a.user_id
             AND n.notification_type = N'APPOINTMENT_REMINDER'
             AND n.reference_id = event.ref
         )`
    );
  }

  async insertPostpaidLockNotifications(manager = null) {
    const runner = manager || this.dataSource;
    return runner.query(`
      INSERT dbo.system_notifications
        (recipient_user_id, severity, notification_type, title, content, reference_type, reference_id)
      SELECT c.user_id, N'WARNING', N'POSTPAID_LOCKED', N'Quyền trả sau đã bị khóa',
        COALESCE(c.postpaid_lock_reason, N'Vui lòng hoàn tất các ca trả trước để mở lại quyền trả sau.'),
        N'CUSTOMER', event.ref
      FROM dbo.customers c JOIN dbo.users u ON u.user_id = c.user_id
      CROSS APPLY (SELECT CONCAT(c.customer_id, ':', CONVERT(char(19), c.postpaid_locked_at, 126)) AS ref) event
      WHERE c.is_postpaid_locked = 1 AND u.account_status = N'ACTIVE'
        AND NOT EXISTS (
          SELECT 1 FROM dbo.system_notifications n WITH (UPDLOCK, HOLDLOCK)
          WHERE n.recipient_user_id = c.user_id AND n.notification_type = N'POSTPAID_LOCKED'
            AND n.reference_id = event.ref
        )
    `);
  }

  async notifyOperationalRoles(
    manager,
    { type, title, content, referenceType, referenceId, includeReceptionist = false, includeAdmin = true, severity = 'WARNING' }
  ) {
    const safeSeverity = ['INFO', 'WARNING', 'URGENT'].includes(String(severity || '').toUpperCase())
      ? String(severity).toUpperCase()
      : 'WARNING';
    await manager.query(`
      INSERT dbo.system_notifications
        (recipient_user_id, severity, notification_type, title, content, reference_type, reference_id)
      SELECT u.user_id,@6,@0,@1,@2,@3,@4 FROM dbo.users u
      JOIN dbo.roles r ON r.role_id = u.role_id
      WHERE u.account_status = N'ACTIVE'
        AND (
          r.role_code = N'QL'
          OR (@7 = 1 AND r.role_code = N'AD')
          OR (@5 = 1 AND r.role_code = N'LT')
        )
        AND NOT EXISTS (
          SELECT 1 FROM dbo.system_notifications n WITH (UPDLOCK, HOLDLOCK)
          WHERE n.recipient_user_id = u.user_id AND n.notification_type = @0 AND n.reference_id = @4
        )
    `, [type, title, content, referenceType, String(referenceId), includeReceptionist, safeSeverity, includeAdmin]);
  }
}

const defaultNotificationRepository = new NotificationRepository();
export { defaultNotificationRepository, NotificationRepository };
export default defaultNotificationRepository;
