// Author: ToanNgoDev & Animora Team (Group 14)
import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { getClientIp } from '../utils/traceContext.js';
import { cancelStaffLeave, requestStaffLeave } from './staff-leave.repository.js';
import { listAvailableStaff } from './leave-coordination.repository.js';
import violationPolicyService from '../services/violation-policy.service.js';
import {
  fetchAppointmentItemsMap,
  joinAppointmentServiceNames,
} from '../utils/appointment_items_helper.js';
import { computeServicePaymentBalance } from '../utils/appointment_payment_guard.js';

const ALLOWED_AUDIT_GROUPS = new Set([
  'PROFILE',
  'BOOKING_POS',
  'CLINICAL_CARE',
  'WAREHOUSE_SHOP_PO',
  'HR_ADMIN',
]);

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

  // 0. Danh sách vận hành quầy (SQL Server live)
  async listAppointments({ date, status, search, limit = 100 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const dateParam = date || null;
    const statusParam = status ? String(status).toUpperCase() : null;
    const searchParam = search && String(search).trim() ? `%${String(search).trim()}%` : null;
    const rows = await mgr.query(
      `SELECT a.appointment_id, a.appointment_code, a.customer_id, a.pet_id,
              a.booking_channel, a.counter_mode,
              CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
              CONVERT(VARCHAR(8), a.start_time, 108) AS start_time,
              CONVERT(VARCHAR(8), a.end_time, 108) AS end_time,
              a.total_duration_minutes, a.appointment_status, a.payment_timing, a.payment_status,
              a.checked_in_at, a.delayed_30m_count, a.booked_weight_kg, a.counter_actual_weight_kg,
              a.subtotal_amount, a.preferred_surcharge_total, a.weight_adjustment_delta,
              a.final_total_amount, a.paid_amount, a.refunded_amount, a.customer_note, a.internal_note, a.created_at,
              u.full_name AS customer_name, u.phone_number AS customer_phone, u.email AS customer_email,
              c.is_walk_in, c.is_postpaid_locked,
              p.pet_name, p.weight_kg AS pet_weight_kg, p.medical_locked,
              s.species_code, s.species_name,
              (SELECT TOP 1 sv.service_name FROM dbo.appointment_items ai2 JOIN dbo.services sv ON sv.service_id = ai2.service_id WHERE ai2.appointment_id = a.appointment_id ORDER BY ai2.sequence_order ASC) AS primary_service_name,
              (SELECT TOP 1 st.full_name FROM dbo.appointment_items ai3 JOIN dbo.users st ON st.user_id = ai3.assigned_staff_user_id WHERE ai3.appointment_id = a.appointment_id ORDER BY ai3.sequence_order ASC) AS primary_staff_name,
              (SELECT TOP 1 ai4.assigned_staff_user_id FROM dbo.appointment_items ai4 WHERE ai4.appointment_id = a.appointment_id ORDER BY ai4.sequence_order ASC) AS primary_staff_user_id
       FROM dbo.appointments a
       JOIN dbo.customers c ON a.customer_id = c.customer_id
       JOIN dbo.users u ON c.user_id = u.user_id
       JOIN dbo.pets p ON a.pet_id = p.pet_id
       JOIN dbo.pet_species s ON p.species_id = s.species_id
       WHERE (@0 IS NULL OR a.scheduled_date = TRY_CONVERT(DATE, @0))
         AND (@1 IS NULL OR a.appointment_status = @1)
         AND (@2 IS NULL OR a.appointment_code LIKE @2 OR u.full_name LIKE @2 OR u.phone_number LIKE @2 OR p.pet_name LIKE @2)
       ORDER BY a.scheduled_date DESC, a.start_time DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
      [dateParam, statusParam, searchParam, safeLimit]
    );
    const appointments = rows || [];
    if (appointments.length === 0) return [];

    const appointmentIds = [
      ...new Set(
        appointments
          .map((row) => Number(row.appointment_id))
          .filter((id) => Number.isInteger(id) && id > 0)
      ),
    ];

    if (appointmentIds.length === 0) return appointments;

    const [rawPrescriptions, rawRxItems, rawInvoices, itemsByApt] = await Promise.all([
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
         WHERE pr.appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
           AND pr.prescription_status <> N'CANCELLED'
         ORDER BY CASE WHEN pr.counter_payment_status = N'NONE' THEN 0 ELSE 1 END, pr.prescription_id DESC`,
        [JSON.stringify(appointmentIds)]
      ),
      mgr.query(
        `SELECT pi.prescription_item_id, pi.prescription_id, pi.product_id,
                prod.product_code, prod.sku, prod.product_name, prod.unit_name AS unit,
                prod.stock_quantity, prod.unit_price AS selling_price,
                pi.quantity, pi.dosage, pi.duration_days, pi.unit_price_snapshot,
                pi.usage_instructions AS instructions,
                (pi.quantity * pi.unit_price_snapshot) AS line_total
         FROM dbo.prescription_items pi
         JOIN dbo.prescriptions pr ON pr.prescription_id = pi.prescription_id
         JOIN dbo.products prod ON prod.product_id = pi.product_id
         WHERE pr.appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
           AND pr.prescription_status <> N'CANCELLED'
         ORDER BY pi.prescription_item_id ASC`,
        [JSON.stringify(appointmentIds)]
      ),
      mgr.query(
        `SELECT invoice_id, invoice_code, appointment_id, service_total, prescription_total,
                discount_total, grand_total, issued_at, notes
         FROM dbo.invoices
         WHERE appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)`,
        [JSON.stringify(appointmentIds)]
      ),
      fetchAppointmentItemsMap(mgr, appointmentIds),
    ]);

    const itemsByRx = new Map();
    for (const item of rawRxItems || []) {
      const rxId = Number(item.prescription_id);
      if (!itemsByRx.has(rxId)) itemsByRx.set(rxId, []);
      itemsByRx.get(rxId).push(item);
    }

    const rxByApt = new Map();
    for (const rx of rawPrescriptions || []) {
      const rxItems = itemsByRx.get(Number(rx.prescription_id)) || [];
      const totalAmount = rxItems.reduce(
        (sum, it) => sum + Number(it.unit_price_snapshot ?? it.selling_price ?? 0) * Number(it.quantity ?? 1),
        0
      );
      const stockShortages = rxItems
        .filter((it) => Number(it.stock_quantity ?? 0) < Number(it.quantity ?? 1))
        .map((it) => ({
          product_id: Number(it.product_id),
          product_name: it.product_name,
          required_qty: Number(it.quantity ?? 1),
          available_qty: Number(it.stock_quantity ?? 0),
        }));

      const enrichedRx = {
        ...rx,
        items: rxItems,
        total_amount: totalAmount,
        has_stock_shortage: stockShortages.length > 0,
        stock_shortages: stockShortages,
      };
      const aptId = Number(rx.appointment_id);
      if (!rxByApt.has(aptId)) rxByApt.set(aptId, []);
      rxByApt.get(aptId).push(enrichedRx);
    }

    const invoiceByApt = new Map();
    for (const inv of rawInvoices || []) {
      invoiceByApt.set(Number(inv.appointment_id), inv);
    }

    return appointments.map((apt) => {
      const aptId = Number(apt.appointment_id);
      const aptRxList = rxByApt.get(aptId) || [];
      const unpaidRxList = aptRxList.filter(
        (rx) => String(rx.counter_payment_status || 'NONE').toUpperCase() !== 'PAID_AT_COUNTER'
      );
      const paidRxList = aptRxList.filter(
        (rx) => String(rx.counter_payment_status || 'NONE').toUpperCase() === 'PAID_AT_COUNTER'
      );
      const unpaidPrescriptionTotal = unpaidRxList.reduce((sum, rx) => sum + Number(rx.total_amount || 0), 0);
      const paidPrescriptionTotal = paidRxList.reduce((sum, rx) => sum + Number(rx.total_amount || 0), 0);
      const balanceInfo = computeServicePaymentBalance(apt);
      const paidServiceAmount = balanceInfo.paidAmount;
      const serviceBalanceDue = balanceInfo.balanceDue;
      const serviceRefundDue = balanceInfo.overpaidRefundDue;
      const weightDelta = Number(apt.weight_adjustment_delta || 0);
      const isPrepaid = String(apt.payment_timing || '').toUpperCase() === 'PREPAID';
      const requiresAdditionalPayment = isPrepaid && serviceBalanceDue > 0;
      const aptItems = itemsByApt.get(aptId) || [];
      const combinedServiceNames = joinAppointmentServiceNames(
        aptItems,
        apt.primary_service_name || null
      );

      return {
        ...apt,
        paid_amount: paidServiceAmount,
        primary_service_name: combinedServiceNames || apt.primary_service_name,
        service_names: combinedServiceNames,
        items: aptItems,
        is_preferred_staff:
          aptItems.some((it) => Boolean(it.is_preferred_staff)) ||
          Number(apt.preferred_surcharge_total || 0) > 0,
        prescriptions: aptRxList,
        unpaid_prescription: unpaidRxList[0] || null,
        unpaid_prescription_total: unpaidPrescriptionTotal,
        paid_prescription_total: paidPrescriptionTotal,
        service_balance_due: serviceBalanceDue,
        service_refund_due: serviceRefundDue,
        requires_additional_payment: requiresAdditionalPayment,
        weight_adjustment_delta: weightDelta,
        total_due_now: serviceBalanceDue + unpaidPrescriptionTotal,
        has_unpaid_prescription: unpaidRxList.length > 0 && unpaidPrescriptionTotal > 0,
        invoice: invoiceByApt.get(aptId) || null,
      };
    });
  }

  async listCustomers({ search, limit = 100 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const searchParam = search && String(search).trim() ? `%${String(search).trim()}%` : null;
    const customers = await mgr.query(
      `SELECT c.customer_id, c.user_id, c.is_walk_in, c.is_postpaid_locked, c.postpaid_lock_reason,
              c.default_address, c.gender, c.created_at,
              u.user_code, u.full_name, u.phone_number, u.email, u.account_status,
              r.role_code,
              (SELECT COUNT(*) FROM dbo.pets p WHERE p.customer_id = c.customer_id AND p.is_hidden = 0) AS active_pet_count,
              (SELECT COUNT(*) FROM dbo.appointments a WHERE a.customer_id = c.customer_id) AS total_appointments,
              (SELECT COUNT(*) FROM dbo.customer_violations cv WHERE cv.customer_id = c.customer_id AND cv.is_reverted = 0) AS active_violations
       FROM dbo.customers c
       JOIN dbo.users u ON c.user_id = u.user_id
       JOIN dbo.roles r ON r.role_id = u.role_id
       WHERE r.role_code = N'KH'
         AND NOT EXISTS (
           SELECT 1 FROM dbo.staff_profiles sp WHERE sp.user_id = u.user_id
         )
         AND (@0 IS NULL OR u.full_name LIKE @0 OR u.phone_number LIKE @0 OR u.email LIKE @0 OR u.user_code LIKE @0)
       ORDER BY c.customer_id DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@1 AS INT) ROWS ONLY`,
      [searchParam, safeLimit]
    );
    if (!customers || customers.length === 0) return [];

    const customerIds = [
      ...new Set(
        customers
          .map((c) => Number(c.customer_id))
          .filter((id) => Number.isInteger(id) && id > 0)
      ),
    ];
    const petsByCustomer = new Map();
    if (customerIds.length > 0) {
      const petRows = await mgr.query(
        `SELECT p.pet_id, p.pet_code, p.customer_id, p.pet_name,
                p.species_id, sp.species_code, sp.species_name,
                p.breed_id, b.breed_name, p.custom_breed_name,
                p.gender, p.weight_kg, p.allergies, p.special_behaviors,
                p.medical_locked, p.created_at
         FROM dbo.pets p
         JOIN dbo.pet_species sp ON p.species_id = sp.species_id
         LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
         WHERE p.is_hidden = 0
           AND p.customer_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
         ORDER BY p.pet_id ASC`,
        [JSON.stringify(customerIds)]
      );
      for (const pet of petRows || []) {
        const cid = Number(pet.customer_id);
        if (!petsByCustomer.has(cid)) petsByCustomer.set(cid, []);
        petsByCustomer.get(cid).push(pet);
      }
    }

    return customers.map((c) => {
      const pets = petsByCustomer.get(Number(c.customer_id)) || [];
      return {
        ...c,
        active_pet_count: Number(c.active_pet_count ?? pets.length),
        pets,
      };
    });
  }

  async listLeavesByStaff(staffUserId, manager = null) {
    const mgr = manager || this.dataSource;
    return await mgr.query(
      `SELECT lr.leave_request_id, lr.staff_user_id, lr.staff_role,
              CONVERT(VARCHAR(10), lr.leave_date, 23) AS leave_date,
              lr.leave_category, lr.leave_reason_group, lr.reason_detail,
              lr.is_over_quota_unpaid, lr.blocks_booking_slots, lr.leave_status,
              lr.review_note, lr.reviewed_at, lr.created_at
       FROM dbo.leave_requests lr
       WHERE lr.staff_user_id = @0
       ORDER BY lr.leave_date DESC`,
      [Number(staffUserId)]
    );
  }

  async listInvoices({ limit = 100 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    return await mgr.query(
      `SELECT inv.invoice_id, inv.invoice_code, inv.appointment_id, inv.customer_id,
              inv.service_total, inv.prescription_total, inv.discount_total, inv.grand_total,
              inv.issued_by_user_id, inv.issued_at, inv.notes,
              a.appointment_code, a.booking_channel, a.payment_timing,
              u.full_name AS customer_name, u.phone_number AS customer_phone,
              p.pet_name, sp.species_name,
              svc.service_name,
              pay.payment_method,
              issuer.full_name AS issued_by_name
       FROM dbo.invoices inv
       JOIN dbo.appointments a ON a.appointment_id = inv.appointment_id
       JOIN dbo.customers c ON c.customer_id = inv.customer_id
       JOIN dbo.users u ON u.user_id = c.user_id
       LEFT JOIN dbo.pets p ON p.pet_id = a.pet_id
       LEFT JOIN dbo.pet_species sp ON sp.species_id = p.species_id
       LEFT JOIN dbo.users issuer ON issuer.user_id = inv.issued_by_user_id
       OUTER APPLY (
         SELECT COALESCE(
           NULLIF(
             STUFF((
               SELECT N' + ' + s.service_name
               FROM dbo.appointment_items ai
               JOIN dbo.services s ON s.service_id = ai.service_id
               WHERE ai.appointment_id = a.appointment_id
                 AND ai.item_status <> N'CANCELLED'
               ORDER BY ai.sequence_order ASC
               FOR XML PATH(''), TYPE
             ).value('.', 'NVARCHAR(MAX)'), 1, 3, N''),
             N''
           ),
           (
             SELECT TOP 1 s2.service_name
             FROM dbo.appointment_items ai2
             JOIN dbo.services s2 ON s2.service_id = ai2.service_id
             WHERE ai2.appointment_id = a.appointment_id
             ORDER BY ai2.sequence_order ASC
           )
         ) AS service_name
       ) svc
       OUTER APPLY (
         SELECT TOP 1 ap.payment_method
         FROM dbo.appointment_payments ap
         WHERE ap.appointment_id = a.appointment_id
           AND ap.payment_tx_status = N'SUCCESS'
         ORDER BY ap.paid_at DESC, ap.payment_id DESC
       ) pay
       ORDER BY inv.issued_at DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@0 AS INT) ROWS ONLY`,
      [safeLimit]
    );
  }

  async listManualLedgers({ limit = 200 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
    return await mgr.query(
      `SELECT ap.payment_id, ap.payment_code, ap.appointment_id,
              a.appointment_code,
              cu.full_name AS customer_name, cu.phone_number AS customer_phone,
              ap.transaction_direction, ap.payment_method, ap.amount,
              ap.payment_tx_status, ap.reason,
              op.full_name AS operator_name,
              ap.paid_at, ap.created_at
       FROM dbo.appointment_payments ap
       JOIN dbo.appointments a ON a.appointment_id = ap.appointment_id
       JOIN dbo.customers c ON c.customer_id = a.customer_id
       JOIN dbo.users cu ON cu.user_id = c.user_id
       LEFT JOIN dbo.users op ON op.user_id = ap.operator_user_id
       WHERE ap.transaction_direction IN (N'WEIGHT_TOPUP', N'REFUND')
         AND ap.payment_tx_status = N'SUCCESS'
       ORDER BY COALESCE(ap.paid_at, ap.created_at) DESC, ap.payment_id DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@0 AS INT) ROWS ONLY`,
      [safeLimit]
    );
  }

  async listAuditLogs({ limit = 100 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    return await mgr.query(
      `SELECT sal.audit_log_id, sal.actor_user_id, u.full_name AS actor_name,
              sal.actor_role, sal.audit_group, sal.action_type,
              sal.entity_name, sal.entity_id, sal.old_values, sal.new_values,
              sal.reason, sal.created_at
       FROM dbo.system_audit_logs sal
       LEFT JOIN dbo.users u ON u.user_id = sal.actor_user_id
       WHERE sal.audit_group IN (N'BOOKING_POS', N'PROFILE', N'HR_ADMIN')
       ORDER BY sal.audit_log_id DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@0 AS INT) ROWS ONLY`,
      [safeLimit]
    );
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
              r.role_code,
              (SELECT COUNT(*) FROM dbo.appointments a WHERE a.customer_id = c.customer_id AND a.appointment_status = 'NO_SHOW') AS no_show_count,
              (SELECT COUNT(*) FROM dbo.appointments a WHERE a.customer_id = c.customer_id) AS total_appointments
       FROM dbo.customers c
       JOIN dbo.users u ON c.user_id = u.user_id
       JOIN dbo.roles r ON r.role_id = u.role_id
       WHERE r.role_code = N'KH'
         AND NOT EXISTS (
           SELECT 1 FROM dbo.staff_profiles sp WHERE sp.user_id = u.user_id
         )
         AND (u.phone_number = @0 OR u.phone_number = @1)`,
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
  async findAvailableStaffForService(role, scheduledDate, startTime, endTime, manager = null, excludeAppointmentId = null) {
    const mgr = manager || this.dataSource;
    return listAvailableStaff(mgr, { role, date: scheduledDate, from: startTime, to: endTime, appointmentId: excludeAppointmentId });
  }

  // 6. Tìm chi tiết lịch hẹn kèm danh sách dịch vụ và đơn thuốc
  async findAppointmentDetail(appointmentId, manager = null) {
    const mgr = manager || this.dataSource;
    const aptRows = await mgr.query(
      `SELECT a.appointment_id, a.appointment_code, a.customer_id, a.pet_id,
              a.booking_channel, a.counter_mode, a.created_by_user_id,
              a.scheduled_date, a.start_time, a.end_time, a.scheduled_at, a.end_at,
              CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date_str,
              CONVERT(VARCHAR(8), a.start_time, 108) AS start_time_str,
              CONVERT(VARCHAR(8), a.end_time, 108) AS end_time_str,
              a.total_duration_minutes, a.appointment_status, a.payment_timing, a.payment_status,
              a.checked_in_at, a.delayed_30m_count, a.booked_weight_kg, a.counter_actual_weight_kg,
              a.subtotal_amount, a.preferred_surcharge_total, a.weight_adjustment_delta,
              a.voucher_id, a.user_voucher_id, a.voucher_discount_amount, a.emergency_discount_amount,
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

    // Lấy toàn bộ đơn thuốc gắn với lịch hẹn (ưu tiên đơn chưa thu tại quầy lên đầu)
    const [prescriptions, allRxItems, invoiceRows] = await Promise.all([
      mgr.query(
        `SELECT pr.*, u.full_name AS doctor_name, mr.assessment_diagnosis AS diagnosis
         FROM dbo.prescriptions pr
         LEFT JOIN dbo.users u ON pr.doctor_user_id = u.user_id
         LEFT JOIN dbo.medical_records mr ON mr.medical_record_id = pr.medical_record_id
         WHERE pr.appointment_id = @0
           AND pr.prescription_status <> N'CANCELLED'
         ORDER BY CASE WHEN pr.counter_payment_status = N'NONE' THEN 0 ELSE 1 END, pr.prescription_id DESC`,
        [Number(appointmentId)]
      ),
      mgr.query(
        `SELECT pi.*, p.product_name, p.product_code, p.sku, p.unit_name AS unit,
                p.unit_price AS selling_price, p.stock_quantity,
                (pi.quantity * pi.unit_price_snapshot) AS line_total
         FROM dbo.prescription_items pi
         JOIN dbo.prescriptions pr ON pr.prescription_id = pi.prescription_id
         JOIN dbo.products p ON pi.product_id = p.product_id
         WHERE pr.appointment_id = @0
           AND pr.prescription_status <> N'CANCELLED'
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
    for (const it of allRxItems || []) {
      const rxId = Number(it.prescription_id);
      if (!itemsByRx.has(rxId)) itemsByRx.set(rxId, []);
      itemsByRx.get(rxId).push(it);
    }

    const enrichedPrescriptions = (prescriptions || []).map((rx) => {
      const rxItems = itemsByRx.get(Number(rx.prescription_id)) || [];
      const totalAmount = rxItems.reduce(
        (sum, it) => sum + Number(it.unit_price_snapshot ?? it.selling_price ?? 0) * Number(it.quantity ?? 1),
        0
      );
      return {
        ...rx,
        items: rxItems,
        total_amount: totalAmount,
      };
    });

    const unpaidPrescriptions = enrichedPrescriptions.filter(
      (rx) => String(rx.counter_payment_status || 'NONE').toUpperCase() !== 'PAID_AT_COUNTER'
    );
    const prescriptionDetail = unpaidPrescriptions[0] || enrichedPrescriptions[0] || null;

    return {
      ...appointment,
      items: items || [],
      prescription: prescriptionDetail,
      prescriptions: enrichedPrescriptions,
      unpaid_prescriptions: unpaidPrescriptions,
      invoice: invoiceRows && invoiceRows.length > 0 ? invoiceRows[0] : null,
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

  // 9. Đánh dấu Không đến (NO_SHOW) + Áp PARTIAL_FEE cho PREPAID PAID & Ghi sổ vi phạm + tự khóa Trả sau
  async markNoShow(appointmentId, receptionistUserId, reason, customerId = null, manager = null) {
    const work = async (mgr) => {
      const aptRows = await mgr.query(
        `SELECT appointment_id, customer_id, payment_timing, payment_status, final_total_amount
         FROM dbo.appointments WITH (UPDLOCK, HOLDLOCK)
         WHERE appointment_id = @0`,
        [Number(appointmentId)]
      );
      const apt = aptRows?.[0];
      const resolvedCustomerId = customerId || apt?.customer_id || null;
      const isPrepaidPaid =
        String(apt?.payment_timing || '').toUpperCase() === 'PREPAID' &&
        String(apt?.payment_status || '').toUpperCase() === 'PAID';
      const isPostpaid =
        !apt || String(apt.payment_timing || '').toUpperCase() !== 'PREPAID';
      const finalTotal = Number(apt?.final_total_amount || 0);

      await mgr.query(
        `UPDATE dbo.appointments
         SET appointment_status = N'NO_SHOW',
             no_show_marked_at = SYSDATETIME(),
             cancel_reason = @1,
             payment_status = CASE WHEN @2 = 1 THEN N'PARTIAL_FEE' ELSE payment_status END,
             cancellation_fee = CASE WHEN @2 = 1 THEN @3 ELSE cancellation_fee END,
             updated_at = SYSDATETIME(),
             row_version = row_version + 1
         WHERE appointment_id = @0;

         UPDATE dbo.appointment_items
         SET item_status = N'CANCELLED',
             cancelled_reason = @1
         WHERE appointment_id = @0 AND item_status NOT IN (N'COMPLETED', N'CANCELLED');`,
        [Number(appointmentId), reason || 'Khách không đến theo lịch hẹn', isPrepaidPaid ? 1 : 0, finalTotal]
      );

      let violationResult = null;
      if (resolvedCustomerId && isPostpaid) {
        violationResult = await violationPolicyService.recordViolationAndSyncLock({
          customerId: Number(resolvedCustomerId),
          appointmentId: Number(appointmentId),
          violationType: 'NO_SHOW',
          reason: reason || 'Khách không đến theo lịch hẹn (LT đánh dấu NO_SHOW)',
          actorUserId: receptionistUserId ? Number(receptionistUserId) : null,
          actorRole: 'LT',
          manager: mgr,
        });
      }
      return violationResult;
    };

    return manager ? work(manager) : this.runTransaction(work);
  }

  // 10. Hoàn tác Không đến + Rollback vi phạm dbo.customer_violations & đồng bộ lại trạng thái khóa Trả sau
  async revertNoShow(appointmentId, receptionistUserId, reason, restorePaymentPaid, manager = null) {
    const work = async (mgr) => {
      const aptRows = await mgr.query(
        `SELECT appointment_id, customer_id FROM dbo.appointments WITH (UPDLOCK, HOLDLOCK) WHERE appointment_id = @0`,
        [Number(appointmentId)]
      );
      const customerId = aptRows?.[0]?.customer_id || null;

      await mgr.query(
        `UPDATE dbo.appointments
         SET appointment_status = N'CONFIRMED',
             no_show_reverted_at = SYSDATETIME(),
             no_show_reverted_by = @1,
             no_show_revert_reason = @2,
             cancellation_fee = CASE WHEN @3 = 1 THEN 0 ELSE cancellation_fee END,
             payment_status = CASE WHEN @3 = 1 THEN N'PAID' ELSE payment_status END,
             updated_at = SYSDATETIME(),
             row_version = row_version + 1
         WHERE appointment_id = @0;

         UPDATE dbo.appointment_items
         SET item_status = N'WAITING',
             cancelled_reason = NULL
         WHERE appointment_id = @0 AND item_status = N'CANCELLED';`,
        [Number(appointmentId), Number(receptionistUserId), reason, restorePaymentPaid ? 1 : 0]
      );

      await mgr.query(
        `UPDATE dbo.customer_violations
         SET is_reverted = 1,
             reverted_by_user_id = @1,
             reverted_at = SYSDATETIME(),
             revert_reason = @2
         WHERE appointment_id = @0 AND is_reverted = 0`,
        [Number(appointmentId), Number(receptionistUserId), reason]
      );

      if (customerId) {
        await violationPolicyService.recheckLockAfterRevert({
          customerId: Number(customerId),
          reason: `Hoàn tác NO_SHOW cho lịch hẹn #${appointmentId}: ${reason}`,
          actorUserId: receptionistUserId ? Number(receptionistUserId) : null,
          actorRole: 'LT',
          manager: mgr,
        });
      }
    };

    return manager ? work(manager) : this.runTransaction(work);
  }

  // 11. Cập nhật cân nặng thực tế tại quầy và điều chỉnh bảng giá (KHÔNG ghi đè khóa y tế BS)
  async adjustWeightAndPrices(appointmentId, petId, { counterActualWeightKg, newSubtotal, newTotal, delta, receptionistUserId, updatedItems = [] }, manager = null) {
    const work = async (mgr) => {
      const aptRows = await mgr.query(
        `SELECT appointment_id, payment_timing, payment_status, final_total_amount, paid_amount
         FROM dbo.appointments WITH (UPDLOCK, HOLDLOCK)
         WHERE appointment_id = @0`,
        [Number(appointmentId)]
      );
      const currentApt = aptRows?.[0];
      const currentPaidAmount =
        currentApt &&
        String(currentApt.payment_status || '').toUpperCase() === 'PAID' &&
        Number(currentApt.paid_amount || 0) === 0
          ? Number(currentApt.final_total_amount || 0)
          : Number(currentApt?.paid_amount || 0);

      // Chỉ cập nhật cân nặng hồ sơ thú cưng nếu CHƯA bị Bác sĩ khóa y tế (medical_locked = 0)
      await mgr.query(
        `UPDATE dbo.pets
         SET weight_kg = @1,
             weight_source = N'RECEPTIONIST_DECLARED',
             updated_at = SYSDATETIME()
         WHERE pet_id = @0 AND ISNULL(medical_locked, 0) = 0`,
        [Number(petId), Number(counterActualWeightKg)]
      );

      // Luôn ghi nhận nhật ký cân thực tế tại quầy vào dbo.pet_weight_logs
      await mgr.query(
        `INSERT INTO dbo.pet_weight_logs (
           pet_id, appointment_id, weight_kg, measurement_source,
           recorded_by_user_id, recorded_by_role, note, recorded_at
         )
         VALUES (
           @0, @1, @2, N'COUNTER_WEIGHING',
           @3, N'LT', N'Cân thực tế tại quầy Lễ tân', SYSDATETIME()
         )`,
        [Number(petId), Number(appointmentId), Number(counterActualWeightKg), Number(receptionistUserId)]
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

      // Đồng bộ trạng thái thanh toán: nếu cân tăng khiến tổng mới vượt paid_amount -> hạ về UNPAID để yêu cầu thu bổ sung
      const nextPaymentStatus =
        Number(newTotal) > currentPaidAmount
          ? 'UNPAID'
          : currentPaidAmount > 0 && currentPaidAmount >= Number(newTotal)
            ? 'PAID'
            : String(currentApt?.payment_status || 'UNPAID');

      await mgr.query(
        `UPDATE dbo.appointments
         SET counter_actual_weight_kg = @1,
             counter_weighed_by = @2,
             counter_weighed_at = SYSDATETIME(),
             subtotal_amount = @3,
             weight_adjustment_delta = @4,
             final_total_amount = @5,
             paid_amount = @6,
             payment_status = @7,
             updated_at = SYSDATETIME()
         WHERE appointment_id = @0`,
        [
          Number(appointmentId),
          Number(counterActualWeightKg),
          Number(receptionistUserId),
          Number(newSubtotal),
          Number(delta),
          Number(newTotal),
          currentPaidAmount,
          nextPaymentStatus,
        ]
      );
    };

    return manager ? work(manager) : this.runTransaction(work);
  }

  // 12. Hủy riêng dịch vụ nếu khách không đồng ý giá mới
  async cancelAppointmentItem(appointmentId, itemId, { refundDelta, newSubtotal, newTotal, receptionistUserId, reason }, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(
      `UPDATE dbo.appointment_items
       SET item_status = N'CANCELLED',
           cancelled_reason = @1
       WHERE appointment_item_id = @0`,
      [Number(itemId), reason || 'Khách không đồng ý giá cân mới']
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

  // 12b. Hủy toàn bộ lịch hẹn với 0đ phạt, 0 violation, hoàn 100% khi khách từ chối toàn bộ dòng dịch vụ sau cân lại
  async cancelAppointmentAfterWeightReject(
    appointmentId,
    { receptionistUserId, reason, isPaidPrepaid = false, refundAmount = 0, voucherId = null, userVoucherId = null },
    manager = null
  ) {
    const work = async (mgr) => {
      await mgr.query(
        `UPDATE dbo.appointments
         SET appointment_status = N'CANCELLED',
             cancelled_at = SYSDATETIME(),
             cancelled_by_user_id = @1,
             cancel_source = N'COUNTER_LT',
             cancel_reason = @2,
             cancellation_fee = 0,
             refunded_amount = CASE WHEN @3 = 1 THEN @4 ELSE refunded_amount END,
             payment_status = CASE WHEN @3 = 1 THEN N'REFUNDED' ELSE N'UNPAID' END,
             subtotal_amount = 0,
             final_total_amount = 0,
             updated_at = SYSDATETIME(),
             row_version = row_version + 1
         WHERE appointment_id = @0;

         UPDATE dbo.appointment_items
         SET item_status = N'CANCELLED',
             cancelled_reason = @2
         WHERE appointment_id = @0 AND item_status NOT IN (N'COMPLETED', N'CANCELLED');

         UPDATE dbo.appointment_payments
         SET payment_tx_status = N'CANCELLED'
         WHERE appointment_id = @0 AND payment_tx_status = N'PENDING';`,
        [Number(appointmentId), Number(receptionistUserId), reason, isPaidPrepaid ? 1 : 0, Number(refundAmount || 0)]
      );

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
    };
    return manager ? work(manager) : this.runTransaction(work);
  }

  // 12c. Tạo bản ghi Thu bù (WEIGHT_TOPUP) / Hoàn tiền (REFUND) thủ công tại quầy
  async createManualLedger(
    { appointmentId, direction, amount, paymentMethod = 'CASH', reason, operatorUserId, transactionRef = null },
    manager = null
  ) {
    const work = async (mgr) => {
      const aptRows = await mgr.query(
        `SELECT a.appointment_id, a.appointment_code, a.customer_id, a.final_total_amount, a.paid_amount,
                a.refunded_amount, a.payment_status, a.appointment_status,
                cu.full_name AS customer_name, cu.phone_number AS customer_phone
         FROM dbo.appointments a WITH (UPDLOCK, HOLDLOCK)
         JOIN dbo.customers c ON c.customer_id = a.customer_id
         JOIN dbo.users cu ON cu.user_id = c.user_id
         WHERE a.appointment_id = @0`,
        [Number(appointmentId)]
      );
      const apt = aptRows?.[0];
      if (!apt) {
        throw new ApiError(404, 'Không tìm thấy lịch hẹn để ghi nhận giao dịch thủ công', 'BOOKING_NOT_FOUND');
      }

      const dbDirection =
        String(direction).toUpperCase() === 'REFUND' ? 'REFUND' : 'WEIGHT_TOPUP';
      const normalizedMethod =
        paymentMethod === 'POS'
          ? 'BANK_TRANSFER'
          : ['CASH', 'BANK_TRANSFER', 'VNPAY', 'PAYOS'].includes(String(paymentMethod || '').toUpperCase())
            ? String(paymentMethod).toUpperCase()
            : 'CASH';
      const payCode = generatePaymentCode();
      const safeAmount = Math.round(Number(amount) * 100) / 100;
      const safeTxRef = transactionRef ? String(transactionRef).trim().slice(0, 150) : null;

      if (dbDirection === 'REFUND') {
        const paidAmt =
          String(apt.payment_status || '').toUpperCase() === 'PAID' && Number(apt.paid_amount || 0) === 0
            ? Number(apt.final_total_amount || 0)
            : Number(apt.paid_amount || 0);
        const alreadyRefunded = Number(apt.refunded_amount || 0);
        const nextRefundedCheck = Math.round((alreadyRefunded + safeAmount) * 100) / 100;
        if (paidAmt > 0 && nextRefundedCheck > paidAmt) {
          throw new ApiError(
            409,
            'Tổng số tiền hoàn vượt quá số tiền khách đã thanh toán.',
            'REFUND_EXCEEDS_PAID'
          );
        }
      }

      const insertedRows = await mgr.query(
        `INSERT INTO dbo.appointment_payments (
           payment_code, appointment_id, prescription_id, transaction_direction,
           payment_method, amount, payment_tx_status, gateway_transaction_ref,
           operator_user_id, reason, paid_at, created_at
         )
         OUTPUT INSERTED.payment_id, INSERTED.payment_code, INSERTED.appointment_id,
                INSERTED.transaction_direction, INSERTED.payment_method, INSERTED.amount,
                INSERTED.payment_tx_status, INSERTED.gateway_transaction_ref,
                INSERTED.reason, INSERTED.paid_at, INSERTED.created_at
         VALUES (
           @0, @1, NULL, @2,
           @3, @4, N'SUCCESS', @5,
           @6, @7, SYSDATETIME(), SYSDATETIME()
         )`,
        [
          payCode,
          Number(appointmentId),
          dbDirection,
          normalizedMethod,
          safeAmount,
          safeTxRef,
          Number(operatorUserId),
          reason,
        ]
      );
      const created = insertedRows?.[0];

      if (dbDirection === 'REFUND') {
        const nextRefunded = Math.round((Number(apt.refunded_amount || 0) + safeAmount) * 100) / 100;
        const paidAmt = Number(apt.paid_amount || 0);
        const nextPaymentStatus =
          paidAmt > 0 && nextRefunded >= paidAmt ? 'REFUNDED' : apt.payment_status;
        await mgr.query(
          `UPDATE dbo.appointments
           SET refunded_amount = @1,
               payment_status = @2,
               updated_at = SYSDATETIME(),
               row_version = row_version + 1
           WHERE appointment_id = @0`,
          [Number(appointmentId), nextRefunded, nextPaymentStatus]
        );
      } else {
        const nextPaid = Number(apt.paid_amount || 0) + safeAmount;
        const nextPaymentStatus =
          nextPaid >= Number(apt.final_total_amount || 0) ? 'PAID' : apt.payment_status;
        await mgr.query(
          `UPDATE dbo.appointments
           SET paid_amount = @1,
               payment_status = @2,
               updated_at = SYSDATETIME(),
               row_version = row_version + 1
           WHERE appointment_id = @0`,
          [Number(appointmentId), nextPaid, nextPaymentStatus]
        );
      }

      return {
        ...created,
        payment_id: Number(created?.payment_id || 0),
        appointment_id: Number(appointmentId),
        appointment_code: apt.appointment_code,
        customer_id: Number(apt.customer_id),
        customer_name: apt.customer_name,
        customer_phone: apt.customer_phone,
        amount: safeAmount,
      };
    };

    return manager ? work(manager) : this.runTransaction(work);
  }

  // 13. Thu ngân tại quầy (Atomic Transaction — Hỗ trợ Trả trước chỉ thu thuốc, Trả sau thu gộp hoặc thu riêng)
  async collectCashPayment(
    {
      appointmentId,
      customerId,
      serviceTotal,
      serviceDue,
      prescriptionTotal = 0,
      discountTotal = 0,
      grandTotal,
      paymentMethod = 'CASH',
      operatorUserId,
      notes,
      prescription = null,
      prescriptions = null,
    },
    manager = null
  ) {
    const work = async (mgr) => {
      const normalizedMethod =
        paymentMethod === 'POS'
          ? 'BANK_TRANSFER'
          : ['CASH', 'BANK_TRANSFER', 'VNPAY', 'PAYOS'].includes(String(paymentMethod || '').toUpperCase())
            ? String(paymentMethod).toUpperCase()
            : 'CASH';

      // 1. Khóa bản ghi lịch hẹn để chống thu trùng / race condition
      const aptRows = await mgr.query(
        `SELECT appointment_id, customer_id, appointment_status, payment_timing, payment_status,
                final_total_amount, paid_amount, voucher_discount_amount, emergency_discount_amount
         FROM dbo.appointments WITH (UPDLOCK, HOLDLOCK)
         WHERE appointment_id = @0`,
        [Number(appointmentId)]
      );
      const apt = aptRows?.[0];
      if (!apt) {
        throw new ApiError(404, 'Không tìm thấy lịch hẹn để thu tiền', 'BOOKING_NOT_FOUND');
      }

      const finalServiceAmount = Number(apt.final_total_amount || 0);
      const currentPaidAmount =
        String(apt.payment_status || '').toUpperCase() === 'PAID' && Number(apt.paid_amount || 0) === 0
          ? finalServiceAmount
          : Number(apt.paid_amount || 0);
      const remainingServiceDue = Math.max(0, finalServiceAmount - currentPaidAmount);
      const requestedServiceDue = serviceDue !== undefined && serviceDue !== null ? Number(serviceDue) : Number(serviceTotal || 0);
      const effectiveServiceDue = Math.max(0, Math.min(requestedServiceDue, remainingServiceDue));

      // 2. Khóa & xác thực danh sách đơn thuốc cần thu (nếu có)
      const targetRxList = Array.isArray(prescriptions)
        ? prescriptions
        : prescription
          ? [prescription]
          : [];

      const processedPrescriptions = [];
      let totalRxCollected = 0;

      for (const rxInput of targetRxList) {
        const rxId = Number(rxInput.prescription_id);
        const rxRows = await mgr.query(
          `SELECT prescription_id, prescription_code, appointment_id, counter_payment_status, prescription_status
           FROM dbo.prescriptions WITH (UPDLOCK, HOLDLOCK)
           WHERE prescription_id = @0 AND appointment_id = @1`,
          [rxId, Number(appointmentId)]
        );
        const lockedRx = rxRows?.[0];
        if (!lockedRx) {
          throw new ApiError(404, `Không tìm thấy đơn thuốc #${rxId} thuộc lịch hẹn này`, 'PRESCRIPTION_NOT_FOUND');
        }
        if (String(lockedRx.prescription_status || '').toUpperCase() === 'CANCELLED') {
          throw new ApiError(400, `Đơn thuốc ${lockedRx.prescription_code} đã bị hủy`, 'PRESCRIPTION_CANCELLED');
        }
        if (String(lockedRx.counter_payment_status || '').toUpperCase() === 'PAID_AT_COUNTER') {
          throw new ApiError(409, `Đơn thuốc ${lockedRx.prescription_code} đã được thanh toán tại quầy trước đó`, 'RX_ALREADY_PAID');
        }

        const rxItems = await mgr.query(
          `SELECT pi.prescription_item_id, pi.product_id, pi.quantity, pi.unit_price_snapshot,
                  p.product_name, p.unit_price AS selling_price
           FROM dbo.prescription_items pi
           JOIN dbo.products p ON p.product_id = pi.product_id
           WHERE pi.prescription_id = @0
           ORDER BY pi.product_id ASC`,
          [rxId]
        );

        let rxAmount = 0;
        for (const pItem of rxItems || []) {
          const qty = Number(pItem.quantity || 0);
          const unitPrice = Number(pItem.unit_price_snapshot ?? pItem.selling_price ?? 0);
          rxAmount += unitPrice * qty;

          // Khóa tồn kho sản phẩm và kiểm tra đủ số lượng trước khi trừ kho SALE (-)
          const prodRows = await mgr.query(
            `SELECT product_id, product_name, stock_quantity
             FROM dbo.products WITH (UPDLOCK, ROWLOCK)
             WHERE product_id = @0`,
            [Number(pItem.product_id)]
          );
          const prod = prodRows?.[0];
          const stockBefore = prod ? Number(prod.stock_quantity || 0) : 0;
          if (!prod || stockBefore < qty) {
            throw new ApiError(
              409,
              `Thuốc [${prod?.product_name || pItem.product_name || `#${pItem.product_id}`}] không đủ tồn kho để xuất bán tại quầy (cần ${qty}, tồn kho hiện tại: ${stockBefore}).`,
              'INSUFFICIENT_STOCK'
            );
          }

          const stockAfter = stockBefore - qty;
          const idempotencyKey = `rx-counter-sale:${rxId}:${Number(pItem.product_id)}`;

          await mgr.query(
            `INSERT INTO dbo.stock_movements (
              product_id, movement_type, quantity_delta, defective_quantity_delta,
              stock_before, stock_after, appointment_id, reference_type, reference_id,
              idempotency_key, reason, created_by_user_id, created_at
            )
            VALUES (
              @0, N'SALE', @1, 0,
              @2, @3, @4, N'PRESCRIPTION_COUNTER', @5,
              @6, N'Bán thuốc theo đơn tại quầy Lễ tân', @7, SYSDATETIME()
            )`,
            [
              Number(pItem.product_id),
              -qty,
              stockBefore,
              stockAfter,
              Number(appointmentId),
              rxId,
              idempotencyKey,
              Number(operatorUserId),
            ]
          );

          await mgr.query(
            `UPDATE dbo.products
             SET stock_quantity = @1,
                 row_version = row_version + 1,
                 updated_at = SYSDATETIME()
             WHERE product_id = @0`,
            [Number(pItem.product_id), stockAfter]
          );
        }

        await mgr.query(
          `UPDATE dbo.prescriptions
           SET counter_payment_status = N'PAID_AT_COUNTER',
               counter_paid_at = SYSDATETIME(),
               counter_paid_by = @1,
               updated_at = SYSDATETIME()
           WHERE prescription_id = @0`,
          [rxId, Number(operatorUserId)]
        );

        totalRxCollected += rxAmount;
        processedPrescriptions.push({ prescription_id: rxId, prescription_code: lockedRx.prescription_code, amount: rxAmount });
      }

      const collectedNow = effectiveServiceDue + totalRxCollected;
      const isZeroServicePostpaid =
        effectiveServiceDue === 0 &&
        totalRxCollected === 0 &&
        finalServiceAmount === 0 &&
        String(apt.payment_status || '').toUpperCase() !== 'PAID';

      if (collectedNow <= 0 && !isZeroServicePostpaid) {
        throw new ApiError(409, 'Không còn khoản tiền dịch vụ hay đơn thuốc nào cần thu cho lịch hẹn này', 'ALREADY_PAID');
      }

      // 3. Ghi nhận các dòng thanh toán tách bạch đúng constraint ck_apt_payments_direction & ck_apt_payments_rx_link
      const paymentCodes = [];
      if (effectiveServiceDue > 0) {
        const svcPayCode = generatePaymentCode();
        const direction = currentPaidAmount > 0 ? 'WEIGHT_TOPUP' : 'SERVICE_CHARGE';
        await mgr.query(
          `INSERT INTO dbo.appointment_payments (
            payment_code, appointment_id, prescription_id, transaction_direction,
            payment_method, amount, payment_tx_status, operator_user_id, reason, paid_at, created_at
          )
          VALUES (
            @0, @1, NULL, @2,
            @3, @4, N'SUCCESS', @5, @6, SYSDATETIME(), SYSDATETIME()
          )`,
          [
            svcPayCode,
            Number(appointmentId),
            direction,
            normalizedMethod,
            effectiveServiceDue,
            Number(operatorUserId),
            notes || (direction === 'WEIGHT_TOPUP' ? 'Thu bù chênh lệch cân nặng tại quầy' : 'Thu tiền dịch vụ tại quầy Lễ tân'),
          ]
        );
        paymentCodes.push(svcPayCode);
      }

      for (const paidRx of processedPrescriptions) {
        if (paidRx.amount <= 0) continue;
        const rxPayCode = generatePaymentCode();
        await mgr.query(
          `INSERT INTO dbo.appointment_payments (
            payment_code, appointment_id, prescription_id, transaction_direction,
            payment_method, amount, payment_tx_status, operator_user_id, reason, paid_at, created_at
          )
          VALUES (
            @0, @1, @2, N'PRESCRIPTION_COUNTER_SALE',
            @3, @4, N'SUCCESS', @5, @6, SYSDATETIME(), SYSDATETIME()
          )`,
          [
            rxPayCode,
            Number(appointmentId),
            Number(paidRx.prescription_id),
            normalizedMethod,
            paidRx.amount,
            Number(operatorUserId),
            notes || `Thu tiền đơn thuốc ${paidRx.prescription_code} tại quầy Lễ tân`,
          ]
        );
        paymentCodes.push(rxPayCode);
      }

      // 4. Cập nhật dbo.appointments (chỉ cộng phần dịch vụ vào paid_amount, không làm sai lệch tiền trả trước)
      const newPaidAmount = currentPaidAmount + effectiveServiceDue;
      const shouldMarkServicePaid = newPaidAmount >= finalServiceAmount;
      await mgr.query(
        `UPDATE dbo.appointments
         SET paid_amount = @1,
             payment_status = CASE WHEN @2 = 1 THEN N'PAID' ELSE payment_status END,
             appointment_status = CASE
               WHEN @2 = 1
                AND appointment_status IN (N'CHECKED_IN', N'IN_PROGRESS')
                AND NOT EXISTS (
                  SELECT 1 FROM dbo.appointment_items ai
                  WHERE ai.appointment_id = @0 AND ai.item_status NOT IN (N'COMPLETED', N'CANCELLED')
                )
               THEN N'COMPLETED'
               ELSE appointment_status
             END,
             updated_at = SYSDATETIME()
         WHERE appointment_id = @0`,
        [Number(appointmentId), newPaidAmount, shouldMarkServicePaid ? 1 : 0]
      );

      if (shouldMarkServicePaid) {
        await violationPolicyService.checkAndUnlockPostpaidAfterCompletion({
          appointmentId: Number(appointmentId),
          manager: mgr,
        });
      }

      // 5. UPSERT 1 hóa đơn duy nhất cho appointment_id (tuân thủ uq_invoices_appointment)
      const paidRxSumRows = await mgr.query(
        `SELECT ISNULL(SUM(pi.quantity * pi.unit_price_snapshot), 0) AS total_paid_rx
         FROM dbo.prescriptions pr
         JOIN dbo.prescription_items pi ON pi.prescription_id = pr.prescription_id
         WHERE pr.appointment_id = @0 AND pr.counter_payment_status = N'PAID_AT_COUNTER'`,
        [Number(appointmentId)]
      );
      const totalInvoiceRx = Number(paidRxSumRows?.[0]?.total_paid_rx || totalRxCollected || 0);
      const invDiscountTotal =
        Number(discountTotal || 0) ||
        Number(apt.voucher_discount_amount || 0) + Number(apt.emergency_discount_amount || 0);
      const invGrandTotal = finalServiceAmount + totalInvoiceRx;

      const existingInvRows = await mgr.query(
        `SELECT TOP 1 invoice_id, invoice_code FROM dbo.invoices WHERE appointment_id = @0`,
        [Number(appointmentId)]
      );

      let invoiceId;
      let invoiceCode;
      const invoiceNote =
        notes ||
        (effectiveServiceDue === 0 && totalRxCollected > 0
          ? `Thu tiền đơn thuốc tại quầy (${totalRxCollected.toLocaleString('vi-VN')}đ) — Dịch vụ đã thanh toán trước (${finalServiceAmount.toLocaleString('vi-VN')}đ)`
          : totalRxCollected > 0
            ? `Thu gộp dịch vụ (${effectiveServiceDue.toLocaleString('vi-VN')}đ) & đơn thuốc (${totalRxCollected.toLocaleString('vi-VN')}đ)`
            : 'Thu tiền dịch vụ tại quầy Lễ tân');

      if (existingInvRows && existingInvRows.length > 0) {
        invoiceId = Number(existingInvRows[0].invoice_id);
        invoiceCode = existingInvRows[0].invoice_code;
        await mgr.query(
          `UPDATE dbo.invoices
           SET service_total = @1,
               prescription_total = @2,
               discount_total = @3,
               grand_total = @4,
               issued_by_user_id = @5,
               issued_at = SYSDATETIME(),
               notes = @6
           WHERE invoice_id = @0`,
          [
            invoiceId,
            finalServiceAmount,
            totalInvoiceRx,
            invDiscountTotal,
            invGrandTotal,
            Number(operatorUserId),
            invoiceNote,
          ]
        );
      } else {
        invoiceCode = generateInvoiceCode();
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
            Number(customerId || apt.customer_id),
            finalServiceAmount,
            totalInvoiceRx,
            invDiscountTotal,
            invGrandTotal,
            Number(operatorUserId),
            invoiceNote,
          ]
        );
        invoiceId = Number(invoiceResult[0]?.invoice_id);
      }

      return {
        invoice_id: invoiceId,
        invoice_code: invoiceCode,
        payment_code: paymentCodes[0] || generatePaymentCode(),
        payment_codes: paymentCodes,
        service_collected: effectiveServiceDue,
        prescription_collected: totalRxCollected,
        collected_now: collectedNow,
        already_paid_service: currentPaidAmount,
        grand_total: invGrandTotal,
        payment_method: normalizedMethod,
      };
    };

    return manager ? work(manager) : this.runTransaction(work);
  }

  // 13b. Tạo bản ghi thanh toán PayOS PENDING (tách dòng SERVICE_CHARGE & PRESCRIPTION_COUNTER_SALE hợp lệ)
  async createPayosCounterPaymentRecord(
    {
      appointmentId,
      prescriptionId = null,
      serviceDue = null,
      prescriptionDue = 0,
      amount,
      orderCode,
      operatorUserId,
      isWeightTopup = false,
    },
    manager = null
  ) {
    const work = async (mgr) => {
      const resolvedRxDue = prescriptionId && Number(prescriptionDue || 0) > 0 ? Number(prescriptionDue) : 0;
      const resolvedServiceDue =
        serviceDue !== null && serviceDue !== undefined
          ? Math.max(0, Number(serviceDue))
          : Math.max(0, Number(amount || 0) - resolvedRxDue);
      const serviceDirection = isWeightTopup ? 'WEIGHT_TOPUP' : 'SERVICE_CHARGE';
      const serviceReason = isWeightTopup
        ? 'Tạo mã VietQR PayOS thu bù chênh lệch cân nặng tại quầy'
        : 'Tạo mã VietQR PayOS thu tiền dịch vụ tại quầy';

      const createdCodes = [];

      if (resolvedServiceDue > 0 && resolvedRxDue > 0 && prescriptionId) {
        const svcCode = `PAY-SVC-${orderCode}`;
        const rxCode = `PAY-RX-${orderCode}`;
        await mgr.query(
          `INSERT INTO dbo.appointment_payments (
            payment_code, appointment_id, prescription_id, transaction_direction,
            payment_method, amount, payment_tx_status, gateway_transaction_ref, idempotency_key,
            operator_user_id, reason, created_at
          )
          VALUES (
            @0, @1, NULL, @2,
            N'PAYOS', @3, N'PENDING', @4, @5,
            @6, @7, SYSDATETIME()
          )`,
          [
            svcCode,
            Number(appointmentId),
            serviceDirection,
            resolvedServiceDue,
            String(orderCode),
            `PAYOS-SVC-${orderCode}`,
            operatorUserId ? Number(operatorUserId) : null,
            serviceReason,
          ]
        );
        await mgr.query(
          `INSERT INTO dbo.appointment_payments (
            payment_code, appointment_id, prescription_id, transaction_direction,
            payment_method, amount, payment_tx_status, gateway_transaction_ref, idempotency_key,
            operator_user_id, reason, created_at
          )
          VALUES (
            @0, @1, @2, N'PRESCRIPTION_COUNTER_SALE',
            N'PAYOS', @3, N'PENDING', @4, @5,
            @6, N'Tạo mã VietQR PayOS tại quầy (phần đơn thuốc)', SYSDATETIME()
          )`,
          [
            rxCode,
            Number(appointmentId),
            Number(prescriptionId),
            resolvedRxDue,
            `${orderCode}-RX`,
            `PAYOS-RX-${orderCode}`,
            operatorUserId ? Number(operatorUserId) : null,
          ]
        );
        createdCodes.push(svcCode, rxCode);
      } else if (resolvedRxDue > 0 && prescriptionId) {
        const rxCode = `PAY-RX-${orderCode}`;
        await mgr.query(
          `INSERT INTO dbo.appointment_payments (
            payment_code, appointment_id, prescription_id, transaction_direction,
            payment_method, amount, payment_tx_status, gateway_transaction_ref, idempotency_key,
            operator_user_id, reason, created_at
          )
          VALUES (
            @0, @1, @2, N'PRESCRIPTION_COUNTER_SALE',
            N'PAYOS', @3, N'PENDING', @4, @5,
            @6, N'Tạo mã VietQR PayOS thu tiền đơn thuốc tại quầy', SYSDATETIME()
          )`,
          [
            rxCode,
            Number(appointmentId),
            Number(prescriptionId),
            resolvedRxDue,
            String(orderCode),
            `PAYOS-${orderCode}`,
            operatorUserId ? Number(operatorUserId) : null,
          ]
        );
        createdCodes.push(rxCode);
      } else {
        const svcCode = `PAY-SVC-${orderCode}`;
        await mgr.query(
          `INSERT INTO dbo.appointment_payments (
            payment_code, appointment_id, prescription_id, transaction_direction,
            payment_method, amount, payment_tx_status, gateway_transaction_ref, idempotency_key,
            operator_user_id, reason, created_at
          )
          VALUES (
            @0, @1, NULL, @2,
            N'PAYOS', @3, N'PENDING', @4, @5,
            @6, @7, SYSDATETIME()
          )`,
          [
            svcCode,
            Number(appointmentId),
            serviceDirection,
            Math.max(1000, resolvedServiceDue || Number(amount || 0)),
            String(orderCode),
            `PAYOS-${orderCode}`,
            operatorUserId ? Number(operatorUserId) : null,
            serviceReason,
          ]
        );
        createdCodes.push(svcCode);
      }

      return { paymentCode: createdCodes[0], paymentCodes: createdCodes };
    };

    return manager ? work(manager) : this.runTransaction(work);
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
         AND leave_status IN ('PENDING', 'APPROVED')
         AND leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY')`,
      [Number(staffUserId), yearMonth]
    );
    return rows && rows.length > 0 ? Number(rows[0].total_leaves) : 0;
  }

  async hasActiveLeaveOnDate(staffUserId, leaveDate, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT COUNT(*) AS cnt
       FROM dbo.leave_requests
       WHERE staff_user_id = @0
         AND leave_date = @1
         AND leave_status IN (N'PENDING', N'APPROVED')`,
      [Number(staffUserId), leaveDate]
    );
    return Number(rows?.[0]?.cnt || 0) > 0;
  }

  async createReceptionistLeave(leaveData, manager = null) {
    return requestStaffLeave(this.dataSource, manager, {
      staffUserId: Number(leaveData.staffUserId), role: 'LT', leaveDate: leaveData.leaveDate,
      reason: leaveData.reasonDetail || 'Xin nghỉ phép lễ tân theo kế hoạch', group: leaveData.leaveReasonGroup,
    });
  }

  async notifyManagersReceptionistLeave({ staffUserId, staffName, leaveDate, leaveRequestId, reasonDetail }, manager = null) {
    try {
      const mgr = manager || this.dataSource;
      if (!mgr?.isInitialized && !manager) return;
      const managers = await mgr.query(
        `SELECT u.user_id
         FROM dbo.users u
         INNER JOIN dbo.roles r ON r.role_id = u.role_id
         WHERE r.role_code = N'QL' AND u.account_status = N'ACTIVE'`
      );
      for (const ql of managers || []) {
        await mgr.query(
          `INSERT INTO dbo.system_notifications (
             recipient_user_id, severity, notification_type, title, content, reference_type, reference_id, created_at
           )
           VALUES (
             @0, N'WARNING', N'RECEPTION_LEAVE_ALERT',
             @1, @2, N'LEAVE_REQUEST', @3, SYSDATETIME()
           )`,
          [
            Number(ql.user_id),
            `Cảnh báo trống quầy Lễ tân ngày ${leaveDate}`,
            `Lễ tân ${staffName || `#${staffUserId}`} vừa gửi đơn xin nghỉ phép ngày ${leaveDate} (Lý do: ${reasonDetail || 'Nghỉ theo kế hoạch'}). Vui lòng duyệt và sắp xếp người trực quầy thay thế.`,
            String(leaveRequestId || ''),
          ]
        );
      }
    } catch (err) {
      logger.warn('notifyManagersReceptionistLeave failed:', err?.message || err);
    }
  }

  async findLeaveRequestById(leaveRequestId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(`SELECT * FROM dbo.leave_requests WHERE leave_request_id = @0`, [Number(leaveRequestId)]);
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async cancelLeaveRequest(leaveRequestId, staffUserId) {
    return cancelStaffLeave(staffUserId, leaveRequestId, this.dataSource);
  }

  async listRecentPendingPayosOrderCodes(limit = 5) {
    const safeLimit = Math.max(1, Math.min(20, Number(limit) || 5));
    const rows = await this.dataSource.query(
      `SELECT TOP (@0) gateway_transaction_ref AS order_code
       FROM dbo.appointment_payments
       WHERE payment_method = N'PAYOS'
         AND payment_tx_status = N'PENDING'
         AND transaction_direction IN (N'SERVICE_CHARGE', N'WEIGHT_TOPUP', N'PRESCRIPTION_COUNTER_SALE')
         AND gateway_transaction_ref IS NOT NULL
         AND gateway_transaction_ref NOT LIKE N'%-RX'
         AND TRY_CAST(gateway_transaction_ref AS BIGINT) IS NOT NULL
         AND created_at >= DATEADD(HOUR, -24, SYSDATETIME())
       GROUP BY gateway_transaction_ref
       ORDER BY MAX(payment_id) DESC`,
      [safeLimit]
    );
    return (rows || []).map((r) => String(r.order_code)).filter(Boolean);
  }

  // 16. Ghi Audit Log vào dbo.system_audit_logs
  async logAudit(auditData, manager = null) {
    try {
      const mgr = manager || this.dataSource;
      const rawGroup = String(auditData.auditGroup || 'BOOKING_POS').trim().toUpperCase();
      const safeAuditGroup = ALLOWED_AUDIT_GROUPS.has(rawGroup) ? rawGroup : 'BOOKING_POS';
      const rawIp = auditData.ipAddress ?? auditData.ip_address ?? getClientIp();
      const resolvedIp = rawIp ? String(rawIp).trim().replace(/^::ffff:/i, '').slice(0, 45) : null;
      await mgr.query(
        `INSERT INTO dbo.system_audit_logs (
          actor_user_id, actor_role, audit_group, action_type,
          entity_name, entity_id, old_values, new_values, reason, ip_address, created_at
        )
        VALUES (
          @0, @1, @2, @3,
          @4, @5, @6, @7, @8, @9, SYSDATETIME()
        )`,
        [
          auditData.actorUserId ? Number(auditData.actorUserId) : null,
          auditData.actorRole || 'LT',
          safeAuditGroup,
          auditData.actionType,
          auditData.entityName || 'APPOINTMENT',
          String(auditData.entityId || ''),
          auditData.oldValues ? JSON.stringify(auditData.oldValues) : null,
          auditData.newValues ? JSON.stringify(auditData.newValues) : null,
          auditData.reason || null,
          resolvedIp,
        ]
      );
    } catch (e) {
      // Audit log error never breaks business transaction
      logger.error('ReceptionistRepository.logAudit failed', {
        errorName: e?.name,
        message: e?.message,
        actionType: auditData?.actionType,
        auditGroup: auditData?.auditGroup,
      });
    }
  }
}

export const receptionistRepository = new ReceptionistRepository();
export default receptionistRepository;
