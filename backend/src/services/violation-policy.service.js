import { AppDataSource } from '../config/data-source.js';
import settingsCacheService from './settings-cache.service.js';
import { getClientIp } from '../utils/traceContext.js';

const VALID_VIOLATION_TYPES = new Set(['LATE_CANCEL_POSTPAID', 'NO_SHOW']);

class ViolationPolicyService {
  _resolveRunner(manager) {
    if (manager) return manager;
    if (AppDataSource?.isInitialized) return AppDataSource;
    return null;
  }

  async countActiveViolationsInWindow({ customerId, windowDays, manager }) {
    const runner = this._resolveRunner(manager);
    if (!runner || !customerId) return 0;

    const rows = await runner.query(
      `SELECT COUNT(*) AS cnt
       FROM dbo.customer_violations cv
       INNER JOIN dbo.customers c ON c.customer_id = cv.customer_id
       WHERE cv.customer_id = @0
         AND cv.is_reverted = 0
         AND cv.occurred_at >= CASE
           WHEN c.violation_reset_at IS NOT NULL
                AND c.violation_reset_at > DATEADD(day, -@1, SYSDATETIME())
             THEN c.violation_reset_at
           ELSE DATEADD(day, -@1, SYSDATETIME())
         END`,
      [Number(customerId), Number(windowDays)]
    );
    return Number(rows?.[0]?.cnt || 0);
  }

