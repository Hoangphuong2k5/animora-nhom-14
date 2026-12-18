// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';
import { lockAppointment } from './appointment-execution.repository.js';
import { requestStaffLeave } from './staff-leave.repository.js';
import {
  fetchAppointmentItemsMap,
  joinAppointmentServiceNames,
} from '../utils/appointment_items_helper.js';

export class CareStaffRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  /**
   * Lấy danh sách nhiệm vụ chăm sóc được phân công cho NVCS
   */
  async findCareTasks({ careStaffUserId, date, status, stage, manager = null }) {
    const mgr = manager || this.dataSource;
    const careStaffIdParam = careStaffUserId ? Number(careStaffUserId) : null;
    const dateParam = date && String(date).trim() ? String(date).trim() : null;
    const statusParam = status && String(status).trim() ? String(status).trim() : null;
    const stageParam = stage !== undefined && stage !== null ? Number(stage) : null;

    const query = `
      SELECT 
        ai.appointment_item_id,
        ai.appointment_id,
        ai.sequence_order,
        ai.assigned_staff_user_id,
        CONVERT(VARCHAR(5), ai.item_start_time, 108) AS item_start_time,
        CONVERT(VARCHAR(5), ai.item_end_time, 108) AS item_end_time,
        ai.duration_minutes,
        ai.item_status,
        ai.care_step_stage,
        ai.started_at,
        ai.completed_at,
        ai.staff_notes,
        ai.completion_idempotency_key,
        ai.is_preferred_staff,
        ai.base_price_snapshot,
        ai.adjusted_base_price,
        COALESCE(ai.adjusted_base_price, ai.base_price_snapshot) AS effective_base_price,
        ai.preferred_staff_surcharge,
        ai.line_final_amount,
        s.service_id,
        s.service_name,
        s.service_kind,
        a.appointment_code,
        CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
        a.appointment_status,
        a.payment_status,
        a.payment_timing,
        a.subtotal_amount,
        a.preferred_surcharge_total,
        a.voucher_discount_amount,
        a.emergency_discount_amount,
        a.weight_adjustment_delta,
        a.final_total_amount,
        a.paid_amount,
        a.booked_weight_kg,
        a.booking_channel,
        a.checked_in_at,
        a.created_at,
        a.cancelled_at,
        a.counter_actual_weight_kg,
        a.customer_note,
        p.pet_id,
        p.pet_name,
        p.species_id,
        sp.species_code,
        b.breed_name,
        p.custom_breed_name,
        p.gender AS pet_gender,
        CONVERT(VARCHAR(10), p.birth_date, 23) AS pet_birth_date,
        p.avatar_url AS pet_avatar_url,
        p.neutered_status AS pet_neutered_status,
        p.medical_locked AS pet_medical_locked,
        p.weight_kg AS pet_weight_kg,
        p.allergies AS pet_allergies,
        p.special_behaviors AS pet_special_behaviors,
        c.customer_id,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone,
        u.email AS customer_email
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      JOIN dbo.services s ON ai.service_id = s.service_id
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      LEFT JOIN dbo.pet_species sp ON p.species_id = sp.species_id
      LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      WHERE s.service_kind = N'CARE'
        AND a.appointment_status NOT IN (N'HOLDING', N'HOLD_EXPIRED')
        AND (@0 IS NULL OR ai.assigned_staff_user_id = @0)
        AND (@1 IS NULL OR a.scheduled_date = TRY_CONVERT(DATE, @1))
        AND (@2 IS NULL OR ai.item_status = @2)
        AND (@3 IS NULL OR ai.care_step_stage = @3)
      ORDER BY a.scheduled_date ASC, ai.item_start_time ASC, ai.sequence_order ASC
    `;

    const rows = (await mgr.query(query, [careStaffIdParam, dateParam, statusParam, stageParam])) || [];
    if (rows.length === 0) return [];

    const itemsByApt = await fetchAppointmentItemsMap(
      mgr,
      rows.map((r) => r.appointment_id)
    );
    return rows.map((row) => {
      const bookingItems = itemsByApt.get(Number(row.appointment_id)) || [];
      return {
        ...row,
        booking_items: bookingItems,
        booking_service_names: joinAppointmentServiceNames(bookingItems, row.service_name),
      };
    });
  }

  /**
   * Lấy chi tiết một nhiệm vụ chăm sóc theo appointment_item_id
   */
  async findCareTaskById(appointmentItemId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        ai.appointment_item_id,
        ai.appointment_id,
        ai.sequence_order,
        ai.assigned_staff_user_id,
        CONVERT(VARCHAR(5), ai.item_start_time, 108) AS item_start_time,
        CONVERT(VARCHAR(5), ai.item_end_time, 108) AS item_end_time,
        ai.duration_minutes,
        ai.item_status,
        ai.care_step_stage,
        ai.started_at,
        ai.completed_at,
        ai.staff_notes,
        ai.completion_idempotency_key,
        ai.is_preferred_staff,
        ai.base_price_snapshot,
        ai.adjusted_base_price,
        COALESCE(ai.adjusted_base_price, ai.base_price_snapshot) AS effective_base_price,
        ai.preferred_staff_surcharge,
        ai.line_final_amount,
        s.service_id,
        s.service_name,
        s.service_kind,
        a.appointment_code,
        CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
        a.appointment_status,
        a.payment_status,
        a.payment_timing,
        a.subtotal_amount,
        a.preferred_surcharge_total,
        a.voucher_discount_amount,
        a.emergency_discount_amount,
        a.weight_adjustment_delta,
        a.final_total_amount,
        a.paid_amount,
        a.booked_weight_kg,
        a.booking_channel,
        a.checked_in_at,
        a.created_at,
        a.cancelled_at,
        a.counter_actual_weight_kg,
        a.customer_note,
        p.pet_id,
        p.pet_name,
        p.species_id,
        sp.species_code,
        b.breed_name,
        p.custom_breed_name,
        p.gender AS pet_gender,
        CONVERT(VARCHAR(10), p.birth_date, 23) AS pet_birth_date,
        p.avatar_url AS pet_avatar_url,
        p.neutered_status AS pet_neutered_status,
        p.medical_locked AS pet_medical_locked,
        p.weight_kg AS pet_weight_kg,
        p.allergies AS pet_allergies,
        p.special_behaviors AS pet_special_behaviors,
        c.customer_id,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone,
        u.email AS customer_email
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      JOIN dbo.services s ON ai.service_id = s.service_id
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      LEFT JOIN dbo.pet_species sp ON p.species_id = sp.species_id
      LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      WHERE ai.appointment_item_id = @0 AND s.service_kind = N'CARE'
    `;
    const res = await mgr.query(query, [appointmentItemId]);
    const task = res?.[0] || null;
    if (!task) return null;
    const itemsByApt = await fetchAppointmentItemsMap(mgr, [task.appointment_id]);
    const bookingItems = itemsByApt.get(Number(task.appointment_id)) || [];
    return {
      ...task,
      booking_items: bookingItems,
      booking_service_names: joinAppointmentServiceNames(bookingItems, task.service_name),
    };
  }

  async lockCareTask(appointmentItemId, manager) {
    const [link] = await manager.query(
      'SELECT appointment_id FROM dbo.appointment_items WHERE appointment_item_id = @0', [appointmentItemId]
    );
    if (!link) return null;
    await lockAppointment(manager, link.appointment_id);
    return this.findCareTaskById(appointmentItemId, manager);
  }

  /**
   * Tra cứu dặn dò/ghi chú của Bác sĩ đối với thú cưng từ hồ sơ bệnh án
   */
  async findDoctorCareNotesByPetId(petId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        mr.medical_record_id,
        mr.record_code,
        mr.appointment_id,
        mr.doctor_user_id,
        u.full_name AS doctor_name,
        mr.care_notes_for_staff,
        mr.created_at,
        a.scheduled_date
      FROM dbo.medical_records mr
      JOIN dbo.users u ON mr.doctor_user_id = u.user_id
      LEFT JOIN dbo.appointments a ON mr.appointment_id = a.appointment_id
      WHERE mr.pet_id = @0 
        AND mr.care_notes_for_staff IS NOT NULL 
        AND LEN(TRIM(mr.care_notes_for_staff)) > 0
      ORDER BY mr.created_at DESC
    `;
    return await mgr.query(query, [petId]);
  }

  /**
   * Lấy lịch sử các bước chăm sóc (step logs) của ca dịch vụ
   */
  async findCareStepLogs(appointmentItemId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        l.care_step_log_id,
        l.appointment_item_id,
        l.step_stage,
        l.step_label,
        l.pet_condition_note,
        l.recorded_by_user_id,
        u.full_name AS recorded_by_name,
        l.recorded_at
      FROM dbo.appointment_care_step_logs l
      JOIN dbo.users u ON l.recorded_by_user_id = u.user_id
      WHERE l.appointment_item_id = @0
      ORDER BY l.step_stage ASC, l.recorded_at ASC
    `;
    return await mgr.query(query, [appointmentItemId]);
  }

  /**
   * Kiểm tra xem bước đã ghi log chưa (để tránh ghi đè)
   */
  async findCareStepLogInStage(appointmentItemId, stepStage, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT TOP 1 *
      FROM dbo.appointment_care_step_logs
      WHERE appointment_item_id = @0 AND step_stage = @1
    `;
    const res = await mgr.query(query, [appointmentItemId, stepStage]);
    return res[0] || null;
  }

  /**
   * Cập nhật tiến độ bước chăm sóc và ghi log
   */
  async updateCareStep({ appointmentItemId, stepStage, stepLabel, petConditionNote, photoUrls = null, careStaffUserId, idempotencyKey = null }, manager = null) {
    const mgr = manager || this.dataSource;

    // 1. Cập nhật appointment_items
    if (stepStage === 1) {
      await mgr.query(`
        UPDATE dbo.appointment_items
        SET care_step_stage = @0,
            item_status = 'IN_PROGRESS',
            started_at = COALESCE(started_at, SYSDATETIME())
        WHERE appointment_item_id = @1
      `, [stepStage, appointmentItemId]);
    } else if (stepStage === 2 || stepStage === 3) {
      await mgr.query(`
        UPDATE dbo.appointment_items
        SET care_step_stage = @0,
            item_status = 'IN_PROGRESS'
        WHERE appointment_item_id = @1
      `, [stepStage, appointmentItemId]);
    } else if (stepStage === 4) {
      await mgr.query(`
        UPDATE dbo.appointment_items
        SET care_step_stage = 4,
            item_status = 'COMPLETED',
            completed_at = SYSDATETIME(),
            completion_idempotency_key = @0
        WHERE appointment_item_id = @1
      `, [idempotencyKey, appointmentItemId]);
    }

    // 2. Chèn bản ghi log vào dbo.appointment_care_step_logs
    const insertLogQuery = `
      INSERT INTO dbo.appointment_care_step_logs (
        appointment_item_id, step_stage, step_label, pet_condition_note, recorded_by_user_id, recorded_at
      )
      OUTPUT INSERTED.care_step_log_id
      VALUES (
        @0, @1, @2, @3, @4, SYSDATETIME()
      )
    `;
    const logRes = await mgr.query(insertLogQuery, [
      appointmentItemId,
      stepStage,
      stepLabel,
      petConditionNote || null,
      careStaffUserId,
    ]);

    return logRes[0]?.care_step_log_id;
  }

  /**
   * Cập nhật ghi chú của nhân viên chăm sóc
   */
  async updateStaffNotes(appointmentItemId, staffNotes, manager = null) {
    const mgr = manager || this.dataSource;
    await mgr.query(`
      UPDATE dbo.appointment_items
      SET staff_notes = @0
      WHERE appointment_item_id = @1
    `, [staffNotes, appointmentItemId]);
    return true;
  }

  /**
   * Tra cứu lịch hẹn có yêu cầu đích danh NVCS vào ngày nghỉ
   */
  async findPreferredAppointmentsOnDate(careStaffUserId, leaveDate, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        ai.appointment_item_id,
        ai.appointment_id,
        ai.service_id,
        a.appointment_code,
        a.scheduled_date,
        ai.item_start_time,
        ai.item_end_time,
        s.service_name
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      JOIN dbo.services s ON ai.service_id = s.service_id
      WHERE ai.assigned_staff_user_id = @0
        AND a.scheduled_date = @1
        AND ai.is_preferred_staff = 1
        AND a.appointment_status NOT IN ('CANCELLED', 'COMPLETED')
    `;
    return await mgr.query(query, [careStaffUserId, leaveDate]);
  }

  async hasActiveLeaveOnDate(careStaffUserId, leaveDate, manager = null) {
    const mgr = manager || this.dataSource;
    const res = await mgr.query(
      `SELECT COUNT(*) AS count
       FROM dbo.leave_requests
       WHERE staff_user_id = @0
         AND leave_date = @1
         AND leave_status IN (N'PENDING', N'APPROVED')`,
      [careStaffUserId, leaveDate]
    );
    return Number(res[0]?.count || 0) > 0;
  }

  /**
   * Đếm số ngày nghỉ hiệu lực (APPROVED + PENDING) trong tháng
   */
  async countApprovedLeavesInMonth(careStaffUserId, year, month, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT COUNT(*) AS count
      FROM dbo.leave_requests
      WHERE staff_user_id = @0
        AND leave_status IN (N'APPROVED', N'PENDING')
        AND leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY')
        AND YEAR(leave_date) = @1
        AND MONTH(leave_date) = @2
    `;
    const res = await mgr.query(query, [careStaffUserId, year, month]);
    return Number(res[0]?.count || 0);
  }

  /**
   * Tạo đơn xin nghỉ phép kế hoạch cho NVCS
   */
  async insertCareStaffLeaveRequest(leaveData, manager = null) {
    return requestStaffLeave(this.dataSource, manager, { ...leaveData, role: 'NVCS' });
  }

  /**
   * Lấy danh sách đơn xin nghỉ phép của NVCS
   */
  async findCareStaffLeaves(careStaffUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        lr.leave_request_id,
        lr.staff_user_id,
        lr.staff_role,
        CONVERT(VARCHAR(10), lr.leave_date, 23) AS leave_date,
        lr.leave_category,
        lr.leave_reason_group,
        lr.reason_detail,
        lr.leave_status,
        lr.is_over_quota_unpaid,
        lr.review_note,
        lr.review_note AS manager_note,
        lr.created_at,
        lr.reviewed_at
      FROM dbo.leave_requests lr
      WHERE lr.staff_user_id = @0
      ORDER BY lr.created_at DESC
    `;
    return await mgr.query(query, [careStaffUserId]);
  }
}

export const careStaffRepository = new CareStaffRepository();
