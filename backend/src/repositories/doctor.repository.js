// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';

export class DoctorRepository {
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

  // ==========================================
  // MODULE 1: SHIFT & APPOINTMENTS
  // ==========================================

  async findDoctorAppointments({ doctorUserId, date, status, isPreferredStaff }, manager = null) {
    const mgr = manager || this.dataSource;
    let whereClauses = ['ai.assigned_staff_user_id = @0'];
    let params = [doctorUserId];
    let pIdx = 1;

    if (date) {
      whereClauses.push(`a.scheduled_date = @${pIdx++}`);
      params.push(date);
    }
    if (status) {
      whereClauses.push(`a.appointment_status = @${pIdx++}`);
      params.push(status);
    }
    if (isPreferredStaff !== undefined && isPreferredStaff !== null) {
      whereClauses.push(`ai.is_preferred_staff = @${pIdx++}`);
      params.push(isPreferredStaff ? 1 : 0);
    }

    const query = `
      SELECT 
        a.appointment_id,
        a.appointment_code,
        a.scheduled_date,
        a.start_time AS scheduled_start_time,
        a.end_time AS scheduled_end_time,
        a.appointment_status,
        ai.is_preferred_staff,
        a.booking_channel,
        a.checked_in_at,
        p.pet_id,
        p.pet_name,
        p.weight_kg AS pet_registered_weight,
        p.allergies AS pet_allergies,
        p.special_behaviors,
        c.customer_id,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone,
        ai.appointment_item_id,
        ai.service_id,
        s.service_name,
        s.service_kind,
        ai.item_status,
        ai.line_final_amount
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      JOIN dbo.services s ON ai.service_id = s.service_id
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY a.scheduled_date ASC, a.start_time ASC
    `;
    return await mgr.query(query, params);
  }

  async findAppointmentById(appointmentId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        a.appointment_id,
        a.appointment_code,
        a.scheduled_date,
        a.start_time AS scheduled_start_time,
        a.end_time AS scheduled_end_time,
        a.appointment_status,
        a.booking_channel,
        a.checked_in_at,
        p.pet_id,
        p.pet_name,
        p.gender AS pet_gender,
        p.birth_date AS pet_dob,
        p.weight_kg AS pet_registered_weight,
        p.allergies AS pet_allergies,
        p.special_behaviors,
        c.customer_id,
        u.user_id AS customer_user_id,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone,
        u.email AS customer_email
      FROM dbo.appointments a
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      WHERE a.appointment_id = @0
    `;
    const res = await mgr.query(query, [appointmentId]);
    if (!res[0]) return null;

    const apt = res[0];
    const itemsQuery = `
      SELECT 
        ai.appointment_item_id,
        ai.service_id,
        s.service_name,
        s.service_kind,
        ai.assigned_staff_user_id,
        ai.is_preferred_staff,
        ai.item_status,
        ai.line_final_amount
      FROM dbo.appointment_items ai
      JOIN dbo.services s ON ai.service_id = s.service_id
      WHERE ai.appointment_id = @0
    `;
    apt.items = await mgr.query(itemsQuery, [appointmentId]);
    return apt;
  }

  async updateAppointmentStatus(appointmentId, status, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      UPDATE dbo.appointments
      SET appointment_status = @0, updated_at = SYSDATETIME()
      WHERE appointment_id = @1
    `;
    await mgr.query(query, [status, appointmentId]);

    const itemQuery = `
      UPDATE dbo.appointment_items
      SET item_status = @0
      WHERE appointment_id = @1
    `;
    await mgr.query(itemQuery, [status, appointmentId]);
  }

  // ==========================================
  // MODULE 2: MEDICAL RECORDS (SOAP)
  // ==========================================

