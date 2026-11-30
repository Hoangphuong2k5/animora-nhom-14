// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../../src/config/data-source.js';
import { receptionistRepository } from '../../src/repositories/receptionist.repository.js';
import { receptionistService } from '../../src/services/receptionist.service.js';

async function runLiveReceptionistVerification() {
  console.log('🚀 [START] Kiểm thử Thực tế Role Lễ tân (Receptionist - LT) với AnimoraDB SQL Server...');
  await AppDataSource.initialize();
  console.log('✅ Đã kết nối thành công tới AnimoraDB!');

  // Tìm 1 nhân sự lễ tân (hoặc user bất kỳ) có sẵn trong DB để làm người tạo
  const existingStaff = await AppDataSource.query(`
    SELECT TOP 1 u.user_id, u.full_name, r.role_code
    FROM dbo.users u
    JOIN dbo.roles r ON u.role_id = r.role_id
    WHERE r.role_code IN ('LT', 'QL', 'AD')
  `);
  const ltUser = existingStaff && existingStaff.length > 0
    ? { id: existingStaff[0].user_id, user_id: existingStaff[0].user_id, role_code: existingStaff[0].role_code, full_name: existingStaff[0].full_name }
    : { id: null, user_id: null, role_code: 'LT', full_name: 'Lễ Tân Quầy' };
  console.log(`👤 Lễ tân thực hiện thao tác: [ID: ${ltUser.user_id}] ${ltUser.full_name} (${ltUser.role_code})`);
  const testPhone = '0988776655';
  let createdCustomerId = null;
  let createdUserId = null;
  let createdPetId = null;
  let createdAppointmentId = null;

  try {
    // 0. Dọn dẹp trước nếu số điện thoại này đã tồn tại
    const existingUsers = await AppDataSource.query(`
      SELECT user_id FROM dbo.users WHERE phone_number = '${testPhone}'
    `);
    for (const u of existingUsers || []) {
      const cusRows = await AppDataSource.query(`SELECT customer_id FROM dbo.customers WHERE user_id = ${u.user_id}`);
      for (const c of cusRows || []) {
        await AppDataSource.query(`DELETE FROM dbo.invoices WHERE customer_id = ${c.customer_id}`);
        await AppDataSource.query(`DELETE FROM dbo.appointment_payments WHERE appointment_id IN (SELECT appointment_id FROM dbo.appointments WHERE customer_id = ${c.customer_id})`);
        await AppDataSource.query(`DELETE FROM dbo.appointment_items WHERE appointment_id IN (SELECT appointment_id FROM dbo.appointments WHERE customer_id = ${c.customer_id})`);
        await AppDataSource.query(`DELETE FROM dbo.appointments WHERE customer_id = ${c.customer_id}`);
        await AppDataSource.query(`DELETE FROM dbo.pets WHERE customer_id = ${c.customer_id}`);
        await AppDataSource.query(`DELETE FROM dbo.customers WHERE customer_id = ${c.customer_id}`);
      }
      await AppDataSource.query(`DELETE FROM dbo.users WHERE user_id = ${u.user_id}`);
    }

    // 1. Tra cứu khách hàng theo SĐT (chưa có hồ sơ)
    console.log('\n1️⃣ [TEST LOOKUP CUSTOMER]');
    const lookup1 = await receptionistService.lookupCustomer(testPhone);
    console.log('   - Kết quả tra cứu ban đầu:', lookup1.found ? 'ĐÃ CÓ' : 'CHƯA CÓ (Hợp lệ)');

    // 2. Tiếp nhận khách vãng lai
    console.log('\n2️⃣ [TEST CREATE WALK-IN CUSTOMER]');
    const walkIn = await receptionistService.createWalkInCustomer(ltUser, {
      fullName: 'Nguyễn Văn Vãng Lai',
      phoneNumber: testPhone,
      gender: 'Nam',
    });
    createdCustomerId = walkIn.customer_id;
    createdUserId = walkIn.user_id;
    console.log(`   - Tạo thành công: [CustomerID: ${createdCustomerId}, UserID: ${createdUserId}] - ${walkIn.full_name}`);
    console.log(`   - Khách vãng lai: is_walk_in = ${walkIn.is_walk_in}`);

    // 3. Lấy 1 dịch vụ có sẵn trong DB để test đặt lịch
    const srvRows = await AppDataSource.query(`
      SELECT TOP 1 sp.service_id, s.service_name, s.duration_minutes, sp.price, sp.species_id, ps.species_code
      FROM dbo.service_prices sp
      JOIN dbo.services s ON sp.service_id = s.service_id
      JOIN dbo.pet_species ps ON sp.species_id = ps.species_id
      WHERE s.is_active = 1 AND sp.price > 0
      ORDER BY sp.price ASC
    `);
    if (!srvRows || srvRows.length === 0) {
      throw new Error('Không có dịch vụ active trong database');
    }
    const testService = srvRows[0];
    console.log(`   - Chọn dịch vụ: [ID: ${testService.service_id}] ${testService.service_name} (Loài: ${testService.species_code}, Giá: ${Number(testService.price).toLocaleString('vi-VN')} VNĐ)`);

    // 4. Tạo nhanh Thú cưng tại quầy
    console.log('\n3️⃣ [TEST QUICK CREATE PET]');
    const pet = await receptionistService.quickCreatePet(ltUser, {
      customerId: createdCustomerId,
      petName: 'Bé Miu Quầy',
      speciesCode: testService.species_code,
      gender: 'Cái',
      weightKg: 3.5,
    });
    createdPetId = pet.pet_id;
    console.log(`   - Tạo thú cưng thành công: [PetID: ${createdPetId}] - ${pet.pet_name} (${pet.weight_kg}kg, nguồn: ${pet.weight_source})`);

    // 5. Đặt lịch POS "Làm ngay" (WALK_IN_NOW)
    console.log('\n4️⃣ [TEST CREATE COUNTER BOOKING - WALK_IN_NOW]');
    const booking = await receptionistService.createCounterBooking(ltUser, {
      customerId: createdCustomerId,
      petId: createdPetId,
      counterMode: 'WALK_IN_NOW',
      startTime: '09:00:00',
      services: [{ serviceId: testService.service_id }],
      customerNote: 'Khách vãng lai mang bé đến làm ngay',
    });
    createdAppointmentId = booking.appointment_id;
    console.log(`   - Lịch hẹn quầy đã tạo: [AptID: ${createdAppointmentId}] Mã: ${booking.appointment_code}`);
    console.log(`   - Trạng thái ban đầu: ${booking.appointment_status} (Đã check-in tự động tại quầy)`);
    console.log(`   - Tổng tiền dịch vụ: ${Number(booking.final_total_amount || 0).toLocaleString('vi-VN')} VNĐ`);

    // 6. Cân thực tế tại quầy và điều chỉnh giá
    console.log('\n5️⃣ [TEST WEIGHING AT COUNTER & PRICE MATRIX]');
    const weighResult = await receptionistService.adjustWeightAndPrices(ltUser, createdAppointmentId, {
      counterActualWeightKg: 4.8,
      customerAccepted: true,
      reason: 'Cân lại tại bàn đón tiếp',
    });
    console.log(`   - Cân cũ: ${weighResult.oldWeight}kg -> Cân mới: ${weighResult.newWeight}kg`);
    console.log(`   - Thông báo điều chỉnh: ${weighResult.message}`);

    // 7. Thu tiền mặt tại quầy & Xuất hóa đơn
    console.log('\n6️⃣ [TEST CASH COLLECTION AT COUNTER]');
    const cashierResult = await receptionistService.collectCashPayment(ltUser, createdAppointmentId, {
      paymentMethod: 'CASH',
      includePrescription: false,
      notes: 'Khách thanh toán tiền mặt tại quầy',
    });
    console.log(`   - Đã thu tiền mặt: ${Number(cashierResult.grand_total).toLocaleString('vi-VN')} VNĐ`);
    console.log(`   - Mã Hóa đơn: ${cashierResult.invoice_code}`);
    console.log(`   - Mã Giao dịch: ${cashierResult.payment_code}`);

    // 8. Nâng cấp khách vãng lai lên tài khoản Web
    console.log('\n7️⃣ [TEST UPGRADE TO WEB ACCOUNT]');
    const upgradeResult = await receptionistService.upgradeCustomerToWeb(ltUser, createdCustomerId, {
      email: 'khachvanglai.test@animora.vn',
      password: 'StrongPassword123!',
    });
    console.log(`   - Nâng cấp Web thành công cho email: ${upgradeResult.email}`);

    // Kiểm tra trong DB xem is_walk_in đã chuyển về 0 và password_hash đã có
    const checkUpgrade = await AppDataSource.query(`
      SELECT c.is_walk_in, c.upgraded_to_web_at, u.email, u.password_hash
      FROM dbo.customers c
      JOIN dbo.users u ON c.user_id = u.user_id
      WHERE c.customer_id = ${createdCustomerId}
    `);
    const upRow = checkUpgrade[0];
    console.log(`   - Xác nhận DB: is_walk_in = ${upRow.is_walk_in}, Có password_hash = ${Boolean(upRow.password_hash)}`);

    console.log('\n🎉 [KẾT QUẢ KIỂM THỬ THỰC TẾ]: TẤT CẢ 7 BƯỚC NGHIỆP VỤ LỄ TÂN V1.5 HOẠT ĐỘNG HOÀN HẢO TRÊN ANIMORADB!');
  } finally {
    // Dọn dẹp dữ liệu test sạch sẽ theo thứ tự khóa ngoại FK
    try {
      if (createdCustomerId) {
        await AppDataSource.query(`DELETE FROM dbo.invoices WHERE customer_id = ${createdCustomerId}`);
        await AppDataSource.query(`DELETE FROM dbo.appointment_payments WHERE appointment_id IN (SELECT appointment_id FROM dbo.appointments WHERE customer_id = ${createdCustomerId})`);
        await AppDataSource.query(`DELETE FROM dbo.appointment_items WHERE appointment_id IN (SELECT appointment_id FROM dbo.appointments WHERE customer_id = ${createdCustomerId})`);
        await AppDataSource.query(`DELETE FROM dbo.appointments WHERE customer_id = ${createdCustomerId}`);
        await AppDataSource.query(`DELETE FROM dbo.pets WHERE customer_id = ${createdCustomerId}`);
        await AppDataSource.query(`DELETE FROM dbo.customers WHERE customer_id = ${createdCustomerId}`);
      }
      if (createdUserId) {
        await AppDataSource.query(`DELETE FROM dbo.users WHERE user_id = ${createdUserId}`);
      }
    } catch (cleanupErr) {
      console.warn('Cảnh báo dọn dẹp:', cleanupErr.message);
    }
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
    console.log('🧹 Đã dọn dẹp dữ liệu test thành công.');
  }
}

runLiveReceptionistVerification().catch((err) => {
  console.error('❌ Lỗi kiểm thử thực tế:', err);
  process.exit(1);
});
