// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';
import doctorRepositoryInstance from '../repositories/doctor.repository.js';
import { executionStatuses, lockAppointment, refreshExecutionStatus, requirePreviousItemsComplete } from '../repositories/appointment-execution.repository.js';
import notificationRepository from '../repositories/notification.repository.js';
import logger from '../utils/logger.js';
import settingsCacheService, { getVnDayDiffFromToday } from './settings-cache.service.js';
import { isMonthlyQuotaChargedGroup, normalizeLeaveReasonGroup } from '../repositories/staff-leave.repository.js';
import { assertPaidEnoughBeforeCompletion } from '../utils/appointment_payment_guard.js';

const toUtc7DateKey = (date = new Date()) => {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
};

export class DoctorService {
  constructor(repo = doctorRepositoryInstance) {
    this.repo = repo;
  }

  // ==========================================
  // MODULE 1: SHIFT & APPOINTMENTS
  // ==========================================

  async getAppointments(doctorUserId, query = {}) {
    const { date, status, isPreferredStaff } = query;
    return await this.repo.findDoctorAppointments({
      doctorUserId,
      date,
      status,
      isPreferredStaff: isPreferredStaff !== undefined ? isPreferredStaff === 'true' || isPreferredStaff === true : undefined,
    });
  }

  async getAppointmentById(appointmentId, doctorUserId = null, manager = null) {
    const apt = await this.repo.findAppointmentById(appointmentId, manager);
    if (!apt) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy lịch hẹn với ID: ${appointmentId}`);
    }

    if (doctorUserId) {
      const isAssigned = apt.items?.some((item) => Number(item.assigned_staff_user_id) === Number(doctorUserId));
      if (!isAssigned) {
        throw new ApiError(StatusCodes.FORBIDDEN, 'Bạn không được phân công phụ trách ca khám này!');
      }
    }

    return apt;
  }

  async startAppointment(appointmentId, doctorUserId) {
    return this.repo.runTransaction(async (manager) => {
      await lockAppointment(manager, appointmentId);
      const apt = await this.getAppointmentById(appointmentId, doctorUserId, manager);
      const items = this.getMedicalItems(apt, doctorUserId);
      if (items.some((item) => item.item_status === 'IN_PROGRESS') && executionStatuses.has(apt.appointment_status)) return apt;
      const nextItem = items.find((item) => item.item_status === 'WAITING');
      if (!nextItem || !executionStatuses.has(apt.appointment_status)) {
        throw new ApiError(400, 'Chỉ bắt đầu ca khám đang chờ sau khi Lễ tân đã check-in', 'CHECK_IN_REQUIRED');
      }
      await requirePreviousItemsComplete(manager, appointmentId, nextItem.sequence_order);
      await this.repo.updateExecutionItem(nextItem.appointment_item_id, 'IN_PROGRESS', manager);
      await refreshExecutionStatus(manager, appointmentId);
      await this.auditExecution(manager, doctorUserId, nextItem.appointment_item_id, 'START_EXAM', 'WAITING', 'IN_PROGRESS');
      return this.getAppointmentById(appointmentId, doctorUserId, manager);
    });
  }

  getMedicalItems(appointment, doctorUserId) {
    return appointment.items.filter((item) => item.service_kind === 'MEDICAL'
      && Number(item.assigned_staff_user_id) === Number(doctorUserId));
  }

  auditExecution(manager, actor, itemId, action, before, after) {
    return notificationRepository.createAuditLog({
      actor_user_id: actor, actor_role: 'BS', audit_group: 'CLINICAL_CARE',
      action, entity_name: 'appointment_items', entity_id: itemId,
      old_values: { item_status: before }, new_values: { item_status: after },
    }, manager);
  }

  async recordDoctorAudit(payload, manager = null) {
    if (typeof notificationRepository?.createAuditLog !== 'function') return;
    if (!manager && notificationRepository.dataSource?.isInitialized === false) return;
    try {
      await notificationRepository.createAuditLog(
        {
          actor_role: 'BS',
          audit_group: 'CLINICAL_CARE',
          ...payload,
        },
        manager
      );
    } catch (err) {
      logger.error('DoctorService audit log failed', {
        message: err?.message,
        action: payload?.action,
      });
    }
  }

  async completeAppointment(appointmentId, doctorUserId, { supplies = [], appointmentItemId, appointmentItemIds } = {}) {
    return this.withStockAlert(appointmentId, async (manager) => {
      await lockAppointment(manager, appointmentId);
      const apt = await this.getAppointmentById(appointmentId, doctorUserId, manager);
      const assigned = this.getMedicalItems(apt, doctorUserId);

      if (Array.isArray(appointmentItemIds) && appointmentItemIds.length > 0) {
        const requestedSet = new Set(appointmentItemIds.map(Number));
        const matchingItems = assigned
          .filter((line) => requestedSet.has(Number(line.appointment_item_id)))
          .sort((a, b) => Number(a.sequence_order ?? 1) - Number(b.sequence_order ?? 1));
        if (matchingItems.length === 0) {
          throw new ApiError(404, 'Không tìm thấy dòng dịch vụ khám được giao');
        }
        const pendingItems = matchingItems.filter((line) => line.item_status !== 'COMPLETED');
        if (pendingItems.length === 0) {
          await this.writeSupplies(appointmentId, supplies, doctorUserId, manager, true);
          return apt;
        }
        if (apt.appointment_status !== 'IN_PROGRESS') {
          throw new ApiError(409, 'Ca khám chưa bắt đầu');
        }
        const medical = await this.repo.findMedicalRecordByAppointmentId(appointmentId, manager);
        if (!medical || Number(medical.doctor_user_id) !== Number(doctorUserId)) {
          throw new ApiError(409, 'Cần lưu bệnh án SOAP trước khi hoàn tất', 'SOAP_REQUIRED');
        }
        assertPaidEnoughBeforeCompletion(apt);
        await this.writeSupplies(appointmentId, supplies, doctorUserId, manager);
        for (const line of pendingItems) {
          await requirePreviousItemsComplete(manager, appointmentId, line.sequence_order);
          await this.repo.updateExecutionItem(line.appointment_item_id, 'COMPLETED', manager);
          await this.auditExecution(manager, doctorUserId, line.appointment_item_id, 'COMPLETE_EXAM', line.item_status, 'COMPLETED');
        }
        await refreshExecutionStatus(manager, appointmentId);
        return this.getAppointmentById(appointmentId, doctorUserId, manager);
      }

      const item = appointmentItemId
        ? assigned.find((line) => Number(line.appointment_item_id) === Number(appointmentItemId))
        : assigned.find((line) => line.item_status === 'IN_PROGRESS') ?? assigned.find((line) => line.item_status === 'COMPLETED');
      if (!item) throw new ApiError(404, 'Không tìm thấy dòng dịch vụ khám được giao');
      if (item.item_status === 'COMPLETED') {
        await this.writeSupplies(appointmentId, supplies, doctorUserId, manager, true);
        return apt;
      }
      if (apt.appointment_status !== 'IN_PROGRESS' || item.item_status !== 'IN_PROGRESS') {
        throw new ApiError(409, 'Ca khám chưa bắt đầu');
      }
      const medical = await this.repo.findMedicalRecordByAppointmentId(appointmentId, manager);
      if (!medical || Number(medical.doctor_user_id) !== Number(doctorUserId)) {
        throw new ApiError(409, 'Cần lưu bệnh án SOAP trước khi hoàn tất', 'SOAP_REQUIRED');
      }
      assertPaidEnoughBeforeCompletion(apt);
      await this.writeSupplies(appointmentId, supplies, doctorUserId, manager);
      await this.repo.updateExecutionItem(item.appointment_item_id, 'COMPLETED', manager);
      await refreshExecutionStatus(manager, appointmentId);
      await this.auditExecution(manager, doctorUserId, item.appointment_item_id, 'COMPLETE_EXAM', 'IN_PROGRESS', 'COMPLETED');
      return this.getAppointmentById(appointmentId, doctorUserId, manager);
    });
  }

  // ==========================================
  // MODULE 2: MEDICAL RECORDS (SOAP)
  // ==========================================

  async getMedicalRecordByAppointment(appointmentId) {
    const record = await this.repo.findMedicalRecordByAppointmentId(appointmentId);
    if (!record) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Chưa có bệnh án điện tử cho lịch hẹn ID: ${appointmentId}`);
    }
    return record;
  }

  async getMedicalRecordsByPet(petId) {
    return await this.repo.findMedicalRecordsByPetId(petId);
  }

  async createMedicalRecord(data, doctorUserId) {
    const {
      appointmentId,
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
      nextVaccineDate,
      nextDewormDate,
      vaccineTitle,
      dewormTitle,
    } = data;

    const apt = await this.getAppointmentById(appointmentId, doctorUserId);

    // Kiểm tra trùng lặp bệnh án
    const existing = await this.repo.findMedicalRecordByAppointmentId(appointmentId);
    if (existing) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Lịch hẹn này đã có hồ sơ bệnh án điện tử mã: ${existing.record_code}`
      );
    }

    const visitDate = toUtc7DateKey();
    const dateStr = visitDate.replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const recordCode = `EMR-${dateStr}-${rand}`;

    const recordId = await this.repo.runTransaction(async (mgr) => {
      const newId = await this.repo.insertMedicalRecord(
        {
          recordCode,
          petId: apt.pet_id,
          appointmentId,
          doctorUserId,
          visitDate,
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
        },
        mgr
      );

      // Tự động cập nhật cân nặng xác thực bác sĩ & bật khóa y tế (medical_locked = 1)
      if (actualWeightKg) {
        await mgr.query(
          `UPDATE dbo.pets
           SET weight_kg = @0,
               weight_source = N'DOCTOR_VERIFIED',
               medical_locked = 1,
               medical_locked_by = @1,
               medical_locked_at = COALESCE(medical_locked_at, SYSDATETIME()),
               updated_at = SYSDATETIME()
           WHERE pet_id = @2`,
          [actualWeightKg, doctorUserId, apt.pet_id]
        );
        await mgr.query(
          `INSERT INTO dbo.pet_weight_logs (
             pet_id, appointment_id, weight_kg, measurement_source,
             recorded_by_user_id, recorded_by_role, note, recorded_at
           )
           VALUES (@0, @1, @2, N'SOAP_EXAM', @3, N'BS', N'Cân đo lâm sàng khi lập phiếu khám SOAP', SYSDATETIME())`,
          [apt.pet_id, appointmentId, actualWeightKg, doctorUserId]
        );
      }

      // Tự động đồng bộ lịch nhắc Tái khám / Tiêm phòng / Tẩy giun vào Sổ sức khỏe thú cưng
      if (typeof this.repo.syncHealthSchedulesFromMedicalRecord === 'function') {
        await this.repo.syncHealthSchedulesFromMedicalRecord(
          {
            petId: apt.pet_id,
            medicalRecordId: newId,
            doctorUserId,
            followUpDate: followUpDate || null,
            nextVaccineDate: nextVaccineDate || null,
            nextDewormDate: nextDewormDate || null,
            vaccineTitle,
            dewormTitle,
            diagnosis: assessmentDiagnosis,
            visitDate,
          },
          mgr
        );
      }

      await this.recordDoctorAudit(
        {
          actor_user_id: doctorUserId,
          action: 'SOAP_CREATE',
          entity_name: 'medical_records',
          entity_id: String(newId),
          new_values: {
            record_code: recordCode,
            appointment_id: appointmentId,
            pet_id: apt.pet_id,
            severity_level: severityLevel,
            assessment_diagnosis: assessmentDiagnosis,
            follow_up_date: followUpDate || null,
            next_vaccine_date: nextVaccineDate || null,
            next_deworm_date: nextDewormDate || null,
          },
          reason: 'Bác sĩ lập hồ sơ bệnh án SOAP',
        },
        mgr
      );

      return newId;
    });

    const createdRecord = await this.repo.findMedicalRecordById(recordId);
    if (createdRecord && typeof this.repo.findHealthSchedulesByPetId === 'function') {
      const schedules = await this.repo.findHealthSchedulesByPetId(apt.pet_id);
      return {
        ...createdRecord,
        synced_schedules: (schedules || []).filter(
          (s) => Number(s.medical_record_id) === Number(recordId)
        ),
      };
    }
    return createdRecord;
  }

  async updateMedicalRecord(recordId, updateData, doctorUserId) {
    const existing = await this.repo.findMedicalRecordById(recordId);
    if (!existing) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy bệnh án với ID: ${recordId}`);
    }

    if (Number(existing.doctor_user_id) !== Number(doctorUserId)) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        'Quy chuẩn y khoa: Chỉ bác sĩ trực tiếp khám mới được phép chỉnh sửa bệnh án này!'
      );
    }

    const applyUpdate = async (mgr = null) => {
      const updatedRecord = await this.repo.updateMedicalRecord(recordId, updateData, mgr);

      if (
        mgr &&
        updateData.actualWeightKg !== undefined &&
        updateData.actualWeightKg !== null &&
        Number(updateData.actualWeightKg) !== Number(existing.actual_weight_kg)
      ) {
        await mgr.query(
          `UPDATE dbo.pets
           SET weight_kg = @0,
               weight_source = N'DOCTOR_VERIFIED',
               medical_locked = 1,
               medical_locked_by = @1,
               medical_locked_at = COALESCE(medical_locked_at, SYSDATETIME()),
               updated_at = SYSDATETIME()
           WHERE pet_id = @2`,
          [Number(updateData.actualWeightKg), Number(doctorUserId), Number(existing.pet_id)]
        );
        await mgr.query(
          `INSERT INTO dbo.pet_weight_logs (
             pet_id, appointment_id, weight_kg, measurement_source,
             recorded_by_user_id, recorded_by_role, note, recorded_at
           )
           VALUES (@0, @1, @2, N'SOAP_EXAM', @3, N'BS', N'Cập nhật cân nặng khi chỉnh sửa bệnh án SOAP', SYSDATETIME())`,
          [Number(existing.pet_id), Number(existing.appointment_id), Number(updateData.actualWeightKg), Number(doctorUserId)]
        );
      }

      if (
        typeof this.repo.syncHealthSchedulesFromMedicalRecord === 'function' &&
        (updateData.followUpDate || updateData.nextVaccineDate || updateData.nextDewormDate)
      ) {
        await this.repo.syncHealthSchedulesFromMedicalRecord(
          {
            petId: existing.pet_id,
            medicalRecordId: Number(recordId),
            doctorUserId,
            followUpDate: updateData.followUpDate || null,
            nextVaccineDate: updateData.nextVaccineDate || null,
            nextDewormDate: updateData.nextDewormDate || null,
            vaccineTitle: updateData.vaccineTitle,
            dewormTitle: updateData.dewormTitle,
            diagnosis: updateData.assessmentDiagnosis || existing.assessment_diagnosis,
            visitDate: toUtc7DateKey(),
          },
          mgr
        );
      }

      await this.recordDoctorAudit(
        {
          actor_user_id: doctorUserId,
          action: 'SOAP_UPDATE',
          entity_name: 'medical_records',
          entity_id: String(recordId),
          old_values: {
            assessment_diagnosis: existing.assessment_diagnosis,
            severity_level: existing.severity_level,
          },
          new_values: updateData,
          reason: 'Bác sĩ cập nhật bệnh án SOAP',
        },
        mgr
      );

      return updatedRecord;
    };

    if (typeof this.repo.runTransaction === 'function') {
      return await this.repo.runTransaction((mgr) => applyUpdate(mgr));
    }
    return await applyUpdate(null);
  }

  // ==========================================
  // MODULE 3: PRESCRIPTIONS & CLINICAL SUPPLIES
  // ==========================================

  async createPrescription(data, doctorUserId) {
    const { medicalRecordId, maxRefills = 0, notes, items } = data;

    const mr = await this.repo.findMedicalRecordById(medicalRecordId);
    if (!mr) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy bệnh án với ID: ${medicalRecordId}`);
    }

    if (Number(mr.doctor_user_id) !== Number(doctorUserId)) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Chỉ bác sĩ phụ trách ca khám mới được kê đơn thuốc!');
    }

    // RÀNG BUỘC VÀNG v1.5: SEVERE bắt buộc max_refills = 0
    if (mr.severity_level === 'SEVERE' && Number(maxRefills) > 0) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Theo tài liệu nghiệp vụ v1.5: Ca bệnh nặng (SEVERE) bắt buộc max_refills = 0, nghiêm cấm tái kê đơn tự động!'
      );
    }

    // Lấy thông tin lịch hẹn để gắn customerId
    const apt = await this.repo.findAppointmentById(mr.appointment_id);
    if (!apt) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy lịch hẹn liên quan đến bệnh án');
    }

    // Chống trùng lặp thuốc trong cùng một đơn thuốc (uq_rx_items_rx_product) trước khi truy vấn DB
    const seenProducts = new Set();
    for (const item of items) {
      const pid = Number(item.productId);
      if (seenProducts.has(pid)) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Mỗi loại thuốc chỉ xuất hiện 1 dòng trong cùng đơn thuốc. Vui lòng gộp số lượng lại!'
        );
      }
      seenProducts.add(pid);
    }

    for (const item of items) {
      const prod = await this.repo.findProductById(item.productId);
      if (!prod) {
        throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy sản phẩm thuốc với ID: ${item.productId}`);
      }
      if (prod.is_hidden || prod.is_active === false) {
        throw new ApiError(StatusCodes.BAD_REQUEST, `Thuốc [${prod.product_name}] hiện đang ngừng kinh doanh!`);
      }
      if (
        prod.stock_quantity !== undefined &&
        prod.stock_quantity !== null &&
        Number(prod.stock_quantity) < Number(item.quantity || 1)
      ) {
        throw new ApiError(
          StatusCodes.CONFLICT,
          `Thuốc [${prod.product_name}] không đủ tồn kho để kê đơn (cần ${item.quantity}, còn ${prod.stock_quantity})!`,
          'INSUFFICIENT_STOCK'
        );
      }
      item.unitPriceSnapshot = prod.unit_price;
    }

    const prescribedDate = toUtc7DateKey();
    const dateStr = prescribedDate.replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const prescriptionCode = `RX-${dateStr}-${rand}`;

    const prescriptionId = await this.repo.runTransaction(async (mgr) => {
      const rxId = await this.repo.insertPrescription(
        {
          prescriptionCode,
          medicalRecordId,
          appointmentId: mr.appointment_id,
          petId: mr.pet_id,
          customerId: apt.customer_id,
          doctorUserId,
          prescribedDate,
          severityLevel: mr.severity_level,
          maxRefills: mr.severity_level === 'SEVERE' ? 0 : maxRefills,
          notes,
        },
        mgr
      );

      for (const item of items) {
        await this.repo.insertPrescriptionItem(
          {
            prescriptionId: rxId,
            productId: item.productId,
            quantity: item.quantity,
            dosage: item.dosage,
            durationDays: item.durationDays,
            unitPriceSnapshot: item.unitPriceSnapshot,
            instructions: item.instructions,
          },
          mgr
        );
      }

      await this.recordDoctorAudit(
        {
          actor_user_id: doctorUserId,
          action: 'PRESCRIPTION_CREATE',
          entity_name: 'prescriptions',
          entity_id: String(rxId),
          new_values: {
            prescription_code: prescriptionCode,
            medical_record_id: medicalRecordId,
            appointment_id: mr.appointment_id,
            pet_id: mr.pet_id,
            item_count: items.length,
            max_refills: mr.severity_level === 'SEVERE' ? 0 : maxRefills,
          },
          reason: 'Bác sĩ kê đơn thuốc điều trị',
        },
        mgr
      );

      return rxId;
    });

    return await this.repo.findPrescriptionById(prescriptionId);
  }

  async getPrescriptions(doctorUserId, query = {}) {
    return await this.repo.findPrescriptionsByDoctor(doctorUserId, {
      petId: query?.petId,
    });
  }

  async getPrescriptionById(prescriptionId) {
    const rx = await this.repo.findPrescriptionById(prescriptionId);
    if (!rx) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn thuốc với ID: ${prescriptionId}`);
    }
    return rx;
  }

  async addPetWeightLog(petId, payload, doctorUserId) {
    const pet = await this.repo.findPetBasicById(petId);
    if (!pet) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy thú cưng với ID: ${petId}`);
    }
    const weightResult = await this.repo.insertDoctorPetWeightLog({
      petId,
      appointmentId: payload.appointmentId || null,
      weightKg: payload.weightKg,
      doctorUserId,
      note: payload.note || null,
    });
    await this.recordDoctorAudit({
      actor_user_id: doctorUserId,
      action: 'PET_WEIGHT_LOG_DOCTOR',
      entity_name: 'pets',
      entity_id: String(petId),
      old_values: { weight_kg: pet.weight_kg ?? null },
      new_values: { weight_kg: payload.weightKg },
      reason: payload.note || 'Bác sĩ cập nhật cân nặng lâm sàng',
    });
    return weightResult;
  }

  async confirmPetCustomerNote(noteId, targetField, doctorUserId) {
    const upper = String(targetField || '').trim().toUpperCase();
    const normalized = upper === 'ALLERGY' || upper === 'ALLERGIES' ? 'ALLERGY' : 'BEHAVIOR';
    const result = await this.repo.confirmPetCustomerNote(noteId, normalized, doctorUserId);
    if (!result) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy ghi chú khách hàng với ID: ${noteId}`);
    }
    await this.recordDoctorAudit({
      actor_user_id: doctorUserId,
      action: 'PET_NOTE_CONFIRM_DOCTOR',
      entity_name: 'pet_customer_notes',
      entity_id: String(noteId),
      new_values: { target_field: normalized, pet_id: result.pet_id ?? null },
      reason: 'Bác sĩ xác nhận ghi chú khách hàng vào hồ sơ y tế thú cưng',
    });
    return result;
  }

  async updatePetMedical(petId, payload, doctorUserId) {
    const pet = await this.repo.findPetBasicById(petId);
    if (!pet) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy thú cưng với ID: ${petId}`);
    }
    const updatedPet = await this.repo.updateDoctorPetMedical(petId, payload, doctorUserId);
    await this.recordDoctorAudit({
      actor_user_id: doctorUserId,
      action: 'PET_MEDICAL_UPDATE_DOCTOR',
      entity_name: 'pets',
      entity_id: String(petId),
      new_values: payload,
      reason: 'Bác sĩ cập nhật thông tin y tế thú cưng',
    });
    return updatedPet;
  }

  async consumeSupplies(appointmentId, supplies, doctorUserId) {
    return this.withStockAlert(appointmentId, async (manager) => {
      await lockAppointment(manager, appointmentId);
      const apt = await this.getAppointmentById(appointmentId, doctorUserId, manager);
      const medicalItems = this.getMedicalItems(apt, doctorUserId);
      const running = apt.appointment_status === 'IN_PROGRESS' && medicalItems.some((item) => item.item_status === 'IN_PROGRESS');
      if (!running && !medicalItems.some((item) => item.item_status === 'COMPLETED')) {
        throw new ApiError(409, 'Chỉ ghi xuất dùng khi ca khám đang thực hiện', 'EXAM_NOT_STARTED');
      }
      const consumedSupplies = await this.writeSupplies(appointmentId, supplies, doctorUserId, manager, !running);
      return { appointmentId, consumedSupplies };
    });
  }

  async withStockAlert(appointmentId, work) {
    try {
      return await this.repo.runTransaction(work);
    } catch (error) {
      if (error.errorCode === 'INSUFFICIENT_CLINICAL_STOCK') {
        try {
          await this.repo.runTransaction((manager) => notificationRepository.notifyOperationalRoles(manager, {
            type: 'STOCK_OUT_ALERT', title: 'Vật tư không đủ tồn kho',
            content: error.message, referenceType: 'APPOINTMENT_PRODUCT', referenceId: `${appointmentId}:${error.productId}`,
          }));
        } catch (notificationError) {
          logger.error('Không thể gửi thông báo thiếu tồn', { message: notificationError.message });
        }
      }
      throw error;
    }
  }

  async writeSupplies(appointmentId, supplies, doctorUserId, manager, replaysOnly = false) {
    const results = [];
    for (const { productId, quantity, note } of [...supplies].sort((a, b) => a.productId - b.productId)) {
      const existing = await this.repo.findAppointmentStockUsage(appointmentId, productId, manager);
      if (existing) {
        if (Number(existing.quantity_delta) !== -quantity || Number(existing.doctor_user_id) !== Number(doctorUserId)) {
          throw new ApiError(409, 'Sản phẩm đã được ghi xuất dùng cho ca này', 'DUPLICATE_STOCK_USAGE');
        }
        results.push({ productId, consumedQuantity: quantity, remainingStock: existing.stock_after, movementId: existing.movement_id });
        continue;
      }
      if (replaysOnly) throw new ApiError(409, 'Ca đã hoàn tất, không thể thêm xuất dùng mới');
      const product = await this.repo.findProductById(productId, manager);
      if (!product || product.is_hidden) throw new ApiError(404, 'Không tìm thấy vật tư y tế đang sử dụng');
      const stock = await this.repo.decrementProductStock(productId, quantity, manager);
      if (!stock) {
        const error = new ApiError(400, `Vật tư [${product.product_name}] không đủ tồn kho để xuất dùng cho lịch #${appointmentId}`,
          'INSUFFICIENT_CLINICAL_STOCK');
        error.productId = productId;
        throw error;
      }
      const movementId = await this.repo.recordStockMovement({
        productId, quantityDelta: -quantity, stockBefore: stock.stock_before, stockAfter: stock.stock_after,
        reason: note || 'CLINICAL_USAGE', referenceType: 'APPOINTMENT', referenceId: appointmentId, createdByUserId: doctorUserId,
      }, manager);
      await notificationRepository.createAuditLog({
        actor_user_id: doctorUserId, actor_role: 'BS', audit_group: 'WAREHOUSE_SHOP_PO', action: 'STOCK_USAGE',
        entity_name: 'stock_movements', entity_id: movementId, old_values: { stock: stock.stock_before },
        new_values: { stock: stock.stock_after, appointmentId, productId, quantity },
      }, manager);
      results.push({ productId, consumedQuantity: quantity, remainingStock: stock.stock_after, movementId });
    }
    return results;
  }

  // ==========================================
  // MODULE 4: PET HEALTH SCHEDULES
  // ==========================================

  async createHealthSchedule(data, doctorUserId) {
    const {
      petId,
      medicalRecordId,
      scheduleType,
      scheduledDate,
      nextDueDate,
      performedDate,
      reminderStatus,
      title,
      notes,
    } = data;

    const resolvedDueDate = nextDueDate || scheduledDate || null;
    const resolvedPerformedDate = performedDate || null;
    if (!resolvedDueDate && !resolvedPerformedDate) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Vui lòng chọn ít nhất ngày thực hiện hoặc ngày hẹn tiếp theo (YYYY-MM-DD).'
      );
    }

    const scheduleId = await this.repo.insertHealthSchedule({
      petId,
      medicalRecordId,
      scheduleType,
      scheduledDate: resolvedDueDate,
      nextDueDate: resolvedDueDate,
      performedDate: resolvedPerformedDate,
      reminderStatus,
      title,
      notes,
      createdByUserId: doctorUserId,
    });

    await this.recordDoctorAudit({
      actor_user_id: doctorUserId,
      action: 'HEALTH_SCHEDULE_CREATE',
      entity_name: 'pet_health_schedules',
      entity_id: String(scheduleId),
      new_values: {
        pet_id: petId,
        schedule_type: scheduleType,
        performed_date: resolvedPerformedDate,
        scheduled_date: resolvedDueDate,
        title,
      },
      reason: 'Bác sĩ ghi nhận lịch sử / lịch nhắc chăm sóc sức khỏe thú cưng',
    });

    const schedules = await this.repo.findHealthSchedulesByPetId(petId);
    return schedules.find((s) => Number(s.health_schedule_id) === Number(scheduleId));
  }

  async getHealthSchedulesByPet(petId) {
    return await this.repo.findHealthSchedulesByPetId(petId);
  }

  async getPetAuditLogs(petId) {
    if (typeof this.repo.findPetAuditLogs !== 'function') return [];
    return await this.repo.findPetAuditLogs(petId);
  }

  // ==========================================
  // MODULE 5: WAREHOUSE PROPOSALS & LEAVES
  // ==========================================

  async createWarehouseProposal(data, doctorUserId) {
    const { proposalType, productId, proposedProductName, suggestedSupplierId, proposedQuantity, reason } = data;

    if (proposalType === 'NEW_DRUG' && !proposedProductName) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Đề xuất loại thuốc mới (NEW_DRUG) bắt buộc phải có tên hoạt chất / thuốc đề xuất!'
      );
    }

    if (['RESTOCK', 'DISCONTINUE'].includes(proposalType) && !productId) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Đề xuất loại ${proposalType} bắt buộc phải chọn sản phẩm (productId) cụ thể!`
      );
    }

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const proposalCode = `PRP-${dateStr}-${rand}`;

    const proposalId = await this.repo.insertWarehouseProposal({
      proposalCode,
      proposalType,
      productId,
      proposedProductName,
      suggestedSupplierId,
      proposedQuantity,
      reason,
      proposedByDoctorId: doctorUserId,
    });

    await this.recordDoctorAudit({
      actor_user_id: doctorUserId,
      audit_group: 'WAREHOUSE_SHOP_PO',
      action: 'WAREHOUSE_PROPOSAL_CREATE',
      entity_name: 'warehouse_proposals',
      entity_id: String(proposalId),
      new_values: {
        proposal_code: proposalCode,
        proposal_type: proposalType,
        product_id: productId ?? null,
        proposed_product_name: proposedProductName ?? null,
        proposed_quantity: proposedQuantity ?? null,
      },
      reason: reason || 'Bác sĩ gửi đề xuất nhập/thêm thuốc lên Quản lý kho',
    });

    const proposals = await this.repo.findWarehouseProposalsByDoctor(doctorUserId);
    return proposals.find((p) => Number(p.proposal_id) === Number(proposalId));
  }

  async getWarehouseProposals(doctorUserId) {
    return await this.repo.findWarehouseProposalsByDoctor(doctorUserId);
  }

  async cancelWarehouseProposal(proposalId, doctorUserId) {
    const deleted = await this.repo.deletePendingProposalByDoctor(proposalId, doctorUserId);
    if (!deleted) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Không thể hủy đề xuất: chỉ được hủy đề xuất của chính bạn khi đang ở trạng thái Chờ duyệt (PENDING).'
      );
    }
    await this.recordDoctorAudit({
      actor_user_id: doctorUserId,
      audit_group: 'WAREHOUSE_SHOP_PO',
      action: 'WAREHOUSE_PROPOSAL_CANCEL',
      entity_name: 'warehouse_proposals',
      entity_id: String(proposalId),
      old_values: { proposal_status: 'PENDING' },
      new_values: { proposal_status: 'CANCELLED' },
      reason: 'Bác sĩ hủy đề xuất kho đang chờ duyệt',
    });
    return { proposalId: Number(proposalId), cancelled: true };
  }

  async getSharedWarehouseMedicines(doctorUserId) {
    return await this.repo.findSharedWarehouseMedicines(doctorUserId);
  }

  async getWarehouseUsageLogs(doctorUserId, limit = 60, usageOnly = false) {
    return this.repo.findWarehouseUsageLogsForDoctor(doctorUserId, limit, usageOnly);
  }

  async createLeaveRequest({ leaveDate, reason, leaveType, leaveReasonGroup }, doctorUserId) {
    // 1. Chặn tuyệt đối Chủ Nhật
    const cleanLeaveDate = String(leaveDate || '').trim().slice(0, 10);
    const resolvedGroup = normalizeLeaveReasonGroup(leaveType ?? leaveReasonGroup, 'ROTATIONAL');
    const targetDate = new Date(`${cleanLeaveDate}T00:00:00Z`);
    const dayOfWeek = targetDate.getUTCDay(); // 0 is Sunday
    if (dayOfWeek === 0) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Quy tắc hệ thống: Phòng khám đóng cửa vào Chủ Nhật, nhân sự không được phép nộp đơn xin nghỉ vào Chủ Nhật!'
      );
    }

    // 2. Kiểm tra nộp trước tối thiểu (Nghỉ ốm được phép nộp gấp từ hôm nay)
    const settings = await settingsCacheService.getSystemSettings();
    const minLeadDays = settings.leavePlannedMinLeadDays;
    const diffDays = getVnDayDiffFromToday(cleanLeaveDate);
    if (resolvedGroup === 'SICK') {
      if (!Number.isFinite(diffDays) || diffDays < 0) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Không thể gửi đơn xin nghỉ ốm cho ngày trong quá khứ!'
        );
      }
    } else if (!Number.isFinite(diffDays) || diffDays < minLeadDays) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Quy tắc v1.5: Đơn xin nghỉ phép có kế hoạch phải được nộp trước ít nhất ${minLeadDays} ngày!`
      );
    }

    // 3. Chặn cứng nếu ngày đó có ca khám được khách chọn đích danh (+10%)
    const preferredAppointments = await this.repo.findPreferredAppointmentsOnDate(doctorUserId, cleanLeaveDate);
    if (preferredAppointments.length > 0) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Không thể gửi đơn xin nghỉ: Bạn đã có ${preferredAppointments.length} ca khám được khách hàng chọn đích danh (+10%) vào ngày ${cleanLeaveDate}. Vui lòng liên hệ Quản lý để điều phối trước!`
      );
    }

    // 3b. Chặn trùng ngày nghỉ đang PENDING/APPROVED
    if (typeof this.repo.hasActiveLeaveOnDate === 'function') {
      const hasDup = await this.repo.hasActiveLeaveOnDate(doctorUserId, cleanLeaveDate);
      if (hasDup) {
        throw new ApiError(
          StatusCodes.CONFLICT,
          `Bạn đã có đơn xin nghỉ phép hiệu lực vào ngày ${cleanLeaveDate}`
        );
      }
    }

    // 4. Kiểm tra hạn mức nghỉ luân phiên/tháng (Nghỉ ốm & Nghỉ không lương không trừ quỹ tháng)
    const monthlyQuota = settings.leaveMonthlyQuotaDays;
    const month = targetDate.getUTCMonth() + 1;
    const year = targetDate.getUTCFullYear();
    const approvedCount = await this.repo.countDoctorApprovedLeavesInMonth(doctorUserId, year, month);
    if (isMonthlyQuotaChargedGroup(resolvedGroup) && approvedCount >= monthlyQuota) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Quy tắc v1.5: Bạn đã sử dụng hết hạn mức tối đa ${monthlyQuota} ngày nghỉ luân phiên trong tháng này! Bạn vẫn có thể chọn Nghỉ ốm hoặc Nghỉ không lương.`
      );
    }

    const leaveRequestId = await this.repo.insertDoctorLeaveRequest({
      staffUserId: doctorUserId,
      leaveDate: cleanLeaveDate,
      reason,
      group: resolvedGroup,
      isOverQuotaUnpaid: 0,
    });

    const leaves = await this.repo.findDoctorLeaveRequests(doctorUserId);
    return leaves.find((l) => Number(l.leave_request_id) === Number(leaveRequestId));
  }

  async getLeaveRequests(doctorUserId) {
    return await this.repo.findDoctorLeaveRequests(doctorUserId);
  }
}

export default new DoctorService();
