// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';
import { requestStaffLeave } from './staff-leave.repository.js';
import {
  fetchAppointmentItemsMap,
  joinAppointmentServiceNames,
} from '../utils/appointment_items_helper.js';

const toUtc7DateKey = (date = new Date()) => {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
};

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
    const params = [
      Number(doctorUserId),
      date || null,
      status || null,
      isPreferredStaff !== undefined && isPreferredStaff !== null ? (isPreferredStaff ? 1 : 0) : null,
    ];

    const query = `
      SELECT 
        a.appointment_id,
        a.appointment_code,
        CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
        CONVERT(VARCHAR(5), COALESCE(ai.item_start_time, a.start_time), 108) AS scheduled_start_time,
        CONVERT(VARCHAR(5), COALESCE(ai.item_end_time, a.end_time), 108) AS scheduled_end_time,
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
        a.counter_actual_weight_kg,
        a.customer_note,
        ai.is_preferred_staff,
        a.booking_channel,
        a.checked_in_at,
        a.created_at,
        a.cancelled_at,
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
        p.weight_kg AS pet_registered_weight,
        p.allergies AS pet_allergies,
        p.special_behaviors,
        c.customer_id,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone,
        u.email AS customer_email,
        ai.appointment_item_id,
        ai.sequence_order,
        ai.service_id,
        ai.duration_minutes,
        s.service_name,
        s.service_kind,
        ai.item_status,
        ai.started_at,
        ai.completed_at,
        ai.base_price_snapshot,
        ai.adjusted_base_price,
        COALESCE(ai.adjusted_base_price, ai.base_price_snapshot) AS effective_base_price,
        ai.preferred_staff_surcharge,
        ai.line_final_amount
      FROM dbo.appointment_items ai
      JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
      JOIN dbo.pets p ON a.pet_id = p.pet_id
      LEFT JOIN dbo.pet_species sp ON p.species_id = sp.species_id
      LEFT JOIN dbo.pet_breeds b ON p.breed_id = b.breed_id
      JOIN dbo.customers c ON a.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      JOIN dbo.services s ON ai.service_id = s.service_id
      WHERE ai.assigned_staff_user_id = @0
        AND s.service_kind = N'MEDICAL'
        AND a.appointment_status NOT IN (N'HOLDING', N'HOLD_EXPIRED')
        AND (@1 IS NULL OR a.scheduled_date = TRY_CONVERT(DATE, @1))
        AND (@2 IS NULL OR a.appointment_status = @2)
        AND (@3 IS NULL OR ai.is_preferred_staff = CAST(@3 AS BIT))
      ORDER BY a.scheduled_date ASC, a.start_time ASC
    `;
    const rows = (await mgr.query(query, params)) || [];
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

  async findAppointmentById(appointmentId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        a.appointment_id,
        a.appointment_code,
        CONVERT(VARCHAR(10), a.scheduled_date, 23) AS scheduled_date,
        CONVERT(VARCHAR(5), a.start_time, 108) AS scheduled_start_time,
        CONVERT(VARCHAR(5), a.end_time, 108) AS scheduled_end_time,
        a.appointment_status,
        a.payment_timing,
        a.payment_status,
        a.subtotal_amount,
        a.preferred_surcharge_total,
        a.voucher_discount_amount,
        a.emergency_discount_amount,
        a.weight_adjustment_delta,
        a.final_total_amount,
        a.paid_amount,
        a.booked_weight_kg,
        a.counter_actual_weight_kg,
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
        ai.sequence_order,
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
      ORDER BY ai.sequence_order
    `;
    apt.items = await mgr.query(itemsQuery, [appointmentId]);
    return apt;
  }

  async updateExecutionItem(itemId, status, manager) {
    await manager.query(`
      UPDATE dbo.appointment_items
      SET item_status = @0,
          started_at = COALESCE(started_at, SYSDATETIME()),
          completed_at = CASE WHEN @0 = N'COMPLETED' THEN SYSDATETIME() ELSE completed_at END,
          completion_idempotency_key = CASE WHEN @0 = N'COMPLETED' THEN CONCAT(N'bs-complete:', @1)
                                            ELSE completion_idempotency_key END
      WHERE appointment_item_id = @1
    `, [status, itemId]);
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
        a.appointment_code,
        mr.doctor_user_id,
        u.full_name AS doctor_name,
        CONVERT(VARCHAR(10), mr.visit_date, 23) AS visit_date,
        mr.subjective_symptoms,
        mr.objective_findings,
        mr.actual_weight_kg,
        mr.temperature_c,
        mr.assessment_diagnosis,
        mr.severity_level,
        mr.plan_treatment,
        mr.doctor_advice,
        mr.care_notes_for_staff,
        CONVERT(VARCHAR(10), mr.follow_up_date, 23) AS follow_up_date,
        mr.created_at
      FROM dbo.medical_records mr
      JOIN dbo.users u ON mr.doctor_user_id = u.user_id
      LEFT JOIN dbo.appointments a ON mr.appointment_id = a.appointment_id
      WHERE mr.pet_id = @0
      ORDER BY mr.visit_date DESC, mr.medical_record_id DESC
    `;
    return await mgr.query(query, [Number(petId)]);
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

    const visitDate = recordData.visitDate || toUtc7DateKey();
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
        TRY_CONVERT(DATE, @14), @4, @5,
        @6, @7, @8,
        @9, @10, @11,
        @12, TRY_CONVERT(DATE, @13), SYSDATETIME(), SYSDATETIME()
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
      visitDate,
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

    const query = `
      UPDATE dbo.medical_records
      SET updated_at = SYSDATETIME(),
          subjective_symptoms = CASE WHEN @1 = 1 THEN @2 ELSE subjective_symptoms END,
          objective_findings = CASE WHEN @3 = 1 THEN @4 ELSE objective_findings END,
          actual_weight_kg = CASE WHEN @5 = 1 THEN CAST(@6 AS DECIMAL(6,2)) ELSE actual_weight_kg END,
          temperature_c = CASE WHEN @7 = 1 THEN CAST(@8 AS DECIMAL(4,1)) ELSE temperature_c END,
          assessment_diagnosis = CASE WHEN @9 = 1 THEN @10 ELSE assessment_diagnosis END,
          severity_level = CASE WHEN @11 = 1 THEN @12 ELSE severity_level END,
          plan_treatment = CASE WHEN @13 = 1 THEN @14 ELSE plan_treatment END,
          doctor_advice = CASE WHEN @15 = 1 THEN @16 ELSE doctor_advice END,
          care_notes_for_staff = CASE WHEN @17 = 1 THEN @18 ELSE care_notes_for_staff END,
          follow_up_date = CASE WHEN @19 = 1 THEN TRY_CONVERT(DATE, @20) ELSE follow_up_date END
      WHERE medical_record_id = @0
    `;
    const params = [
      Number(recordId),
      subjectiveSymptoms !== undefined ? 1 : 0,
      subjectiveSymptoms ?? null,
      objectiveFindings !== undefined ? 1 : 0,
      objectiveFindings ?? null,
      actualWeightKg !== undefined ? 1 : 0,
      actualWeightKg !== undefined && actualWeightKg !== null ? Number(actualWeightKg) : null,
      temperatureC !== undefined ? 1 : 0,
      temperatureC !== undefined && temperatureC !== null ? Number(temperatureC) : null,
      assessmentDiagnosis !== undefined ? 1 : 0,
      assessmentDiagnosis ?? null,
      severityLevel !== undefined ? 1 : 0,
      severityLevel ?? null,
      planTreatment !== undefined ? 1 : 0,
      planTreatment ?? null,
      doctorAdvice !== undefined ? 1 : 0,
      doctorAdvice ?? null,
      careNotesForStaff !== undefined ? 1 : 0,
      careNotesForStaff ?? null,
      followUpDate !== undefined ? 1 : 0,
      followUpDate || null,
    ];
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

    const prescribedDate = prescriptionData.prescribedDate || toUtc7DateKey();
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
        @3, @4, @5, TRY_CONVERT(DATE, @9),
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
      prescribedDate,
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
        a.appointment_code,
        pr.pet_id,
        p.pet_name,
        pr.customer_id,
        u_cus.full_name AS customer_name,
        pr.doctor_user_id,
        u_doc.full_name AS doctor_name,
        CONVERT(VARCHAR(10), pr.prescribed_date, 23) AS prescribed_date,
        pr.severity_level,
        pr.max_refills,
        pr.used_refills,
        pr.prescription_status,
        pr.notes,
        pr.counter_payment_status,
        pr.counter_paid_at,
        pr.created_at,
        mr.assessment_diagnosis AS diagnosis
      FROM dbo.prescriptions pr
      JOIN dbo.pets p ON pr.pet_id = p.pet_id
      JOIN dbo.customers c ON pr.customer_id = c.customer_id
      JOIN dbo.users u_cus ON c.user_id = u_cus.user_id
      JOIN dbo.users u_doc ON pr.doctor_user_id = u_doc.user_id
      LEFT JOIN dbo.medical_records mr ON pr.medical_record_id = mr.medical_record_id
      LEFT JOIN dbo.appointments a ON pr.appointment_id = a.appointment_id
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
        prod.stock_quantity,
        pi.quantity,
        pi.dosage,
        pi.duration_days,
        pi.unit_price_snapshot,
        pi.usage_instructions AS instructions,
        (pi.quantity * pi.unit_price_snapshot) AS line_total
      FROM dbo.prescription_items pi
      JOIN dbo.products prod ON pi.product_id = prod.product_id
      WHERE pi.prescription_id = @0
      ORDER BY pi.prescription_item_id ASC
    `;
    rx.items = await mgr.query(itemsQuery, [prescriptionId]);
    rx.total_amount = (rx.items || []).reduce((sum, it) => sum + Number(it.line_total || 0), 0);
    return rx;
  }

  async findPrescriptionsByDoctor(doctorUserId, { petId } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const normalizedPetId =
      petId !== undefined && petId !== null && petId !== '' ? Number(petId) : null;
    const params = [Number(doctorUserId), normalizedPetId];

    // Khi tra cứu theo thú cưng cụ thể (petId), hiển thị toàn bộ đơn thuốc của bé từ mọi bác sĩ để đồng bộ Sổ sức khỏe
    const [prescriptions, items] = await Promise.all([
      mgr.query(
        `SELECT
           pr.prescription_id,
           pr.prescription_code,
           pr.medical_record_id,
           pr.appointment_id,
           a.appointment_code,
           pr.pet_id,
           p.pet_name,
           pr.customer_id,
           u_cus.full_name AS customer_name,
           pr.doctor_user_id,
           u_doc.full_name AS doctor_name,
           CONVERT(VARCHAR(10), pr.prescribed_date, 23) AS prescribed_date,
           pr.severity_level,
           pr.max_refills,
           pr.used_refills,
           pr.prescription_status,
           pr.notes,
           pr.counter_payment_status,
           pr.counter_paid_at,
           pr.created_at,
           mr.assessment_diagnosis AS diagnosis
         FROM dbo.prescriptions pr
         JOIN dbo.pets p ON pr.pet_id = p.pet_id
         JOIN dbo.customers c ON pr.customer_id = c.customer_id
         JOIN dbo.users u_cus ON c.user_id = u_cus.user_id
         JOIN dbo.users u_doc ON pr.doctor_user_id = u_doc.user_id
         LEFT JOIN dbo.medical_records mr ON pr.medical_record_id = mr.medical_record_id
         LEFT JOIN dbo.appointments a ON pr.appointment_id = a.appointment_id
         WHERE (@1 IS NOT NULL AND pr.pet_id = CAST(@1 AS BIGINT))
            OR (@1 IS NULL AND pr.doctor_user_id = @0)
         ORDER BY pr.prescribed_date DESC, pr.prescription_id DESC`,
        params
      ),
      mgr.query(
        `SELECT
           pi.prescription_item_id,
           pi.prescription_id,
           pi.product_id,
           prod.product_code,
           prod.product_name,
           prod.unit_name AS unit,
           prod.stock_quantity,
           pi.quantity,
           pi.dosage,
           pi.duration_days,
           pi.unit_price_snapshot,
           pi.usage_instructions AS instructions,
           (pi.quantity * pi.unit_price_snapshot) AS line_total
         FROM dbo.prescription_items pi
         JOIN dbo.prescriptions pr ON pr.prescription_id = pi.prescription_id
         JOIN dbo.products prod ON pi.product_id = prod.product_id
         WHERE (@1 IS NOT NULL AND pr.pet_id = CAST(@1 AS BIGINT))
            OR (@1 IS NULL AND pr.doctor_user_id = @0)
         ORDER BY pi.prescription_item_id ASC`,
        params
      ),
    ]);

    if (!Array.isArray(prescriptions) || prescriptions.length === 0) {
      return [];
    }

    const itemsByRx = new Map();
    for (const item of items || []) {
      const key = Number(item.prescription_id);
      if (!itemsByRx.has(key)) itemsByRx.set(key, []);
      itemsByRx.get(key).push(item);
    }

    return prescriptions.map((rx) => {
      const rxItems = itemsByRx.get(Number(rx.prescription_id)) || [];
      return {
        ...rx,
        items: rxItems,
        total_amount: rxItems.reduce((sum, it) => sum + Number(it.line_total || 0), 0),
      };
    });
  }

  async findPetBasicById(petId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT pet_id, pet_name, weight_kg, allergies, special_behaviors, neutered_status, medical_locked
       FROM dbo.pets
       WHERE pet_id = @0`,
      [Number(petId)]
    );
    return rows?.[0] || null;
  }

  async insertDoctorPetWeightLog({ petId, appointmentId = null, weightKg, doctorUserId, note = null }, manager = null) {
    const work = async (mgr) => {
      await mgr.query(
        `UPDATE dbo.pets
         SET weight_kg = @0,
             weight_source = N'DOCTOR_VERIFIED',
             medical_locked = 1,
             medical_locked_by = @1,
             medical_locked_at = COALESCE(medical_locked_at, SYSDATETIME()),
             updated_at = SYSDATETIME()
         WHERE pet_id = @2`,
        [Number(weightKg), Number(doctorUserId), Number(petId)]
      );

      const rows = await mgr.query(
        `INSERT INTO dbo.pet_weight_logs (
           pet_id, appointment_id, weight_kg, measurement_source,
           recorded_by_user_id, recorded_by_role, note, recorded_at
         )
         OUTPUT INSERTED.weight_log_id, INSERTED.pet_id, INSERTED.appointment_id,
                INSERTED.weight_kg, INSERTED.measurement_source, INSERTED.recorded_by_user_id,
                INSERTED.recorded_by_role, INSERTED.note, INSERTED.recorded_at
         VALUES (@0, @1, @2, N'DOCTOR_UPDATE', @3, N'BS', @4, SYSDATETIME())`,
        [
          Number(petId),
          appointmentId ? Number(appointmentId) : null,
          Number(weightKg),
          Number(doctorUserId),
          note || 'Bác sĩ thú y cập nhật cân nặng lâm sàng',
        ]
      );
      return rows?.[0] || null;
    };

    return manager ? work(manager) : this.runTransaction(work);
  }

  async confirmPetCustomerNote(noteId, targetField, doctorUserId, manager = null) {
    const work = async (mgr) => {
      const rows = await mgr.query(
        `SELECT n.customer_note_id, n.pet_id, n.content, n.is_confirmed_by_doctor,
                n.merged_target_field, n.confirmed_by_doctor_id, n.confirmed_at,
                p.allergies, p.special_behaviors
         FROM dbo.pet_customer_notes n
         JOIN dbo.pets p ON p.pet_id = n.pet_id
         WHERE n.customer_note_id = @0`,
        [Number(noteId)]
      );
      const row = rows?.[0];
      if (!row) return null;

      if (Boolean(row.is_confirmed_by_doctor)) {
        return {
          customer_note_id: Number(row.customer_note_id),
          pet_id: Number(row.pet_id),
          content: row.content,
          is_confirmed_by_doctor: true,
          merged_target_field: row.merged_target_field,
          confirmed_by_doctor_id: row.confirmed_by_doctor_id ? Number(row.confirmed_by_doctor_id) : null,
          confirmed_at: row.confirmed_at,
          already_confirmed: true,
        };
      }

      const normalizedTarget = targetField === 'ALLERGY' ? 'ALLERGY' : 'BEHAVIOR';
      const noteText = String(row.content || '').trim();
      const existingRaw =
        normalizedTarget === 'ALLERGY' ? row.allergies : row.special_behaviors;
      const existingClean = String(existingRaw || '').trim();
      const ignorePlaceholders = new Set(['', 'không có', 'không ghi nhận', 'chưa có ghi chú hành vi']);
      const mergedText = ignorePlaceholders.has(existingClean.toLowerCase())
        ? noteText
        : existingClean.toLowerCase().includes(noteText.toLowerCase())
          ? existingClean
          : `${existingClean}; ${noteText}`;

      await mgr.query(
        `UPDATE dbo.pet_customer_notes
         SET is_confirmed_by_doctor = 1,
             merged_target_field = @0,
             confirmed_by_doctor_id = @1,
             confirmed_at = SYSDATETIME()
         WHERE customer_note_id = @2`,
        [normalizedTarget, Number(doctorUserId), Number(noteId)]
      );

      if (normalizedTarget === 'ALLERGY') {
        await mgr.query(
          `UPDATE dbo.pets
           SET allergies = @0,
               medical_locked = 1,
               medical_locked_by = @1,
               medical_locked_at = COALESCE(medical_locked_at, SYSDATETIME()),
               updated_at = SYSDATETIME()
           WHERE pet_id = @2`,
          [mergedText, Number(doctorUserId), Number(row.pet_id)]
        );
      } else {
        await mgr.query(
          `UPDATE dbo.pets
           SET special_behaviors = @0,
               medical_locked = 1,
               medical_locked_by = @1,
               medical_locked_at = COALESCE(medical_locked_at, SYSDATETIME()),
               updated_at = SYSDATETIME()
           WHERE pet_id = @2`,
          [mergedText, Number(doctorUserId), Number(row.pet_id)]
        );
      }

      return {
        customer_note_id: Number(row.customer_note_id),
        pet_id: Number(row.pet_id),
        content: row.content,
        is_confirmed_by_doctor: true,
        merged_target_field: normalizedTarget,
        merged_value: mergedText,
        confirmed_by_doctor_id: Number(doctorUserId),
      };
    };

    return manager ? work(manager) : this.runTransaction(work);
  }

  async updateDoctorPetMedical(petId, patch, doctorUserId, manager = null) {
    const work = async (mgr) => {
      const hasWeight = patch.weightKg !== undefined && patch.weightKg !== null;
      const hasAllergies = patch.allergies !== undefined;
      const hasBehaviors = patch.specialBehaviors !== undefined;
      const hasNeutered = patch.neuteredStatus !== undefined || patch.isNeutered !== undefined;
      const resolvedNeutered = hasNeutered
        ? patch.neuteredStatus ||
          (patch.isNeutered === true ? 'NEUTERED' : patch.isNeutered === false ? 'INTACT' : 'UNKNOWN')
        : null;

      await mgr.query(
        `UPDATE dbo.pets
         SET medical_locked = 1,
             medical_locked_by = @1,
             medical_locked_at = COALESCE(medical_locked_at, SYSDATETIME()),
             updated_at = SYSDATETIME(),
             weight_kg = CASE WHEN @2 = 1 THEN CAST(@3 AS DECIMAL(6,2)) ELSE weight_kg END,
             weight_source = CASE WHEN @2 = 1 THEN N'DOCTOR_VERIFIED' ELSE weight_source END,
             allergies = CASE WHEN @4 = 1 THEN @5 ELSE allergies END,
             special_behaviors = CASE WHEN @6 = 1 THEN @7 ELSE special_behaviors END,
             neutered_status = CASE WHEN @8 = 1 THEN @9 ELSE neutered_status END
         WHERE pet_id = @0`,
        [
          Number(petId),
          Number(doctorUserId),
          hasWeight ? 1 : 0,
          hasWeight ? Number(patch.weightKg) : null,
          hasAllergies ? 1 : 0,
          hasAllergies ? patch.allergies || null : null,
          hasBehaviors ? 1 : 0,
          hasBehaviors ? patch.specialBehaviors || null : null,
          hasNeutered ? 1 : 0,
          resolvedNeutered,
        ]
      );

      if (hasWeight) {
        await mgr.query(
          `INSERT INTO dbo.pet_weight_logs (
             pet_id, weight_kg, measurement_source,
             recorded_by_user_id, recorded_by_role, note, recorded_at
           )
           VALUES (@0, @1, N'DOCTOR_UPDATE', @2, N'BS', N'Bác sĩ cập nhật hồ sơ y tế thú cưng', SYSDATETIME())`,
          [Number(petId), Number(patch.weightKg), Number(doctorUserId)]
        );
      }

      return await this.findPetBasicById(petId, mgr);
    };

    return manager ? work(manager) : this.runTransaction(work);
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
        reason, created_by_user_id, idempotency_key, created_at
      )
      OUTPUT INSERTED.movement_id
      VALUES (
        @0, @1, 0,
        @2, @3, N'USAGE',
        @4, @5, @6, @7,
        @8, @9, @10, SYSDATETIME()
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
      `usage:${appointmentId}:${productId}`,
    ]);
    return res[0]?.movement_id;
  }

  async findAppointmentStockUsage(appointmentId, productId, manager) {
    const [entry] = await manager.query(`
      SELECT TOP (1) movement_id, doctor_user_id, quantity_delta, stock_after
      FROM dbo.stock_movements
      WHERE appointment_id = @0 AND product_id = @1 AND movement_type = N'USAGE'
      ORDER BY movement_id
    `, [appointmentId, productId]);
    return entry ?? null;
  }

  async decrementProductStock(productId, quantity, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      UPDATE dbo.products
      SET stock_quantity = stock_quantity - @0, updated_at = SYSDATETIME(), row_version = row_version + 1
      OUTPUT DELETED.stock_quantity AS stock_before, INSERTED.stock_quantity AS stock_after
      WHERE product_id = @1 AND is_hidden = 0 AND stock_quantity >= @0
    `;
    const res = await mgr.query(query, [quantity, productId]);
    return res[0] || null;
  }

  // ==========================================
  // MODULE 4: PET HEALTH SCHEDULES
  // ==========================================

  async insertHealthSchedule(scheduleData, manager = null) {
    const mgr = manager || this.dataSource;
    const {
      petId,
      medicalRecordId = null,
      scheduleType,
      scheduledDate = null,
      nextDueDate = null,
      performedDate = null,
      reminderStatus = null,
      title,
      notes,
      createdByUserId,
    } = scheduleData;

    const resolvedDueDate = nextDueDate || scheduledDate || null;
    const resolvedPerformedDate = performedDate || null;
    const resolvedStatus =
      reminderStatus || (resolvedPerformedDate && !resolvedDueDate ? 'COMPLETED' : 'PENDING');

    const query = `
      INSERT INTO dbo.pet_health_schedules (
        pet_id, medical_record_id, schedule_type, performed_date, next_due_date,
        title, notes, reminder_status, created_by_user_id,
        created_at
      )
      OUTPUT INSERTED.health_schedule_id
      VALUES (
        @0, @1, @2, TRY_CONVERT(DATE, @3), TRY_CONVERT(DATE, @4),
        @5, @6, @7, @8,
        SYSDATETIME()
      )
    `;
    const res = await mgr.query(query, [
      Number(petId),
      medicalRecordId ? Number(medicalRecordId) : null,
      scheduleType,
      resolvedPerformedDate,
      resolvedDueDate,
      title,
      notes || null,
      resolvedStatus,
      Number(createdByUserId),
    ]);
    return res[0]?.health_schedule_id;
  }

  async syncHealthSchedulesFromMedicalRecord(
    {
      petId,
      medicalRecordId,
      doctorUserId,
      followUpDate,
      nextVaccineDate,
      nextDewormDate,
      vaccineTitle,
      dewormTitle,
      diagnosis,
      visitDate,
    },
    manager = null
  ) {
    const mgr = manager || this.dataSource;
    const targets = [
      {
        type: 'FOLLOW_UP',
        dueDate: followUpDate || null,
        title: diagnosis ? `Tái khám: ${String(diagnosis).slice(0, 160)}` : 'Lịch hẹn tái khám thú y',
        notes: `Sinh tự động từ bệnh án SOAP (${visitDate || toUtc7DateKey()})`,
      },
      {
        type: 'VACCINATION',
        dueDate: nextVaccineDate || null,
        title: vaccineTitle || 'Nhắc tiêm phòng vaccine định kỳ',
        notes: diagnosis ? `Hẹn nhắc từ lần khám: ${String(diagnosis).slice(0, 180)}` : 'Sinh tự động từ bệnh án SOAP',
      },
      {
        type: 'DEWORMING',
        dueDate: nextDewormDate || null,
        title: dewormTitle || 'Nhắc tẩy giun / ký sinh trùng định kỳ',
        notes: diagnosis ? `Hẹn nhắc từ lần khám: ${String(diagnosis).slice(0, 180)}` : 'Sinh tự động từ bệnh án SOAP',
      },
    ];

    const syncedIds = [];
    for (const item of targets) {
      if (!item.dueDate) continue;
      const existing = await mgr.query(
        `SELECT TOP 1 health_schedule_id
         FROM dbo.pet_health_schedules
         WHERE medical_record_id = @0 AND schedule_type = @1
         ORDER BY health_schedule_id DESC`,
        [Number(medicalRecordId), item.type]
      );

      if (existing && existing.length > 0) {
        const scheduleId = Number(existing[0].health_schedule_id);
        await mgr.query(
          `UPDATE dbo.pet_health_schedules
           SET next_due_date = TRY_CONVERT(DATE, @1),
               title = @2,
               notes = @3
           WHERE health_schedule_id = @0`,
          [scheduleId, item.dueDate, item.title, item.notes]
        );
        syncedIds.push(scheduleId);
      } else {
        const newId = await this.insertHealthSchedule(
          {
            petId,
            medicalRecordId,
            scheduleType: item.type,
            nextDueDate: item.dueDate,
            performedDate: null,
            reminderStatus: 'PENDING',
            title: item.title,
            notes: item.notes,
            createdByUserId: doctorUserId,
          },
          mgr
        );
        if (newId) syncedIds.push(Number(newId));
      }
    }
    return syncedIds;
  }

  async findHealthSchedulesByPetId(petId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        phs.health_schedule_id,
        phs.pet_id,
        phs.medical_record_id,
        phs.schedule_type,
        CONVERT(VARCHAR(10), phs.performed_date, 23) AS performed_date,
        CONVERT(VARCHAR(10), phs.next_due_date, 23) AS next_due_date,
        CONVERT(VARCHAR(10), COALESCE(phs.next_due_date, phs.performed_date), 23) AS scheduled_date,
        phs.title,
        phs.notes,
        phs.reminder_status,
        phs.created_by_user_id,
        u.full_name AS created_by_name,
        phs.created_at
      FROM dbo.pet_health_schedules phs
      JOIN dbo.users u ON phs.created_by_user_id = u.user_id
      WHERE phs.pet_id = @0
      ORDER BY COALESCE(phs.next_due_date, phs.performed_date) DESC, phs.health_schedule_id DESC
    `;
    return await mgr.query(query, [Number(petId)]);
  }

  async findPetAuditLogs(petId, limit = 30, manager = null) {
    const mgr = manager || this.dataSource;
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
    const query = `
      SELECT TOP (@1)
        al.audit_log_id,
        al.actor_user_id,
        u.full_name AS actor_name,
        al.actor_role,
        al.audit_group,
        al.action_type AS action,
        al.entity_name,
        al.entity_id,
        al.old_values,
        al.new_values,
        al.reason,
        al.created_at
      FROM dbo.system_audit_logs al
      LEFT JOIN dbo.users u ON u.user_id = al.actor_user_id
      WHERE (al.entity_name = N'pets' AND al.entity_id = CAST(@0 AS NVARCHAR(64)))
         OR (
           al.entity_name = N'medical_records'
           AND al.entity_id IN (SELECT CAST(mr.medical_record_id AS NVARCHAR(64)) FROM dbo.medical_records mr WHERE mr.pet_id = @0)
         )
         OR (
           al.entity_name = N'prescriptions'
           AND al.entity_id IN (SELECT CAST(pr.prescription_id AS NVARCHAR(64)) FROM dbo.prescriptions pr WHERE pr.pet_id = @0)
         )
         OR (
           al.entity_name = N'pet_health_schedules'
           AND al.entity_id IN (SELECT CAST(phs.health_schedule_id AS NVARCHAR(64)) FROM dbo.pet_health_schedules phs WHERE phs.pet_id = @0)
         )
      ORDER BY al.created_at DESC, al.audit_log_id DESC
    `;
    return await mgr.query(query, [Number(petId), safeLimit]);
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
        p.unit_name,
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
        po.po_code AS linked_po_code,
        wp.created_at
      FROM dbo.warehouse_proposals wp
      LEFT JOIN dbo.products p ON wp.product_id = p.product_id
      LEFT JOIN dbo.suppliers s ON wp.suggested_supplier_id = s.supplier_id
      LEFT JOIN dbo.users u_ql ON wp.reviewed_by_ql_id = u_ql.user_id
      LEFT JOIN dbo.purchase_orders po ON po.po_id = wp.linked_po_id
      WHERE wp.proposed_by_doctor_id = @0
      ORDER BY wp.proposal_id DESC
    `;
    return await mgr.query(query, [doctorUserId]);
  }

  async deletePendingProposalByDoctor(proposalId, doctorUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `DELETE FROM dbo.warehouse_proposals
       WHERE proposal_id = @0
         AND proposed_by_doctor_id = @1
         AND proposal_status = N'PENDING';
       SELECT @@ROWCOUNT AS affected;`,
      [Number(proposalId), Number(doctorUserId)]
    );
    return Number(rows?.[0]?.affected || 0) > 0;
  }

  async findSharedWarehouseMedicines(doctorUserId, manager = null) {
    const mgr = manager || this.dataSource;
    return await mgr.query(
      `SELECT
         p.product_id,
         p.sku,
         p.product_code,
         p.product_name,
         p.brand,
         p.unit_name,
         p.product_type,
         p.description,
         p.unit_price,
         p.stock_quantity,
         p.min_stock_threshold,
         p.requires_prescription,
         p.target_species_codes,
         p.is_hidden,
         ISNULL((
           SELECT SUM(ABS(sm.quantity_delta))
           FROM dbo.stock_movements sm
           WHERE sm.product_id = p.product_id
             AND sm.movement_type = N'USAGE'
             AND sm.doctor_user_id = @0
         ), 0) AS used_by_doctor_count,
         ISNULL((
           SELECT SUM(ABS(sm.quantity_delta))
           FROM dbo.stock_movements sm
           WHERE sm.product_id = p.product_id
             AND sm.movement_type = N'USAGE'
         ), 0) AS total_used_count
       FROM dbo.products p
       WHERE p.in_clinic_catalog = 1 AND p.is_hidden = 0
         AND (p.product_type IN (N'MEDICINE', N'VACCINE')
              OR p.requires_prescription = 1)
       ORDER BY p.is_hidden ASC, p.stock_quantity ASC, p.product_name ASC`,
      [Number(doctorUserId)]
    );
  }

  async findWarehouseUsageLogsForDoctor(doctorUserId, limit = 60, usageOnly = false) {
    const safeLimit = Math.min(100, Math.max(1, Math.trunc(Number(limit)) || 60));
    return this.dataSource.query(
      `SELECT TOP (@1)
         sm.movement_id,
         sm.product_id,
         p.product_name,
         p.unit_name,
         sm.movement_type,
         sm.quantity_delta,
         sm.stock_before,
         sm.stock_after,
         sm.reference_type,
         sm.reference_id,
         sm.doctor_user_id,
         sm.appointment_id,
         a.appointment_code,
         sm.reason,
         u.full_name AS actor_name,
         sm.created_at
       FROM dbo.stock_movements sm
       INNER JOIN dbo.products p ON p.product_id = sm.product_id
       LEFT JOIN dbo.appointments a ON a.appointment_id = sm.appointment_id
       LEFT JOIN dbo.users u ON u.user_id = sm.created_by_user_id
       WHERE (p.product_type IN (N'MEDICINE', N'VACCINE') OR p.requires_prescription = 1)
         AND (
           (sm.movement_type = N'USAGE' AND sm.doctor_user_id = @0)
           OR (@2 = 0 AND sm.movement_type = N'IMPORT')
         )
       ORDER BY sm.movement_id DESC`,
      [Number(doctorUserId), safeLimit, usageOnly]
    );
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
        AND a.appointment_status IN (N'HOLDING', N'CONFIRMED', N'CHECKED_IN', N'IN_PROGRESS')
    `;
    return await mgr.query(query, [doctorUserId, leaveDate]);
  }

  async hasActiveLeaveOnDate(doctorUserId, leaveDate, manager = null) {
    const mgr = manager || this.dataSource;
    const res = await mgr.query(
      `SELECT COUNT(1) AS cnt
       FROM dbo.leave_requests
       WHERE staff_user_id = @0
         AND leave_date = @1
         AND leave_status IN (N'PENDING', N'APPROVED')`,
      [doctorUserId, leaveDate]
    );
    return Number(res[0]?.cnt || 0) > 0;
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
        AND leave_reason_group IN (N'ROTATIONAL', N'EMERGENCY')
    `;
    const res = await mgr.query(query, [doctorUserId, year, month]);
    return Number(res[0]?.count || 0);
  }

  async insertDoctorLeaveRequest(leaveData, manager = null) {
    return requestStaffLeave(this.dataSource, manager, { ...leaveData, role: 'BS' });
  }

  async findDoctorLeaveRequests(doctorUserId, manager = null) {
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
        lr.reason_detail AS reason,
        lr.leave_status,
        lr.is_over_quota_unpaid,
        lr.reviewed_by_user_id,
        u_rev.full_name AS reviewer_name,
        lr.reviewed_at,
        lr.review_note,
        lr.review_note AS rejection_reason,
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
