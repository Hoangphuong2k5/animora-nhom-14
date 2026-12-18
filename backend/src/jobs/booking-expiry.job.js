import cron from 'node-cron';
import { AppDataSource } from '../config/data-source.js';
import logger from '../utils/logger.js';
import notificationRepository from '../repositories/notification.repository.js';
import { runWithTrace } from '../utils/traceContext.js';

const toPositiveInt = (raw, fallback) => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : fallback;
};

/**
 * 1) Tự động hết hạn giữ chỗ thanh toán Online (HOLDING -> HOLD_EXPIRED) khi hold_expires_at < SYSDATETIME():
 *    - Nhả slot (chuyển appointment_status = HOLD_EXPIRED, hủy appointment_items & payment PENDING).
 *    - Hoàn lại lượt sử dụng Voucher (dbo.vouchers.used_count & dbo.user_vouchers = UNUSED).
 *    - Không tính violation (0 violation) và ghi dbo.system_audit_logs.
 *    - Dùng sp_getapplock + UPDLOCK, READPAST chống chạy trùng trên nhiều instance.
 */
async function processExpiredPrepaidBookings(dataSource = AppDataSource) {
  return runWithTrace(async () => {
    if (!dataSource?.isInitialized) return { expiredCount: 0, cancelledCount: 0, revertedVouchers: 0 };

    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const lockRes = await queryRunner.query(`
        DECLARE @res INT;
        EXEC @res = sp_getapplock
          @Resource = 'animora_cron_booking_expiry_lock',
          @LockMode = 'Exclusive',
          @LockOwner = 'Transaction',
          @LockTimeout = 0;
        SELECT @res AS lock_status;
      `);

      if (!lockRes?.[0] || Number(lockRes[0].lock_status) < 0) {
        await queryRunner.rollbackTransaction();
        return { expiredCount: 0, cancelledCount: 0, revertedVouchers: 0, skipped: true };
      }

      const expiredRows = await queryRunner.query(`
        SELECT TOP (100)
          appointment_id,
          appointment_code,
          customer_id,
          voucher_id,
          user_voucher_id
        FROM dbo.appointments WITH (UPDLOCK, READPAST)
        WHERE appointment_status = N'HOLDING'
          AND hold_expires_at IS NOT NULL
          AND hold_expires_at < SYSDATETIME()
        ORDER BY hold_expires_at ASC;
      `);

      if (!expiredRows || expiredRows.length === 0) {
        await queryRunner.commitTransaction();
        return { expiredCount: 0, cancelledCount: 0, revertedVouchers: 0 };
      }

      const expiredIds = [...new Set(expiredRows.map((r) => Number(r.appointment_id)).filter((n) => Number.isInteger(n) && n > 0))];
      const expiredIdsJson = JSON.stringify(expiredIds);

      await queryRunner.query(
        `UPDATE dbo.appointments
         SET appointment_status = N'HOLD_EXPIRED',
             cancel_source = N'SYSTEM_EXPIRED',
             cancel_reason = N'Hết hạn giữ chỗ thanh toán Online (tự động nhả slot, 0 violation)',
             cancelled_at = SYSDATETIME(),
             updated_at = SYSDATETIME()
         WHERE appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
           AND appointment_status = N'HOLDING';`,
        [expiredIdsJson]
      );

      await queryRunner.query(
        `UPDATE dbo.appointment_items
         SET item_status = N'CANCELLED',
             cancelled_reason = N'Hết hạn giữ chỗ thanh toán Online'
         WHERE appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
           AND item_status <> N'CANCELLED';`,
        [expiredIdsJson]
      );

      await queryRunner.query(
        `UPDATE dbo.appointment_payments
         SET payment_tx_status = N'CANCELLED'
         WHERE appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
           AND payment_tx_status = N'PENDING';`,
        [expiredIdsJson]
      );

      let revertedVouchers = 0;
      for (const row of expiredRows) {
        const voucherId = row.voucher_id ? Number(row.voucher_id) : null;
        const userVoucherId = row.user_voucher_id ? Number(row.user_voucher_id) : null;

        if (voucherId) {
          await queryRunner.query(
            `UPDATE dbo.vouchers
             SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END,
                 row_version = row_version + 1
             WHERE voucher_id = @0;`,
            [voucherId]
          );
          revertedVouchers += 1;
        }
        if (userVoucherId) {
          await queryRunner.query(
            `UPDATE dbo.user_vouchers
             SET voucher_status = N'UNUSED', used_at = NULL
             WHERE user_voucher_id = @0;`,
            [userVoucherId]
          );
        }

        await queryRunner.query(
          `INSERT INTO dbo.system_audit_logs (
             actor_user_id, actor_role, audit_group, action_type,
             entity_name, entity_id, old_values, new_values, reason, created_at
           )
           VALUES (
             NULL, N'SYSTEM', N'BOOKING_POS', N'AUTO_HOLD_EXPIRED',
             N'dbo.appointments', @0, @1, @2,
             N'Tự động hết hạn giữ chỗ thanh toán Online — nhả slot (0 violation)',
             SYSDATETIME()
           );`,
          [
            String(row.appointment_id),
            JSON.stringify({ appointment_status: 'HOLDING', appointment_code: row.appointment_code }),
            JSON.stringify({
              appointment_status: 'HOLD_EXPIRED',
              voucher_reverted: Boolean(voucherId),
            }),
          ]
        );

        await notificationRepository.notifyCustomerSafe(
          {
            customerId: Number(row.customer_id),
            severity: 'WARNING',
            type: 'BOOKING_HOLD_EXPIRED',
            title: `Lịch hẹn ${row.appointment_code || row.appointment_id} hết hạn giữ chỗ`,
            content: 'Quá thời gian thanh toán PayOS nên lịch hẹn đã được nhả slot tự động (không tính vi phạm).',
            refType: 'APPOINTMENT',
            refId: row.appointment_code || String(row.appointment_id),
            dedupeByTypeAndRef: true,
          },
          queryRunner.manager
        );
      }

      await queryRunner.commitTransaction();
      logger.info('BookingExpiryJob completed', {
        expiredCount: expiredIds.length,
        revertedVouchers,
      });
      return {
        expiredCount: expiredIds.length,
        cancelledCount: expiredIds.length,
        revertedVouchers,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      logger.error('BookingExpiryJob failed', {
        errorName: error.name,
        message: error.message,
      });
      return { expiredCount: 0, cancelledCount: 0, revertedVouchers: 0, error: error.message };
    } finally {
      await queryRunner.release();
    }
  });
}

