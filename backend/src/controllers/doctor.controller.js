// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import doctorServiceInstance, { DoctorService } from '../services/doctor.service.js';

export class DoctorController {
  constructor(service = doctorServiceInstance) {
    this.service = service;
  }

  // Module 1: Shift & Appointments
  getAppointments = async (req, res, next) => {
    try {
      const data = await this.service.getAppointments(req.user.id, req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getAppointmentById = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getAppointmentById(id, req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  startAppointment = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.startAppointment(id, req.user.id);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Bắt đầu ca khám bệnh thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  completeAppointment = async (req, res, next) => {
    try {
      const data = await this.service.completeAppointment(req.params.id, req.user.id, req.body);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // Module 2: Medical Records (SOAP)
  getMedicalRecordByAppointment = async (req, res, next) => {
    try {
      const { appointmentId } = req.params;
      const data = await this.service.getMedicalRecordByAppointment(appointmentId);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getMedicalRecordsByPet = async (req, res, next) => {
    try {
      const { petId } = req.params;
      const data = await this.service.getMedicalRecordsByPet(petId);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  createMedicalRecord = async (req, res, next) => {
    try {
      const data = await this.service.createMedicalRecord(req.body, req.user.id);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Lập hồ sơ bệnh án điện tử (SOAP) thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  updateMedicalRecord = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.updateMedicalRecord(id, req.body, req.user.id);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Cập nhật hồ sơ bệnh án thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // Module 3: Prescriptions & Supplies
  getPrescriptions = async (req, res, next) => {
    try {
      const data = await this.service.getPrescriptions(req.user.id, req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  createPrescription = async (req, res, next) => {
    try {
      const data = await this.service.createPrescription(req.body, req.user.id);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Phát hành đơn thuốc điện tử thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getPrescriptionById = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getPrescriptionById(id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  addPetWeightLog = async (req, res, next) => {
    try {
      const data = await this.service.addPetWeightLog(req.params.petId, req.body, req.user.id);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Đã ghi nhận cân nặng y tế & khóa hồ sơ y tế thú cưng',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  confirmPetCustomerNote = async (req, res, next) => {
    try {
      const data = await this.service.confirmPetCustomerNote(
        req.params.noteId,
        req.body.targetField,
        req.user.id
      );
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Đã xác nhận ghi chú khách hàng vào hồ sơ y tế thú cưng',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  updatePetMedical = async (req, res, next) => {
    try {
      const data = await this.service.updatePetMedical(req.params.petId, req.body, req.user.id);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Cập nhật dữ liệu y tế thú cưng thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  consumeSupplies = async (req, res, next) => {
    try {
      const { appointmentId } = req.params;
      const data = await this.service.consumeSupplies(appointmentId, req.body.supplies, req.user.id);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Ghi nhận xuất kho tiêu hao vật tư y tế thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // Module 4: Pet Health Schedules
  createHealthSchedule = async (req, res, next) => {
    try {
      const data = await this.service.createHealthSchedule(req.body, req.user.id);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Tạo lịch nhắc tiêm phòng/tẩy giun/tái khám thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getHealthSchedulesByPet = async (req, res, next) => {
    try {
      const { petId } = req.params;
      const data = await this.service.getHealthSchedulesByPet(petId);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getPetAuditLogs = async (req, res, next) => {
    try {
      const { petId } = req.params;
      const data = await this.service.getPetAuditLogs(petId);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // Module 5: Warehouse Proposals & Leaves
  createWarehouseProposal = async (req, res, next) => {
    try {
      const data = await this.service.createWarehouseProposal(req.body, req.user.id);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Gửi đề xuất nhập thuốc / vật tư y tế thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getWarehouseProposals = async (req, res, next) => {
    try {
      const data = await this.service.getWarehouseProposals(req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  cancelWarehouseProposal = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.cancelWarehouseProposal(Number(id), req.user.id);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Đã hủy đề xuất kho đang chờ duyệt',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getSharedWarehouseMedicines = async (req, res, next) => {
    try {
      const data = await this.service.getSharedWarehouseMedicines(req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getWarehouseUsageLogs = async (req, res, next) => {
    try {
      const data = await this.service.getWarehouseUsageLogs(req.user.id, req.query?.limit, req.query?.mine === 'true');
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  createLeaveRequest = async (req, res, next) => {
    try {
      const data = await this.service.createLeaveRequest(req.body, req.user.id);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Gửi đơn xin nghỉ phép thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getLeaveRequests = async (req, res, next) => {
    try {
      const data = await this.service.getLeaveRequests(req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

export const doctorController = new DoctorController();
export default doctorController;