  async findMedicalRecordByAppointmentId(appointmentId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        mr.medical_record_id,
        mr.record_code,
        mr.pet_id,
        mr.appointment_id,
        mr.doctor_user_id,
        u.full_name AS doctor_name,
        mr.visit_date,
        mr.subjective_symptoms,
        mr.objective_findings,
        mr.actual_weight_kg,
        mr.temperature_c,
        mr.assessment_diagnosis,
        mr.severity_level,
        mr.plan_treatment,
        mr.doctor_advice,
        mr.care_notes_for_staff,
        mr.follow_up_date,
        mr.created_at,
        mr.updated_at
      FROM dbo.medical_records mr
      JOIN dbo.users u ON mr.doctor_user_id = u.user_id
      WHERE mr.appointment_id = @0
    `;
    const res = await mgr.query(query, [appointmentId]);
    return res[0] || null;
  }

  async findMedicalRecordsByPetId(petId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        mr.medical_record_id,
        mr.record_code,
        mr.pet_id,
        mr.appointment_id,
        mr.doctor_user_id,
        u.full_name AS doctor_name,
        mr.visit_date,
        mr.subjective_symptoms,
        mr.objective_findings,
        mr.actual_weight_kg,
        mr.temperature_c,
        mr.assessment_diagnosis,
        mr.severity_level,
        mr.plan_treatment,
        mr.doctor_advice,
        mr.care_notes_for_staff,
        mr.follow_up_date,
        mr.created_at
      FROM dbo.medical_records mr
      JOIN dbo.users u ON mr.doctor_user_id = u.user_id
      WHERE mr.pet_id = @0
      ORDER BY mr.visit_date DESC
    `;
    return await mgr.query(query, [petId]);
  }

  async findMedicalRecordById(recordId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        mr.medical_record_id,
        mr.record_code,
        mr.pet_id,
        mr.appointment_id,
        mr.doctor_user_id,
        u.full_name AS doctor_name,
        mr.visit_date,
        mr.subjective_symptoms,
        mr.objective_findings,
        mr.actual_weight_kg,
        mr.temperature_c,
        mr.assessment_diagnosis,
        mr.severity_level,
        mr.plan_treatment,
        mr.doctor_advice,
        mr.care_notes_for_staff,
        mr.follow_up_date,
        mr.created_at,
        mr.updated_at
      FROM dbo.medical_records mr
      JOIN dbo.users u ON mr.doctor_user_id = u.user_id
      WHERE mr.medical_record_id = @0
    `;
    const res = await mgr.query(query, [recordId]);
    return res[0] || null;
  }

  async insertMedicalRecord(recordData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      recordCode,
      petId,
      appointmentId,
      doctorUserId,
      subjectiveSymptoms,
      objectiveFindings,
      actualWeightKg,
      temperatureC,
      assessmentDiagnosis,
      severityLevel,
      planTreatment,
      doctorAdvice,
      careNotesForStaff,
      followUpDate,
    } = recordData;

    const query = `
      INSERT INTO dbo.medical_records (
        record_code, pet_id, appointment_id, doctor_user_id,
        visit_date, subjective_symptoms, objective_findings,
        actual_weight_kg, temperature_c, assessment_diagnosis,
        severity_level, plan_treatment, doctor_advice,
        care_notes_for_staff, follow_up_date, created_at, updated_at
      )
      OUTPUT INSERTED.medical_record_id
      VALUES (
        @0, @1, @2, @3,
        SYSDATETIME(), @4, @5,
        @6, @7, @8,
        @9, @10, @11,
        @12, @13, SYSDATETIME(), SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [
      recordCode,
      petId,
      appointmentId,
      doctorUserId,
      subjectiveSymptoms || null,
      objectiveFindings || null,
      actualWeightKg,
      temperatureC,
      assessmentDiagnosis,
      severityLevel,
      planTreatment || null,
      doctorAdvice || null,
      careNotesForStaff || null,
      followUpDate || null,
    ]);
    return res[0]?.medical_record_id;
  }

  async updateMedicalRecord(recordId, updateData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      subjectiveSymptoms,
      objectiveFindings,
      actualWeightKg,
      temperatureC,
      assessmentDiagnosis,
      severityLevel,
      planTreatment,
      doctorAdvice,
      careNotesForStaff,
      followUpDate,
    } = updateData;

    let updates = ['updated_at = SYSDATETIME()'];
    let params = [];
    let pIdx = 0;

