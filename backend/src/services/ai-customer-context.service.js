import { AppDataSource } from '../config/data-source.js';
import logger from '../utils/logger.js';

const APPOINTMENT_STATUS_VI = {
  HOLDING: 'Đang giữ chỗ thanh toán',
  PENDING_PAYMENT: 'Chờ thanh toán',
  CONFIRMED: 'Đã xác nhận',
  CHECKED_IN: 'Đã check-in tại quầy',
  IN_PROGRESS: 'Đang thực hiện',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Không đến',
  NEEDS_REASSIGNMENT: 'Cần điều phối nhân sự mới',
};

const ORDER_STATUS_VI = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang chuẩn bị hàng',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Đã hoàn trả',
};

const PAYMENT_STATUS_VI = {
  PAID: 'Đã thanh toán',
  UNPAID: 'Chưa thanh toán',
  PARTIAL_FEE: 'Đã giữ phí hủy 30%',
  REFUNDED: 'Đã hoàn tiền',
};

function formatVnd(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return '0đ';
  return `${Math.round(num).toLocaleString('vi-VN')}đ`;
}

/**
 * AiCustomerContextService — Chỉ nạp ngữ cảnh riêng thuộc về chính khách hàng đã xác thực JWT (ABAC).
 * Tuyệt đối không đưa PII (SĐT, email, địa chỉ, mật khẩu) hay chỉ định thuốc kê đơn vào prompt.
 */
export class AiCustomerContextService {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async getCustomerContext({ userId, selectedPetId = null, currentPage = null } = {}) {
    const uid = Number(userId);
    if (
      !Number.isInteger(uid) ||
      uid <= 0 ||
      !this.dataSource?.isInitialized ||
      typeof this.dataSource?.query !== 'function'
    ) {
      return null;
    }

