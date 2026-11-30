// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';

export class CareStaffRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  /**
   * Lấy danh sách nhiệm vụ chăm sóc được phân công cho NVCS
   */
  async findCareTasks({ careStaffUserId, date, status, stage, manager = null }) {
    const mgr = manager || this.dataSource;
    const whereClauses = [];
    const params = [];
    let pIdx = 0;

    if (careStaffUserId) {
      whereClauses.push(`ai.assigned_staff_user_id = @${pIdx++}`);
      params.push(careStaffUserId);
    }

    if (date) {
      whereClauses.push(`a.scheduled_date = @${pIdx++}`);
      params.push(date);
    }

    if (status) {
      whereClauses.push(`ai.item_status = @${pIdx++}`);
      params.push(status);
    }

    if (stage !== undefined && stage !== null) {
      whereClauses.push(`ai.care_step_stage = @${pIdx++}`);
      params.push(stage);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const query = `
      SELECT 
        ai.appointment_item_id,
        ai.appointment_id,
        ai.sequence_order,
        ai.assigned_staff_user_id,
        ai.item_start_time,
        ai.item_end_time,
        ai.duration_minutes,
        ai.item_status,
        ai.care_step_stage,
        ai.started_at,
        ai.completed_at,
        ai.staff_notes,
        ai.completion_idempotency_key,
        ai.is_preferred_staff,
        s.service_id,
        s.service_name,
        s.service_kind,
        a.appointment_code,
        a.scheduled_date,
        a.appointment_status,
        a.checked_in_at,
        p.pet_id,
        p.pet_name,
        p.gender AS pet_gender,
        p.weight_kg AS pet_weight_kg,
        p.allergies AS pet_allergies,
        p.special_behaviors AS pet_special_behaviors,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      JOIN dbo.services s ON ai.service_id = s.service_id
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      ${whereSql}
      ORDER BY a.scheduled_date ASC, ai.item_start_time ASC, ai.sequence_order ASC
    `;

    return await mgr.query(query, params);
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
        ai.item_start_time,
        ai.item_end_time,
        ai.duration_minutes,
        ai.item_status,
        ai.care_step_stage,
        ai.started_at,
        ai.completed_at,
        ai.staff_notes,
        ai.completion_idempotency_key,
        ai.is_preferred_staff,
        s.service_id,
        s.service_name,
        s.service_kind,
        a.appointment_code,
        a.scheduled_date,
        a.appointment_status,
        a.checked_in_at,
        p.pet_id,
        p.pet_name,
        p.gender AS pet_gender,
        p.weight_kg AS pet_weight_kg,
        p.allergies AS pet_allergies,
        p.special_behaviors AS pet_special_behaviors,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      JOIN dbo.services s ON ai.service_id = s.service_id
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      WHERE ai.appointment_item_id = @0
    `;
    const res = await mgr.query(query, [appointmentItemId]);
    return res[0] || null;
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
        mr.assessment_diagnosis AS diagnosis,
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

  /**
   * Đếm số ngày nghỉ đã được phê duyệt trong tháng
   */
  async countApprovedLeavesInMonth(careStaffUserId, year, month, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT COUNT(*) AS count
      FROM dbo.leave_requests
      WHERE staff_user_id = @0
        AND leave_status = 'APPROVED'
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
    const mgr = manager || this.dataSource;
    const { staffUserId, leaveDate, reason, isOverQuotaUnpaid = 0 } = leaveData;

    const query = `
      DECLARE @TempLeave TABLE (leave_request_id BIGINT);
      INSERT INTO dbo.leave_requests (
        staff_user_id, staff_role, leave_date,
        leave_category, leave_reason_group, reason_detail,
        leave_status, blocks_booking_slots, is_over_quota_unpaid,
        affected_appointments_count, created_by_user_id, created_at
      )
      OUTPUT INSERTED.leave_request_id INTO @TempLeave
      VALUES (
        @0, N'NVCS', @1,
        N'PLANNED', N'ROTATIONAL', @2,
        N'PENDING', 1, @3,
        0, @0, SYSDATETIME()
      );
      SELECT leave_request_id FROM @TempLeave;
    `;
    const res = await mgr.query(query, [staffUserId, leaveDate, reason, isOverQuotaUnpaid]);
    return res[0]?.leave_request_id;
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
        lr.leave_date,
        lr.leave_category,
        lr.leave_reason_group,
        lr.reason_detail,
        lr.leave_status,
        lr.is_over_quota_unpaid,
        lr.manager_note,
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