    if (subjectiveSymptoms !== undefined) {
      updates.push(`subjective_symptoms = @${pIdx++}`);
      params.push(subjectiveSymptoms);
    }
    if (objectiveFindings !== undefined) {
      updates.push(`objective_findings = @${pIdx++}`);
      params.push(objectiveFindings);
    }
    if (actualWeightKg !== undefined) {
      updates.push(`actual_weight_kg = @${pIdx++}`);
      params.push(actualWeightKg);
    }
    if (temperatureC !== undefined) {
      updates.push(`temperature_c = @${pIdx++}`);
      params.push(temperatureC);
    }
    if (assessmentDiagnosis !== undefined) {
      updates.push(`assessment_diagnosis = @${pIdx++}`);
      params.push(assessmentDiagnosis);
    }
    if (severityLevel !== undefined) {
      updates.push(`severity_level = @${pIdx++}`);
      params.push(severityLevel);
    }
    if (planTreatment !== undefined) {
      updates.push(`plan_treatment = @${pIdx++}`);
      params.push(planTreatment);
    }
    if (doctorAdvice !== undefined) {
      updates.push(`doctor_advice = @${pIdx++}`);
      params.push(doctorAdvice);
    }
    if (careNotesForStaff !== undefined) {
      updates.push(`care_notes_for_staff = @${pIdx++}`);
      params.push(careNotesForStaff);
    }
    if (followUpDate !== undefined) {
      updates.push(`follow_up_date = @${pIdx++}`);
      params.push(followUpDate || null);
    }

