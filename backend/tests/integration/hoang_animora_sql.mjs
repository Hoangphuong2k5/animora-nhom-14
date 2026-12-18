import assert from 'node:assert/strict';
import request from 'supertest';
import { randomInt, randomUUID } from 'node:crypto';

if (!/^AnimoraHoangTest_[a-f0-9]+$/.test(process.env.DB_NAME ?? '')) {
  throw new Error('Use an isolated AnimoraHoangTest_* database initialized from backend/database/Animora.sql.');
}
process.env.NODE_ENV = 'test';
const { app } = await import('../../src/server.js');
const { AppDataSource: db } = await import('../../src/config/data-source.js');
const { env } = await import('../../src/config/environment.js');
const { JwtProvider } = await import('../../src/providers/jwt.provider.js');
const { default: notifications } = await import('../../src/services/notification.service.js');
const { managerRepository } = await import('../../src/repositories/manager.repository.js');
const { bookingRepository } = await import('../../src/repositories/booking.repository.js');
const first = async (sql, params) => (await db.query(sql, params))[0];
const http = request(app);
async function api(role, method, route, status, body, id) {
  let req = http[method](`/api/v1${route}`);
  if (role) {
    const actorId = id ?? actors[role].user_id;
    const jwt = await JwtProvider.generateToken({ id: Number(actorId), role, role_code: role },
      env.JWT_ACCESS_SECRET, '5m');
    req = req.set('Cookie', `accessToken=${jwt}`);
  }
  if (body !== undefined) req = req.send(body);
  const response = await req;
  assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
  return response.body.data;
}