/**
 * 2) Tự động chuyển Không đến (CONFIRMED -> NO_SHOW) sau mốc ân hạn check-in (mặc định 15 phút):
 *    - Loại trừ đơn "Làm ngay tại quầy" (counter_mode = WALK_IN_NOW).
 *    - Đơn Trả trước đã PAID: giữ 100% (payment_status = PARTIAL_FEE, cancellation_fee = final_total_amount), 0 violation.
 *    - Đơn Trả sau: 0đ phạt, ghi +1 violation (dbo.customer_violations) & tự động khóa quyền Trả sau nếu >= ngưỡng trong 90 ngày.
 *    - Không hoàn lượt voucher (đúng chính sách Module 3 & 4.2.2).
 */
async function processAutoNoShowBookings(dataSource = AppDataSource) {
  return runWithTrace(async () => {
    if (!dataSource?.isInitialized) return { noShowCount: 0, lockedCustomers: 0 };

    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const lockRes = await queryRunner.query(`
        DECLARE @res INT;
        EXEC @res = sp_getapplock
          @Resource = 'animora_cron_auto_noshow_lock',
          @LockMode = 'Exclusive',
          @LockOwner = 'Transaction',
          @LockTimeout = 0;
        SELECT @res AS lock_status;
      `);

      if (!lockRes?.[0] || Number(lockRes[0].lock_status) < 0) {
        await queryRunner.rollbackTransaction();
        return { noShowCount: 0, lockedCustomers: 0, skipped: true };
      }

      const settingRows = await queryRunner.query(`
        SELECT setting_key, setting_value
        FROM dbo.system_settings
        WHERE setting_key IN (
          N'booking.checkin_grace_minutes',
          N'violation.window_days',
          N'violation.lock_threshold_count'
        );
      `);
      const sMap = new Map((settingRows || []).map((r) => [r.setting_key, r.setting_value]));
      const graceMinutes = toPositiveInt(sMap.get('booking.checkin_grace_minutes'), 15);
      const windowDays = toPositiveInt(sMap.get('violation.window_days'), 90);
      const lockThreshold = toPositiveInt(sMap.get('violation.lock_threshold_count'), 2);

      const overdueRows = await queryRunner.query(
        `SELECT TOP (100)
           appointment_id,
           appointment_code,
           customer_id,
           payment_timing,
           payment_status,
           final_total_amount
         FROM dbo.appointments WITH (UPDLOCK, READPAST)
         WHERE appointment_status = N'CONFIRMED'
           AND ISNULL(counter_mode, N'NONE') <> N'WALK_IN_NOW'
           AND DATEADD(minute, @0, scheduled_at) < SYSDATETIME()
         ORDER BY scheduled_at ASC;`,
        [graceMinutes]
      );

      if (!overdueRows || overdueRows.length === 0) {
        await queryRunner.commitTransaction();
        return { noShowCount: 0, lockedCustomers: 0 };
      }

      let lockedCustomers = 0;
      const checkedCustomers = new Set();

      for (const row of overdueRows) {
        const appointmentId = Number(row.appointment_id);
        const customerId = Number(row.customer_id);
        const timing = String(row.payment_timing || '').toUpperCase();
        const payStatus = String(row.payment_status || '').toUpperCase();
        const finalTotal = Number(row.final_total_amount || 0);
        const isPrepaidPaid = timing === 'PREPAID' && payStatus === 'PAID';

        await queryRunner.query(
          `UPDATE dbo.appointments
           SET appointment_status = N'NO_SHOW',
               no_show_marked_at = SYSDATETIME(),
               cancel_reason = N'Tự động chuyển Không đến sau khi quá thời gian ân hạn check-in',
               payment_status = CASE WHEN @1 = 1 THEN N'PARTIAL_FEE' ELSE payment_status END,
               cancellation_fee = CASE WHEN @1 = 1 THEN @2 ELSE cancellation_fee END,
               updated_at = SYSDATETIME()
           WHERE appointment_id = @0
             AND appointment_status = N'CONFIRMED';`,
          [appointmentId, isPrepaidPaid ? 1 : 0, finalTotal]
        );

        await queryRunner.query(
          `UPDATE dbo.appointment_items
           SET item_status = N'CANCELLED',
               cancelled_reason = N'Khách không đến (tự động NO_SHOW quá ân hạn)'
           WHERE appointment_id = @0
             AND item_status <> N'CANCELLED';`,
          [appointmentId]
        );

        if (timing === 'POSTPAID') {
          await queryRunner.query(
            `IF NOT EXISTS (
               SELECT 1 FROM dbo.customer_violations
               WHERE appointment_id = @1 AND is_reverted = 0
             )
             BEGIN
               INSERT INTO dbo.customer_violations (
                 customer_id, appointment_id, violation_type, occurred_at, is_reverted
               )
               VALUES (@0, @1, N'NO_SHOW', SYSDATETIME(), 0);
             END`,
            [customerId, appointmentId]
          );
          checkedCustomers.add(customerId);
        }

        await queryRunner.query(
          `INSERT INTO dbo.system_audit_logs (
             actor_user_id, actor_role, audit_group, action_type,
             entity_name, entity_id, old_values, new_values, reason, created_at
           )
           VALUES (
             NULL, N'SYSTEM', N'BOOKING_POS', N'AUTO_NO_SHOW',
             N'dbo.appointments', @0, @1, @2,
             @3, SYSDATETIME()
           );`,
          [
            String(appointmentId),
            JSON.stringify({ appointment_status: 'CONFIRMED', payment_status: payStatus }),
            JSON.stringify({
              appointment_status: 'NO_SHOW',
              payment_status: isPrepaidPaid ? 'PARTIAL_FEE' : payStatus,
              cancellation_fee: isPrepaidPaid ? finalTotal : 0,
              violation_recorded: timing === 'POSTPAID',
            }),
            `Tự động chuyển Không đến sau ${graceMinutes} phút ân hạn (mã ${row.appointment_code || appointmentId})`,
          ]
        );

        await notificationRepository.notifyCustomerSafe(
          {
            customerId,
            severity: 'WARNING',
            type: 'BOOKING_NO_SHOW',
            title: `Lịch hẹn ${row.appointment_code || appointmentId} đã quá giờ check-in`,
            content: `Lịch hẹn đã tự động chuyển trạng thái Không đến sau ${graceMinutes} phút ân hạn.`,
            refType: 'APPOINTMENT',
            refId: row.appointment_code || String(appointmentId),
            dedupeByTypeAndRef: true,
          },
          queryRunner.manager
        );
      }

      for (const customerId of checkedCustomers) {
        const vRows = await queryRunner.query(
          `SELECT c.is_postpaid_locked,
                  (SELECT COUNT(*)
                   FROM dbo.customer_violations cv
                   WHERE cv.customer_id = c.customer_id
                     AND cv.is_reverted = 0
                     AND cv.occurred_at >= DATEADD(day, -@1, SYSDATETIME())
                     AND (c.violation_reset_at IS NULL OR cv.occurred_at > c.violation_reset_at)
                  ) AS active_violations
           FROM dbo.customers c
           WHERE c.customer_id = @0;`,
          [customerId, windowDays]
        );
        const rec = vRows?.[0];
        if (rec && !Boolean(rec.is_postpaid_locked) && Number(rec.active_violations || 0) >= lockThreshold) {
          const lockReason = `Vi phạm hủy lịch muộn hoặc không đến ${rec.active_violations}/${lockThreshold} lần trong ${windowDays} ngày`;
          await queryRunner.query(
            `UPDATE dbo.customers
             SET is_postpaid_locked = 1,
                 postpaid_locked_at = SYSDATETIME(),
                 postpaid_lock_reason = @1,
                 updated_at = SYSDATETIME()
             WHERE customer_id = @0;`,
            [customerId, lockReason]
          );
          await queryRunner.query(
            `INSERT INTO dbo.system_audit_logs (
               actor_user_id, actor_role, audit_group, action_type,
               entity_name, entity_id, old_values, new_values, reason, created_at
             )
             VALUES (
               NULL, N'SYSTEM', N'PROFILE', N'POSTPAID_AUTO_LOCKED',
               N'dbo.customers', @0, N'{"is_postpaid_locked":false}', N'{"is_postpaid_locked":true}',
               @1, SYSDATETIME()
             );`,
            [String(customerId), lockReason]
          );
          lockedCustomers += 1;
        }
      }

      await queryRunner.commitTransaction();
      logger.info('AutoNoShowJob completed', {
        noShowCount: overdueRows.length,
        lockedCustomers,
      });
      return { noShowCount: overdueRows.length, lockedCustomers };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      logger.error('AutoNoShowJob failed', {
        errorName: error.name,
        message: error.message,
      });
      return { noShowCount: 0, lockedCustomers: 0, error: error.message };
    } finally {
      await queryRunner.release();
    }
  });
}

function startBookingExpiryJob() {
  return cron.schedule(
    '* * * * *',
    async () => {
      await processExpiredPrepaidBookings();
      await processAutoNoShowBookings();
    },
    { noOverlap: true }
  );
}

export {
  processExpiredPrepaidBookings,
  processAutoNoShowBookings,
  startBookingExpiryJob,
};
export default {
  processExpiredPrepaidBookings,
  processAutoNoShowBookings,
  startBookingExpiryJob,
};

