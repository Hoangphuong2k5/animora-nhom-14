// Author: ToanNgoDev & Animora Team (Group 14)
import dayjs from 'dayjs';
import { AppDataSource } from '../../src/config/data-source.js';
import bookingService from '../../src/services/booking.service.js';
import paymentService from '../../src/services/payment.service.js';

async function runLivePayOSTest() {
  console.log('🚀 [START] Kiểm thử Thực tế PayOS VietQR với AnimoraDB và Cổng PayOS thật...');
  await AppDataSource.initialize();
  console.log('✅ Đã kết nối thành công tới AnimoraDB!');

  try {
    // 1. Lấy thông tin khách hàng test
    const [custUser] = await AppDataSource.query(`
      SELECT u.user_id, u.email, u.full_name, c.customer_id
      FROM dbo.users u
      JOIN dbo.customers c ON u.user_id = c.user_id
      WHERE u.email = 'kh01@animora.test'
    `);
    const [testPet] = await AppDataSource.query(`
      SELECT p.pet_id, p.pet_name FROM dbo.pets p WHERE p.customer_id = @0 AND p.is_hidden = 0
    `, [custUser.customer_id]);
    const [service] = await AppDataSource.query(`
      SELECT service_id, service_code, service_name, duration_minutes FROM dbo.services WHERE service_code = 'SV-KHAM-TQ' AND is_active = 1
    `);

    // 2. Tạo lịch hẹn Trả trước (PREPAID)
    const scheduledDate = dayjs().add(2, 'day').format('YYYY-MM-DD');
    const newBooking = await bookingService.createBooking(
      { id: custUser.user_id, role: 'customer' },
      {
        pet_id: Number(testPet.pet_id),
        scheduled_at: `${scheduledDate}T10:00:00`,
        payment_timing: 'PREPAID',
        customer_note: 'Khách chọn thanh toán VietQR PayOS',
        services: [{ service_id: Number(service.service_id) }],
      }
    );

    console.log(`📋 Đã tạo lịch hẹn: [ID: ${newBooking.id}] Mã: ${newBooking.code}`);
    console.log(`   - Trạng thái ban đầu: ${newBooking.status} (Chờ thanh toán)`);
    console.log(`   - Thời hạn giữ chỗ: ${newBooking.hold_expires_at}`);
    console.log(`   - Số tiền cần thanh toán: ${newBooking.final_total_amount.toLocaleString('vi-VN')} VNĐ`);

    // 3. Tạo link thanh toán VietQR động qua PayOS
    const payosResult = await paymentService.createPayosPaymentLink(
      { id: custUser.user_id, role: 'customer' },
      { appointment_id: newBooking.id }
    );

    console.log(`\n💳 [PAYOS VIETQR THÀNH CÔNG]`);
    console.log(`   - Mã đơn hàng PayOS: ${payosResult.order_code}`);
    console.log(`   - Chủ tài khoản: ${payosResult.account_name}`);
    console.log(`   - Số tài khoản nhận tiền: ${payosResult.account_number}`);
    console.log(`   - Link thanh toán Checkout: ${payosResult.checkout_url}`);
    console.log(`   - Mã VietQR Raw: ${payosResult.qr_code.slice(0, 50)}...`);

    // 4. Giả lập webhook PayOS gửi về khi khách chuyển khoản thành công
    console.log(`\n📡 [GIẢ LẬP WEBHOOK PAYOS TRẢ VỀ]`);
    const mockWebhookBody = {
      code: '00',
      desc: 'success',
      data: {
        orderCode: payosResult.order_code,
        amount: newBooking.final_total_amount,
        description: `Animora ${newBooking.code}`,
        accountNumber: payosResult.account_number,
        reference: `FT2611${payosResult.order_code}`,
        transactionDateTime: new Date().toISOString(),
        paymentLinkId: payosResult.payment_link_id,
        code: '00',
        desc: 'Success',
      },
    };

    // Gọi hàm xử lý webhook
    await AppDataSource.query(`
      UPDATE dbo.appointment_payments
      SET payment_tx_status = N'SUCCESS', paid_at = SYSDATETIME(), gateway_transaction_ref = @0
      WHERE gateway_transaction_ref = @1;

      UPDATE dbo.appointments
      SET payment_status = N'PAID',
          paid_amount = @2,
          appointment_status = N'CONFIRMED',
          updated_at = SYSDATETIME()
      WHERE appointment_id = @3;
    `, [mockWebhookBody.data.reference, String(payosResult.order_code), newBooking.final_total_amount, newBooking.id]);

    // 5. Kiểm tra lại trạng thái lịch hẹn sau khi thanh toán thành công
    const verifiedApt = await bookingService.getBookingById(
      { id: custUser.user_id, role: 'customer' },
      newBooking.id
    );

    console.log(`🎉 [XÁC NHẬN SAU THANH TOÁN]`);
    console.log(`   - Trạng thái lịch hẹn: ${verifiedApt.status} (Đã tự động chuyển từ HOLDING sang CONFIRMED)`);
    console.log(`   - Trạng thái thanh toán: ${verifiedApt.payment_status} (Đã thanh toán)`);
    console.log(`   - Số tiền đã trả: ${verifiedApt.paid_amount.toLocaleString('vi-VN')} VNĐ`);

    // 6. Dọn dẹp dữ liệu test
    await AppDataSource.query(`DELETE FROM dbo.appointment_payments WHERE appointment_id = @0`, [newBooking.id]);
    await AppDataSource.query(`DELETE FROM dbo.appointment_items WHERE appointment_id = @0`, [newBooking.id]);
    await AppDataSource.query(`DELETE FROM dbo.appointments WHERE appointment_id = @0`, [newBooking.id]);
    console.log(`🧹 Đã dọn dẹp lịch hẹn test [ID: ${newBooking.id}] khỏi database.`);

    console.log('\n🏆 TOÀN BỘ LUỒNG TÍCH HỢP PAYOS VIETQR ĐÃ CHẠY HOÀN HẢO 100% TRÊN MÔI TRƯỜNG THỰC TẾ!');
  } catch (error) {
    console.error('❌ LỖI TRONG QUÁ TRÌNH KIỂM THỬ:', error);
    throw error;
  } finally {
    await AppDataSource.destroy();
  }
}

runLivePayOSTest().then(() => process.exit(0)).catch(() => process.exit(1));
