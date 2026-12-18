import { randomUUID } from 'node:crypto';
import ApiError from '../utils/ApiError.js';
import notificationRepository from './notification.repository.js';
import { lockAppointment } from './appointment-execution.repository.js';
import { parseCalendarDate } from './staff-leave.repository.js';
import { AppDataSource } from '../config/data-source.js';

function seconds(time) {
  const [hour, minute, second = 0] = time.split(':').map(Number);
  return 3600 * hour + 60 * minute + second;
}

function timeLabel(value) {
  return [Math.floor(value / 3600), Math.floor(value % 3600 / 60), value % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}

export async function listAvailableStaff(manager, { date, from, to, role, appointmentId = null, candidate = null, exclude = null }) {
  return manager.query(`
    SELECT sp.user_id, u.full_name, sp.staff_role, sp.staff_code
    FROM dbo.staff_profiles sp WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.users u ON u.user_id = sp.user_id
    OUTER APPLY (
      SELECT COUNT(DISTINCT a.appointment_id) AS assigned
      FROM dbo.appointment_items i JOIN dbo.appointments a ON a.appointment_id = i.appointment_id
      WHERE i.assigned_staff_user_id = sp.user_id AND a.scheduled_date = @0 AND i.item_status <> N'CANCELLED'
        AND a.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW', N'HOLD_EXPIRED')
        AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
    ) daily
    WHERE sp.staff_role = @1 AND sp.is_active = 1 AND u.account_status = N'ACTIVE'
      AND (@2 IS NULL OR sp.user_id = @2) AND (@3 IS NULL OR sp.user_id <> @3)
      AND NOT EXISTS (
        SELECT 1 FROM dbo.leave_requests l WITH (UPDLOCK, HOLDLOCK)
        WHERE l.staff_user_id = sp.user_id AND l.leave_date = @0 AND l.blocks_booking_slots = 1
          AND l.leave_status IN (N'PENDING',N'APPROVED')
      )
      AND NOT EXISTS (
        SELECT 1 FROM dbo.extra_shifts es WITH (UPDLOCK, HOLDLOCK)
        WHERE es.staff_user_id = sp.user_id AND es.work_date = @0
          AND es.shift_kind = N'TEMP_LOCK'
          AND es.start_time < CONVERT(time(0), @5) AND es.end_time > CONVERT(time(0), @4)
      )
      AND NOT EXISTS (
        SELECT 1 FROM dbo.appointment_items i WITH (UPDLOCK, HOLDLOCK)
        JOIN dbo.appointments a WITH (UPDLOCK, HOLDLOCK) ON a.appointment_id = i.appointment_id
        WHERE i.assigned_staff_user_id = sp.user_id AND a.scheduled_date = @0
          AND (@6 IS NULL OR a.appointment_id <> @6)
          AND i.item_status <> N'CANCELLED' AND a.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW', N'HOLD_EXPIRED')
          AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
          AND i.item_start_time < CONVERT(time(0), @5) AND i.item_end_time > CONVERT(time(0), @4)
      )
    ORDER BY daily.assigned, sp.staff_code, sp.user_id
  `, [date, role, candidate, exclude, from, to, appointmentId]);
}

export async function availableStaff(manager, criteria) {
  const [match] = await listAvailableStaff(manager, criteria);
  return match;
}

async function queueRefund(manager, row, payable, note) {
  const [payments] = await manager.query(`
    SELECT COALESCE(SUM(CASE WHEN payment_tx_status=N'PENDING' THEN amount ELSE 0 END), 0) AS pending
    FROM dbo.appointment_payments WITH (UPDLOCK, HOLDLOCK)
    WHERE appointment_id=@0 AND transaction_direction=N'REFUND'
  `, [row.appointment_id]);
  const remainder = Number(row.paid_amount) - Number(row.refunded_amount) - Number(payments.pending) - payable;
  const amount = Math.round(remainder * 100) / 100;
  if (amount <= 0) return 0;
  const [source] = await manager.query(`
    SELECT TOP (1) payment_method FROM dbo.appointment_payments
    WHERE appointment_id=@0 AND transaction_direction=N'SERVICE_CHARGE' AND payment_tx_status=N'SUCCESS'
    ORDER BY payment_id
  `, [row.appointment_id]);
  await manager.query(`
    INSERT dbo.appointment_payments (payment_code, appointment_id, transaction_direction, payment_method,
      amount, payment_tx_status, idempotency_key, reason)
    VALUES (@0,@1,N'REFUND',@2,@3,N'PENDING',@4,@5)
  `, [`RF-${randomUUID()}`, row.appointment_id, source?.payment_method ?? 'CASH', amount,
    `emergency:${row.reassignment_id}`, note?.slice(0, 500) || 'Hoàn tiền do nghỉ đột xuất']);
  return amount;
}

async function refreshAppointment(manager, id) {
  await manager.query(`
    UPDATE dbo.appointments SET appointment_status = CASE
      WHEN checked_in_at IS NOT NULL THEN N'CHECKED_IN'
      WHEN payment_timing=N'PREPAID' AND payment_status=N'UNPAID' AND hold_expires_at IS NOT NULL THEN
        CASE WHEN hold_expires_at > SYSDATETIME() THEN N'HOLDING' ELSE N'HOLD_EXPIRED' END
      ELSE N'CONFIRMED' END,
      updated_at = SYSDATETIME(), row_version = row_version + 1
    WHERE appointment_id=@0 AND appointment_status=N'NEEDS_REASSIGNMENT' AND NOT EXISTS (
      SELECT 1 FROM dbo.emergency_leave_reassignments e WHERE e.appointment_id=@0 AND e.resolution_option=N'PENDING_DECISION'
    )
  `, [id]);
}

async function moveAppointment(manager, row, date, startTime, actor, percent) {
  const bookedDay = parseCalendarDate(date);
  const newStart = seconds(startTime || row.appointment_start);
  const newEnd = newStart + Number(row.total_duration_minutes) * 60;
  const localStart = timeLabel(newStart);
  if (bookedDay.getUTCDay() === 0 || newStart < 8 * 3600 || newEnd > 17 * 3600
    || (newStart < 13 * 3600 && newEnd > 12 * 3600)
    || new Date(`${date}T${localStart}+07:00`) <= new Date()) {
    throw new ApiError(400, 'Khung giờ dời không hợp lệ hoặc trùng giờ nghỉ trưa', 'INVALID_RESCHEDULE_SLOT');
  }
  const items = await manager.query(`
    SELECT i.appointment_item_id, i.assigned_staff_user_id, i.is_preferred_staff,
      CONVERT(char(8), i.item_start_time, 108) AS start_at, CONVERT(char(8), i.item_end_time, 108) AS end_at,
      CASE WHEN s.service_kind=N'MEDICAL' THEN N'BS' ELSE N'NVCS' END AS required_role
    FROM dbo.appointment_items i JOIN dbo.services s ON s.service_id=i.service_id
    WHERE i.appointment_id=@0 AND i.item_status=N'WAITING' ORDER BY i.sequence_order
  `, [row.appointment_id]);
  const shift = newStart - seconds(row.appointment_start);
  for (const item of items) {
    const from = timeLabel(seconds(item.start_at) + shift);
    const to = timeLabel(seconds(item.end_at) + shift);
    const peer = await availableStaff(manager, { date, from, to, role: item.required_role, appointmentId: row.appointment_id,
      candidate: item.is_preferred_staff ? item.assigned_staff_user_id : null });
    if (!peer) throw new ApiError(409, 'Không đủ nhân sự cho toàn bộ dịch vụ ở khung giờ mới', 'RESCHEDULE_STAFF_UNAVAILABLE');
    await manager.query(`
      UPDATE dbo.appointment_items SET item_start_time=CONVERT(time(0),@1), item_end_time=CONVERT(time(0),@2),
        assigned_staff_user_id=@3 WHERE appointment_item_id=@0
    `, [item.appointment_item_id, from, to, peer.user_id]);
  }
  await manager.query(`
    UPDATE dbo.appointments SET scheduled_date=@1, start_time=CONVERT(time(0),@2), end_time=CONVERT(time(0),@3),
      scheduled_at=CONVERT(datetime2(0), CONCAT(@1,N'T',@2)), end_at=CONVERT(datetime2(0), CONCAT(@1,N'T',@3)),
      checked_in_at=NULL, checked_in_by_user_id=NULL, reschedule_count=reschedule_count+1,
      updated_at=SYSDATETIME(), row_version=row_version+1 WHERE appointment_id=@0
  `, [row.appointment_id, date, localStart, timeLabel(newEnd)]);
  const voucherCode = `EC-${randomUUID()}`;
  const [voucher] = await manager.query(`
    INSERT dbo.vouchers (voucher_code,voucher_name,voucher_scope,discount_type,discount_value,is_emergency_comp,
      usage_limit,start_at,end_at,created_by_user_id)
    OUTPUT INSERTED.voucher_id
    VALUES (@0,N'Voucher bồi thường do nghỉ đột xuất',N'ALL',N'PERCENTAGE',@1,1,1,
      SYSDATETIME(),DATEADD(day,30,SYSDATETIME()),@2)
  `, [voucherCode, percent, actor]);
  await manager.query('INSERT dbo.user_vouchers (customer_id,voucher_id) VALUES (@0,@1)', [row.customer_id, voucher.voucher_id]);
  return { voucherCode, voucherId: voucher.voucher_id };
}

export async function resolveEmergencyLeave(manager, {
  reassignmentId, resolutionOption, replacementStaffId, rescheduleDate, rescheduleStartTime,
  notes = null, qlUserId = null, actorRole = 'QL',
}) {
  const [link] = await manager.query('SELECT appointment_id FROM dbo.emergency_leave_reassignments WHERE reassignment_id=@0', [reassignmentId]);
  if (!link) throw new Error('REASSIGNMENT_NOT_FOUND');
  await lockAppointment(manager, link.appointment_id);
  const [row] = await manager.query(`
    SELECT r.*, a.customer_id, a.appointment_code, a.appointment_status, a.checked_in_at, a.final_total_amount, a.paid_amount, a.refunded_amount,
      a.total_duration_minutes, CONVERT(char(10),a.scheduled_date,23) AS date,
      CONVERT(char(8),a.start_time,108) AS appointment_start, CONVERT(char(8),i.item_start_time,108) AS item_start,
      CONVERT(char(8),i.item_end_time,108) AS item_end, i.base_price_snapshot, i.adjusted_base_price, i.line_final_amount,
      i.preferred_staff_surcharge, i.is_preferred_surcharge_waived,
      CASE WHEN s.service_kind=N'MEDICAL' THEN N'BS' ELSE N'NVCS' END AS required_role
    FROM dbo.emergency_leave_reassignments r WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.appointments a ON a.appointment_id=r.appointment_id
    JOIN dbo.appointment_items i ON i.appointment_item_id=r.appointment_item_id
    JOIN dbo.services s ON s.service_id=i.service_id WHERE r.reassignment_id=@0
  `, [reassignmentId]);
  if (!row || row.resolution_option !== 'PENDING_DECISION' || row.appointment_status !== 'NEEDS_REASSIGNMENT') {
    throw new Error('REASSIGNMENT_ALREADY_RESOLVED');
  }
  const [setting] = await manager.query(`
    SELECT TRY_CONVERT(decimal(5,2),setting_value) AS amount FROM dbo.system_settings
    WHERE setting_key=N'leave.emergency_compensation_pct'
  `);
  const percent = Number(setting?.amount ?? 15);
  let option = resolutionOption;
  let replacement;
  if (option === 'PA1_REPLACE_STAFF' || option === 'DEFAULT') {
    const future = row.checked_in_at || new Date(`${row.date}T${row.item_start}+07:00`) > new Date();
    if (future) replacement = await availableStaff(manager, {
      date: row.date, from: row.item_start, to: row.item_end, role: row.required_role,
      appointmentId: row.appointment_id, candidate: replacementStaffId, exclude: row.original_staff_user_id,
    });
    if (option === 'DEFAULT') option = replacement ? 'PA1_REPLACE_STAFF' : 'CANCELLED_FULL_REFUND';
    if (option === 'PA1_REPLACE_STAFF' && !replacement) {
      throw new ApiError(409, 'Nhân sự thay thế không rảnh hoặc khác vai trò', 'REPLACEMENT_UNAVAILABLE');
    }
  }

  let waivedSurcharge = 0;
  let extraDiscount = 0;
  let refundPending = 0;
  let voucher = {};
  if (option === 'PA1_REPLACE_STAFF') {
    const lineTotal = Number(row.line_final_amount);
    waivedSurcharge = row.is_preferred_staff && !row.is_preferred_surcharge_waived
      ? Math.min(lineTotal, Number(row.preferred_staff_surcharge)) : 0;
    extraDiscount = Math.min(lineTotal - waivedSurcharge,
      Math.round(Number(row.adjusted_base_price ?? row.base_price_snapshot) * percent) / 100);
    const nextTotal = Math.max(0, Number(row.final_total_amount) - waivedSurcharge - extraDiscount);
    await manager.query(`
      UPDATE dbo.appointment_items SET assigned_staff_user_id=@1,
        is_preferred_surcharge_waived=CASE WHEN is_preferred_staff=1 THEN 1 ELSE 0 END,
        emergency_discount_amount=emergency_discount_amount+CAST(@2 AS decimal(15,2)),
        line_final_amount=@3 WHERE appointment_item_id=@0
    `, [row.appointment_item_id, replacement.user_id, extraDiscount, lineTotal - waivedSurcharge - extraDiscount]);
    await manager.query(`
      UPDATE dbo.appointments SET emergency_discount_amount=emergency_discount_amount+CAST(@1 AS decimal(15,2)),
        preferred_surcharge_total=CASE WHEN preferred_surcharge_total>=@2 THEN preferred_surcharge_total-CAST(@2 AS decimal(15,2)) ELSE 0 END,
        final_total_amount=@3, updated_at=SYSDATETIME(), row_version=row_version+1 WHERE appointment_id=@0
    `, [row.appointment_id, extraDiscount, waivedSurcharge, nextTotal]);
    refundPending = await queueRefund(manager, row, nextTotal, notes);
  } else if (option === 'PA2_RESCHEDULE_VOUCHER') {
    voucher = await moveAppointment(manager, row, rescheduleDate, rescheduleStartTime, qlUserId, percent);
  } else if (option === 'CANCELLED_FULL_REFUND') {
    refundPending = await queueRefund(manager, row, 0, notes);
    await manager.query(`
      UPDATE dbo.appointments SET appointment_status=N'CANCELLED', cancel_source=N'EMERGENCY_LEAVE',
        cancel_reason=@1, cancelled_by_user_id=@2, cancelled_at=SYSDATETIME(), cancellation_fee=0,
        updated_at=SYSDATETIME(), row_version=row_version+1 WHERE appointment_id=@0
    `, [row.appointment_id, notes?.slice(0, 500) || 'Hủy miễn phí do nhân sự nghỉ đột xuất', qlUserId]);
    await manager.query(`
      UPDATE dbo.appointment_items SET item_status=N'CANCELLED', cancelled_reason=N'Nghỉ đột xuất'
      WHERE appointment_id=@0 AND item_status=N'WAITING'
    `, [row.appointment_id]);
  }

  await manager.query(`
    UPDATE dbo.emergency_leave_reassignments SET resolution_option=@1, replacement_staff_id=@2, compensation_voucher_id=@3,
      waived_surcharge_amount=@4, extra_discount_amount=@5, handled_by_user_id=@6, handled_at=SYSDATETIME(), notes=@7
    WHERE appointment_id=@0 AND resolution_option=N'PENDING_DECISION'
      AND (@1<>N'PA1_REPLACE_STAFF' OR reassignment_id=@8)
  `, [row.appointment_id, option, replacement?.user_id ?? null, voucher.voucherId ?? null, waivedSurcharge,
    extraDiscount, qlUserId, notes, reassignmentId]);
  await refreshAppointment(manager, row.appointment_id);
  await notificationRepository.createAuditLog({
    actor_user_id: qlUserId, actor_role: qlUserId ? actorRole : 'SYSTEM', audit_group: 'HR_ADMIN',
    action: 'EMERGENCY_REASSIGNMENT_RESOLVE', entity_name: 'emergency_leave_reassignments', entity_id: reassignmentId,
    old_values: { option: 'PENDING_DECISION' }, new_values: { option, waivedSurcharge, extraDiscount, refundPending, ...voucher }, reason: notes,
  }, manager);
  const aptCode = row.appointment_code || String(row.appointment_id);
  if (option === 'PA1_REPLACE_STAFF') {
    await notificationRepository.notifyCustomerSafe(
      {
        customerId: Number(row.customer_id),
        severity: 'WARNING',
        type: 'BOOKING_PA1_REPLACED',
        title: `Điều phối nhân sự cho lịch hẹn ${aptCode}`,
        content: `Nhân sự phụ trách đã được đổi sang ${replacement?.full_name || 'chuyên viên thay thế'} với ưu đãi giảm thêm ${percent}%${waivedSurcharge > 0 ? ' và miễn phụ phí chọn đích danh' : ''}.`,
        refType: 'APPOINTMENT',
        refId: aptCode,
      },
      manager
    );
    if (replacement?.user_id) {
      const [ry, rm, rd] = String(row.date || '').split('-');
      const dateVn = rd && rm && ry ? `${rd}/${rm}/${ry}` : String(row.date || '');
      await notificationRepository.createNotification(
        {
          recipient_user_id: Number(replacement.user_id),
          severity: 'INFO',
          notification_type: 'APPOINTMENT_REASSIGNED',
          title: 'Nhận điều phối lịch hẹn khẩn cấp',
          content: `Quản lý đã điều phối lịch hẹn ${aptCode} (${String(row.item_start || '').slice(0, 5)} – ${String(row.item_end || '').slice(0, 5)} ngày ${dateVn}) cho bạn.`,
          reference_type: 'APPOINTMENT',
          reference_id: String(row.appointment_id),
        },
        manager
      );
    }
  } else if (option === 'PA2_RESCHEDULE_VOUCHER') {
    await notificationRepository.notifyCustomerSafe(
      {
        customerId: Number(row.customer_id),
        severity: 'WARNING',
        type: 'BOOKING_PA2_RESCHEDULED',
        title: `Dời lịch hẹn ${aptCode} & tặng Voucher ${percent}%`,
        content: `Lịch hẹn được dời sang ${rescheduleDate} ${rescheduleStartTime || ''} kèm mã ưu đãi ${voucher.voucherCode || ''}.`,
        refType: 'APPOINTMENT',
        refId: aptCode,
      },
      manager
    );
  } else if (option === 'CANCELLED_FULL_REFUND') {
    await notificationRepository.notifyCustomerSafe(
      {
        customerId: Number(row.customer_id),
        severity: 'URGENT',
        type: 'BOOKING_EMERGENCY_CANCELLED',
        title: `Lịch hẹn ${aptCode} đã hủy (hoàn 100%)`,
        content: `Lịch hẹn được hủy miễn phí do nhân sự nghỉ đột xuất.${refundPending > 0 ? ` Đã tạo yêu cầu hoàn ${Math.round(refundPending).toLocaleString('vi-VN')}đ.` : ''}`,
        refType: 'APPOINTMENT',
        refId: aptCode,
      },
      manager
    );
  }
  return { success: true, reassignmentId: Number(reassignmentId), resolutionOption: option, waivedSurcharge,
    extraDiscount, compensationVoucherId: voucher.voucherId ?? null, compensationVoucherCode: voucher.voucherCode ?? null, refundPending };
}

export function listEmergencyRefunds(dataSource = AppDataSource) {
  return dataSource.query(`
    SELECT TOP (100) p.payment_id, p.appointment_id, a.appointment_code, p.payment_method, p.amount, p.reason
    FROM dbo.appointment_payments p JOIN dbo.appointments a ON a.appointment_id=p.appointment_id
    WHERE p.payment_tx_status=N'PENDING' AND p.transaction_direction=N'REFUND'
      AND p.idempotency_key LIKE N'emergency:%' ORDER BY p.created_at, p.payment_id
  `);
}

export function confirmEmergencyRefund({ paymentId, userId, reason, transactionRef = null }, dataSource = AppDataSource) {
  return dataSource.transaction(async (manager) => {
    const [link] = await manager.query(`
      SELECT appointment_id FROM dbo.appointment_payments
      WHERE payment_id=@0 AND transaction_direction=N'REFUND' AND idempotency_key LIKE N'emergency:%'
    `, [paymentId]);
    if (!link) throw new ApiError(404, 'Không tìm thấy khoản hoàn tiền do nghỉ đột xuất', 'REFUND_NOT_FOUND');
    const appointment = await lockAppointment(manager, link.appointment_id);
    const [payment] = await manager.query(`
      SELECT p.payment_tx_status, p.amount, p.payment_method, a.paid_amount, a.refunded_amount, a.payment_status
      FROM dbo.appointment_payments p WITH (UPDLOCK, HOLDLOCK)
      JOIN dbo.appointments a ON a.appointment_id=p.appointment_id WHERE p.payment_id=@0
    `, [paymentId]);
    if (payment.payment_tx_status === 'SUCCESS') return { paymentId, status: 'SUCCESS' };
    if (payment.payment_tx_status !== 'PENDING') throw new ApiError(409, 'Khoản hoàn tiền không còn chờ xử lý');
    if (payment.payment_method !== 'CASH' && !transactionRef) {
      throw new ApiError(400, 'Cần mã giao dịch cho khoản hoàn không dùng tiền mặt');
    }
    const refunded = Math.round((Number(payment.refunded_amount) + Number(payment.amount)) * 100) / 100;
    if (refunded > Number(payment.paid_amount)) throw new ApiError(409, 'Khoản hoàn vượt số tiền đã thanh toán');
    await manager.query(`
      UPDATE dbo.appointment_payments SET payment_tx_status=N'SUCCESS', operator_user_id=@1,
        gateway_transaction_ref=@2, paid_at=SYSDATETIME() WHERE payment_id=@0
    `, [paymentId, userId, transactionRef]);
    await manager.query(`
      UPDATE dbo.appointments SET refunded_amount=@1, payment_status=@2,
        updated_at=SYSDATETIME(), row_version=row_version+1 WHERE appointment_id=@0
    `, [link.appointment_id, refunded, appointment.appointment_status === 'CANCELLED'
      && refunded === Number(payment.paid_amount) ? 'REFUNDED' : payment.payment_status]);
    await notificationRepository.createAuditLog({
      actor_user_id: userId, actor_role: 'LT', audit_group: 'BOOKING_POS', action: 'CONFIRM_EMERGENCY_REFUND',
      entity_name: 'appointment_payments', entity_id: paymentId, old_values: { status: 'PENDING' },
      new_values: { status: 'SUCCESS', amount: payment.amount, transactionRef }, reason,
    }, manager);
    return { paymentId, status: 'SUCCESS', refundedAmount: refunded };
  });
}