const actors = {};
await db.initialize();
try {
  for (const role of ['QL', 'AD', 'LT', 'BS', 'NVCS', 'SUP']) {
    actors[role] = await first(`
      SELECT TOP (1) u.user_id FROM dbo.users u JOIN dbo.roles r ON r.role_id=u.role_id
      WHERE r.role_code=@0 AND u.account_status=N'ACTIVE' ORDER BY u.user_id
    `, [role]);
    assert(actors[role], `Seed missing ${role}`);
  }
  const accountFixture = {
    fullName: 'Kiểm thử cấp tài khoản', email: `hoang-${randomUUID()}@example.com`,
    phoneNumber: `09${randomInt(10_000_000, 99_000_000)}`, password: randomUUID(),
  };
  await api('AD', 'post', '/admin/users', 422, { ...accountFixture, roleCode: 'BS', licenseNumber: 'BS-TEST' });
  const newDoctor = await api('AD', 'post', '/admin/users', 201,
    { ...accountFixture, roleCode: 'BS', licenseNumber: 'BS-HOANG', licenseVerifiedExternally: true });
  const doctorProfile = await first('SELECT employment_type FROM dbo.staff_profiles WHERE user_id=@0',
    [newDoctor.user_id ?? newDoctor.userId]);
  assert.equal(doctorProfile.employment_type, 'FULL_TIME');
  const otherSupplier = await api('AD', 'post', '/admin/users', 201, {
    ...accountFixture, email: `supplier-${randomUUID()}@example.com`, phoneNumber: `08${randomInt(10_000_000, 99_000_000)}`, roleCode: 'SUP',
  });
  const otherSupplierId = otherSupplier.user_id ?? otherSupplier.userId;
  const supplier = await first('SELECT supplier_id FROM dbo.suppliers WHERE user_id=@0', [actors.SUP.user_id]);
  const product = await first(`
    INSERT dbo.products(sku,product_code,product_category_id,product_name,unit_name,product_type,unit_price,
      default_supplier_id,in_clinic_catalog)
    OUTPUT INSERTED.product_id
    SELECT N'HOANG-SMOKE',N'HOANG-SMOKE',MIN(product_category_id),N'Test vật tư',N'Hộp',N'MEDICINE',1000,@0,1
    FROM dbo.product_categories
  `, [supplier.supplier_id]);
  const purchase = '/manager/purchase-orders';
  const po = await api('QL', 'post', purchase, 201, { supplierId: Number(supplier.supplier_id),
    items: [{ productId: Number(product.product_id), orderedQuantity: 5, unitCost: 1000 }] });
  const id = po.poId ?? po.po_id;
  const qlPo = `${purchase}/${id}`;
  const supPo = `/supplier/purchase-orders/${id}`;
  await api('QL', 'post', qlPo + '/receive', 400, {});
  await api('SUP', 'post', supPo + '/respond', 200, { items: [{ productId: Number(product.product_id), confirmedQuantity: 4 }] });
  await api('SUP', 'post', supPo + '/ship', 409, {});
  await api('QL', 'post', qlPo + '/accept-adjustment', 200, {});
  await api('SUP', 'post', supPo + '/ship', 200, {});
  await api('QL', 'post', qlPo + '/receive', 200, {});
  const count = await api('QL', 'post', qlPo + '/stock', 200, {
    items: [{ productId: Number(product.product_id), receivedGoodQuantity: 3, receivedDefectiveQuantity: 1 }],
  });
  assert.equal(count.status, 'STOCKED');
  await api('QL', 'post', qlPo + '/stock', 400, {
    items: [{ productId: Number(product.product_id), receivedGoodQuantity: 3, receivedDefectiveQuantity: 1 }],
  });
  const balances = await first('SELECT stock_quantity,defective_quantity FROM dbo.products WHERE product_id=@0', [product.product_id]);
  assert.deepEqual(balances, { stock_quantity: 3, defective_quantity: 1 });
  await api('SUP', 'get', `/admin/inventory/purchase-orders/${id}`, 200);
  await api('SUP', 'get', `/admin/inventory/purchase-orders/${id}`, 404, undefined, otherSupplierId);
  await api('AD', 'patch', `/admin/users/${otherSupplierId}/status`, 200, { accountStatus: 'LOCKED', reason: 'Kiểm thử khóa tài khoản' });
  await api('SUP', 'get', '/supplier/profile', 403, undefined, otherSupplierId);
  await api('AD', 'get', '/manager/dashboards/inventory-reorder', 200);

  const pet = await first(`
    SELECT TOP (1) p.pet_id,p.customer_id,c.user_id FROM dbo.pets p JOIN dbo.customers c ON c.customer_id=p.customer_id
    JOIN dbo.users u ON u.user_id=c.user_id WHERE p.is_hidden=0 AND u.account_status=N'ACTIVE' ORDER BY p.pet_id
  `);
  function openDay(offset) {
    const day = new Date(Date.now() + (offset * 24 + 7) * 3_600_000);
    if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
    return day.toISOString().slice(0, 10);
  }
  const fixture = async (code, day, kind, actor, preferred = false, prepaid = false) => first(`
    INSERT dbo.appointments(appointment_code,customer_id,pet_id,booking_channel,created_by_user_id,scheduled_date,
      start_time,end_time,scheduled_at,end_at,total_duration_minutes,appointment_status,payment_timing,payment_status,
      subtotal_amount,preferred_surcharge_total,final_total_amount,paid_amount)
    VALUES(@0,@1,@2,N'ONLINE',@3,@4,'09:00','09:30',CONVERT(datetime2,CONCAT(@4,'T09:00:00')),
      CONVERT(datetime2,CONCAT(@4,'T09:30:00')),30,N'CONFIRMED',
      CASE WHEN @8=1 THEN N'PREPAID' ELSE N'POSTPAID' END,CASE WHEN @8=1 THEN N'PAID' ELSE N'UNPAID' END,
      100000,CASE WHEN @7=1 THEN 10000 ELSE 0 END,CASE WHEN @7=1 THEN 110000 ELSE 100000 END,
      CASE WHEN @8=1 THEN 110000 ELSE 0 END);
    DECLARE @apt bigint=CONVERT(bigint,SCOPE_IDENTITY());
    INSERT dbo.appointment_items(appointment_id,service_id,sequence_order,assigned_staff_user_id,is_preferred_staff,
      preferred_staff_surcharge,base_price_snapshot,line_final_amount,item_start_time,item_end_time,duration_minutes)
    OUTPUT INSERTED.appointment_id,INSERTED.appointment_item_id
    SELECT TOP (1) @apt,service_id,1,@6,@7,CASE WHEN @7=1 THEN 10000 ELSE 0 END,100000,
      CASE WHEN @7=1 THEN 110000 ELSE 100000 END,'09:00','09:30',30 FROM dbo.services WHERE service_kind=@5 ORDER BY service_id;
  `, [code, pet.customer_id, pet.pet_id, pet.user_id, day, kind, actors[actor].user_id, preferred, prepaid]);
  const clinical = await fixture('HOANG-EXAM', openDay(10), 'MEDICAL', 'BS');
  const exam = `/doctor/appointments/${clinical.appointment_id}`;
  await api('BS', 'post', exam + '/start', 400, {});
  const checkIn = (id) => db.query(`
    UPDATE dbo.appointments SET appointment_status=N'CHECKED_IN',checked_in_at=SYSDATETIME(),checked_in_by_user_id=@1
    WHERE appointment_id=@0`, [id, actors.LT.user_id]);
  await checkIn(clinical.appointment_id);
  await api('BS', 'post', exam + '/start', 200, {});
  await api('BS', 'post', exam + '/complete', 409, {});
  const used = { supplies: [{ productId: Number(product.product_id), quantity: 1 }] };
  await api('BS', 'post', exam + '/consume-supplies', 200, used);
  await api('BS', 'post', exam + '/consume-supplies', 200, used);
  await api('BS', 'post', exam + '/consume-supplies', 409, { supplies: [{ productId: Number(product.product_id), quantity: 2 }] });
  await db.query(`
    INSERT dbo.medical_records(record_code,pet_id,appointment_id,doctor_user_id,visit_date,assessment_diagnosis)
    VALUES (N'HOANG-EMR',@0,@1,@2,@3,N'Test')`, [pet.pet_id, clinical.appointment_id, actors.BS.user_id, openDay(10)]);
  await api('BS', 'post', exam + '/complete', 200, used);
  const usage = await api('QL', 'get', `/manager/warehouse/usage-by-doctor?productId=${product.product_id}`, 200);
  assert.equal(usage[0].total_quantity_used, 1);
  const ownUsage = await api('BS', 'get', '/doctor/warehouse/usage-logs?mine=true', 200);
  assert(ownUsage.every((entry) => entry.movement_type === 'USAGE'));
  const care = await fixture('HOANG-CARE', openDay(11), 'CARE', 'NVCS');
  const progress = `/care-staff/tasks/${care.appointment_item_id}/step`;
  await api('NVCS', 'post', progress, 409, { stepStage: 1, stepLabel: 'Tiếp nhận' });
  await checkIn(care.appointment_id);
  for (const [i, label] of ['Tiếp nhận', 'Đang làm', 'Hoàn thiện', 'Bàn giao', 'Bàn giao'].entries()) {
    await api('NVCS', 'post', progress, 200, { stepStage: Math.min(i + 1, 4), stepLabel: label, idempotencyKey: 'HOANG-CARE-COMPLETE' });
  }
  assert.equal((await first('SELECT appointment_status FROM dbo.appointments WHERE appointment_id=@0', [care.appointment_id])).appointment_status, 'COMPLETED');
  assert.equal((await first('SELECT COUNT(*) AS total FROM dbo.appointment_care_step_logs WHERE appointment_item_id=@0', [care.appointment_item_id])).total, 4);

  const off = openDay(16);
  const careService = await first(`SELECT TOP (1) service_id FROM dbo.services
    WHERE service_kind=N'CARE' AND is_active=1 ORDER BY is_weight_based,service_id`);
  const preferredCareStaff = Number(actors.NVCS.user_id);
  const availableCare = () => bookingRepository.autoAssignStaff({ serviceKind: 'CARE', scheduledDate: off,
    startTime: '09:00:00', endTime: '09:30:00', preferredStaffUserId: preferredCareStaff });
  await api('NVCS', 'post', '/care-staff/leaves', 201, { leaveDate: off, reason: 'Xin nghỉ kiểm thử' });
  assert.equal((await availableCare()).available, false);
  const availability = `/bookings/availability?date=${off}&expertId=${preferredCareStaff}`;
  assert((await api(null, 'get', availability, 200)).expert_busy_slots.length > 0);
  const onlineCare = { petId: Number(pet.pet_id), scheduledDate: off, startTime: '10:00',
    services: [{ serviceId: Number(careService.service_id), preferredStaffUserId: preferredCareStaff }] };
  await api('KH', 'post', '/bookings', 409, onlineCare, pet.user_id);
  const counterCare = { customerId: Number(pet.customer_id), petId: Number(pet.pet_id), scheduledDate: off,
    counterMode: 'SCHEDULED', startTime: '10:00', services: onlineCare.services };
  await api('LT', 'post', '/receptionist/bookings', 409, counterCare);
  const myLeave = await first(`SELECT leave_request_id FROM dbo.leave_requests WHERE staff_user_id=@0 AND leave_date=@1`, [actors.NVCS.user_id, off]);
  const quota = await api('NVCS', 'get', `/staff/leave-quota?month=${off.slice(0, 7)}`, 200);
  assert(quota.pending > 0);
  await api('LT', 'delete', `/staff/leaves/${myLeave.leave_request_id}`, 404);
  await api('NVCS', 'delete', `/staff/leaves/${myLeave.leave_request_id}`, 200);
  assert.equal((await availableCare()).available, true);
  assert.equal((await api(null, 'get', availability, 200)).expert_busy_slots.length, 0);
  const counter = await api('LT', 'post', '/receptionist/bookings', 201, counterCare);
  const counterItem = await first('SELECT assigned_staff_user_id FROM dbo.appointment_items WHERE appointment_id=@0',
    [counter.appointment_id]);
  assert.equal(Number(counterItem.assigned_staff_user_id), preferredCareStaff);
  await api('LT', 'post', '/receptionist/leave', 201, { leaveDate: off, reasonDetail: 'Xin nghỉ quầy thử' });
  await api('NVCS', 'get', `/staff/schedule?from=${off}`, 200);

  const plannedDay = openDay(13);
  const planned = await fixture('HOANG-PLANNED', plannedDay, 'MEDICAL', 'BS');
  await api('BS', 'post', '/doctor/leaves', 201, { leaveDate: plannedDay, reason: 'Xin nghỉ thường kiểm thử' });
  const plannedLeave = await first(`SELECT leave_request_id FROM dbo.leave_requests WHERE staff_user_id=@0 AND leave_date=@1`,
    [actors.BS.user_id, plannedDay]);
  await api('QL', 'put', `/manager/leaves/${plannedLeave.leave_request_id}/review`, 200, { leaveStatus: 'APPROVED' });
  const reassigned = await first('SELECT assigned_staff_user_id FROM dbo.appointment_items WHERE appointment_item_id=@0',
    [planned.appointment_item_id]);
  assert.notEqual(Number(reassigned.assigned_staff_user_id), Number(actors.BS.user_id));

  const preferred = await fixture('HOANG-EMERGENCY', off, 'MEDICAL', 'BS', true, true);
  await api('QL', 'post', '/manager/leaves/emergency', 201, { staffUserId: Number(actors.BS.user_id), leaveDate: off,
    reasonDetail: 'Nghỉ đột xuất kiểm thử' });
  const pending = await first(`SELECT reassignment_id FROM dbo.emergency_leave_reassignments WHERE appointment_id=@0`, [preferred.appointment_id]);
  await api('LT', 'post', `/staff/emergency-reassignments/${pending.reassignment_id}/resolve`, 200,
    { resolutionOption: 'CANCELLED_FULL_REFUND', notes: 'Khách chọn hủy' });
  const pendingRefunds = await api('LT', 'get', '/staff/emergency-refunds', 200);
  const refund = pendingRefunds.find((item) => String(item.appointment_id) === String(preferred.appointment_id));
  assert.equal(refund.amount, 110000);
  await api('LT', 'patch', `/staff/emergency-refunds/${refund.payment_id}/complete`, 200, { reason: 'Đã hoàn tại quầy' });
  const pa1Date = openDay(19);
  const pa1 = await fixture('HOANG-PA1', pa1Date, 'MEDICAL', 'BS', true, true);
  await api('QL', 'post', '/manager/leaves/emergency', 201, { staffUserId: Number(actors.BS.user_id), leaveDate: pa1Date,
    reasonDetail: 'Điều phối PA1 kiểm thử' });
  const pa1Record = await first('SELECT reassignment_id FROM dbo.emergency_leave_reassignments WHERE appointment_id=@0', [pa1.appointment_id]);
  const replaced = await api('QL', 'post', `/manager/leaves/reassignments/${pa1Record.reassignment_id}/resolve`, 200,
    { resolutionOption: 'PA1_REPLACE_STAFF', replacementStaffId: Number(newDoctor.user_id ?? newDoctor.userId) });
  assert.equal(replaced.waivedSurcharge, 10000);
  assert.equal(replaced.extraDiscount, 15000);
  assert.equal(replaced.refundPending, 25000);
  const pa2Date = openDay(23);
  const pa2 = await fixture('HOANG-PA2', pa2Date, 'MEDICAL', 'BS', true);
  await api('QL', 'post', '/manager/leaves/emergency', 201, { staffUserId: Number(actors.BS.user_id), leaveDate: pa2Date,
    reasonDetail: 'Điều phối PA2 kiểm thử' });
  const pa2Record = await first('SELECT reassignment_id FROM dbo.emergency_leave_reassignments WHERE appointment_id=@0', [pa2.appointment_id]);
  const resolve = `/staff/emergency-reassignments/${pa2Record.reassignment_id}/resolve`;
  const newDay = openDay(26);
  await api('LT', 'post', resolve, 400, { resolutionOption: 'PA2_RESCHEDULE_VOUCHER', rescheduleDate: newDay, rescheduleStartTime: '12:30' });
  const moved = await api('LT', 'post', resolve, 200, { resolutionOption: 'PA2_RESCHEDULE_VOUCHER', rescheduleDate: newDay, rescheduleStartTime: '13:00' });
  assert(moved.compensationVoucherId);
  assert.equal((await first(`SELECT CONVERT(char(10),scheduled_date,23) AS date FROM dbo.appointments WHERE appointment_id=@0`,
    [pa2.appointment_id])).date, newDay);

  const defaultDay = openDay(29);
  const auto = await fixture('HOANG-EXPIRED', defaultDay, 'MEDICAL', 'BS', true);
  await api('QL', 'post', '/manager/leaves/emergency', 201, { staffUserId: Number(actors.BS.user_id), leaveDate: defaultDay,
    reasonDetail: 'Tự điều phối sau khi hết hạn' });
  await db.query(`
    UPDATE dbo.emergency_leave_reassignments SET customer_deadline_at=DATEADD(minute,-1,SYSDATETIME())
    WHERE appointment_id=@0`, [auto.appointment_id]);
  await managerRepository.processExpiredReassignments();
  assert.equal((await first('SELECT resolution_option FROM dbo.emergency_leave_reassignments WHERE appointment_id=@0',
    [auto.appointment_id])).resolution_option, 'PA1_REPLACE_STAFF');
  await db.query(`UPDATE dbo.customers SET is_postpaid_locked=1,postpaid_locked_at=SYSDATETIME()
    WHERE customer_id=@0`, [pet.customer_id]);
  await notifications.processDueReminders(200);
  await notifications.processDueReminders(200);
  const lockNotices = await first(`
    SELECT COUNT(*) AS total FROM dbo.system_notifications WHERE recipient_user_id=@0 AND notification_type=N'POSTPAID_LOCKED'
      AND reference_id=(SELECT CONCAT(customer_id, ':', CONVERT(char(19), postpaid_locked_at, 126))
        FROM dbo.customers WHERE customer_id=@1)`, [pet.user_id, pet.customer_id]);
  assert.equal(lockNotices.total, 1);
  const notice = await first(`SELECT notification_id FROM dbo.system_notifications
    WHERE recipient_user_id=@0 AND notification_type=N'LT_COUNTER_EMPTY' ORDER BY notification_id DESC`, [actors.QL.user_id]);
  assert(notice);
  for (let i = 0; i < 2; i++) await api('QL', 'patch', `/notifications/${notice.notification_id}/read`, 200);
  const ai = await api(null, 'post', '/ai/chat', 200, { prompt: 'Mèo đang co giật, phải làm gì?' });
  assert.equal(ai.reply, ai.content);
  assert.deepEqual(ai.suggested_services, []);
  console.log('Hoang API smoke passed against backend/database/Animora.sql.');
} finally {
  await db.destroy();
}
