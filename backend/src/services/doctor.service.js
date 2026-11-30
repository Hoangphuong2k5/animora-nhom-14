// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';
import doctorRepositoryInstance, { DoctorRepository } from '../repositories/doctor.repository.js';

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

  async getAppointmentById(appointmentId, doctorUserId = null) {
    const apt = await this.repo.findAppointmentById(appointmentId);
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
    const apt = await this.getAppointmentById(appointmentId, doctorUserId);

    if (['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(apt.appointment_status)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Không thể bắt đầu ca khám đang ở trạng thái ${apt.appointment_status}!`
      );
    }

    await this.repo.updateAppointmentStatus(appointmentId, 'IN_PROGRESS');
    return await this.getAppointmentById(appointmentId);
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

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const recordCode = `EMR-${dateStr}-${rand}`;

    const recordId = await this.repo.runTransaction(async (mgr) => {
      const newId = await this.repo.insertMedicalRecord(
        {
          recordCode,
          petId: apt.pet_id,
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
        },
        mgr
      );

      // Tự động cập nhật cân nặng mới nhất cho thú cưng
      if (actualWeightKg) {
        await mgr.query(
          'UPDATE dbo.pets SET weight_kg = @0, updated_at = SYSDATETIME() WHERE pet_id = @1',
          [actualWeightKg, apt.pet_id]
        );
      }

      return newId;
    });

    return await this.repo.findMedicalRecordById(recordId);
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

    return await this.repo.updateMedicalRecord(recordId, updateData);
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

    // Kiểm tra tính hợp lệ của tất cả các mặt hàng thuốc
    for (const item of items) {
      const prod = await this.repo.findProductById(item.productId);
      if (!prod) {
        throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy sản phẩm thuốc với ID: ${item.productId}`);
      }
      if (prod.is_hidden || prod.is_active === false) {
        throw new ApiError(StatusCodes.BAD_REQUEST, `Thuốc [${prod.product_name}] hiện đang ngừng kinh doanh!`);
      }
      item.unitPriceSnapshot = prod.unit_price;
    }

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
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

      return rxId;
    });

    return await this.repo.findPrescriptionById(prescriptionId);
  }

  async getPrescriptionById(prescriptionId) {
    const rx = await this.repo.findPrescriptionById(prescriptionId);
    if (!rx) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn thuốc với ID: ${prescriptionId}`);
    }
    return rx;
  }

  async consumeSupplies(appointmentId, supplies, doctorUserId) {
    const apt = await this.getAppointmentById(appointmentId, doctorUserId);

    // Kiểm tra tồn kho trước khi xuất dùng
    for (const s of supplies) {
      const prod = await this.repo.findProductById(s.productId);
      if (!prod) {
        throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy vật tư y tế với ID: ${s.productId}`);
      }
      if (prod.stock_quantity < s.quantity) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          `Vật tư [${prod.product_name}] không đủ tồn kho để xuất dùng (Hiện còn: ${prod.stock_quantity}, Yêu cầu: ${s.quantity})`
        );
      }
    }

    return await this.repo.runTransaction(async (mgr) => {
      const results = [];
      for (const s of supplies) {
        const stockResult = await this.repo.decrementProductStock(s.productId, s.quantity, mgr);
        const movementId = await this.repo.recordStockMovement(
          {
            productId: s.productId,
            quantityDelta: -s.quantity,
            stockBefore: stockResult.stock_before,
            stockAfter: stockResult.stock_after,
            reason: s.note || 'CLINICAL_USAGE',
            referenceType: 'APPOINTMENT',
            referenceId: appointmentId,
            createdByUserId: doctorUserId,
          },
          mgr
        );
        results.push({
          productId: s.productId,
          consumedQuantity: s.quantity,
          remainingStock: stockResult.stock_after,
          movementId,
        });
      }
      return { appointmentId, consumedSupplies: results };
    });
  }

  // ==========================================
  // MODULE 4: PET HEALTH SCHEDULES
  // ==========================================

  async createHealthSchedule(data, doctorUserId) {
    const { petId, medicalRecordId, scheduleType, scheduledDate, title, notes } = data;

    const scheduleId = await this.repo.insertHealthSchedule({
      petId,
      medicalRecordId,
      scheduleType,
      scheduledDate,
      title,
      notes,
      createdByUserId: doctorUserId,
    });

    const schedules = await this.repo.findHealthSchedulesByPetId(petId);
    return schedules.find((s) => Number(s.health_schedule_id) === Number(scheduleId));
  }

  async getHealthSchedulesByPet(petId) {
    return await this.repo.findHealthSchedulesByPetId(petId);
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

    const proposals = await this.repo.findWarehouseProposalsByDoctor(doctorUserId);
    return proposals.find((p) => Number(p.proposal_id) === Number(proposalId));
  }

  async getWarehouseProposals(doctorUserId) {
    return await this.repo.findWarehouseProposalsByDoctor(doctorUserId);
  }

  async createLeaveRequest({ leaveDate, reason }, doctorUserId) {
    // 1. Chặn tuyệt đối Chủ Nhật
    const targetDate = new Date(leaveDate);
    const dayOfWeek = targetDate.getUTCDay(); // 0 is Sunday
    if (dayOfWeek === 0) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Quy tắc hệ thống: Phòng khám đóng cửa vào Chủ Nhật, nhân sự không được phép nộp đơn xin nghỉ vào Chủ Nhật!'
      );
    }

    // 2. Kiểm tra nộp trước tối thiểu 2 ngày
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(leaveDate);
    target.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
    if (diffDays < 2) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Quy tắc v1.5: Đơn xin nghỉ phép có kế hoạch phải được nộp trước ít nhất 2 ngày!'
      );
    }

    // 3. Chặn cứng nếu ngày đó có ca khám được khách chọn đích danh (+10%)
    const preferredAppointments = await this.repo.findPreferredAppointmentsOnDate(doctorUserId, leaveDate);
    if (preferredAppointments.length > 0) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Không thể gửi đơn xin nghỉ: Bạn đã có ${preferredAppointments.length} ca khám được khách hàng chọn đích danh (+10%) vào ngày ${leaveDate}. Vui lòng liên hệ Quản lý để điều phối trước!`
      );
    }

    // 4. Kiểm tra hạn mức 4 ngày/tháng
    const month = targetDate.getMonth() + 1;
    const year = targetDate.getFullYear();
    const approvedCount = await this.repo.countDoctorApprovedLeavesInMonth(doctorUserId, year, month);
    const isOverQuotaUnpaid = approvedCount >= 4 ? 1 : 0;

    const leaveRequestId = await this.repo.insertDoctorLeaveRequest({
      staffUserId: doctorUserId,
      leaveDate,
      reason,
      isOverQuotaUnpaid,
    });

    const leaves = await this.repo.findDoctorLeaveRequests(doctorUserId);
    return leaves.find((l) => Number(l.leave_request_id) === Number(leaveRequestId));
  }

  async getLeaveRequests(doctorUserId) {
    return await this.repo.findDoctorLeaveRequests(doctorUserId);
  }
}

export default new DoctorService();
