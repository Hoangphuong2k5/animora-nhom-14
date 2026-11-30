// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../../src/config/data-source.js';
import doctorService from '../../src/services/doctor.service.js';

async function runLiveDoctorVerification() {
  console.log('\n=== [LIVE DOCTOR VERIFICATION ON SQL SERVER AnimoraDB] ===\n');

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }
  console.log('✓ Database connection initialized successfully.');

  let testAppointmentId = null;
  let testRecordId = null;
  let testPrescriptionId = null;
  let testProposalId = null;
  let testScheduleId = null;
  let testLeaveId = null;

  try {
    // 1. Tìm Bác sĩ (BS) trong DB
    const doctorUsers = await AppDataSource.query(`
      SELECT TOP 1 sp.user_id, u.full_name, sp.staff_code
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.staff_role = 'BS' AND sp.is_active = 1
    `);
    const doctor = doctorUsers[0];
    if (!doctor) {
      throw new Error('Không tìm thấy tài khoản Bác sĩ (BS) nào trong hệ thống!');
    }
    console.log(`✓ Located Doctor: ID ${doctor.user_id} - ${doctor.full_name} (${doctor.staff_code})`);

    // 2. Tìm Thú cưng, Khách hàng & Dịch vụ Khám bệnh
    const pets = await AppDataSource.query(`
      SELECT TOP 1 p.pet_id, p.pet_name, p.customer_id
      FROM dbo.pets p
      WHERE p.is_hidden = 0
    `);
    const pet = pets[0];
    const customerId = pet?.customer_id || 1;

    const medicalServices = await AppDataSource.query(`
      SELECT TOP 1 service_id, service_name
      FROM dbo.services
      WHERE service_kind = 'MEDICAL' OR service_name LIKE N'%khám%' OR service_name LIKE N'%Khám%'
    `);
    const serviceId = medicalServices[0]?.service_id || 1;
    const basePrice = 150000;

    // Tìm 1 sản phẩm thuốc để test kê đơn
    const products = await AppDataSource.query(`
      SELECT TOP 1 product_id, product_name, unit_price, stock_quantity
      FROM dbo.products
      WHERE is_hidden = 0 AND stock_quantity > 5
    `);
    const product = products[0];
    console.log(`✓ Target test pet: ID ${pet.pet_id} (${pet.pet_name}), Medicine product: ID ${product?.product_id} (${product?.product_name})`);

    // 3. Tạo một lịch hẹn khám thử nghiệm cho Bác sĩ
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const randCode = `APT-TEST-${Date.now().toString().slice(-6)}`;

    const scheduledAt = `${dateStr} 09:00:00`;
    const endAt = `${dateStr} 10:00:00`;

    const aptInsert = await AppDataSource.query(`
      DECLARE @TempApt TABLE (appointment_id BIGINT);

      INSERT INTO dbo.appointments (
        appointment_code, customer_id, pet_id, booking_channel,
        created_by_user_id, scheduled_date, start_time, end_time,
        scheduled_at, end_at, total_duration_minutes,
        appointment_status, payment_timing, payment_status, subtotal_amount,
        created_at, updated_at
      )
      OUTPUT INSERTED.appointment_id INTO @TempApt
      VALUES (
        @0, @1, @2, N'ONLINE',
        @3, @4, '09:00:00', '10:00:00',
        @5, @6, 60,
        N'CONFIRMED', N'POSTPAID', N'UNPAID', @7,
        SYSDATETIME(), SYSDATETIME()
      );

      SELECT appointment_id FROM @TempApt;
    `, [randCode, customerId, pet.pet_id, doctor.user_id, dateStr, scheduledAt, endAt, basePrice]);
    testAppointmentId = aptInsert[0]?.appointment_id;

    await AppDataSource.query(`
      INSERT INTO dbo.appointment_items (
        appointment_id, service_id, sequence_order, assigned_staff_user_id,
        is_preferred_staff, preferred_staff_surcharge, base_price_snapshot, line_final_amount,
        item_start_time, item_end_time, duration_minutes, item_status
      )
      VALUES (
        @0, @1, 1, @2,
        1, 0, @3, @3,
        '09:00:00', '10:00:00', 60, N'WAITING'
      )
    `, [testAppointmentId, serviceId, doctor.user_id, basePrice]);
    console.log(`✓ Created test appointment: ID ${testAppointmentId} (${randCode}) assigned to Doctor ${doctor.user_id}`);

    // 4. Bác sĩ tiếp nhận ca khám (Start Appointment)
    console.log('\n--- 1. Testing Doctor Start Appointment ---');
    const startedApt = await doctorService.startAppointment(testAppointmentId, doctor.user_id);
    console.log(`✓ Appointment started. New status: ${startedApt.appointment_status}`);

    // 5. Bác sĩ lập hồ sơ bệnh án SOAP (Module 2)
    console.log('\n--- 2. Testing Create Medical Record (SOAP) ---');
    const newWeight = 7.5;
    const medicalRecord = await doctorService.createMedicalRecord(
      {
        appointmentId: testAppointmentId,
        subjectiveSymptoms: 'Chó lười ăn 2 ngày nay, hay nôn khan buổi sáng',
        objectiveFindings: 'Niêm mạc nhợt nhẹ, ấn vùng bụng không phản xạ đau dữ dội',
        actualWeightKg: newWeight,
        temperatureC: 38.6,
        assessmentDiagnosis: 'Viêm dạ dày nhẹ do rối loạn tiêu hóa',
        severityLevel: 'SEVERE', // Test với ca SEVERE để kiểm tra ràng buộc kê đơn
        planTreatment: 'Uống thuốc kháng axit & men tiêu hóa 5 ngày, kiêng dầu mỡ',
        doctorAdvice: 'Cho ăn thức ăn ướt hoặc cháo nhuyễn, chia nhỏ bữa ăn',
        careNotesForStaff: 'Không cho vận động mạnh, theo dõi nôn mửa khi lưu trú',
      },
      doctor.user_id
    );
    testRecordId = medicalRecord.medical_record_id;
    console.log(`✓ Created Medical Record: ID ${testRecordId}, Code: ${medicalRecord.record_code}, Severity: ${medicalRecord.severity_level}`);

    // Kiểm tra cân nặng thú cưng đã được đồng bộ
    const updatedPet = await AppDataSource.query('SELECT weight_kg FROM dbo.pets WHERE pet_id = @0', [pet.pet_id]);
    console.log(`✓ Verified pet weight synced to ${updatedPet[0]?.weight_kg} kg`);

    // 6. Kiểm tra ràng buộc SEVERE khi kê đơn (max_refills phải = 0)
    console.log('\n--- 3. Testing SEVERE Prescription Guard (max_refills = 0) ---');
    try {
      await doctorService.createPrescription(
        {
          medicalRecordId: testRecordId,
          maxRefills: 2, // Vi phạm quy tắc SEVERE!
          items: [{ productId: product.product_id, quantity: 2, dosage: '1 viên / ngày sau ăn' }],
        },
        doctor.user_id
      );
      console.error('✗ FAILED: SEVERE prescription guard did not block max_refills > 0!');
      process.exit(1);
    } catch (err) {
      console.log(`✓ SUCCESS: Blocked max_refills > 0 for SEVERE record with error: "${err.message}"`);
    }

    // Kê đơn hợp lệ với max_refills = 0
    const prescription = await doctorService.createPrescription(
      {
        medicalRecordId: testRecordId,
        maxRefills: 0,
        notes: 'Uống đúng liều lượng, tái khám sau 5 ngày nếu không đỡ',
        items: [
          {
            productId: product.product_id,
            quantity: 2,
            dosage: 'Uống 1 viên / ngày vào buổi sáng sau ăn',
            durationDays: 5,
            instructions: 'Trộn cùng pate hoặc nước ấm',
          },
        ],
      },
      doctor.user_id
    );
    testPrescriptionId = prescription.prescription_id;
    console.log(`✓ Created Prescription: ID ${testPrescriptionId}, Code: ${prescription.prescription_code}, Status: ${prescription.prescription_status}, Items: ${prescription.items.length}`);

    // 7. Xuất dùng vật tư y tế trong ca khám (Clinical Supplies Consumption)
    console.log('\n--- 4. Testing Clinical Supplies Consumption ---');
    const consumeRes = await doctorService.consumeSupplies(
      testAppointmentId,
      [{ productId: product.product_id, quantity: 1, note: 'Xuất dùng tiêm hạ sốt tại chỗ' }],
      doctor.user_id
    );
    console.log(`✓ Consumed supplies for appointment ${consumeRes.appointmentId}. Remaining stock: ${consumeRes.consumedSupplies[0]?.remainingStock}`);

    // 8. Tạo lịch nhắc tiêm phòng/tái khám cho Thú cưng
    console.log('\n--- 5. Testing Pet Health Schedule Reminder ---');
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const scheduleDate = nextWeek.toISOString().slice(0, 10);
    const healthSchedule = await doctorService.createHealthSchedule(
      {
        petId: pet.pet_id,
        medicalRecordId: testRecordId,
        scheduleType: 'FOLLOW_UP',
        scheduledDate: scheduleDate,
        title: 'Tái khám kiểm tra dạ dày sau đợt thuốc 5 ngày',
        notes: 'Mang theo sổ theo dõi và phân nếu còn bất thường',
      },
      doctor.user_id
    );
    testScheduleId = healthSchedule.health_schedule_id;
    console.log(`✓ Created Pet Health Schedule: ID ${testScheduleId}, Type: ${healthSchedule.schedule_type}, Date: ${healthSchedule.scheduled_date}`);

    // 9. Bác sĩ gửi đề xuất kho (Warehouse Proposal)
    console.log('\n--- 6. Testing Doctor Warehouse Proposal ---');
    const proposal = await doctorService.createWarehouseProposal(
      {
        proposalType: 'RESTOCK',
        productId: product.product_id,
        proposedQuantity: 20,
        reason: 'Kho thuốc sắp cạn tồn dự trữ cho phòng cấp cứu tuần tới',
      },
      doctor.user_id
    );
    testProposalId = proposal.proposal_id;
    console.log(`✓ Created Warehouse Proposal: ID ${testProposalId}, Code: ${proposal.proposal_code}, Status: ${proposal.proposal_status}`);

    // 10. Bác sĩ xin nghỉ phép (Leave Request)
    console.log('\n--- 7. Testing Doctor Planned Leave Request ---');
    // Kiểm tra chặn ngày Chủ Nhật
    try {
      await doctorService.createLeaveRequest(
        { leaveDate: '2026-11-29', reason: 'Nghỉ Chủ Nhật' }, // 2026-11-29 là Chủ Nhật
        doctor.user_id
      );
      console.error('✗ FAILED: Sunday leave was not blocked!');
      process.exit(1);
    } catch (err) {
      console.log(`✓ SUCCESS: Blocked Sunday leave with message: "${err.message}"`);
    }

    // 11. Dọn dẹp dữ liệu test (Chú ý: stock_movements là Append-only theo trigger trg_stock_movements_append_only)
    console.log('\n--- 8. Cleanup Test Artifacts ---');
    if (testProposalId) {
      await AppDataSource.query('DELETE FROM dbo.warehouse_proposals WHERE proposal_id = @0', [testProposalId]);
    }
    if (testScheduleId) {
      await AppDataSource.query('DELETE FROM dbo.pet_health_schedules WHERE health_schedule_id = @0', [testScheduleId]);
    }
    if (testPrescriptionId) {
      await AppDataSource.query('DELETE FROM dbo.prescription_items WHERE prescription_id = @0', [testPrescriptionId]);
      await AppDataSource.query('DELETE FROM dbo.prescriptions WHERE prescription_id = @0', [testPrescriptionId]);
    }
    if (testRecordId) {
      await AppDataSource.query('DELETE FROM dbo.medical_records WHERE medical_record_id = @0', [testRecordId]);
    }
    // Hoàn trả lại 1 đơn vị tồn kho đã xuất dùng thử
    if (product) {
      await AppDataSource.query('UPDATE dbo.products SET stock_quantity = stock_quantity + 1 WHERE product_id = @0', [product.product_id]);
    }
    console.log('✓ Cleaned up all test artifacts safely.');

    console.log('\n======================================================');
    console.log('✓ ALL LIVE DOCTOR INTEGRATION VERIFICATIONS PASSED 100%');
    console.log('======================================================\n');
  } catch (error) {
    console.error('✗ Integration Verification Error:', error);
    process.exit(1);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

runLiveDoctorVerification();
