import ApiError from '../utils/ApiError.js';
import violationPolicyService from '../services/violation-policy.service.js';
import notificationRepository from './notification.repository.js';

export const executionStatuses = new Set(['CHECKED_IN', 'IN_PROGRESS']);

export async function lockAppointment(manager, appointmentId) {
  const [appointment] = await manager.query(
    `SELECT appointment_id, appointment_status FROM dbo.appointments WITH (UPDLOCK, HOLDLOCK)
     WHERE appointment_id = @0`, [appointmentId]
  );
  return appointment ?? null;
}

export async function requirePreviousItemsComplete(manager, appointmentId, sequenceOrder) {
  const waiting = await manager.query(
    `SELECT TOP (1) appointment_item_id FROM dbo.appointment_items
     WHERE appointment_id = @0 AND sequence_order < @1 AND item_status NOT IN (N'COMPLETED', N'CANCELLED')`,
    [appointmentId, sequenceOrder]
  );
  if (waiting.length) throw new ApiError(409, 'Dịch vụ trước chưa hoàn tất', 'PREVIOUS_SERVICE_PENDING');
}

export async function refreshExecutionStatus(manager, appointmentId) {
  const beforeRows = await manager.query(
    `SELECT TOP (1) appointment_status, appointment_code, customer_id
     FROM dbo.appointments WHERE appointment_id = @0`,
    [appointmentId]
  );
  const prevStatus = String(beforeRows?.[0]?.appointment_status || '').toUpperCase();

  await manager.query(`
    UPDATE dbo.appointments
    SET appointment_status = CASE
      WHEN EXISTS (
        SELECT 1 FROM dbo.appointment_items i
        WHERE i.appointment_id = @0 AND i.item_status NOT IN (N'COMPLETED', N'CANCELLED')
      ) THEN N'IN_PROGRESS'
      WHEN payment_timing = N'PREPAID'
       AND final_total_amount > paid_amount
       AND (payment_status <> N'PAID' OR paid_amount < final_total_amount)
      THEN N'IN_PROGRESS'
      ELSE N'COMPLETED'
    END,
    updated_at = SYSDATETIME(), row_version = row_version + 1
    WHERE appointment_id = @0 AND appointment_status IN (N'CHECKED_IN', N'IN_PROGRESS')
  `, [appointmentId]);

  await violationPolicyService.checkAndUnlockPostpaidAfterCompletion({
    appointmentId,
    manager,
  });

  const afterRows = await manager.query(
    `SELECT TOP (1) appointment_status, appointment_code, customer_id
     FROM dbo.appointments WHERE appointment_id = @0`,
    [appointmentId]
  );
  const after = afterRows?.[0];
  const nextStatus = String(after?.appointment_status || '').toUpperCase();
  const aptCode = after?.appointment_code || String(appointmentId);
  if (after && prevStatus !== nextStatus) {
    if (nextStatus === 'IN_PROGRESS') {
      await notificationRepository.notifyCustomerSafe(
        {
          customerId: Number(after.customer_id),
          type: 'BOOKING_IN_PROGRESS',
          title: `Lịch hẹn ${aptCode} đang được thực hiện`,
          content: 'Bác sĩ / chuyên viên đã bắt đầu thực hiện dịch vụ cho thú cưng của bạn.',
          refType: 'APPOINTMENT',
          refId: aptCode,
          dedupeByTypeAndRef: true,
        },
        manager
      );
    } else if (nextStatus === 'COMPLETED') {
      await notificationRepository.notifyCustomerSafe(
        {
          customerId: Number(after.customer_id),
          type: 'BOOKING_COMPLETED',
          title: `Lịch hẹn ${aptCode} đã hoàn tất`,
          content: 'Dịch vụ đã hoàn thành! Bạn có thể xem chi tiết và gửi đánh giá tại Lịch hẹn của tôi.',
          refType: 'APPOINTMENT',
          refId: aptCode,
          dedupeByTypeAndRef: true,
        },
        manager
      );
    }
  }
}
