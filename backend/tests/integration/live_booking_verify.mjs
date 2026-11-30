// Author: ToanNgoDev & Animora Team (Group 14)
import dayjs from 'dayjs';
import { AppDataSource } from '../../src/config/data-source.js';
import bookingService from '../../src/services/booking.service.js';

async function runLiveVerification() {
  console.log('🚀 [START] Kiểm thử Thực tế Phân hệ Đặt lịch Online trên AnimoraDB (SQL Server)...');
  await AppDataSource.initialize();
  console.log('✅ Đã kết nối thành công tới AnimoraDB!');

  try {
    // 1. Tìm tài khoản khách hàng mẫu
    const [custUser] = await AppDataSource.query(`
      SELECT u.user_id, u.email, u.full_name, c.customer_id, c.is_postpaid_locked
      FROM dbo.users u
      JOIN dbo.customers c ON u.user_id = c.user_id
      WHERE u.email = 'kh01@animora.test'
    `);
    if (!custUser) {
      throw new Error('Không tìm thấy tài khoản kh01@animora.test trong DB');
    }
    console.log(`👤 Khách hàng test: [ID: ${custUser.user_id}] ${custUser.full_name} (${custUser.email}) - Postpaid Locked: ${custUser.is_postpaid_locked}`);

    // 2. Tìm thú cưng của khách
    const pets = await AppDataSource.query(`
      SELECT p.pet_id, p.pet_name, s.species_name, p.weight_kg
      FROM dbo.pets p
      JOIN dbo.pet_species s ON p.species_id = s.species_id
      WHERE p.customer_id = @0 AND p.is_hidden = 0
    `, [custUser.customer_id]);
    if (!pets || pets.length === 0) {
      throw new Error('Khách hàng chưa có thú cưng nào trong DB');
    }
    const testPet = pets[0];
    console.log(`🐾 Thú cưng test: [ID: ${testPet.pet_id}] ${testPet.pet_name} (${testPet.species_name}, ${testPet.weight_kg}kg)`);

    // 3. Tìm dịch vụ mẫu (1 CARE, 1 MEDICAL)
    const services = await AppDataSource.query(`
      SELECT service_id, service_code, service_name, service_kind, duration_minutes
      FROM dbo.services
      WHERE service_code IN ('SV-TAM', 'SV-KHAM-TQ') AND is_active = 1
    `);
    console.log(`🛠️ Dịch vụ test:`, services.map(s => `${s.service_code} (${s.service_kind}, ${s.duration_minutes}p)`).join(' + '));

    // 4. Chọn thời gian đặt hẹn: 3 ngày sau, lúc 09:00:00 (Khung sáng 08:00 - 12:00)
    const scheduledDate = dayjs().add(3, 'day').format('YYYY-MM-DD');
    const scheduledAt = `${scheduledDate}T09:00:00`;

    console.log(`📅 Khung giờ đặt lịch: ${scheduledAt} (Gói nối tiếp 2 dịch vụ)`);

    // 5. Tạo lịch hẹn Online
    const bookingPayload = {
      pet_id: Number(testPet.pet_id),
      scheduled_at: scheduledAt,
      payment_timing: 'POSTPAID',
      customer_note: 'Bé hơi sợ nước, xin nhẹ tay',
      services: services.map(s => ({
        service_id: Number(s.service_id),
      })),
    };

    const newBooking = await bookingService.createBooking(
      { id: custUser.user_id, role: 'customer' },
      bookingPayload
    );

    console.log(`🎉 [TẠO THÀNH CÔNG] Lịch hẹn ID: ${newBooking.id}, Mã: ${newBooking.code}`);
    console.log(`   - Trạng thái: ${newBooking.status}`);
    console.log(`   - Hình thức thanh toán: ${newBooking.payment_timing}`);
    console.log(`   - Tổng tiền: ${newBooking.final_total_amount.toLocaleString('vi-VN')} VNĐ`);
    console.log(`   - Thời gian: ${newBooking.start_time} -> ${newBooking.end_time} (${newBooking.total_duration_minutes} phút)`);
    console.log(`   - Các dòng dịch vụ & Nhân sự được tự gán:`);
    for (const item of newBooking.services) {
      console.log(`     * STT ${item.sequence_order}: ${item.service_name} (${item.service_kind}) | Slot: ${item.item_start_time} -> ${item.item_end_time} | Nhân sự: ${item.staff_name} (${item.staff_code}) | Giá: ${item.line_final_amount.toLocaleString('vi-VN')}đ`);
    }

    // 6. Kiểm tra xem danh sách lịch hẹn của khách
    const myBookings = await bookingService.listBookings(
      { id: custUser.user_id, role: 'customer' },
      { page: 1, limit: 5 }
    );
    console.log(`📋 [DANH SÁCH LỊCH HẸN KHÁCH] Tổng cộng: ${myBookings.totalItems} lịch hẹn`);

    // 7. Kiểm tra chi tiết lịch hẹn
    const detail = await bookingService.getBookingById(
      { id: custUser.user_id, role: 'customer' },
      newBooking.id
    );
    console.log(`🔍 [CHI TIẾT LỊCH HẸN] Khách: ${detail.customer?.full_name}, Thú cưng: ${detail.pet?.name}`);

    // 8. Hủy lịch hẹn
    const cancelRes = await bookingService.cancelBooking(
      { id: custUser.user_id, role: 'customer' },
      newBooking.id,
      { reason: 'Bận đột xuất, xin hủy lịch' }
    );
    console.log(`🚫 [HỦY LỊCH HẸN] Trạng thái sau hủy: ${cancelRes.booking.status}, Phí phạt: ${cancelRes.cancel_fee}đ`);

    // 9. Dọn dẹp dữ liệu test để không ảnh hưởng dữ liệu thực tế
    await AppDataSource.query(`DELETE FROM dbo.appointment_items WHERE appointment_id = @0`, [newBooking.id]);
    await AppDataSource.query(`DELETE FROM dbo.appointments WHERE appointment_id = @0`, [newBooking.id]);
    console.log(`🧹 Đã dọn dẹp lịch hẹn test [ID: ${newBooking.id}] khỏi database.`);

    console.log('\n🏆 TẤT CẢ KIỂM THỬ PHÂN HỆ ĐẶT LỊCH ONLINE TRÊN DB THỰC TẾ ĐỀU HOÀN THÀNH XUẤT SẮC!');
  } catch (error) {
    console.error('❌ LỖI TRONG QUÁ TRÌNH KIỂM THỬ:', error);
    throw error;
  } finally {
    await AppDataSource.destroy();
  }
}

runLiveVerification().then(() => process.exit(0)).catch(() => process.exit(1));