  async recordViolationAndSyncLock({
    customerId,
    appointmentId,
    violationType = 'LATE_CANCEL_POSTPAID',
    reason = null,
    actorUserId = null,
    actorRole = 'SYSTEM',
    manager = null,
  }) {
    const runner = this._resolveRunner(manager);
    if (!runner || !customerId || !appointmentId) {
      return {
        violationRecorded: false,
        activeViolationCount: 0,
        lockThreshold: 2,
        lockedNow: false,
        isPostpaidLocked: false,
      };
    }

    const normalizedType = VALID_VIOLATION_TYPES.has(String(violationType).toUpperCase())
      ? String(violationType).toUpperCase()
      : 'LATE_CANCEL_POSTPAID';

    const settings = await settingsCacheService.getSystemSettings({ manager: runner });
    const windowDays = settings.violationWindowDays;
    const lockThreshold = settings.violationLockThresholdCount;

    const existing = await runner.query(
      `SELECT TOP (1) violation_id
       FROM dbo.customer_violations
       WHERE appointment_id = @0 AND is_reverted = 0`,
      [Number(appointmentId)]
    );

    let violationRecorded = false;
    if (!existing?.length) {
      await runner.query(
        `INSERT INTO dbo.customer_violations (customer_id, appointment_id, violation_type, occurred_at, is_reverted)
         VALUES (@0, @1, @2, SYSDATETIME(), 0)`,
        [Number(customerId), Number(appointmentId), normalizedType]
      );
      violationRecorded = true;
    }

    const custRows = await runner.query(
      `SELECT customer_id, user_id, is_postpaid_locked, postpaid_locked_at, violation_reset_at
       FROM dbo.customers
       WHERE customer_id = @0`,
      [Number(customerId)]
    );
    const customer = custRows?.[0];
    if (!customer) {
      return {
        violationRecorded,
        activeViolationCount: 0,
        lockThreshold,
        lockedNow: false,
        isPostpaidLocked: false,
      };
    }

    const activeViolationCount = await this.countActiveViolationsInWindow({
      customerId,
      windowDays,
      manager: runner,
    });

    const alreadyLocked = Boolean(customer.is_postpaid_locked);
    let lockedNow = false;

    if (activeViolationCount >= lockThreshold && !alreadyLocked) {
      const lockReason =
        reason ||
        `Đạt ${activeViolationCount}/${lockThreshold} vi phạm (hủy sát giờ trả sau / không đến) trong ${windowDays} ngày`;

      await runner.query(
        `UPDATE dbo.customers
         SET is_postpaid_locked = 1,
             postpaid_locked_at = SYSDATETIME(),
             postpaid_lock_reason = @1,
             updated_at = SYSDATETIME()
         WHERE customer_id = @0`,
        [Number(customerId), lockReason]
      );

      await runner.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type,
           entity_name, entity_id, old_values, new_values, reason, ip_address, created_at
         )
         VALUES (
           @0, @1, N'BOOKING_POS', N'POSTPAID_AUTO_LOCKED',
           N'dbo.customers', @2, @3, @4, @5, @6, SYSDATETIME()
         )`,
        [
          actorUserId ? Number(actorUserId) : null,
          String(actorRole || 'SYSTEM').toUpperCase(),
          String(customerId),
          JSON.stringify({ is_postpaid_locked: false }),
          JSON.stringify({
            is_postpaid_locked: true,
            active_violations: activeViolationCount,
            threshold: lockThreshold,
            window_days: windowDays,
            trigger_appointment_id: Number(appointmentId),
          }),
          lockReason,
          getClientIp(),
        ]
      );

      if (customer.user_id) {
        await runner.query(
          `INSERT INTO dbo.system_notifications (
             recipient_user_id, severity, notification_type, title, content, reference_type, reference_id, created_at
           )
           VALUES (
             @0, N'WARNING', N'POSTPAID_LOCKED',
             N'Tạm khóa hình thức thanh toán Trả sau',
             @1, N'CUSTOMER', @2, SYSDATETIME()
           )`,
          [
            Number(customer.user_id),
            `Tài khoản của bạn đã tạm khóa quyền đặt lịch Trả sau do đạt ${activeViolationCount} vi phạm trong ${windowDays} ngày gần nhất. Hoàn thành ${settings.violationUnlockPrepaidCompletedCount} ca Trả trước (đã thanh toán) để hệ thống tự động mở khóa lại.`,
            String(customerId),
          ]
        );
      }

      lockedNow = true;
    }

    return {
      violationRecorded,
      activeViolationCount,
      lockThreshold,
      lockedNow,
      isPostpaidLocked: alreadyLocked || lockedNow,
    };
  }

  async recheckLockAfterRevert({
    customerId,
    reason = null,
    actorUserId = null,
    actorRole = 'LT',
    manager = null,
  }) {
    const runner = this._resolveRunner(manager);
    if (!runner || !customerId) {
      return {
        activeViolationCount: 0,
        lockThreshold: 2,
        unlockedNow: false,
        isPostpaidLocked: false,
      };
    }

    const settings = await settingsCacheService.getSystemSettings({ manager: runner });
    const windowDays = settings.violationWindowDays;
    const lockThreshold = settings.violationLockThresholdCount;

    const custRows = await runner.query(
      `SELECT customer_id, user_id, is_postpaid_locked
       FROM dbo.customers
       WHERE customer_id = @0`,
      [Number(customerId)]
    );
    const customer = custRows?.[0];
    if (!customer) {
      return {
        activeViolationCount: 0,
        lockThreshold,
        unlockedNow: false,
        isPostpaidLocked: false,
      };
    }

    const activeViolationCount = await this.countActiveViolationsInWindow({
      customerId,
      windowDays,
      manager: runner,
    });

    const isLocked = Boolean(customer.is_postpaid_locked);
    let unlockedNow = false;

    if (isLocked && activeViolationCount < lockThreshold) {
      const unlockReason =
        reason ||
        `Tự động mở khóa Trả sau do hoàn tác vi phạm (còn ${activeViolationCount}/${lockThreshold} vi phạm hiệu lực)`;

      await runner.query(
        `UPDATE dbo.customers
         SET is_postpaid_locked = 0,
             postpaid_locked_at = NULL,
             postpaid_lock_reason = NULL,
             updated_at = SYSDATETIME()
         WHERE customer_id = @0`,
        [Number(customerId)]
      );

      await runner.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type,
           entity_name, entity_id, old_values, new_values, reason, ip_address, created_at
         )
         VALUES (
           @0, @1, N'BOOKING_POS', N'POSTPAID_UNLOCKED_BY_REVERT',
           N'dbo.customers', @2, @3, @4, @5, @6, SYSDATETIME()
         )`,
        [
          actorUserId ? Number(actorUserId) : null,
          String(actorRole || 'LT').toUpperCase(),
          String(customerId),
          JSON.stringify({ is_postpaid_locked: true }),
          JSON.stringify({
            is_postpaid_locked: false,
            active_violations: activeViolationCount,
            threshold: lockThreshold,
          }),
          unlockReason,
          getClientIp(),
        ]
      );

      if (customer.user_id) {
        await runner.query(
          `INSERT INTO dbo.system_notifications (
             recipient_user_id, severity, notification_type, title, content, reference_type, reference_id, created_at
           )
           VALUES (
             @0, N'INFO', N'POSTPAID_UNLOCKED',
             N'Đã khôi phục quyền thanh toán Trả sau',
             N'Vi phạm trước đó đã được hoàn tác. Bạn có thể sử dụng lại hình thức thanh toán Trả sau khi đặt lịch.',
             N'CUSTOMER', @1, SYSDATETIME()
           )`,
          [Number(customer.user_id), String(customerId)]
        );
      }