    try {
      const custRows = await this.dataSource.query(
        `SELECT TOP 1 c.customer_id, c.is_postpaid_locked,
                (SELECT COUNT(1) FROM dbo.customer_violations cv
                 WHERE cv.customer_id = c.customer_id AND cv.is_reverted = 0) AS active_violations
         FROM dbo.customers c
         INNER JOIN dbo.users u ON u.user_id = c.user_id
         INNER JOIN dbo.roles r ON r.role_id = u.role_id
         WHERE c.user_id = @0
           AND r.role_code = N'KH'
           AND u.account_status = N'ACTIVE'`,
        [uid]
      );
      const customer = custRows?.[0];
      if (!customer) return null;

      const customerId = Number(customer.customer_id);
      const [pets, appointments, orders, vouchers, prescriptions] = await Promise.all([
        this.dataSource.query(
          `SELECT TOP 10
                  p.pet_id, p.pet_name, p.weight_kg, p.allergies, p.neutered_status,
                  ps.species_code, ps.species_name, pb.breed_name,
                  (SELECT TOP 1 CONCAT(phs.title, N' (hạn nhắc: ', CONVERT(VARCHAR(10), phs.next_due_date, 23), N')')
                   FROM dbo.pet_health_schedules phs
                   WHERE phs.pet_id = p.pet_id AND phs.next_due_date IS NOT NULL
                   ORDER BY phs.next_due_date ASC) AS next_health_reminder
           FROM dbo.pets p
           LEFT JOIN dbo.pet_species ps ON ps.species_id = p.species_id
           LEFT JOIN dbo.pet_breeds pb ON pb.breed_id = p.breed_id
           WHERE p.customer_id = @0 AND p.is_hidden = 0
           ORDER BY p.pet_id ASC`,
          [customerId]
        ),
        this.dataSource.query(
          `SELECT TOP 4
                  a.appointment_id, a.appointment_code, a.pet_id, p.pet_name,
                  CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
                  CONVERT(VARCHAR(5), a.start_time, 108) AS start_time,
                  a.appointment_status, a.payment_status, a.payment_timing, a.final_total_amount,
                  (SELECT STRING_AGG(s.service_name, N', ') WITHIN GROUP (ORDER BY ai.sequence_order ASC)
                   FROM dbo.appointment_items ai
                   INNER JOIN dbo.services s ON s.service_id = ai.service_id
                   WHERE ai.appointment_id = a.appointment_id AND ai.item_status <> N'CANCELLED') AS service_names
           FROM dbo.appointments a
           LEFT JOIN dbo.pets p ON p.pet_id = a.pet_id
           WHERE a.customer_id = @0
             AND a.appointment_status <> N'HOLD_EXPIRED'
           ORDER BY a.scheduled_date DESC, a.appointment_id DESC`,
          [customerId]
        ),
        this.dataSource.query(
          `SELECT TOP 3
                  o.shop_order_id, o.order_code, o.order_status, o.payment_status,
                  o.total_amount, CONVERT(VARCHAR(10), o.created_at, 23) AS order_date
           FROM dbo.shop_orders o
           WHERE o.customer_id = @0
           ORDER BY o.created_at DESC, o.shop_order_id DESC`,
          [customerId]
        ),
        this.dataSource.query(
          `SELECT TOP 5
                  v.voucher_code, v.voucher_name, v.voucher_scope, v.discount_type,
                  v.discount_value, v.min_order_amount,
                  CONVERT(VARCHAR(10), v.end_at, 23) AS end_date
           FROM dbo.user_vouchers uv
           INNER JOIN dbo.vouchers v ON v.voucher_id = uv.voucher_id
           WHERE uv.customer_id = @0
             AND uv.voucher_status = N'UNUSED'
             AND v.is_active = 1
             AND v.end_at >= SYSDATETIME()
           ORDER BY v.end_at ASC`,
          [customerId]
        ),
        this.dataSource.query(
          `SELECT TOP 4
                  pr.prescription_code, p.pet_name,
                  (pr.max_refills - pr.used_refills) AS remaining_refills,
                  CONVERT(VARCHAR(10), pr.valid_until, 23) AS valid_until
           FROM dbo.prescriptions pr
           LEFT JOIN dbo.pets p ON p.pet_id = pr.pet_id
           WHERE pr.customer_id = @0
             AND pr.prescription_status = N'ACTIVE'
             AND pr.max_refills > pr.used_refills
             AND (pr.valid_until IS NULL OR pr.valid_until >= SYSDATETIME())
           ORDER BY pr.prescription_id DESC`,
          [customerId]
        ),
      ]);

      const petList = Array.isArray(pets) ? pets : [];
      const apptList = Array.isArray(appointments) ? appointments : [];
      const orderList = Array.isArray(orders) ? orders : [];
      const voucherList = Array.isArray(vouchers) ? vouchers : [];
      const rxList = Array.isArray(prescriptions) ? prescriptions : [];

      const activePet =
        selectedPetId !== null && selectedPetId !== undefined
          ? petList.find((p) => Number(p.pet_id) === Number(selectedPetId)) || null
          : null;

      const lines = ['=== NGỮ CẢNH RIÊNG CỦA KHÁCH HÀNG ĐANG ĐĂNG NHẬP (BẢO MẬT ABAC) ==='];
      if (currentPage) {
        lines.push(`- Trang khách hàng đang mở: ${currentPage}`);
      }
      lines.push(
        `- Trạng thái thanh toán Trả sau: ${
          customer.is_postpaid_locked
            ? `Đang tạm khóa trả sau (có ${Number(customer.active_violations || 0)} vi phạm đang tính; tự mở sau 2 ca trả trước hoàn thành).`
            : `Bình thường (đang ghi nhận ${Number(customer.active_violations || 0)} vi phạm).`
        }`
      );

      if (activePet) {
        lines.push(
          `- Bé khách đang chọn hỏi: ${activePet.pet_name} (${activePet.species_name || 'Thú cưng'}${
            activePet.breed_name ? ` - ${activePet.breed_name}` : ''
          }, ${activePet.weight_kg ?? '?'} kg${
            activePet.allergies ? `, Dị ứng: ${activePet.allergies}` : ', Không dị ứng'
          }${activePet.next_health_reminder ? `, Lịch y tế: ${activePet.next_health_reminder}` : ''})`
        );
      }

      if (petList.length > 0) {
        lines.push('- Danh sách thú cưng của khách:');
        for (const p of petList) {
          lines.push(
            `  • ${p.pet_name} (${p.species_name || 'Thú cưng'}${p.breed_name ? `/${p.breed_name}` : ''}, ${
              p.weight_kg ?? '?'
            } kg${p.allergies ? `, dị ứng: ${p.allergies}` : ''}${
              p.next_health_reminder ? `, nhắc lịch: ${p.next_health_reminder}` : ''
            })`
          );
        }
      } else {
        lines.push('- Khách chưa tạo hồ sơ thú cưng nào trên hệ thống.');
      }

      if (apptList.length > 0) {
        lines.push('- Lịch hẹn gần nhất / sắp tới của khách:');
        for (const a of apptList) {
          const stVi = APPOINTMENT_STATUS_VI[String(a.appointment_status || '').toUpperCase()] || a.appointment_status;
          const payVi = PAYMENT_STATUS_VI[String(a.payment_status || '').toUpperCase()] || a.payment_status;
          lines.push(
            `  • Mã ${a.appointment_code}: bé ${a.pet_name || 'cưng'} — ${a.service_names || 'Dịch vụ'} lúc ${
              a.start_time || ''
            } ngày ${a.scheduled_date || ''} (${stVi}, ${payVi}, tổng ${formatVnd(a.final_total_amount)})`
          );
        }
      }

      if (orderList.length > 0) {
        lines.push('- Đơn hàng Cửa hàng gần nhất của khách:');
        for (const o of orderList) {
          const ordSt = ORDER_STATUS_VI[String(o.order_status || '').toUpperCase()] || o.order_status;
          const payVi = PAYMENT_STATUS_VI[String(o.payment_status || '').toUpperCase()] || o.payment_status;
          lines.push(
            `  • Đơn ${o.order_code} (${o.order_date || ''}): ${ordSt}, ${payVi}, tổng ${formatVnd(o.total_amount)}`
          );
        }
      }

      if (voucherList.length > 0) {
        lines.push('- Voucher chưa dùng của khách:');
        for (const v of voucherList) {
          const discText =
            String(v.discount_type).toUpperCase() === 'PERCENTAGE'
              ? `giảm ${Number(v.discount_value || 0)}%`
              : `giảm ${formatVnd(v.discount_value)}`;
          lines.push(
            `  • Mã ${v.voucher_code} (${v.voucher_name}): ${discText}, đơn từ ${formatVnd(
              v.min_order_amount
            )}, HSD ${v.end_date}`
          );
        }
      }

      if (rxList.length > 0) {
        lines.push('- Đơn thuốc BS còn lượt mua lại Online (chỉ nêu trạng thái lượt mua, không tự tư vấn đổi thuốc):');
        for (const rx of rxList) {
          lines.push(
            `  • ${rx.prescription_code} (bé ${rx.pet_name || 'cưng'}): còn ${rx.remaining_refills} lượt mua lại đến ${
              rx.valid_until || 'khi hết hạn'
            }`
          );
        }
      }

      lines.push(
        '- Quy tắc riêng tư: Chỉ dùng dữ liệu trên để trả lời cho chính khách đang đăng nhập khi được hỏi; không bịa đặt thông tin không có trong danh sách.'
      );

      return {
        customerId,
        activePet,
        pets: petList,
        appointments: apptList,
        orders: orderList,
        vouchers: voucherList,
        prescriptions: rxList,
        contextPrompt: lines.join('\n'),
      };
    } catch (error) {
      logger.warn('AiCustomerContextService skipped due to query error', {
        message: error.message,
      });
      return null;
    }
  }
}

const defaultAiCustomerContextService = new AiCustomerContextService();
export { defaultAiCustomerContextService };
export default defaultAiCustomerContextService;
