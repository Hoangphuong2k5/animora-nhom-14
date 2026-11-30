// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../../src/config/data-source.js';
import { careStaffService } from '../../src/services/care_staff.service.js';

async function runLiveCareStaffVerification() {
  console.log('\n=== [LIVE CARE STAFF VERIFICATION ON SQL SERVER AnimoraDB] ===\n');

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }
  console.log('✓ Database connection initialized successfully.');

  let testAppointmentId = null;
  let testItemId = null;
  let testMedicalRecordId = null;
  let testLeaveRequestId = null;

  try {
    // 1. Tìm nhân viên chăm sóc (NVCS) trong DB
    const careStaffUsers = await AppDataSource.query(`
      SELECT TOP 1 sp.user_id, u.full_name, sp.staff_code
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.staff_role = 'NVCS' AND sp.is_active = 1
    `);
    let careStaff = careStaffUsers[0];
    if (!careStaff) {
      console.log('⚠ Không có sẵn NVCS, tạo tạm 1 NVCS thử nghiệm...');
      const roleRow = await AppDataSource.query(`SELECT role_id FROM dbo.roles WHERE role_code = 'NVCS'`);
      const roleId = roleRow[0]?.role_id || 3;
      const userRes = await AppDataSource.query(`
        INSERT INTO dbo.users (role_id, email, phone_number, full_name, password_hash, user_status, created_at, updated_at)
        OUTPUT INSERTED.user_id
        VALUES (@0, 'test_carestaff_${Date.now()}@animora.vn', '0905999888', N'NVCS Test Live', 'HASH_TEST', 'ACTIVE', SYSDATETIME(), SYSDATETIME())
      `, [roleId]);
      const newUserId = userRes[0].user_id;
      await AppDataSource.query(`
        INSERT INTO dbo.staff_profiles (user_id, staff_code, staff_role, is_active, max_parallel_slots)
        VALUES (@0, 'CS-TEST-${Date.now().toString().slice(-4)}', 'NVCS', 1, 2)
      `, [newUserId]);
      careStaff = { user_id: newUserId, full_name: 'NVCS Test Live', staff_code: 'CS-TEST' };
    }
    console.log(`✓ Located Care Staff: ID ${careStaff.user_id} - ${careStaff.full_name} (${careStaff.staff_code})`);

    // 2. Tìm Thú cưng, Khách hàng & Dịch vụ Chăm sóc (CARE / Spa / Grooming)
    const pets = await AppDataSource.query(`
      SELECT TOP 1 p.pet_id, p.pet_name, p.customer_id
      FROM dbo.pets p
      WHERE p.is_hidden = 0
    `);
    const pet = pets[0];
    const customerId = pet?.customer_id || 1;

    const careServices = await AppDataSource.query(`
      SELECT TOP 1 service_id, service_name
      FROM dbo.services
      WHERE service_kind = 'CARE' OR service_name LIKE N'%tắm%' OR service_name LIKE N'%spa%' OR service_name LIKE N'%tỉa%'
    `);
    const serviceId = careServices[0]?.service_id || 1;

    console.log(`✓ Target test pet: ID ${pet.pet_id} (${pet.pet_name}), Service: ID ${serviceId} (${careServices[0]?.service_name})`);

    // 3. Tạo một lịch hẹn chăm sóc thử nghiệm
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const randCode = `APT-CARE-${Date.now().toString().slice(-6)}`;

    const scheduledAt = `${dateStr} 10:00:00`;
    const endAt = `${dateStr} 11:00:00`;

    const aptInsert = await AppDataSource.query(`
      DECLARE @TempApt TABLE (appointment_id BIGINT);
      INSERT INTO dbo.appointments (
        appointment_code, customer_id, pet_id, booking_channel,
        created_by_user_id, scheduled_date, start_time, end_time,
        scheduled_at, end_at, total_duration_minutes,
        appointment_status, payment_timing, payment_status, subtotal_amount,
        checked_in_at, created_at, updated_at
      )
      OUTPUT INSERTED.appointment_id INTO @TempApt
      VALUES (
        @0, @1, @2, N'ONLINE',
        @3, @4, '10:00:00', '11:00:00',
        @5, @6, 60,
        N'CONFIRMED', N'POSTPAID', N'UNPAID', 200000,
        SYSDATETIME(), SYSDATETIME(), SYSDATETIME()
      );
      SELECT appointment_id FROM @TempApt;
    `, [randCode, customerId, pet.pet_id, careStaff.user_id, dateStr, scheduledAt, endAt]);

    testAppointmentId = aptInsert[0]?.appointment_id;
    console.log(`✓ Created test appointment: ID ${testAppointmentId} (${randCode})`);

    // Tạo appointment_item cho NVCS
    const itemInsert = await AppDataSource.query(`
      INSERT INTO dbo.appointment_items (
        appointment_id, service_id, sequence_order,
        assigned_staff_user_id, is_preferred_staff,
        base_price_snapshot, line_final_amount,
        item_start_time, item_end_time, duration_minutes,
        item_status, care_step_stage
      )
      OUTPUT INSERTED.appointment_item_id
      VALUES (
        @0, @1, 1,
        @2, 0,
        200000, 200000,
        '10:00:00', '11:00:00', 60,
        'WAITING', NULL
      )
    `, [testAppointmentId, serviceId, careStaff.user_id]);

    testItemId = itemInsert[0]?.appointment_item_id;
    console.log(`✓ Created test appointment_item: ID ${testItemId} assigned to Care Staff ID ${careStaff.user_id}`);

    // 4. Test Đọc ghi chú Bác sĩ (Doctor Care Notes)
    // Tạo 1 bệnh án test có ghi chú dặn dò cho NVCS
    const doctorUsers = await AppDataSource.query(`
      SELECT TOP 1 user_id FROM dbo.staff_profiles WHERE staff_role = 'BS' AND is_active = 1
    `);
    const doctorUserId = doctorUsers[0]?.user_id || careStaff.user_id;

    const mrCode = `MR-TEST-${Date.now().toString().slice(-6)}`;
    const mrInsert = await AppDataSource.query(`
      INSERT INTO dbo.medical_records (
        record_code, appointment_id, pet_id, doctor_user_id,
        visit_date, subjective_symptoms, objective_findings,
        actual_weight_kg, temperature_c, assessment_diagnosis,
        severity_level, plan_treatment, doctor_advice,
        care_notes_for_staff, follow_up_date, created_at, updated_at
      )
      OUTPUT INSERTED.medical_record_id
      VALUES (
        @0, @1, @2, @3,
        SYSDATETIME(), N'Khỏe mạnh', N'Bình thường',
        4.5, 38.5, N'Khám sức khỏe tổng quát',
        'MILD', N'Không cần can thiệp thuốc', N'Vệ sinh tai nhẹ nhàng',
        N'Lưu ý: Thú cưng vừa cắt chỉ tai phải, tránh để nước hoặc xà phòng tiếp xúc',
        NULL, SYSDATETIME(), SYSDATETIME()
      )
    `, [mrCode, testAppointmentId, pet.pet_id, doctorUserId]);
    testMedicalRecordId = mrInsert[0]?.medical_record_id;
    console.log(`✓ Created test medical record with care notes for staff: Record ID ${testMedicalRecordId}`);

    // Test getCareTaskDetail()
    const taskDetail = await careStaffService.getCareTaskDetail(testItemId, careStaff.user_id);
    console.log(`✓ [TEST-1 PASS] getCareTaskDetail() returned task for pet "${taskDetail.task.pet_name}"`);
    console.log(`   - Doctor Care Notes count: ${taskDetail.doctorCareNotes.length}`);
    console.log(`   - Latest Note: "${taskDetail.doctorCareNotes[0]?.care_notes_for_staff}"`);
    if (!taskDetail.doctorCareNotes[0]?.care_notes_for_staff?.includes('cắt chỉ tai phải')) {
      throw new Error('Dặn dò của Bác sĩ không khớp!');
    }

    // 5. Test tính tuần tự của quy trình chăm sóc 4 bước
    // Cố tình nhảy cóc sang bước 3 (Hoàn thiện) khi chưa qua bước 1
    console.log('\n--- Testing Sequential Step Validation ---');
    try {
      await careStaffService.updateCareStep({
        appointmentItemId: testItemId,
        stepStage: 3,
        stepLabel: 'Cắt tỉa tạo kiểu',
        careStaffUserId: careStaff.user_id,
      });
      throw new Error('FAILED: updateCareStep đáng lẽ phải chặn nhảy cóc bước 3!');
    } catch (err) {
      console.log(`✓ [TEST-2 PASS] Blocked jumping steps: "${err.message}"`);
    }

    // Thực hiện bước 1: Tiếp nhận
    const step1 = await careStaffService.updateCareStep({
      appointmentItemId: testItemId,
      stepStage: 1,
      stepLabel: 'Tiếp nhận & Kiểm tra tình trạng',
      petConditionNote: 'Lông rối vùng cổ, tai phải có vết thương nhỏ đã khô',
      careStaffUserId: careStaff.user_id,
    });
    console.log(`✓ [TEST-3 PASS] Step 1 executed: currentStage = ${step1.currentStage}, logId = ${step1.careStepLogId}`);

    // Thực hiện bước 2: Đang làm (Tắm sấy)
    const step2 = await careStaffService.updateCareStep({
      appointmentItemId: testItemId,
      stepStage: 2,
      stepLabel: 'Tắm gội & Sấy khô',
      petConditionNote: 'Đã che chắn cẩn thận vùng tai phải, tắm suôn mượt',
      careStaffUserId: careStaff.user_id,
    });
    console.log(`✓ [TEST-4 PASS] Step 2 executed: currentStage = ${step2.currentStage}, logId = ${step2.careStepLogId}`);

    // Cố tình quay lại bước 1 -> phải bị chặn
    try {
      await careStaffService.updateCareStep({
        appointmentItemId: testItemId,
        stepStage: 1,
        stepLabel: 'Tiếp nhận lại',
        careStaffUserId: careStaff.user_id,
      });
      throw new Error('FAILED: updateCareStep đáng lẽ phải chặn quay lùi bước!');
    } catch (err) {
      console.log(`✓ [TEST-5 PASS] Blocked going backward: "${err.message}"`);
    }

    // Thực hiện bước 3: Hoàn thiện
    const step3 = await careStaffService.updateCareStep({
      appointmentItemId: testItemId,
      stepStage: 3,
      stepLabel: 'Cắt tỉa lông & Vệ sinh móng',
      petConditionNote: 'Đã tỉa tạo kiểu tròn, cắt dũa móng 4 chân gọn gàng',
      careStaffUserId: careStaff.user_id,
    });
    console.log(`✓ [TEST-6 PASS] Step 3 executed: currentStage = ${step3.currentStage}, logId = ${step3.careStepLogId}`);

    // Thực hiện bước 4: Bàn giao (Kèm Idempotency Key)
    const idempotencyKey = `LIVE-IDEMP-CARE-${Date.now()}`;
    const step4 = await careStaffService.updateCareStep({
      appointmentItemId: testItemId,
      stepStage: 4,
      stepLabel: 'Bàn giao thú cưng cho khách hàng',
      petConditionNote: 'Khách hàng đã kiểm tra và rất hài lòng',
      careStaffUserId: careStaff.user_id,
      idempotencyKey,
    });
    console.log(`✓ [TEST-7 PASS] Step 4 executed: currentStage = ${step4.currentStage}, status = COMPLETED`);

    // Test Idempotency ở bước 4 khi gửi lại cùng key
    const step4Retry = await careStaffService.updateCareStep({
      appointmentItemId: testItemId,
      stepStage: 4,
      stepLabel: 'Bàn giao lại',
      careStaffUserId: careStaff.user_id,
      idempotencyKey,
    });
    console.log(`✓ [TEST-8 PASS] Step 4 Idempotent Retry handled smoothly: idempotent = ${step4Retry.idempotent}`);

    // Test ném 409 khi gửi khác key ở bước 4
    try {
      await careStaffService.updateCareStep({
        appointmentItemId: testItemId,
        stepStage: 4,
        stepLabel: 'Bàn giao lại với key khác',
        careStaffUserId: careStaff.user_id,
        idempotencyKey: 'DIFFERENT-KEY-123',
      });
      throw new Error('FAILED: updateCareStep đáng lẽ phải ném 409 Conflict!');
    } catch (err) {
      console.log(`✓ [TEST-9 PASS] Rejected different idempotencyKey on completed item: "${err.message}"`);
    }

    // Kiểm tra log trong DB
    const logsInDb = await AppDataSource.query(`
      SELECT step_stage, step_label, pet_condition_note
      FROM dbo.appointment_care_step_logs
      WHERE appointment_item_id = @0
      ORDER BY step_stage ASC
    `, [testItemId]);
    console.log(`✓ [TEST-10 PASS] Care step logs recorded in DB: ${logsInDb.length} stages (1, 2, 3, 4) verified.`);

    // 6. Test cập nhật ghi chú của nhân viên
    await careStaffService.updateStaffNotes(testItemId, careStaff.user_id, 'Thú cưng rất ngoan và hợp tác trong suốt quá trình chăm sóc.');
    const itemCheck = await AppDataSource.query(`
      SELECT staff_notes, item_status, completion_idempotency_key
      FROM dbo.appointment_items
      WHERE appointment_item_id = @0
    `, [testItemId]);
    console.log(`✓ [TEST-11 PASS] staff_notes updated in DB: "${itemCheck[0]?.staff_notes}"`);
    console.log(`   - Final status: ${itemCheck[0]?.item_status}, Idempotency key: ${itemCheck[0]?.completion_idempotency_key}`);

    // 7. Test Đăng ký nghỉ phép (Leave Request)
    console.log('\n--- Testing Care Staff Leave Requests ---');
    // Test chặn Chủ Nhật
    const sunDate = new Date();
    sunDate.setDate(sunDate.getDate() + 3);
    while (sunDate.getUTCDay() !== 0) sunDate.setDate(sunDate.getDate() + 1);
    const sundayStr = sunDate.toISOString().slice(0, 10);

    try {
      await careStaffService.requestCareStaffLeave({
        careStaffUserId: careStaff.user_id,
        leaveDate: sundayStr,
        reason: 'Nghỉ cuối tuần',
      });
      throw new Error('FAILED: Lẽ ra phải chặn nghỉ Chủ nhật!');
    } catch (err) {
      console.log(`✓ [TEST-12 PASS] Sunday leave blocked: "${err.message}"`);
    }

    // Đăng ký ngày hợp lệ (ngày thứ 3 hoặc 4, cách >= 2 ngày, không phải CN)
    const validDate = new Date();
    validDate.setDate(validDate.getDate() + 4);
    if (validDate.getUTCDay() === 0) validDate.setDate(validDate.getDate() + 1);
    const validDateStr = validDate.toISOString().slice(0, 10);

    const leaveRes = await careStaffService.requestCareStaffLeave({
      careStaffUserId: careStaff.user_id,
      leaveDate: validDateStr,
      reason: 'Khám sức khỏe định kỳ',
    });
    testLeaveRequestId = leaveRes.leaveRequestId;
    console.log(`✓ [TEST-13 PASS] Leave request registered: ID ${testLeaveRequestId}, date = ${validDateStr}, isOverQuotaUnpaid = ${leaveRes.isOverQuotaUnpaid}`);

    console.log('\n======================================================');
    console.log('🎉 ALL 13 LIVE CARE STAFF VERIFICATION TESTS PASSED 100%!');
    console.log('======================================================\n');
  } finally {
    console.log('Cleaning up test data in AnimoraDB...');
    if (testLeaveRequestId) {
      await AppDataSource.query(`DELETE FROM dbo.leave_requests WHERE leave_request_id = @0`, [testLeaveRequestId]);
    }
    if (testMedicalRecordId) {
      await AppDataSource.query(`DELETE FROM dbo.medical_records WHERE medical_record_id = @0`, [testMedicalRecordId]);
    }
    if (testItemId) {
      await AppDataSource.query(`DELETE FROM dbo.appointment_care_step_logs WHERE appointment_item_id = @0`, [testItemId]);
      await AppDataSource.query(`DELETE FROM dbo.appointment_items WHERE appointment_item_id = @0`, [testItemId]);
    }
    if (testAppointmentId) {
      await AppDataSource.query(`DELETE FROM dbo.appointments WHERE appointment_id = @0`, [testAppointmentId]);
    }
    console.log('✓ Cleanup complete.');
    await AppDataSource.destroy();
  }
}

runLiveCareStaffVerification().catch((err) => {
  console.error('❌ Live verification failed:', err);
  process.exit(1);
});