      unlockedNow = true;
    }

    return {
      activeViolationCount,
      lockThreshold,
      unlockedNow,
      isPostpaidLocked: isLocked && !unlockedNow,
    };
  }

  async checkAndUnlockPostpaidAfterCompletion({
    appointmentId = null,
    customerId = null,
    manager = null,
  }) {
    const runner = this._resolveRunner(manager);
    if (!runner) return { unlocked: false };

    let resolvedCustomerId = customerId ? Number(customerId) : null;
    if (!resolvedCustomerId && appointmentId) {
      const aptRows = await runner.query(
        `SELECT customer_id, appointment_status, payment_timing, payment_status
         FROM dbo.appointments
         WHERE appointment_id = @0`,
        [Number(appointmentId)]
      );
      const apt = aptRows?.[0];
      if (!apt) return { unlocked: false };
      if (
        String(apt.appointment_status || '').toUpperCase() !== 'COMPLETED' ||
        String(apt.payment_timing || '').toUpperCase() !== 'PREPAID' ||
        String(apt.payment_status || '').toUpperCase() !== 'PAID'
      ) {
        return { unlocked: false };
      }
      resolvedCustomerId = Number(apt.customer_id);
    }

    if (!resolvedCustomerId) return { unlocked: false };

    const custRows = await runner.query(
      `SELECT customer_id, user_id, is_postpaid_locked, postpaid_locked_at
       FROM dbo.customers
       WHERE customer_id = @0`,
      [resolvedCustomerId]
    );
    const customer = custRows?.[0];
    if (!customer || !customer.is_postpaid_locked) {
      return { unlocked: false };
    }

    const settings = await settingsCacheService.getSystemSettings({ manager: runner });
    const unlockThreshold = settings.violationUnlockPrepaidCompletedCount;

    const cntRows = await runner.query(
      `SELECT COUNT(*) AS cnt
       FROM dbo.appointments
       WHERE customer_id = @0
         AND appointment_status = N'COMPLETED'
         AND payment_timing = N'PREPAID'
         AND payment_status = N'PAID'
         AND updated_at >= ISNULL(@1, '1900-01-01')`,
      [resolvedCustomerId, customer.postpaid_locked_at || null]
    );
    const completedPrepaidCount = Number(cntRows?.[0]?.cnt || 0);

    if (completedPrepaidCount < unlockThreshold) {
      return { unlocked: false, completedPrepaidCount, unlockThreshold };
    }

    const unlockReason = `Tự động mở khóa Trả sau & reset mốc vi phạm sau khi hoàn tất ${completedPrepaidCount}/${unlockThreshold} ca Trả trước đã thanh toán`;

    await runner.query(
      `UPDATE dbo.customers
       SET is_postpaid_locked = 0,
           postpaid_locked_at = NULL,
           postpaid_lock_reason = NULL,
           violation_reset_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE customer_id = @0`,
      [resolvedCustomerId]
    );

    await runner.query(
      `INSERT INTO dbo.system_audit_logs (
         actor_user_id, actor_role, audit_group, action_type,
         entity_name, entity_id, old_values, new_values, reason, ip_address, created_at
       )
       VALUES (
         NULL, N'SYSTEM', N'BOOKING_POS', N'POSTPAID_AUTO_UNLOCK',
         N'dbo.customers', @0, @1, @2, @3, @4, SYSDATETIME()
       )`,
      [
        String(resolvedCustomerId),
        JSON.stringify({ is_postpaid_locked: true }),
        JSON.stringify({
          is_postpaid_locked: false,
          completed_prepaid_count: completedPrepaidCount,
          unlock_threshold: unlockThreshold,
          violation_reset_at: 'SYSDATETIME()',
          trigger_appointment_id: appointmentId ? Number(appointmentId) : null,
        }),
        unlockReason,
        getClientIp(),
      ]
    );

    if (customer.user_id) {
      await runner.query(
        `INSERT INTO dbo.system_notifications (
           recipient_user_id, severity, notification_type, title, content, reference_type, reference_id, created_at
         )
         VALUES (
           @0, N'INFO', N'POSTPAID_UNLOCKED',
           N'Đã mở khóa quyền thanh toán Trả sau',
           @1, N'CUSTOMER', @2, SYSDATETIME()
         )`,
        [
          Number(customer.user_id),
          `Chúc mừng! Bạn đã hoàn tất ${completedPrepaidCount} lịch hẹn Trả trước hợp lệ. Quyền thanh toán Trả sau đã được mở lại và mốc đếm vi phạm đã được đặt lại.`,
          String(resolvedCustomerId),
        ]
      );
    }

    return { unlocked: true, completedPrepaidCount, unlockThreshold };
  }
}

export default new ViolationPolicyService();

