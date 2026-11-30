// Author: ToanNgoDev & Animora Team (Group 14)
import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';

const generateUserCode = () => `USR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
const generatePetCode = () => `PET-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
const generateAppointmentCode = (dateStr) => {
  const d = dateStr ? dayjs(dateStr).format('YYYYMMDD') : dayjs().format('YYYYMMDD');
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BKG-${d}-${rnd}`;
};
const generateInvoiceCode = () => `INV-${dayjs().format('YYYYMMDD')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
const generatePaymentCode = () => `PAY-${dayjs().format('YYYYMMDD')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

class ReceptionistRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async runTransaction(callback) {
    if (typeof this.dataSource?.createQueryRunner === 'function') {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();
      try {
        const result = await callback(queryRunner.manager);
        await queryRunner.commitTransaction();
        return result;
      } catch (err) {
        if (queryRunner.isTransactionActive) {
          await queryRunner.rollbackTransaction();
        }
        throw err;
      } finally {
        await queryRunner.release();
      }
    }
    return await this.dataSource.transaction(callback);
  }

  // 1. Tìm kiếm khách hàng theo Số điện thoại
  async findCustomerByPhone(phone, manager = null) {
    const mgr = manager || this.dataSource;
    const cleanPhone = String(phone).trim();
    const altPhone = cleanPhone.startsWith('+84')
      ? '0' + cleanPhone.slice(3)
      : cleanPhone.startsWith('0')
      ? '+84' + cleanPhone.slice(1)
      : cleanPhone;

    const rows = await mgr.query(
      `SELECT c.customer_id, c.user_id, c.is_walk_in, c.is_postpaid_locked, c.postpaid_lock_reason,
              c.violation_reset_at, c.default_address, c.gender, c.date_of_birth,
              u.user_code, u.full_name, u.phone_number, u.email, u.account_status,
              (SELECT COUNT(*) FROM dbo.appointments a WHERE a.customer_id = c.customer_id AND a.appointment_status = 'NO_SHOW') AS no_show_count,
              (SELECT COUNT(*) FROM dbo.appointments a WHERE a.customer_id = c.customer_id) AS total_appointments
       FROM dbo.customers c
       JOIN dbo.users u ON c.user_id = u.user_id
       WHERE u.phone_number = @0 OR u.phone_number = @1`,
      [cleanPhone, altPhone]
    );

    if (!rows || rows.length === 0) return null;
    const customer = rows[0];

    // Lấy danh sách thú cưng của khách
    const pets = await mgr.query(
      `SELECT p.pet_id, p.pet_code, p.pet_name, p.gender, p.birth_date, p.estimated_age_months,
              p.weight_kg, p.weight_source, p.medical_locked, p.is_hidden, p.allergies, p.special_behaviors,
              s.species_id, s.species_name, s.species_code,
              b.breed_id, b.breed_name, p.custom_breed_name
       FROM dbo.pets p
       JOIN dbo.pet_species s ON p.species_id = s.species_id
       LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
       WHERE p.customer_id = @0 AND (p.is_hidden = 0 OR p.is_hidden IS NULL)`,
      [customer.customer_id]
    );

    return {
      ...customer,
      pets: pets || [],
    };
  }

  // 2. Tìm khách hàng theo ID
  async findCustomerById(customerId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT c.customer_id, c.user_id, c.is_walk_in, c.is_postpaid_locked, c.postpaid_lock_reason,
              c.violation_reset_at, c.default_address, c.gender, c.date_of_birth,
              u.user_code, u.full_name, u.phone_number, u.email, u.account_status
       FROM dbo.customers c
       JOIN dbo.users u ON c.user_id = u.user_id
       WHERE c.customer_id = @0`,
      [Number(customerId)]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  // 3. Tạo khách vãng lai (Tên + 10 số điện thoại, không mật khẩu)
  async createWalkInCustomer(data, manager = null) {
    const mgr = manager || this.dataSource;
    const userCode = generateUserCode();
    const cleanPhone = String(data.phoneNumber).trim();
    const formattedPhone = cleanPhone.startsWith('+84') ? '0' + cleanPhone.slice(3) : cleanPhone;

    // Lấy role_id cho role KH
    const roleRows = await mgr.query(`SELECT role_id FROM dbo.roles WHERE role_code = 'KH'`);
    const roleId = roleRows && roleRows.length > 0 ? roleRows[0].role_id : 1;

    // Chèn User với account_status = N'WALK_IN' (thỏa mãn constraint ck_users_walkin_password khi password_hash IS NULL)
    const userResult = await mgr.query(
      `INSERT INTO dbo.users (
        user_code, role_id, full_name, phone_number, password_hash,
        account_status, is_email_verified, created_by_user_id, created_at, updated_at
      )
      VALUES (
        @0, @1, @2, @3, NULL,
        N'WALK_IN', 0, @4, SYSDATETIME(), SYSDATETIME()
      );
      SELECT SCOPE_IDENTITY() AS user_id;`,
      [userCode, roleId, data.fullName.trim(), formattedPhone, data.createdByUserId ? Number(data.createdByUserId) : null]
    );
    const userId = Number(userResult[0]?.user_id);

    // Chuẩn hóa giới tính theo constraint ck_customers_gender (MALE, FEMALE, OTHER)
    let gender = null;
    if (data.gender) {
      const g = String(data.gender).toUpperCase();
      if (['MALE', 'NAM'].includes(g)) gender = 'MALE';
      else if (['FEMALE', 'NU', 'NỮ'].includes(g)) gender = 'FEMALE';
      else gender = 'OTHER';
    }

    // Chèn Customer
    const customerResult = await mgr.query(
      `INSERT INTO dbo.customers (
        user_id, is_walk_in, default_address, gender, date_of_birth, is_postpaid_locked, created_at, updated_at
      )
      VALUES (
        @0, 1, @1, @2, @3, 0, SYSDATETIME(), SYSDATETIME()
      );
      SELECT SCOPE_IDENTITY() AS customer_id;`,
      [userId, data.address || null, gender, data.dateOfBirth || null]
    );
    const customerId = Number(customerResult[0]?.customer_id);

    return {
      customer_id: customerId,
      user_id: userId,
      user_code: userCode,
      full_name: data.fullName.trim(),
      phone_number: formattedPhone,
      is_walk_in: true,
      is_postpaid_locked: false,
    };
  }

  // 4. Tìm loài theo code hoặc ID
  async resolveSpecies(speciesIdOrCode, manager = null) {
    const mgr = manager || this.dataSource;
    if (typeof speciesIdOrCode === 'number' || !isNaN(Number(speciesIdOrCode))) {
      const rows = await mgr.query(`SELECT * FROM dbo.pet_species WHERE species_id = @0`, [Number(speciesIdOrCode)]);
      return rows && rows.length > 0 ? rows[0] : null;
    }
    const rows = await mgr.query(`SELECT * FROM dbo.pet_species WHERE species_code = @0`, [String(speciesIdOrCode).toUpperCase()]);
    return rows && rows.length > 0 ? rows[0] : null;
  }

  // 5. Tạo nhanh Thú cưng cho khách quầy
  async quickCreatePet(data, manager = null) {
    const mgr = manager || this.dataSource;
    const petCode = generatePetCode();
    // Chuẩn hóa giới tính thú cưng theo constraint ck_pets_gender (MALE, FEMALE, UNKNOWN)
    let petGender = 'UNKNOWN';
    if (data.gender) {
      const pg = String(data.gender).toUpperCase();
      if (['MALE', 'ĐỰC', 'DUC', 'NAM'].includes(pg)) petGender = 'MALE';
      else if (['FEMALE', 'CÁI', 'CAI', 'NỮ', 'NU'].includes(pg)) petGender = 'FEMALE';
    }

    const result = await mgr.query(
      `INSERT INTO dbo.pets (
        pet_code, customer_id, species_id, breed_id, custom_breed_name,
        pet_name, gender, birth_date, estimated_age_months, weight_kg, weight_source,
        allergies, special_behaviors, medical_locked, is_hidden, created_by_user_id,
        created_at, updated_at
      )
      VALUES (
        @0, @1, @2, @3, @4,
        @5, @6, @7, @8, @9, 'RECEPTIONIST_DECLARED',
        @10, @11, 0, 0, @12,
        SYSDATETIME(), SYSDATETIME()
      );
      SELECT SCOPE_IDENTITY() AS pet_id;`,
      [
        petCode,
        Number(data.customerId),
        Number(data.speciesId),
        data.breedId ? Number(data.breedId) : null,
        data.customBreedName || null,
        data.petName.trim(),
        petGender,
        data.birthDate || null,
        data.estimatedAgeMonths !== undefined ? Number(data.estimatedAgeMonths) : null,
        Number(data.weightKg),
        data.allergies || null,
        data.specialBehaviors || null,
        data.createdByUserId ? Number(data.createdByUserId) : null,
      ]
    );

    const petId = Number(result[0]?.pet_id);
    return {
      pet_id: petId,
      pet_code: petCode,
      customer_id: Number(data.customerId),
      pet_name: data.petName.trim(),
      weight_kg: Number(data.weightKg),
      weight_source: 'RECEPTIONIST_DECLARED',
      medical_locked: false,
    };
  }

  // Tìm nhân sự phù hợp cho dịch vụ
  async findAvailableStaffForService(role, scheduledDate, startTime, endTime, manager = null) {
    const mgr = manager || this.dataSource;
    const staffRole = String(role).toUpperCase().includes('BS') ? 'BS' : 'NVCS';
    const rows = await mgr.query(
      `SELECT TOP 1 sp.user_id, u.full_name, sp.staff_role
       FROM dbo.staff_profiles sp
       JOIN dbo.users u ON sp.user_id = u.user_id
       WHERE sp.staff_role = @0 AND sp.is_active = 1
       ORDER BY sp.staff_id ASC`,
      [staffRole]
    );
    return rows || [];
  }

  // 6. Tìm chi tiết lịch hẹn kèm danh sách dịch vụ và đơn thuốc
  async findAppointmentDetail(appointmentId, manager = null) {
    const mgr = manager || this.dataSource;
    const aptRows = await mgr.query(
      `SELECT a.appointment_id, a.appointment_code, a.customer_id, a.pet_id,
              a.booking_channel, a.counter_mode, a.created_by_user_id,
              a.scheduled_date, a.start_time, a.end_time, a.scheduled_at, a.end_at,
              a.total_duration_minutes, a.appointment_status, a.payment_timing, a.payment_status,
              a.checked_in_at, a.delayed_30m_count, a.booked_weight_kg, a.counter_actual_weight_kg,
              a.subtotal_amount, a.preferred_surcharge_total, a.weight_adjustment_delta,
              a.final_total_amount, a.paid_amount, a.cancellation_fee, a.refunded_amount,
              c.is_walk_in, c.is_postpaid_locked,
              u.user_id, u.full_name AS customer_name, u.phone_number AS customer_phone, u.email AS customer_email,
              p.pet_name, p.weight_kg AS pet_current_weight, p.medical_locked,
              s.species_id, s.species_name, s.species_code
       FROM dbo.appointments a
       JOIN dbo.customers c ON a.customer_id = c.customer_id
       JOIN dbo.users u ON c.user_id = u.user_id
       JOIN dbo.pets p ON a.pet_id = p.pet_id
       JOIN dbo.pet_species s ON p.species_id = s.species_id
       WHERE a.appointment_id = @0`,
      [Number(appointmentId)]
    );

    if (!aptRows || aptRows.length === 0) return null;
    const appointment = aptRows[0];

    // Lấy items
    const items = await mgr.query(
      `SELECT ai.*,
              ai.line_final_amount AS line_total,
              ai.base_price_snapshot AS unit_price,
              ai.item_start_time AS start_time,
              ai.item_end_time AS end_time,
              ai.booked_weight_tier_id AS weight_tier_id,
              s.service_name, s.service_code, s.service_kind, s.is_weight_based, s.duration_minutes,
              u.full_name AS staff_name, sp.staff_role
       FROM dbo.appointment_items ai
       JOIN dbo.services s ON ai.service_id = s.service_id
       LEFT JOIN dbo.users u ON ai.assigned_staff_user_id = u.user_id
       LEFT JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
       WHERE ai.appointment_id = @0
       ORDER BY ai.sequence_order ASC`,
      [Number(appointmentId)]
    );

    // Lấy đơn thuốc gắn với lịch hẹn (nếu có)
    const prescriptions = await mgr.query(
      `SELECT pr.*, u.full_name AS doctor_name
       FROM dbo.prescriptions pr
       LEFT JOIN dbo.users u ON pr.doctor_user_id = u.user_id
       WHERE pr.appointment_id = @0`,
      [Number(appointmentId)]
    );

    let prescriptionDetail = null;
    if (prescriptions && prescriptions.length > 0) {
      prescriptionDetail = prescriptions[0];
      const prescriptionItems = await mgr.query(
        `SELECT pi.*, p.product_name, p.sku, p.unit, p.selling_price
         FROM dbo.prescription_items pi
         JOIN dbo.products p ON pi.product_id = p.product_id
         WHERE pi.prescription_id = @0`,
        [prescriptionDetail.prescription_id]
      );
      prescriptionDetail.items = prescriptionItems || [];
    }

    return {
      ...appointment,
      items: items || [],
      prescription: prescriptionDetail,
    };
  }

  // 7. Check-in khách tại quầy
  async checkInAppointment(appointmentId, receptionistUserId, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.appointments
       SET appointment_status = 'CHECKED_IN',
           checked_in_at = SYSDATETIME(),
           checked_in_by_user_id = @1,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId), Number(receptionistUserId)]
    );
  }

  // 8. Dời 30 phút tại quầy
  async delay30m(appointmentId, { newStartTime, newEndTime, newScheduledAt, newEndAt, receptionistUserId, assignedStaffUpdates = [] }, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.appointments
       SET start_time = @1,
           end_time = @2,
           scheduled_at = @3,
           end_at = @4,
           delayed_30m_count = ISNULL(delayed_30m_count, 0) + 1,
           delayed_30m_at = SYSDATETIME(),
           delayed_30m_by_user_id = @5,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId), newStartTime, newEndTime, newScheduledAt, newEndAt, Number(receptionistUserId)]
    );

    // Cập nhật lại thời gian và nhân sự cho từng item
    for (const item of assignedStaffUpdates) {
      await mgr.query(
        `UPDATE dbo.appointment_items
         SET item_start_time = @1,
             item_end_time = @2,
             assigned_staff_user_id = @3
         WHERE appointment_item_id = @0`,
        [Number(item.appointment_item_id), item.start_time, item.end_time, Number(item.assigned_staff_user_id)]
      );
    }
  }

  // 9. Đánh dấu Không đến (NO_SHOW)
  async markNoShow(appointmentId, receptionistUserId, reason, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.appointments
       SET appointment_status = 'NO_SHOW',
           no_show_marked_at = SYSDATETIME(),
           cancel_reason = @1,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId), reason || 'Khách không đến theo lịch hẹn']
    );
  }

  // 10. Hoàn tác Không đến
  async revertNoShow(appointmentId, receptionistUserId, reason, restorePaymentPaid, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.appointments
       SET appointment_status = 'CONFIRMED',
           no_show_reverted_at = SYSDATETIME(),
           no_show_reverted_by = @1,
           no_show_revert_reason = @2,
           cancellation_fee = CASE WHEN @3 = 1 THEN 0 ELSE cancellation_fee END,
           payment_status = CASE WHEN @3 = 1 THEN 'PAID' ELSE payment_status END,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId), Number(receptionistUserId), reason, restorePaymentPaid ? 1 : 0]
    );
  }

  // 11. Cập nhật cân nặng thực tế tại quầy và điều chỉnh bảng giá
  async adjustWeightAndPrices(appointmentId, petId, { counterActualWeightKg, newSubtotal, newTotal, delta, receptionistUserId, updatedItems = [] }, manager = null) {
    const mgr = manager || this.dataSource;

    // Cập nhật cân nặng cho thú cưng
    await mgr.query(
      `UPDATE dbo.pets
       SET weight_kg = @1,
           weight_source = 'RECEPTIONIST_DECLARED',
           updated_at = SYSDATETIME()
       WHERE pet_id = @0`,
      [Number(petId), Number(counterActualWeightKg)]
    );

    // Cập nhật giá từng dịch vụ
    for (const it of updatedItems) {
      await mgr.query(
        `UPDATE dbo.appointment_items
         SET adjusted_weight_tier_id = @1,
             adjusted_base_price = @2,
             preferred_staff_surcharge = @3,
             line_final_amount = @4
         WHERE appointment_item_id = @0`,
        [Number(it.appointment_item_id), it.weight_tier_id ? Number(it.weight_tier_id) : null, Number(it.unit_price), Number(it.preferred_surcharge || 0), Number(it.line_total)]
      );
    }

    // Cập nhật trên lịch hẹn
    await mgr.query(
      `UPDATE dbo.appointments
       SET counter_actual_weight_kg = @1,
           counter_weighed_by = @2,
           counter_weighed_at = SYSDATETIME(),
           subtotal_amount = @3,
           weight_adjustment_delta = @4,
           final_total_amount = @5,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId), Number(counterActualWeightKg), Number(receptionistUserId), Number(newSubtotal), Number(delta), Number(newTotal)]
    );
  }

  // 12. Hủy riêng dịch vụ nếu khách không đồng ý giá mới
  async cancelAppointmentItem(appointmentId, itemId, { refundDelta, newSubtotal, newTotal, receptionistUserId, reason }, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.appointment_items
       SET item_status = 'CANCELLED'
       WHERE appointment_item_id = @0`,
      [Number(itemId)]
    );

    await mgr.query(
      `UPDATE dbo.appointments
       SET subtotal_amount = @1,
           final_total_amount = @2,
           refunded_amount = ISNULL(refunded_amount, 0) + @3,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId), Number(newSubtotal), Number(newTotal), Number(refundDelta)]
    );
  }

  // 13. Thu ngân tại quầy (Dịch vụ + Đơn thuốc kê kèm)
  async collectCashPayment({ appointmentId, customerId, serviceTotal, prescriptionTotal, discountTotal, grandTotal, paymentMethod, operatorUserId, notes, prescription = null }, manager = null) {
    const mgr = manager || this.dataSource;
    const invoiceCode = generateInvoiceCode();
    const paymentCode = generatePaymentCode();

    // 1. Tạo bản ghi thanh toán theo constraint ck_apt_payments_direction (SERVICE_CHARGE) & ck_apt_payments_status (SUCCESS)
    await mgr.query(
      `INSERT INTO dbo.appointment_payments (
        payment_code, appointment_id, prescription_id, transaction_direction,
        payment_method, amount, payment_tx_status, operator_user_id, reason, paid_at, created_at
      )
      VALUES (
        @0, @1, @2, 'SERVICE_CHARGE',
        @3, @4, 'SUCCESS', @5, @6, SYSDATETIME(), SYSDATETIME()
      )`,
      [
        paymentCode,
        Number(appointmentId),
        prescription ? Number(prescription.prescription_id) : null,
        paymentMethod || 'CASH',
        Math.max(1000, Number(grandTotal)),
        Number(operatorUserId),
        notes || 'Thu tiền tại quầy Lễ tân',
      ]
    );

    // 2. Xuất Hóa đơn
    const invoiceResult = await mgr.query(
      `INSERT INTO dbo.invoices (
        invoice_code, appointment_id, customer_id, service_total, prescription_total,
        discount_total, grand_total, issued_by_user_id, issued_at, notes
      )
      VALUES (
        @0, @1, @2, @3, @4,
        @5, @6, @7, SYSDATETIME(), @8
      );
      SELECT SCOPE_IDENTITY() AS invoice_id;`,
      [
        invoiceCode,
        Number(appointmentId),
        Number(customerId),
        Number(serviceTotal),
        Number(prescriptionTotal || 0),
        Number(discountTotal || 0),
        Number(grandTotal),
        Number(operatorUserId),
        notes || null,
      ]
    );
    const invoiceId = Number(invoiceResult[0]?.invoice_id);

    // 3. Cập nhật lịch hẹn sang PAID
    await mgr.query(
      `UPDATE dbo.appointments
       SET payment_status = 'PAID',
           paid_amount = @1,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId), Number(serviceTotal)]
    );

    // 4. Nếu có đơn thuốc: Cập nhật đơn thuốc & Trừ kho Bán (-)
    if (prescription && prescription.items && prescription.items.length > 0) {
      await mgr.query(
        `UPDATE dbo.prescriptions
         SET counter_payment_status = 'PAID',
             counter_paid_at = SYSDATETIME(),
             counter_paid_by = @1,
             updated_at = SYSDATETIME()
         WHERE prescription_id = @0`,
        [Number(prescription.prescription_id), Number(operatorUserId)]
      );

      // Trừ kho loại 'SALE' trong dbo.stock_movements
      for (const pItem of prescription.items) {
        const prodRows = await mgr.query(`SELECT stock_quantity FROM dbo.products WHERE product_id = @0`, [Number(pItem.product_id)]);
        const stockBefore = prodRows && prodRows.length > 0 ? Number(prodRows[0].stock_quantity) : 0;
        const stockAfter = Math.max(0, stockBefore - Number(pItem.quantity));

        await mgr.query(
          `INSERT INTO dbo.stock_movements (
            product_id, movement_type, quantity_delta, defective_quantity_delta,
            stock_before, stock_after, appointment_id, reference_type, reference_id,
            reason, created_by_user_id, created_at
          )
          VALUES (
            @0, 'SALE', @1, 0,
            @2, @3, @4, 'PRESCRIPTION', @5,
            N'Bán thuốc theo đơn tại quầy Lễ tân', @6, SYSDATETIME()
          )`,
          [
            Number(pItem.product_id),
            -Number(pItem.quantity),
            stockBefore,
            stockAfter,
            Number(appointmentId),
            Number(prescription.prescription_id),
            Number(operatorUserId),
          ]
        );

        // Cập nhật tồn kho sản phẩm
        await mgr.query(
          `UPDATE dbo.products
           SET stock_quantity = @1,
               updated_at = SYSDATETIME()
           WHERE product_id = @0`,
          [Number(pItem.product_id), stockAfter]
        );
      }
    }

    return {
      invoice_id: invoiceId,
      invoice_code: invoiceCode,
      payment_code: paymentCode,
      grand_total: Number(grandTotal),
      payment_method: paymentMethod || 'CASH',
    };
  }

  // 13b. Tạo bản ghi thanh toán PayOS PENDING chờ khách quét mã tại quầy
  async createPayosCounterPaymentRecord({ appointmentId, prescriptionId, amount, orderCode, operatorUserId }, manager = null) {
    const mgr = manager || this.dataSource;
    const paymentCode = generatePaymentCode();
    await mgr.query(
      `INSERT INTO dbo.appointment_payments (
        payment_code, appointment_id, prescription_id, transaction_direction,
        payment_method, amount, payment_tx_status, gateway_transaction_ref, operator_user_id, reason, created_at
      )
      VALUES (
        @0, @1, @2, 'SERVICE_CHARGE',
        'PAYOS', @3, 'PENDING', @4, @5, N'Tạo mã VietQR PayOS tại quầy', SYSDATETIME()
      )`,
      [
        paymentCode,
        Number(appointmentId),
        prescriptionId ? Number(prescriptionId) : null,
        Number(amount),
        String(orderCode),
        operatorUserId ? Number(operatorUserId) : null,
      ]
    );
    return { paymentCode };
  }

  // 14. Nâng cấp khách vãng lai lên tài khoản Web
  async upgradeCustomerToWeb(customerId, email, passwordHash, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE u
       SET u.email = @1,
           u.password_hash = @2,
           u.account_status = N'ACTIVE',
           u.updated_at = SYSDATETIME()
       FROM dbo.users u
       JOIN dbo.customers c ON u.user_id = c.user_id
       WHERE c.customer_id = @0`,
      [Number(customerId), email.toLowerCase().trim(), passwordHash]
    );

    await mgr.query(
      `UPDATE dbo.customers
       SET is_walk_in = 0,
           upgraded_to_web_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE customer_id = @0`,
      [Number(customerId)]
    );
  }

  // 15. Xin nghỉ phép Lễ tân
  async countReceptionistLeavesThisMonth(staffUserId, leaveDate, manager = null) {
    const mgr = manager || this.dataSource;
    const yearMonth = dayjs(leaveDate).format('YYYY-MM');
    const rows = await mgr.query(
      `SELECT COUNT(*) AS total_leaves
       FROM dbo.leave_requests
       WHERE staff_user_id = @0
         AND FORMAT(leave_date, 'yyyy-MM') = @1
         AND leave_status IN ('PENDING', 'APPROVED')`,
      [Number(staffUserId), yearMonth]
    );
    return rows && rows.length > 0 ? Number(rows[0].total_leaves) : 0;
  }

  async createReceptionistLeave(leaveData, manager = null) {
    const mgr = manager || this.dataSource;
    const result = await mgr.query(
      `INSERT INTO dbo.leave_requests (
        staff_user_id, staff_role, leave_date, leave_category, leave_reason_group,
        reason_detail, is_over_quota_unpaid, blocks_booking_slots, leave_status,
        affected_appointments_count, created_by_user_id, created_at, updated_at
      )
      VALUES (
        @0, 'LT', @1, 'ANNUAL', @2,
        @3, 0, 0, 'PENDING',
        0, @4, SYSDATETIME(), SYSDATETIME()
      );
      SELECT SCOPE_IDENTITY() AS leave_request_id;`,
      [
        Number(leaveData.staffUserId),
        leaveData.leaveDate,
        leaveData.leaveReasonGroup || 'ANNUAL',
        leaveData.reasonDetail || null,
        Number(leaveData.createdByUserId),
      ]
    );
    return Number(result[0]?.leave_request_id);
  }

  async findLeaveRequestById(leaveRequestId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(`SELECT * FROM dbo.leave_requests WHERE leave_request_id = @0`, [Number(leaveRequestId)]);
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async cancelLeaveRequest(leaveRequestId, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.leave_requests
       SET leave_status = 'CANCELLED',
           updated_at = SYSDATETIME()
       WHERE leave_request_id = @0`,
      [Number(leaveRequestId)]
    );
  }

  // 16. Ghi Audit Log vào dbo.system_audit_logs
  async logAudit(auditData, manager = null) {
    try {
      const mgr = manager || this.dataSource;
      await mgr.query(
        `INSERT INTO dbo.system_audit_logs (
          actor_user_id, actor_role, audit_group, action_type,
          entity_name, entity_id, old_values, new_values, reason, created_at
        )
        VALUES (
          @0, @1, @2, @3,
          @4, @5, @6, @7, @8, SYSDATETIME()
        )`,
        [
          auditData.actorUserId ? Number(auditData.actorUserId) : null,
          auditData.actorRole || 'LT',
          auditData.auditGroup || 'COUNTER_POS',
          auditData.actionType,
          auditData.entityName || 'APPOINTMENT',
          String(auditData.entityId || ''),
          auditData.oldValues ? JSON.stringify(auditData.oldValues) : null,
          auditData.newValues ? JSON.stringify(auditData.newValues) : null,
          auditData.reason || null,
        ]
      );
    } catch (e) {
      // Audit log error never breaks business transaction
      console.warn('SystemAuditLog insert failed:', e.message);
    }
  }
}

export const receptionistRepository = new ReceptionistRepository();
export default receptionistRepository;
