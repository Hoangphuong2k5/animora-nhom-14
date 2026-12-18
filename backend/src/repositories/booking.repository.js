// Author: ToanNgoDev & Animora Team (Group 14)
import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import { availableStaff } from './leave-coordination.repository.js';
import settingsCacheService from '../services/settings-cache.service.js';
import violationPolicyService from '../services/violation-policy.service.js';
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
          try {
            await queryRunner.rollbackTransaction();
          } catch {
            // Transaction may already have been aborted by a SQL Server trigger
          }
        }
        throw err;
      } finally {
        await queryRunner.release();
      }
    }
    return await this.dataSource.transaction(callback);
  }

  async isClinicHoliday(dateStr, manager = null) {
    if (!dateStr) return false;
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT TOP 1 holiday_id, holiday_name FROM dbo.clinic_holidays WHERE holiday_date = @0 AND is_active = 1`,
      [dateStr]
    );
    return rows && rows.length > 0 ? rows[0] : null;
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
    const uniqueIds = [...new Set(serviceIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (!uniqueIds.length) return [];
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
       WHERE s.service_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
         AND s.is_active = 1`,
      [JSON.stringify(uniqueIds)]
    );
  }

  async getServicePriceAndTier(serviceId, speciesId, weightKg, manager = null) {
    const mgr = manager && typeof manager.query === 'function' ? manager : this.dataSource;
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
           AND (@1 >= min_weight_kg AND (@1 < max_weight_kg OR max_weight_kg IS NULL))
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
    const excludeIdParam = excludeAppointmentId ? Number(excludeAppointmentId) : null;
    const rows = await mgr.query(
      `SELECT TOP 1 appointment_id
       FROM dbo.appointments
       WHERE pet_id = @0
         AND scheduled_date = @1
         AND appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
         AND start_time < @3 AND end_time > @2
         AND (@4 IS NULL OR appointment_id != @4)`,
      [Number(petId), scheduledDate, startTime, endTime, excludeIdParam]
    );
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
    const excludeIdParam = excludeAppointmentId ? Number(excludeAppointmentId) : null;
    const rows = await mgr.query(
      `SELECT TOP 1 ai.appointment_item_id
       FROM dbo.appointment_items ai
       JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
       WHERE ai.assigned_staff_user_id = @0
         AND a.scheduled_date = @1
         AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
         AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
         AND ai.item_status NOT IN (N'CANCELLED')
         AND ai.item_start_time < @3 AND ai.item_end_time > @2
         AND (@4 IS NULL OR a.appointment_id != @4)
       UNION ALL
       SELECT TOP (1) CAST(NULL AS bigint)
       FROM dbo.leave_requests
       WHERE staff_user_id = @0 AND leave_date = @1 AND blocks_booking_slots = 1
         AND leave_status IN (N'PENDING', N'APPROVED')
       UNION ALL
       SELECT TOP (1) CAST(NULL AS bigint)
       FROM dbo.extra_shifts
       WHERE staff_user_id = @0 AND work_date = @1 AND shift_kind = N'TEMP_LOCK'
         AND start_time < CONVERT(time(0), @3) AND end_time > CONVERT(time(0), @2)`,
      [Number(staffUserId), scheduledDate, startTime, endTime, excludeIdParam]
    );
    return rows && rows.length > 0;
  }

  async autoAssignStaff({ serviceKind, scheduledDate, startTime, endTime, preferredStaffUserId = null, excludeAppointmentId = null }, manager = null) {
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
      const candidate = await availableStaff(mgr, {
        date: scheduledDate,
        from: startTime,
        to: endTime,
        role: requiredRole,
        appointmentId: excludeAppointmentId ? Number(excludeAppointmentId) : null,
        candidate: Number(preferredStaffUserId),
      });
      if (!candidate) {
        return {
          available: false,
          staff: preferred,
          reason: 'Nhân sự được yêu cầu đã có lịch hẹn, bị khóa khung giờ hoặc nghỉ phép trong khung giờ này',
        };
      }
      return { available: true, staff: preferred };
    }

    const staff = await availableStaff(mgr, {
      date: scheduledDate,
      from: startTime,
      to: endTime,
      role: requiredRole,
      appointmentId: excludeAppointmentId ? Number(excludeAppointmentId) : null,
    });

    if (!staff) {
      return { available: false, staff: null, reason: `Không còn nhân sự ${requiredRole} rảnh trong khung giờ này` };
    }

    return { available: true, staff };
  }

  async checkCustomerViolationCount(customerId, manager = null) {
    const mgr = manager || this.dataSource;
    const settings = await settingsCacheService.getSystemSettings({ manager: mgr });
    const windowDays = settings.violationWindowDays;
    const lockThreshold = settings.violationLockThresholdCount;

    const rows = await mgr.query(
      `SELECT c.is_postpaid_locked, c.violation_reset_at,
              (SELECT COUNT(*)
               FROM dbo.customer_violations cv
               WHERE cv.customer_id = c.customer_id
                 AND cv.is_reverted = 0
                 AND cv.occurred_at >= CASE
                   WHEN c.violation_reset_at IS NOT NULL
                        AND c.violation_reset_at > DATEADD(day, -@1, SYSDATETIME())
                     THEN c.violation_reset_at
                   ELSE DATEADD(day, -@1, SYSDATETIME())
                 END
              ) AS active_violations
       FROM dbo.customers c
       WHERE c.customer_id = @0`,
      [Number(customerId), Number(windowDays)]
    );
    if (!rows || rows.length === 0) return { isLocked: false, violationCount: 0, lockThreshold };
    const r = rows[0];
    return {
      isLocked: Boolean(r.is_postpaid_locked) || Number(r.active_violations) >= lockThreshold,
      isDbLocked: Boolean(r.is_postpaid_locked),
      violationCount: Number(r.active_violations),
      lockThreshold,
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
         SET voucher_status = N'USED', used_at = SYSDATETIME()
         WHERE user_voucher_id = @0 AND voucher_status = N'UNUSED'`,
        [Number(voucher.user_voucher_id)]
      );
      if (voucher.voucher_id) {
        await mgr.query(
          `UPDATE dbo.vouchers
           SET used_count = used_count + 1, row_version = row_version + 1
           WHERE voucher_id = @0`,
          [Number(voucher.voucher_id)]
        );
      }
    }

    return await this.findAppointmentById(appointmentId, null, mgr);
  }

  async findAppointments({ customerId = null, page = 1, limit = 10, status = null, pet_id = null, from_date = null, to_date = null }, manager = null) {
    const mgr = manager || this.dataSource;
    const safePage = Math.max(1, Math.trunc(Number(page) || 1));
    const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 10)));
    const safeOffset = (safePage - 1) * safeLimit;
    const customerIdParam = customerId ? Number(customerId) : null;
    const statusParam = status
      ? status === 'Pending'
        ? 'HOLDING'
        : status === 'Confirmed'
          ? 'CONFIRMED'
          : String(status).trim()
      : null;
    const petIdParam = pet_id ? Number(pet_id) : null;
    const fromDateParam = from_date && String(from_date).trim() ? String(from_date).trim() : null;
    const toDateParam = to_date && String(to_date).trim() ? String(to_date).trim() : null;

    const filterParams = [customerIdParam, statusParam, petIdParam, fromDateParam, toDateParam];

    const countSql = `
      SELECT COUNT(*) AS total
      FROM dbo.appointments a
      WHERE (@0 IS NULL OR a.customer_id = @0)
        AND (@1 IS NULL OR a.appointment_status = @1)
        AND (@2 IS NULL OR a.pet_id = @2)
        AND (@3 IS NULL OR a.scheduled_date >= TRY_CONVERT(DATE, @3))
        AND (@4 IS NULL OR a.scheduled_date <= TRY_CONVERT(DATE, @4));
    `;
    const countRes = await mgr.query(countSql, filterParams);
    const totalItems = Number(countRes[0]?.total || 0);

    const listSql = `
      SELECT a.*,
             CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date_str,
             CONVERT(VARCHAR(5), a.start_time, 108) AS start_time_str,
             CONVERT(VARCHAR(5), a.end_time, 108) AS end_time_str,
             p.pet_name, s.species_name, b.breed_name, p.weight_kg,
             c.user_id, u.full_name AS customer_name, u.phone_number AS customer_phone,
             sr.review_id AS service_review_id,
             sr.rating AS service_review_rating,
             sr.comment AS service_review_comment,
             sr.review_status AS service_review_status,
             sr.is_reported AS service_review_is_reported,
             sr.created_at AS service_review_created_at
      FROM dbo.appointments a
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.pet_species s ON p.species_id = s.species_id
      LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      LEFT JOIN dbo.service_reviews sr ON sr.appointment_id = a.appointment_id
      WHERE (@0 IS NULL OR a.customer_id = @0)
        AND (@1 IS NULL OR a.appointment_status = @1)
        AND (@2 IS NULL OR a.pet_id = @2)
        AND (@3 IS NULL OR a.scheduled_date >= TRY_CONVERT(DATE, @3))
        AND (@4 IS NULL OR a.scheduled_date <= TRY_CONVERT(DATE, @4))
      ORDER BY a.scheduled_at DESC, a.appointment_id DESC
      OFFSET CAST(@5 AS INT) ROWS FETCH NEXT CAST(@6 AS INT) ROWS ONLY;
    `;

    const rows = await mgr.query(listSql, [...filterParams, safeOffset, safeLimit]);
    if (!rows || rows.length === 0) {
      return { items: [], totalItems };
    }

    const aptIds = [...new Set(rows.map((r) => Number(r.appointment_id)).filter((n) => Number.isInteger(n) && n > 0))];
    const itemsSql = `
      SELECT ai.*,
             CONVERT(VARCHAR(5), ai.item_start_time, 108) AS item_start_time_str,
             CONVERT(VARCHAR(5), ai.item_end_time, 108) AS item_end_time_str,
             s.service_name, s.service_code, s.service_kind,
             u.full_name AS staff_name, sp.staff_code
      FROM dbo.appointment_items ai
      JOIN dbo.services s ON ai.service_id = s.service_id
      JOIN dbo.users u ON ai.assigned_staff_user_id = u.user_id
      JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
      WHERE ai.appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
      ORDER BY ai.sequence_order ASC;
    `;
    const itemRows = aptIds.length > 0 ? await mgr.query(itemsSql, [JSON.stringify(aptIds)]) : [];

    const itemsMap = new Map();
    for (const it of itemRows) {
      const aptId = Number(it.appointment_id);
      if (!itemsMap.has(aptId)) itemsMap.set(aptId, []);
      itemsMap.get(aptId).push(it);
    }

    const items = rows.map((r) => ({
      ...r,
      scheduled_date: r.scheduled_date_str || r.scheduled_date,
      start_time: r.start_time_str || r.start_time,
      end_time: r.end_time_str || r.end_time,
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
      services: (itemsMap.get(Number(r.appointment_id)) || []).map((it) => ({
        ...it,
        item_start_time: it.item_start_time_str || it.item_start_time,
        item_end_time: it.item_end_time_str || it.item_end_time,
      })),
      review: r.service_review_id
        ? {
            review_id: Number(r.service_review_id),
            rating: Number(r.service_review_rating),
            comment: r.service_review_comment ?? null,
            review_status: r.service_review_status ?? 'PUBLISHED',
            is_reported: Boolean(r.service_review_is_reported),
            created_at: r.service_review_created_at ?? null,
          }
        : null,
    }));

    return { items, totalItems };
  }

  async findAppointmentByCodeAndPhone(code, phone, manager = null) {
    const mgr = manager || this.dataSource;
    const cleanCode = String(code || '').trim().toUpperCase();
    const normalizePhone = (raw) => {
      const digits = String(raw || '').replace(/\D/g, '');
      if (digits.startsWith('84') && digits.length === 11) {
        return `0${digits.slice(2)}`;
      }
      return digits;
    };
    const cleanPhone = normalizePhone(phone);
    if (!cleanCode || cleanPhone.length < 9) return null;

    const rows = await mgr.query(
      `SELECT TOP 5 a.appointment_id, u.phone_number
       FROM dbo.appointments a
       JOIN dbo.customers c ON a.customer_id = c.customer_id
       JOIN dbo.users u ON c.user_id = u.user_id
       WHERE UPPER(LTRIM(RTRIM(a.appointment_code))) = @0`,
      [cleanCode]
    );
    if (!rows || rows.length === 0) return null;

    const matched = rows.find((row) => normalizePhone(row.phone_number) === cleanPhone);
    if (!matched) return null;

    return await this.findAppointmentById(Number(matched.appointment_id), null, mgr);
  }

  async findAppointmentById(appointmentId, customerId = null, manager = null) {
    const mgr = manager || this.dataSource;
    const customerIdParam = customerId ? Number(customerId) : null;
    const sql = `
      SELECT a.*,
             CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date_str,
             CONVERT(VARCHAR(5), a.start_time, 108) AS start_time_str,
             CONVERT(VARCHAR(5), a.end_time, 108) AS end_time_str,
             p.pet_name, s.species_name, b.breed_name, p.weight_kg,
             c.user_id, u.full_name AS customer_name, u.phone_number AS customer_phone,
             sr.review_id AS service_review_id,
             sr.rating AS service_review_rating,
             sr.comment AS service_review_comment,
             sr.review_status AS service_review_status,
             sr.is_reported AS service_review_is_reported,
             sr.created_at AS service_review_created_at
      FROM dbo.appointments a
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.pet_species s ON p.species_id = s.species_id
      LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      LEFT JOIN dbo.service_reviews sr ON sr.appointment_id = a.appointment_id
      WHERE a.appointment_id = @0
        AND (@1 IS NULL OR a.customer_id = @1)
    `;

    const rows = await mgr.query(sql, [Number(appointmentId), customerIdParam]);
    if (!rows || rows.length === 0) return null;
    const r = rows[0];

    const [itemRows, medRows, rawPrescriptions, rxItems, invoiceRows] = await Promise.all([
      mgr.query(
        `SELECT ai.*,
                CONVERT(VARCHAR(5), ai.item_start_time, 108) AS item_start_time_str,
                CONVERT(VARCHAR(5), ai.item_end_time, 108) AS item_end_time_str,
                s.service_name, s.service_code, s.service_kind,
                u.full_name AS staff_name, sp.staff_code
         FROM dbo.appointment_items ai
         JOIN dbo.services s ON ai.service_id = s.service_id
         JOIN dbo.users u ON ai.assigned_staff_user_id = u.user_id
         JOIN dbo.staff_profiles sp ON u.user_id = sp.user_id
         WHERE ai.appointment_id = @0
         ORDER BY ai.sequence_order ASC;`,
        [Number(appointmentId)]
      ),
      mgr.query(
        `SELECT TOP 1
                mr.medical_record_id, mr.record_code, mr.pet_id, mr.appointment_id,
                mr.doctor_user_id, u.full_name AS doctor_name,
                CONVERT(VARCHAR(10), mr.visit_date, 23) AS visit_date,
                mr.subjective_symptoms, mr.objective_findings,
                mr.actual_weight_kg, mr.temperature_c,
                mr.assessment_diagnosis, mr.severity_level,
                mr.plan_treatment, mr.doctor_advice, mr.care_notes_for_staff,
                CONVERT(VARCHAR(10), mr.follow_up_date, 23) AS follow_up_date,
                mr.created_at
         FROM dbo.medical_records mr
         LEFT JOIN dbo.users u ON u.user_id = mr.doctor_user_id
         WHERE mr.appointment_id = @0`,
        [Number(appointmentId)]
      ),
      mgr.query(
        `SELECT pr.prescription_id, pr.prescription_code, pr.medical_record_id,
                pr.appointment_id, pr.pet_id, pr.doctor_user_id,
                u.full_name AS doctor_name,
                CONVERT(VARCHAR(10), pr.prescribed_date, 23) AS prescribed_date,
                pr.severity_level, pr.max_refills, pr.used_refills,
                pr.prescription_status, pr.counter_payment_status, pr.counter_paid_at,
                pr.notes, pr.created_at,
                mr.assessment_diagnosis AS diagnosis
         FROM dbo.prescriptions pr
         LEFT JOIN dbo.users u ON u.user_id = pr.doctor_user_id
         LEFT JOIN dbo.medical_records mr ON mr.medical_record_id = pr.medical_record_id
         WHERE pr.appointment_id = @0
         ORDER BY pr.prescription_id DESC`,
        [Number(appointmentId)]
      ),
      mgr.query(
        `SELECT pi.prescription_item_id, pi.prescription_id, pi.product_id,
                prod.product_code, prod.product_name, prod.unit_name AS unit,
                pi.quantity, pi.dosage, pi.duration_days, pi.unit_price_snapshot,
                pi.usage_instructions AS instructions,
                (pi.quantity * pi.unit_price_snapshot) AS line_total
         FROM dbo.prescription_items pi
         JOIN dbo.prescriptions pr ON pr.prescription_id = pi.prescription_id
         JOIN dbo.products prod ON prod.product_id = pi.product_id
         WHERE pr.appointment_id = @0
         ORDER BY pi.prescription_item_id ASC`,
        [Number(appointmentId)]
      ),
      mgr.query(
        `SELECT TOP 1 invoice_id, invoice_code, service_total, prescription_total,
                discount_total, grand_total, issued_at, notes
         FROM dbo.invoices
         WHERE appointment_id = @0`,
        [Number(appointmentId)]
      ),
    ]);

    const itemsByRx = new Map();
    for (const item of rxItems || []) {
      const key = Number(item.prescription_id);
      if (!itemsByRx.has(key)) itemsByRx.set(key, []);
      itemsByRx.get(key).push(item);
    }

    const prescriptions = (rawPrescriptions || []).map((rx) => {
      const lines = itemsByRx.get(Number(rx.prescription_id)) || [];
      return {
        ...rx,
        items: lines,
        total_amount: lines.reduce((sum, it) => sum + Number(it.line_total || 0), 0),
      };
    });

    return {
      ...r,
      scheduled_date: r.scheduled_date_str || r.scheduled_date,
      start_time: r.start_time_str || r.start_time,
      end_time: r.end_time_str || r.end_time,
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
      services: (itemRows || []).map((it) => ({
        ...it,
        item_start_time: it.item_start_time_str || it.item_start_time,
        item_end_time: it.item_end_time_str || it.item_end_time,
      })),
      medical_record: medRows && medRows.length > 0 ? medRows[0] : null,
      prescriptions,
      invoice: invoiceRows && invoiceRows.length > 0 ? invoiceRows[0] : null,
      review: r.service_review_id
        ? {
            review_id: Number(r.service_review_id),
            rating: Number(r.service_review_rating),
            comment: r.service_review_comment ?? null,
            review_status: r.service_review_status ?? 'PUBLISHED',
            is_reported: Boolean(r.service_review_is_reported),
            created_at: r.service_review_created_at ?? null,
          }
        : null,
    };
  }

  async revertAppointmentVoucher({ voucherId = null, userVoucherId = null }, manager = null) {
    const mgr = manager || this.dataSource;
    if (voucherId) {
      await mgr.query(
        `UPDATE dbo.vouchers
         SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END,
             row_version = row_version + 1
         WHERE voucher_id = @0`,
        [Number(voucherId)]
      );
    }
    if (userVoucherId) {
      await mgr.query(
        `UPDATE dbo.user_vouchers
         SET voucher_status = N'UNUSED', used_at = NULL
         WHERE user_voucher_id = @0`,
        [Number(userVoucherId)]
      );
    }
  }

  async cancelAppointment(
    appointmentId,
    { userId, cancelSource, cancelReason, cancellationFee, refundedAmount, paymentStatus, revertVoucher = false, voucherId = null, userVoucherId = null },
    manager = null
  ) {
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
           updated_at = SYSDATETIME(),
           row_version = row_version + 1
       WHERE appointment_id = @0;

       UPDATE dbo.appointment_items
       SET item_status = N'CANCELLED',
           cancelled_reason = @3
       WHERE appointment_id = @0 AND item_status NOT IN (N'COMPLETED', N'CANCELLED');

       UPDATE dbo.appointment_payments
       SET payment_tx_status = N'CANCELLED'
       WHERE appointment_id = @0 AND payment_tx_status = N'PENDING';`,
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

    if (revertVoucher && (voucherId || userVoucherId)) {
      await this.revertAppointmentVoucher({ voucherId, userVoucherId }, mgr);
    }

    return await this.findAppointmentById(appointmentId, null, mgr);
  }

  async recordCustomerViolation(
    customerId,
    manager = null,
    { appointmentId = null, violationType = 'LATE_CANCEL_POSTPAID', reason = null, actorUserId = null, actorRole = 'KH' } = {}
  ) {
    const mgr = manager || this.dataSource;
    return await violationPolicyService.recordViolationAndSyncLock({
      customerId,
      appointmentId,
      violationType,
      reason,
      actorUserId,
      actorRole,
      manager: mgr,
    });
  }

  async getBusySlotsForDate({ dateStr, petId = null, expertId = null, serviceIds = [] }) {
    const mgr = this.dataSource;
    const busySlots = [];

    const parseHhmmssToMin = (hhmmss) => {
      const [h = 0, m = 0] = String(hhmmss || '').split(':').map(Number);
      return h * 60 + m;
    };
    const minToHhmmss = (min) => {
      const h = Math.floor(min / 60);
      const m = min % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
    };
    const toLocalIso = (hhmmss) => `${dateStr}T${String(hhmmss || '00:00:00').slice(0, 8)}+07:00`;

    if (petId) {
      const petBookings = await mgr.query(
        `SELECT CONVERT(char(8), start_time, 108) AS start_hhmmss,
                CONVERT(char(8), end_time, 108) AS end_hhmmss
         FROM dbo.appointments
         WHERE pet_id = @0 AND scheduled_date = @1
           AND appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
           AND (appointment_status <> N'HOLDING' OR hold_expires_at > SYSDATETIME())`,
        [Number(petId), dateStr]
      );
      for (const b of petBookings) {
        busySlots.push({
          type: 'pet',
          source: 'pet_appointment',
          start_at: toLocalIso(b.start_hhmmss),
          end_at: toLocalIso(b.end_hhmmss),
          start_time: b.start_hhmmss,
          end_time: b.end_hhmmss,
        });
      }
    }

    if (expertId) {
      const expertBookings = await mgr.query(
        `SELECT CONVERT(char(8), ai.item_start_time, 108) AS start_hhmmss,
                CONVERT(char(8), ai.item_end_time, 108) AS end_hhmmss
         FROM dbo.appointment_items ai
         JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
         WHERE ai.assigned_staff_user_id = @0
           AND a.scheduled_date = @1
           AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
           AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
           AND ai.item_status NOT IN (N'CANCELLED')
         UNION ALL
         SELECT TOP (1) '08:00:00', '17:00:00'
         FROM dbo.leave_requests
         WHERE staff_user_id = @0 AND leave_date = @1 AND blocks_booking_slots = 1
           AND leave_status IN (N'PENDING', N'APPROVED')
         UNION ALL
         SELECT CONVERT(char(8), es.start_time, 108) AS start_hhmmss,
                CONVERT(char(8), es.end_time, 108) AS end_hhmmss
         FROM dbo.extra_shifts es
         WHERE es.staff_user_id = @0 AND es.work_date = @1 AND es.shift_kind = N'TEMP_LOCK'`,
        [Number(expertId), dateStr]
      );
      for (const b of expertBookings) {
        busySlots.push({
          type: 'expert',
          source: 'expert_appointment',
          start_at: toLocalIso(b.start_hhmmss),
          end_at: toLocalIso(b.end_hhmmss),
          start_time: b.start_hhmmss,
          end_time: b.end_hhmmss,
        });
      }
    }

    const [leaveRows, lockRows] = dateStr
      ? await Promise.all([
          mgr.query(
            `SELECT staff_user_id
             FROM dbo.leave_requests
             WHERE leave_date = @0 AND blocks_booking_slots = 1 AND leave_status IN (N'PENDING', N'APPROVED')`,
            [dateStr]
          ),
          mgr.query(
            `SELECT staff_user_id,
                    CONVERT(char(8), start_time, 108) AS start_hhmmss,
                    CONVERT(char(8), end_time, 108) AS end_hhmmss
             FROM dbo.extra_shifts
             WHERE work_date = @0 AND shift_kind = N'TEMP_LOCK'`,
            [dateStr]
          ),
        ])
      : [[], []];

    const normalizedServiceIds = (Array.isArray(serviceIds) ? serviceIds : [])
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0);

    if (normalizedServiceIds.length > 0) {
      const uniqueIds = [...new Set(normalizedServiceIds)];
      const placeholders = uniqueIds.map((_, idx) => `@${idx}`).join(', ');
      const serviceRows = await mgr.query(
        `SELECT service_id, service_kind, duration_minutes
         FROM dbo.services
         WHERE is_active = 1 AND service_id IN (${placeholders})`,
        uniqueIds
      );
      const svcById = new Map((serviceRows || []).map((r) => [Number(r.service_id), r]));
      const orderedServices = normalizedServiceIds
        .map((id) => svcById.get(id))
        .filter(Boolean);

      if (orderedServices.length > 0) {
        const [staffRows, itemRows] = await Promise.all([
          mgr.query(
            `SELECT sp.user_id, sp.staff_role
             FROM dbo.staff_profiles sp
             JOIN dbo.users u ON u.user_id = sp.user_id
             WHERE sp.is_active = 1 AND u.account_status = N'ACTIVE' AND sp.staff_role IN (N'BS', N'NVCS')`
          ),
          mgr.query(
            `SELECT ai.assigned_staff_user_id AS staff_user_id,
                    CONVERT(char(8), ai.item_start_time, 108) AS start_hhmmss,
                    CONVERT(char(8), ai.item_end_time, 108) AS end_hhmmss
             FROM dbo.appointment_items ai
             JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
             WHERE a.scheduled_date = @0
               AND a.appointment_status NOT IN (N'CANCELLED', N'HOLD_EXPIRED', N'NO_SHOW')
               AND (a.appointment_status <> N'HOLDING' OR a.hold_expires_at > SYSDATETIME())
               AND ai.item_status <> N'CANCELLED'`,
            [dateStr]
          ),
        ]);

        const onLeaveSet = new Set((leaveRows || []).map((r) => Number(r.staff_user_id)));
        const busyByStaff = new Map();
        const pushBusyWindow = (userId, startHhmmss, endHhmmss) => {
          const uid = Number(userId);
          if (!uid) return;
          const s = parseHhmmssToMin(startHhmmss);
          const e = parseHhmmssToMin(endHhmmss);
          if (!busyByStaff.has(uid)) busyByStaff.set(uid, []);
          busyByStaff.get(uid).push([s, e]);
        };
        for (const r of lockRows || []) pushBusyWindow(r.staff_user_id, r.start_hhmmss, r.end_hhmmss);
        for (const r of itemRows || []) pushBusyWindow(r.staff_user_id, r.start_hhmmss, r.end_hhmmss);

        const isStaffFree = (userId, segStart, segEnd) => {
          if (onLeaveSet.has(userId)) return false;
          const intervals = busyByStaff.get(userId);
          if (!intervals) return true;
          return !intervals.some(([bs, be]) => bs < segEnd && be > segStart);
        };

        const staffByRole = {
          BS: (staffRows || []).filter((s) => s.staff_role === 'BS').map((s) => Number(s.user_id)),
          NVCS: (staffRows || []).filter((s) => s.staff_role === 'NVCS').map((s) => Number(s.user_id)),
        };

        const preferredUid = expertId ? Number(expertId) : null;
        const preferredStaff = preferredUid
          ? (staffRows || []).find((s) => Number(s.user_id) === preferredUid) || null
          : null;

        for (const hour of [8, 9, 10, 11, 13, 14, 15, 16]) {
          let cursor = hour * 60;
          const segments = orderedServices.map((svc) => {
            const dur = Math.max(15, Number(svc.duration_minutes || 45));
            const seg = {
              start: cursor,
              end: cursor + dur,
              role: String(svc.service_kind || '').toUpperCase() === 'MEDICAL' ? 'BS' : 'NVCS',
            };
            cursor += dur;
            return seg;
          });

          if (cursor > 17 * 60) continue;
          if (hour * 60 < 13 * 60 && cursor > 12 * 60) continue;

          let blockedRole = null;
          for (const seg of segments) {
            const candidates =
              preferredStaff && preferredStaff.staff_role === seg.role
                ? [Number(preferredStaff.user_id)]
                : staffByRole[seg.role] || [];
            const hasFree = candidates.some((uid) => isStaffFree(uid, seg.start, seg.end));
            if (!hasFree) {
              blockedRole = seg.role;
              break;
            }
          }

          if (blockedRole) {
            const startHhmmss = minToHhmmss(hour * 60);
            const endHhmmss = minToHhmmss(cursor);
            busySlots.push({
              type: 'staff_pool_exhausted',
              source: 'staff_pool_exhausted',
              role: blockedRole,
              start_at: toLocalIso(startHhmmss),
              end_at: toLocalIso(endHhmmss),
              start_time: startHhmmss,
              end_time: endHhmmss,
            });
          }
        }
      }
    }

    return {
      date: dateStr,
      busy_slots: busySlots,
      pet_busy_slots: busySlots.filter((s) => s.type === 'pet'),
      expert_busy_slots: busySlots.filter((s) => s.type === 'expert'),
      staff_busy_slots: busySlots.filter((s) => s.type === 'staff_pool_exhausted'),
      leave_blocked_staff_ids: [
        ...new Set(
          (leaveRows || [])
            .map((r) => Number(r.staff_user_id))
            .filter((id) => Number.isInteger(id) && id > 0)
        ),
      ],
      staff_locked_shifts: (lockRows || []).map((r) => ({
        staff_user_id: Number(r.staff_user_id),
        start_time: String(r.start_hhmmss || '').slice(0, 5),
        end_time: String(r.end_hhmmss || '').slice(0, 5),
      })),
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

  async updateAppointment(appointmentId, updates = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const aptId = Number(appointmentId);

    const scheduledAt = updates.scheduled_at ?? updates.AppointmentAt ?? null;
    if (scheduledAt) {
      const scheduledDate = updates.scheduled_date || dayjs(scheduledAt).format('YYYY-MM-DD');
      const startTime = updates.start_time || dayjs(scheduledAt).format('HH:mm:ss');
      const endAt = updates.end_at || updates.AppointmentEndAt || scheduledAt;
      const endTime = updates.end_time || dayjs(endAt).format('HH:mm:ss');

      await mgr.query(
        `UPDATE dbo.appointments
         SET scheduled_date = @1,
             start_time = CONVERT(TIME(0), @2),
             end_time = CONVERT(TIME(0), @3),
             scheduled_at = @4,
             end_at = @5,
             updated_at = SYSDATETIME(),
             row_version = row_version + 1
         WHERE appointment_id = @0`,
        [aptId, scheduledDate, startTime, endTime, scheduledAt, endAt]
      );

      if (Array.isArray(updates.items) && updates.items.length > 0) {
        for (const item of updates.items) {
          await mgr.query(
            `UPDATE dbo.appointment_items
             SET item_start_time = CONVERT(TIME(0), @1),
                 item_end_time = CONVERT(TIME(0), @2),
                 assigned_staff_user_id = @3
             WHERE appointment_item_id = @0 AND appointment_id = @4`,
            [
              Number(item.appointment_item_id),
              item.item_start_time,
              item.item_end_time,
              Number(item.assigned_staff_user_id),
              aptId,
            ]
          );
        }
      }
    }

    return await this.findAppointmentById(aptId, null, mgr);
  }
}

const defaultBookingRepo = new BookingRepository();
export { BookingRepository, defaultBookingRepo, defaultBookingRepo as bookingRepository };
export default defaultBookingRepo;
