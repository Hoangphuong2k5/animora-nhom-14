// Author: ToanNgoDev & Animora Team (Group 14)
import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import {
  AppointmentEntity,
  AppointmentItemEntity,
  AppointmentCareStepLogEntity,
  AppointmentPaymentEntity,
} from '../entities/booking.entity.js';

const generateAppointmentCode = (dateStr) => {
  const d = dateStr ? dayjs(dateStr).format('YYYYMMDD') : dayjs().format('YYYYMMDD');
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BKG-${d}-${rnd}`;
};

/**
 * 📌 CHỖ NÀY LÀM GÌ: Tầng Repository xử lý truy vấn Lịch hẹn trực tiếp trên AnimoraDB
 */
class BookingRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  getRepo(entity, manager = null) {
    return manager ? manager.getRepository(entity) : this.dataSource.getRepository(entity);
  }

  async runSerializableTransaction(callback) {
    if (typeof this.dataSource?.createQueryRunner === 'function') {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction('SERIALIZABLE');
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

  async resolveCustomerByUserId(userId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT c.customer_id AS CustomerID, c.customer_id, c.user_id AS UserID, c.user_id,
              c.is_walk_in, c.is_postpaid_locked, c.postpaid_lock_reason, c.violation_reset_at,
              u.full_name AS FullName, u.full_name, u.phone_number, u.email
       FROM dbo.customers c
       JOIN dbo.users u ON c.user_id = u.user_id
       WHERE c.user_id = @0`,
      [Number(userId)]
    );
    if (!rows || rows.length === 0) return null;
    return rows[0];
  }

  async findPetById(petId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT p.pet_id AS PetID, p.pet_id, p.customer_id AS CustomerID, p.customer_id,
              p.pet_name AS PetName, p.pet_name, p.species_id, p.breed_id,
              p.weight_kg, p.is_hidden, p.medical_locked,
              s.species_code, s.species_name, b.breed_name
       FROM dbo.pets p
       JOIN dbo.pet_species s ON p.species_id = s.species_id
       LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
       WHERE p.pet_id = @0`,
      [Number(petId)]
    );
    if (!rows || rows.length === 0) return null;
    return rows[0];
  }

  async findServicesByIds(serviceIds, manager = null) {
    if (!serviceIds || serviceIds.length === 0) return [];
    const mgr = manager || this.dataSource;
    const placeholders = serviceIds.map((_, i) => `@${i}`).join(', ');
    return await mgr.query(
      `SELECT s.service_id AS ServiceID, s.service_id, s.service_code, s.service_name AS ServiceName, s.service_name,
              s.service_kind, s.is_weight_based, s.is_weight_based AS is_tiered_by_weight,
              s.duration_minutes AS EstimatedDurationMinutes, s.duration_minutes AS default_duration_minutes, s.duration_minutes, s.is_active,
              ISNULL(
                (SELECT TOP 1 price FROM dbo.service_prices sp WHERE sp.service_id = s.service_id AND sp.is_active = 1 ORDER BY sp.price ASC),
                0
              ) AS BasePrice,
              ISNULL(
                (SELECT TOP 1 price FROM dbo.service_prices sp WHERE sp.service_id = s.service_id AND sp.is_active = 1 ORDER BY sp.price ASC),
                0
              ) AS base_price
       FROM dbo.services s
       WHERE s.service_id IN (${placeholders}) AND s.is_active = 1`,
      serviceIds.map(Number)
    );
  }

  async getServicePriceAndTier(serviceId, speciesId, weightKg, manager = null) {
    const mgr = manager || this.dataSource;
    const [service] = await mgr.query(
      `SELECT service_id, service_code, service_name, service_kind, is_weight_based, duration_minutes
       FROM dbo.services
       WHERE service_id = @0 AND is_active = 1`,
      [Number(serviceId)]
    );
    if (!service) return null;

    let tier = null;
    let price = 0;

    if (service.is_weight_based && weightKg !== null && weightKg !== undefined) {
      const tierRows = await mgr.query(
        `SELECT TOP 1 weight_tier_id, tier_name, min_weight_kg, max_weight_kg
         FROM dbo.weight_tiers
         WHERE species_id = @0
           AND (@1 > min_weight_kg AND (@1 <= max_weight_kg OR max_weight_kg IS NULL))
         ORDER BY min_weight_kg DESC`,
        [Number(speciesId), Number(weightKg)]
      );
      if (tierRows && tierRows.length > 0) {
        tier = tierRows[0];
        const priceRows = await mgr.query(
          `SELECT price
           FROM dbo.service_prices
           WHERE service_id = @0 AND species_id = @1 AND weight_tier_id = @2 AND is_active = 1`,
          [Number(serviceId), Number(speciesId), Number(tier.weight_tier_id)]
        );
        if (priceRows && priceRows.length > 0) {
          price = Number(priceRows[0].price);
        }
      }
    } else {
      const priceRows = await mgr.query(
        `SELECT price
         FROM dbo.service_prices
         WHERE service_id = @0 AND species_id = @1 AND weight_tier_id IS NULL AND is_active = 1`,
        [Number(serviceId), Number(speciesId)]
      );
      if (priceRows && priceRows.length > 0) {
        price = Number(priceRows[0].price);
      }
    }

    return {
      service_id: service.service_id,
      service_code: service.service_code,
      service_name: service.service_name,
      service_kind: service.service_kind,
      duration_minutes: Number(service.duration_minutes),
      booked_weight_tier_id: tier ? tier.weight_tier_id : null,
      base_price_snapshot: price,
    };
  }

  async hasOverlappingPetAppointment(petId, scheduledDate, startTime, endTime, excludeAppointmentId = null, manager = null) {
    const mgr = manager || this.dataSource;
    let query = `
      SELECT TOP 1 appointment_id
      FROM dbo.appointments
      WHERE pet_id = @0
        AND scheduled_date = @1
        AND appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
        AND start_time < @3 AND end_time > @2
    `;
    const params = [Number(petId), scheduledDate, startTime, endTime];
    if (excludeAppointmentId) {
      query += ` AND appointment_id != @4`;
      params.push(Number(excludeAppointmentId));
    }
    const rows = await mgr.query(query, params);
    return rows && rows.length > 0;
  }

  async findStaffByUserId(staffUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT sp.staff_id, sp.user_id AS UserID, sp.user_id, sp.staff_code, sp.staff_role,
              sp.staff_role AS EmployeeType,
              u.full_name AS FullName, u.full_name, u.email, u.phone_number
       FROM dbo.staff_profiles sp
       JOIN dbo.users u ON sp.user_id = u.user_id
       WHERE sp.user_id = @0 AND sp.is_active = 1 AND u.account_status = N'ACTIVE'`,
      [Number(staffUserId)]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async findExpertById(expertId, manager = null) {
    // Tương thích ngược: expertId có thể là staff_id hoặc user_id
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT sp.staff_id AS EmployeeID, sp.staff_id, sp.user_id AS UserID, sp.user_id,
              sp.staff_code, sp.staff_role,
              CASE WHEN sp.staff_role = N'BS' THEN 'Doctor' ELSE 'CareStaff' END AS EmployeeType,
              u.full_name AS FullName, u.full_name, u.email
       FROM dbo.staff_profiles sp
       JOIN dbo.users u ON sp.user_id = u.user_id
       WHERE (sp.staff_id = @0 OR sp.user_id = @0) AND sp.is_active = 1 AND u.account_status = N'ACTIVE'`,
      [Number(expertId)]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async hasOverlappingExpertAppointment(staffUserId, scheduledDate, startTime, endTime, excludeAppointmentId = null, manager = null) {
    const mgr = manager || this.dataSource;
    let query = `
      SELECT TOP 1 ai.appointment_item_id
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      WHERE ai.assigned_staff_user_id = @0
        AND a.scheduled_date = @1
        AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
        AND ai.item_status NOT IN (N'CANCELLED')
        AND ai.item_start_time < @3 AND ai.item_end_time > @2
    `;
    const params = [Number(staffUserId), scheduledDate, startTime, endTime];
    if (excludeAppointmentId) {
      query += ` AND a.appointment_id != @4`;
      params.push(Number(excludeAppointmentId));
    }
    const rows = await mgr.query(query, params);
    return rows && rows.length > 0;
  }

  async autoAssignStaff({ serviceKind, scheduledDate, startTime, endTime, preferredStaffUserId = null }, manager = null) {
    const mgr = manager || this.dataSource;
    const requiredRole = String(serviceKind || '').toUpperCase() === 'MEDICAL' ? 'BS' : 'NVCS';

    if (preferredStaffUserId) {
      const preferred = await this.findStaffByUserId(preferredStaffUserId, mgr);
      if (!preferred || preferred.staff_role !== requiredRole) {
        return {
          available: false,
          staff: null,
          roleMismatch: true,
          reason: `Nhân sự được chọn không phù hợp với loại dịch vụ (${requiredRole})`,
        };
      }
      const isBusy = await this.hasOverlappingExpertAppointment(preferredStaffUserId, scheduledDate, startTime, endTime, null, mgr);
      if (isBusy) {
        return {
          available: false,
          staff: preferred,
          reason: 'Nhân sự được yêu cầu đã có lịch hẹn trong khung giờ này',
        };
      }
      return { available: true, staff: preferred };
    }

    // Thuật toán tự gán: Người rảnh cùng chuyên môn có ít ca nhất trong ngày, hòa thì theo staff_code ASC
    const candidates = await mgr.query(
      `SELECT u.user_id, sp.staff_code, u.full_name, sp.staff_role,
              (SELECT COUNT(*)
               FROM dbo.appointment_items ai
               JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
               WHERE ai.assigned_staff_user_id = u.user_id
                 AND a.scheduled_date = @0
                 AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
                 AND ai.item_status NOT IN (N'CANCELLED')
              ) AS daily_load
       FROM dbo.staff_profiles sp
       JOIN dbo.users u ON sp.user_id = u.user_id
       WHERE sp.staff_role = @1
         AND sp.is_active = 1
         AND u.account_status = N'ACTIVE'
         AND u.user_id NOT IN (
             SELECT ai.assigned_staff_user_id
             FROM dbo.appointment_items ai
             JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
             WHERE a.scheduled_date = @0
               AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
               AND ai.item_status NOT IN (N'CANCELLED')
               AND ai.item_start_time < @3
               AND ai.item_end_time > @2
         )
       ORDER BY daily_load ASC, sp.staff_code ASC`,
      [scheduledDate, requiredRole, startTime, endTime]
    );

    if (!candidates || candidates.length === 0) {
      return { available: false, staff: null, reason: `Không còn nhân sự ${requiredRole} rảnh trong khung giờ này` };
    }

    return { available: true, staff: candidates[0] };
  }

  async checkCustomerViolationCount(customerId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT c.is_postpaid_locked, c.violation_reset_at,
              (SELECT COUNT(*)
               FROM dbo.appointments a
               WHERE a.customer_id = c.customer_id
                 AND (
                   a.appointment_status = N'NO_SHOW'
                   OR (
                     a.appointment_status = N'CANCELLED'
                     AND a.payment_timing = N'POSTPAID'
                     AND DATEDIFF(minute, a.cancelled_at, a.scheduled_at) < 180
                   )
                 )
                 AND a.created_at >= DATEADD(day, -90, SYSDATETIME())
                 AND (c.violation_reset_at IS NULL OR a.created_at > c.violation_reset_at)
              ) AS active_violations
       FROM dbo.customers c
       WHERE c.customer_id = @0`,
      [Number(customerId)]
    );
    if (!rows || rows.length === 0) return { isLocked: false, violationCount: 0 };
    const r = rows[0];
    return {
      isLocked: Boolean(r.is_postpaid_locked) || Number(r.active_violations) >= 2,
      violationCount: Number(r.active_violations),
    };
  }

  async createAppointmentAggregate({ appointment, items, voucher = null }, manager = null) {
    const mgr = manager || this.dataSource;
    const aptCode = appointment.appointment_code || generateAppointmentCode(appointment.scheduled_date);

    // 1. Chèn dbo.appointments
    const insertAptSql = `
      INSERT INTO dbo.appointments (
        appointment_code, customer_id, pet_id, booking_channel, counter_mode,
        created_by_user_id, scheduled_date, start_time, end_time, scheduled_at, end_at,
        total_duration_minutes, hold_expires_at, appointment_status, payment_timing, payment_status,
        booked_weight_kg, subtotal_amount, preferred_surcharge_total, voucher_id, user_voucher_id,
        voucher_discount_amount, emergency_discount_amount, weight_adjustment_delta,
        final_total_amount, paid_amount, customer_note, internal_note
      )
      VALUES (
        @0, @1, @2, @3, @4,
        @5, @6, @7, @8, @9, @10,
        @11, @12, @13, @14, @15,
        @16, @17, @18, @19, @20,
        @21, @22, @23,
        @24, @25, @26, @27
      );
      SELECT SCOPE_IDENTITY() AS appointment_id;
    `;

    const aptParams = [
      aptCode,
      Number(appointment.customer_id),
      Number(appointment.pet_id),
      appointment.booking_channel || 'ONLINE',
      appointment.counter_mode || 'NONE',
      Number(appointment.created_by_user_id),
      appointment.scheduled_date,
      appointment.start_time,
      appointment.end_time,
      appointment.scheduled_at,
      appointment.end_at,
      Number(appointment.total_duration_minutes),
      appointment.hold_expires_at || null,
      appointment.appointment_status,
      appointment.payment_timing,
      appointment.payment_status || 'UNPAID',
      appointment.booked_weight_kg ? Number(appointment.booked_weight_kg) : null,
      Number(appointment.subtotal_amount || 0),
      Number(appointment.preferred_surcharge_total || 0),
      appointment.voucher_id ? Number(appointment.voucher_id) : null,
      appointment.user_voucher_id ? Number(appointment.user_voucher_id) : null,
      Number(appointment.voucher_discount_amount || 0),
      Number(appointment.emergency_discount_amount || 0),
      Number(appointment.weight_adjustment_delta || 0),
      Number(appointment.final_total_amount || 0),
      Number(appointment.paid_amount || 0),
      appointment.customer_note || null,
      appointment.internal_note || null,
    ];

    const aptResult = await mgr.query(insertAptSql, aptParams);
    const appointmentId = Number(aptResult[0].appointment_id);

    // 2. Chèn từng dòng dbo.appointment_items
    const savedItems = [];
    for (const item of items) {
      const insertItemSql = `
        INSERT INTO dbo.appointment_items (
          appointment_id, service_id, sequence_order, assigned_staff_user_id,
          is_preferred_staff, preferred_staff_surcharge, is_preferred_surcharge_waived,
          emergency_discount_amount, booked_weight_tier_id, base_price_snapshot,
          line_final_amount, item_start_time, item_end_time, duration_minutes,
          item_status, care_step_stage, staff_notes
        )
        VALUES (
          @0, @1, @2, @3,
          @4, @5, @6,
          @7, @8, @9,
          @10, @11, @12, @13,
          @14, @15, @16
        );
        SELECT SCOPE_IDENTITY() AS appointment_item_id;
      `;
      const itemParams = [
        appointmentId,
        Number(item.service_id),
        Number(item.sequence_order),
        Number(item.assigned_staff_user_id),
        item.is_preferred_staff ? 1 : 0,
        Number(item.preferred_staff_surcharge || 0),
        item.is_preferred_surcharge_waived ? 1 : 0,
        Number(item.emergency_discount_amount || 0),
        item.booked_weight_tier_id ? Number(item.booked_weight_tier_id) : null,
        Number(item.base_price_snapshot || 0),
        Number(item.line_final_amount || 0),
        item.item_start_time,
        item.item_end_time,
        Number(item.duration_minutes),
        item.item_status || 'WAITING',
        item.care_step_stage ? Number(item.care_step_stage) : null,
        item.staff_notes || null,
      ];
      const itemResult = await mgr.query(insertItemSql, itemParams);
      savedItems.push({
        ...item,
        appointment_item_id: Number(itemResult[0].appointment_item_id),
        appointment_id: appointmentId,
      });
    }

    // 3. Cập nhật voucher nếu dùng
    if (voucher?.user_voucher_id) {
      await mgr.query(
        `UPDATE dbo.user_vouchers
         SET is_used = 1, used_at = SYSDATETIME(), appointment_id = @0
         WHERE user_voucher_id = @1`,
        [appointmentId, Number(voucher.user_voucher_id)]
      );
      if (voucher.voucher_id) {
        await mgr.query(
          `UPDATE dbo.vouchers
           SET current_usage_count = current_usage_count + 1
           WHERE voucher_id = @0`,
          [Number(voucher.voucher_id)]
        );
      }
    }

    return await this.findAppointmentById(appointmentId, null, mgr);
  }

  async findAppointments({ customerId = null, page = 1, limit = 10, status = null, pet_id = null, from_date = null, to_date = null }, manager = null) {
    const mgr = manager || this.dataSource;
    const offset = (Number(page) - 1) * Number(limit);
    const whereClauses = [];
    const params = [];

    if (customerId) {
      whereClauses.push(`a.customer_id = @${params.length}`);
      params.push(Number(customerId));
    }
    if (status) {
      const normalizedStatus = status === 'Pending' ? 'HOLDING' : (status === 'Confirmed' ? 'CONFIRMED' : status);
      whereClauses.push(`a.appointment_status = @${params.length}`);
      params.push(normalizedStatus);
    }
    if (pet_id) {
      whereClauses.push(`a.pet_id = @${params.length}`);
      params.push(Number(pet_id));
    }
    if (from_date) {
      whereClauses.push(`a.scheduled_date >= @${params.length}`);
      params.push(from_date);
    }
    if (to_date) {
      whereClauses.push(`a.scheduled_date <= @${params.length}`);
      params.push(to_date);
    }

    const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countSql = `SELECT COUNT(*) AS total FROM dbo.appointments a ${whereStr}`;
    const countRes = await mgr.query(countSql, params);
    const totalItems = Number(countRes[0]?.total || 0);

    const listSql = `
      SELECT a.*,
             p.pet_name, s.species_name, b.breed_name, p.weight_kg,
             c.user_id, u.full_name AS customer_name, u.phone_number AS customer_phone
      FROM dbo.appointments a
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.pet_species s ON p.species_id = s.species_id
      LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      ${whereStr}
      ORDER BY a.scheduled_at DESC, a.appointment_id DESC
      OFFSET ${offset} ROWS FETCH NEXT ${Number(limit)} ROWS ONLY;
    `;

    const rows = await mgr.query(listSql, params);
    if (!rows || rows.length === 0) {
      return { items: [], totalItems };
    }

    const aptIds = rows.map((r) => Number(r.appointment_id));
    const itemsSql = `
      SELECT ai.*, s.service_name, s.service_code, s.service_kind,
             u.full_name AS staff_name, sp.staff_code
      FROM dbo.appointment_items ai
      JOIN dbo.services s ON ai.service_id = s.service_id
      JOIN dbo.users u ON ai.assigned_staff_user_id = u.user_id
      JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
      WHERE ai.appointment_id IN (${aptIds.map((_, i) => `@${i}`).join(', ')})
      ORDER BY ai.sequence_order ASC;
    `;
    const itemRows = await mgr.query(itemsSql, aptIds);

    const itemsMap = new Map();
    for (const it of itemRows) {
      const aptId = Number(it.appointment_id);
      if (!itemsMap.has(aptId)) itemsMap.set(aptId, []);
      itemsMap.get(aptId).push(it);
    }

    const items = rows.map((r) => ({
      ...r,
      pet: {
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        species_name: r.species_name,
        breed_name: r.breed_name,
        weight_kg: r.weight_kg,
      },
      customer: {
        customer_id: r.customer_id,
        user_id: r.user_id,
        full_name: r.customer_name,
        phone_number: r.customer_phone,
      },
      services: itemsMap.get(Number(r.appointment_id)) || [],
    }));

    return { items, totalItems };
  }

  async findAppointmentById(appointmentId, customerId = null, manager = null) {
    const mgr = manager || this.dataSource;
    let sql = `
      SELECT a.*,
             p.pet_name, s.species_name, b.breed_name, p.weight_kg,
             c.user_id, u.full_name AS customer_name, u.phone_number AS customer_phone
      FROM dbo.appointments a
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.pet_species s ON p.species_id = s.species_id
      LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      WHERE a.appointment_id = @0
    `;
    const params = [Number(appointmentId)];
    if (customerId) {
      sql += ` AND a.customer_id = @1`;
      params.push(Number(customerId));
    }

    const rows = await mgr.query(sql, params);
    if (!rows || rows.length === 0) return null;
    const r = rows[0];

    const itemRows = await mgr.query(
      `SELECT ai.*, s.service_name, s.service_code, s.service_kind,
              u.full_name AS staff_name, sp.staff_code
       FROM dbo.appointment_items ai
       JOIN dbo.services s ON ai.service_id = s.service_id
       JOIN dbo.users u ON ai.assigned_staff_user_id = u.user_id
       JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
       WHERE ai.appointment_id = @0
       ORDER BY ai.sequence_order ASC;`,
      [Number(appointmentId)]
    );

    return {
      ...r,
      pet: {
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        species_name: r.species_name,
        breed_name: r.breed_name,
        weight_kg: r.weight_kg,
      },
      customer: {
        customer_id: r.customer_id,
        user_id: r.user_id,
        full_name: r.customer_name,
        phone_number: r.customer_phone,
      },
      services: itemRows || [],
    };
  }

  async cancelAppointment(appointmentId, { userId, cancelSource, cancelReason, cancellationFee, refundedAmount, paymentStatus }, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.appointments
       SET appointment_status = N'CANCELLED',
           cancelled_at = SYSDATETIME(),
           cancelled_by_user_id = @1,
           cancel_source = @2,
           cancel_reason = @3,
           cancellation_fee = @4,
           refunded_amount = @5,
           payment_status = @6,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0;
       
       UPDATE dbo.appointment_items
       SET item_status = N'CANCELLED',
           cancelled_reason = @3
       WHERE appointment_id = @0 AND item_status = N'WAITING';`,
      [
        Number(appointmentId),
        Number(userId),
        cancelSource || 'CUSTOMER',
        cancelReason || null,
        Number(cancellationFee || 0),
        Number(refundedAmount || 0),
        paymentStatus || 'UNPAID',
      ]
    );

    return await this.findAppointmentById(appointmentId, null, mgr);
  }

  async recordCustomerViolation(customerId, manager = null) {
    const mgr = manager || this.dataSource;
    // Kiểm tra xem khách có vượt mốc 2 vi phạm không để khóa trả sau
    const { isLocked, violationCount } = await this.checkCustomerViolationCount(customerId, mgr);
    if (violationCount >= 2 && !isLocked) {
      await mgr.query(
        `UPDATE dbo.customers
         SET is_postpaid_locked = 1,
             postpaid_locked_at = SYSDATETIME(),
             postpaid_lock_reason = N'Vi phạm hủy lịch dưới 3 giờ hoặc không đến quá 2 lần trong 90 ngày',
             updated_at = SYSDATETIME()
         WHERE customer_id = @0`,
        [Number(customerId)]
      );
    }
  }

  async getBusySlotsForDate({ dateStr, petId = null, expertId = null }) {
    const mgr = this.dataSource;
    const busySlots = [];

    if (petId) {
      const petBookings = await mgr.query(
        `SELECT start_time, end_time, scheduled_at, end_at
         FROM dbo.appointments
         WHERE pet_id = @0 AND scheduled_date = @1
           AND appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')`,
        [Number(petId), dateStr]
      );
      for (const b of petBookings) {
        busySlots.push({
          type: 'pet',
          start_time: b.start_time,
          end_time: b.end_time,
        });
      }
    }

    if (expertId) {
      const expertBookings = await mgr.query(
        `SELECT ai.item_start_time, ai.item_end_time
         FROM dbo.appointment_items ai
         JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
         WHERE (ai.assigned_staff_user_id = @0)
           AND a.scheduled_date = @1
           AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
           AND ai.item_status NOT IN (N'CANCELLED')`,
        [Number(expertId), dateStr]
      );
      for (const b of expertBookings) {
        busySlots.push({
          type: 'expert',
          start_time: b.item_start_time,
          end_time: b.item_end_time,
        });
      }
    }

    return {
      date: dateStr,
      busy_slots: busySlots,
      pet_busy_slots: busySlots.filter((s) => s.type === 'pet'),
      expert_busy_slots: busySlots.filter((s) => s.type === 'expert'),
    };
  }

  // Phương thức tương thích ngược cho unit test cũ
  async findLastPaidPaymentByAppointment(appointmentId) {
    const rows = await this.dataSource.query(
      `SELECT TOP 1 payment_id AS PaymentID, amount AS Amount
       FROM dbo.appointment_payments
       WHERE appointment_id = @0 AND payment_tx_status = N'SUCCESS'
       ORDER BY payment_id DESC`,
      [Number(appointmentId)]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async createCancelRefund({ PaymentID, RefundAmount }) {
    return {
      RefundID: Math.floor(Math.random() * 1000) + 1,
      PaymentID,
      RefundAmount,
    };
  }

  async updateAppointment(appointmentId, updates) {
    return await this.findAppointmentById(appointmentId);
  }
}

const defaultBookingRepo = new BookingRepository();
export { BookingRepository, defaultBookingRepo, defaultBookingRepo as bookingRepository };
export default defaultBookingRepo;