    params.push(recordId);
    const query = `
      UPDATE dbo.medical_records
      SET ${updates.join(', ')}
      WHERE medical_record_id = @${pIdx}
    `;
    await mgr.query(query, params);
    return await this.findMedicalRecordById(recordId, mgr);
  }

  // ==========================================
  // MODULE 3: PRESCRIPTIONS & CLINICAL SUPPLIES
  // ==========================================

  async findProductById(productId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT product_id, product_code, product_name, unit_name AS unit, unit_price, stock_quantity, is_hidden
      FROM dbo.products
      WHERE product_id = @0
    `;
    const res = await mgr.query(query, [productId]);
    return res[0] || null;
  }

  async insertPrescription(prescriptionData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      prescriptionCode,
      medicalRecordId,
      appointmentId,
      petId,
      customerId,
      doctorUserId,
      severityLevel,
      maxRefills = 0,
      notes,
    } = prescriptionData;

    const query = `
      INSERT INTO dbo.prescriptions (
        prescription_code, medical_record_id, appointment_id,
        pet_id, customer_id, doctor_user_id, prescribed_date,
        severity_level, max_refills, used_refills,
        prescription_status, notes, counter_payment_status,
        created_at, updated_at
      )
      OUTPUT INSERTED.prescription_id
      VALUES (
        @0, @1, @2,
        @3, @4, @5, SYSDATETIME(),
        @6, @7, 0,
        N'ISSUED', @8, N'NONE',
        SYSDATETIME(), SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [
      prescriptionCode,
      medicalRecordId,
      appointmentId,
      petId,
      customerId,
      doctorUserId,
      severityLevel,
      maxRefills,
      notes || null,
    ]);
    return res[0]?.prescription_id;
  }

  async insertPrescriptionItem(itemData, manager = null) {
    const mgr = manager || this.dataSource;
    const { prescriptionId, productId, quantity, dosage, durationDays, unitPriceSnapshot, instructions } = itemData;

    const query = `
      INSERT INTO dbo.prescription_items (
        prescription_id, product_id, quantity, dosage,
        duration_days, unit_price_snapshot, usage_instructions
      )
      OUTPUT INSERTED.prescription_item_id
      VALUES (
        @0, @1, @2, @3,
        @4, @5, @6
      )
    `;
    const res = await mgr.query(query, [
      prescriptionId,
      productId,
      quantity,
      dosage,
      durationDays || null,
      unitPriceSnapshot,
      instructions || null,
    ]);
    return res[0]?.prescription_item_id;
  }

  async findPrescriptionById(prescriptionId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        pr.prescription_id,
        pr.prescription_code,
        pr.medical_record_id,
        pr.appointment_id,
        pr.pet_id,
        p.pet_name,
        pr.customer_id,
        u_cus.full_name AS customer_name,
        pr.doctor_user_id,
        u_doc.full_name AS doctor_name,
        pr.prescribed_date,
        pr.severity_level,
        pr.max_refills,
        pr.used_refills,
        pr.prescription_status,
        pr.notes,
        pr.counter_payment_status,
        pr.counter_paid_at,
        pr.created_at
      FROM dbo.prescriptions pr
      JOIN dbo.pets p ON pr.pet_id = p.pet_id
      JOIN dbo.customers c ON pr.customer_id = c.customer_id
      JOIN dbo.users u_cus ON c.user_id = u_cus.user_id
      JOIN dbo.users u_doc ON pr.doctor_user_id = u_doc.user_id
      WHERE pr.prescription_id = @0
    `;
    const res = await mgr.query(query, [prescriptionId]);
    if (!res[0]) return null;

    const rx = res[0];
    const itemsQuery = `
      SELECT 
        pi.prescription_item_id,
        pi.product_id,
        prod.product_code,
        prod.product_name,
        prod.unit_name AS unit,
        pi.quantity,
        pi.dosage,
        pi.duration_days,
        pi.unit_price_snapshot,
        pi.usage_instructions AS instructions,
        (pi.quantity * pi.unit_price_snapshot) AS line_total
      FROM dbo.prescription_items pi
      JOIN dbo.products prod ON pi.product_id = prod.product_id
      WHERE pi.prescription_id = @0
    `;
    rx.items = await mgr.query(itemsQuery, [prescriptionId]);
    return rx;
  }

  async recordStockMovement(movementData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      productId,
      quantityDelta,
      stockBefore,
      stockAfter,
      reason = 'CLINICAL_USAGE',
      referenceType = 'APPOINTMENT',
      referenceId,
      createdByUserId,
      doctorUserId = createdByUserId,
      appointmentId = referenceId,
    } = movementData;

    const query = `
      INSERT INTO dbo.stock_movements (
        product_id, quantity_delta, defective_quantity_delta,
        stock_before, stock_after, movement_type,
        reference_type, reference_id, doctor_user_id, appointment_id,
        reason, created_by_user_id, created_at
      )
      OUTPUT INSERTED.movement_id
      VALUES (
        @0, @1, 0,
        @2, @3, N'USAGE',
        @4, @5, @6, @7,
        @8, @9, SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [
      productId,
      quantityDelta,
      stockBefore,
      stockAfter,
      referenceType,
      referenceId ? Number(referenceId) : null,
      doctorUserId ? Number(doctorUserId) : null,
      appointmentId ? Number(appointmentId) : null,
      reason,
      createdByUserId || null,
    ]);
    return res[0]?.movement_id;
  }

  async decrementProductStock(productId, quantity, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      UPDATE dbo.products
      SET stock_quantity = stock_quantity - @0, updated_at = SYSDATETIME()
      OUTPUT DELETED.stock_quantity AS stock_before, INSERTED.stock_quantity AS stock_after
      WHERE product_id = @1
    `;
    const res = await mgr.query(query, [quantity, productId]);
    return res[0] || null;
  }

  // ==========================================
  // MODULE 4: PET HEALTH SCHEDULES
  // ==========================================

  async insertHealthSchedule(scheduleData, manager = null) {
    const mgr = manager || this.dataSource;
    const { petId, medicalRecordId, scheduleType, scheduledDate, title, notes, createdByUserId } = scheduleData;

    const query = `
      INSERT INTO dbo.pet_health_schedules (
        pet_id, medical_record_id, schedule_type, next_due_date,
        title, notes, reminder_status, created_by_user_id,
        created_at
      )
      OUTPUT INSERTED.health_schedule_id
      VALUES (
        @0, @1, @2, @3,
        @4, @5, N'PENDING', @6,
        SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [
      petId,
      medicalRecordId || null,
      scheduleType,
      scheduledDate,
      title,
      notes || null,
      createdByUserId,
    ]);
    return res[0]?.health_schedule_id;
  }

  async findHealthSchedulesByPetId(petId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        phs.health_schedule_id,
        phs.pet_id,
        phs.medical_record_id,
        phs.schedule_type,
        phs.next_due_date AS scheduled_date,
        phs.title,
        phs.notes,
        phs.reminder_status,
        phs.created_by_user_id,
        u.full_name AS created_by_name,
        phs.created_at
      FROM dbo.pet_health_schedules phs
      JOIN dbo.users u ON phs.created_by_user_id = u.user_id
      WHERE phs.pet_id = @0
      ORDER BY phs.next_due_date ASC
    `;
    return await mgr.query(query, [petId]);
  }

  // ==========================================
  // MODULE 5: WAREHOUSE PROPOSALS & LEAVES
  // ==========================================

  async insertWarehouseProposal(proposalData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      proposalCode,
      proposalType,
      productId,
      proposedProductName,
      suggestedSupplierId,
      proposedQuantity,
      reason,
      proposedByDoctorId,
    } = proposalData;

    const query = `
      INSERT INTO dbo.warehouse_proposals (
        proposal_code, proposal_type, product_id,
        proposed_product_name, suggested_supplier_id,
        proposed_quantity, reason, proposal_status,
        proposed_by_doctor_id, created_at
      )
      OUTPUT INSERTED.proposal_id
      VALUES (
        @0, @1, @2,
        @3, @4,
        @5, @6, N'PENDING',
        @7, SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [
      proposalCode,
      proposalType,
      productId || null,
      proposedProductName || null,
      suggestedSupplierId || null,
      proposedQuantity || null,
      reason,
      proposedByDoctorId,
    ]);
    return res[0]?.proposal_id;
  }

  async findWarehouseProposalsByDoctor(doctorUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        wp.proposal_id,
        wp.proposal_code,
        wp.proposal_type,
        wp.product_id,
        p.product_name,
        wp.proposed_product_name,
        wp.suggested_supplier_id,
        s.supplier_name,
        wp.proposed_quantity,
        wp.reason,
        wp.proposal_status,
        wp.reviewed_by_ql_id,
        u_ql.full_name AS reviewer_name,
        wp.reviewed_at,
        wp.review_note,
        wp.linked_po_id,
        wp.created_at
      FROM dbo.warehouse_proposals wp
      LEFT JOIN dbo.products p ON wp.product_id = p.product_id
      LEFT JOIN dbo.suppliers s ON wp.suggested_supplier_id = s.supplier_id
      LEFT JOIN dbo.users u_ql ON wp.reviewed_by_ql_id = u_ql.user_id
      WHERE wp.proposed_by_doctor_id = @0
      ORDER BY wp.proposal_id DESC
    `;
    return await mgr.query(query, [doctorUserId]);
  }

  async findPreferredAppointmentsOnDate(doctorUserId, leaveDate, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT a.appointment_id, a.appointment_code, a.start_time AS scheduled_start_time
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      WHERE ai.assigned_staff_user_id = @0
        AND a.scheduled_date = @1
        AND ai.is_preferred_staff = 1
        AND a.appointment_status IN (N'PENDING', N'CONFIRMED')
    `;
    return await mgr.query(query, [doctorUserId, leaveDate]);
  }

  async countDoctorApprovedLeavesInMonth(doctorUserId, year, month, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT COUNT(1) AS count
      FROM dbo.leave_requests
      WHERE staff_user_id = @0
        AND YEAR(leave_date) = @1
        AND MONTH(leave_date) = @2
        AND leave_status IN (N'APPROVED', N'PENDING')
    `;
    const res = await mgr.query(query, [doctorUserId, year, month]);
    return Number(res[0]?.count || 0);
  }

  async insertDoctorLeaveRequest(leaveData, manager = null) {
    const mgr = manager || this.dataSource;
    const { staffUserId, leaveDate, reason, isOverQuotaUnpaid = 0 } = leaveData;

    const query = `
      INSERT INTO dbo.leave_requests (
        staff_user_id, staff_role, leave_date,
        leave_category, leave_reason_group, reason,
        leave_status, blocks_booking_slots, is_over_quota_unpaid,
        affected_appointments_count, created_by_user_id, created_at
      )
      OUTPUT INSERTED.leave_request_id
      VALUES (
        @0, N'BS', @1,
        N'PLANNED', N'ROTATIONAL', @2,
        N'PENDING', 1, @3,
        0, @0, SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [staffUserId, leaveDate, reason, isOverQuotaUnpaid]);
    return res[0]?.leave_request_id;
  }

  async findDoctorLeaveRequests(doctorUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        lr.leave_request_id,
        lr.staff_user_id,
        lr.staff_role,
        lr.leave_date,
        lr.leave_category,
        lr.reason,
        lr.leave_status,
        lr.is_over_quota_unpaid,
        lr.reviewed_by_user_id,
        u_rev.full_name AS reviewer_name,
        lr.reviewed_at,
        lr.rejection_reason,
        lr.created_at
      FROM dbo.leave_requests lr
      LEFT JOIN dbo.users u_rev ON lr.reviewed_by_user_id = u_rev.user_id
      WHERE lr.staff_user_id = @0
      ORDER BY lr.leave_date DESC
    `;
    return await mgr.query(query, [doctorUserId]);
  }
}

export default new DoctorRepository();
