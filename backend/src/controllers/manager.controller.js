// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import { managerService } from '../services/manager.service.js';

export class ManagerController {
  constructor(service = managerService) {
    this.service = service;
  }

  // Module 1: Subordinate Staff & Salary
  getSubordinateStaff = async (req, res, next) => {
    try {
      const data = await this.service.getSubordinateStaff();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  updateStaffSalary = async (req, res, next) => {
    try {
      const { userId } = req.params;
      const { newSalary, reason } = req.body;
      const data = await this.service.updateStaffSalary({
        targetUserId: userId,
        newSalary,
        reason,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Điều chỉnh mức lương nhân viên thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getSalaryAuditLogs = async (req, res, next) => {
    try {
      const { userId } = req.params;
      const data = await this.service.getSalaryAuditLogs(userId);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // Module 2: Leave & Emergency Reassignment
  getLeaveRequests = async (req, res, next) => {
    try {
      const { category, status, limit, offset } = req.query;
      const data = await this.service.getLeaveRequests({ category, status, limit, offset });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  reviewPlannedLeave = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { leaveStatus, reviewNote } = req.body;
      const data = await this.service.reviewPlannedLeave({
        leaveRequestId: id,
        leaveStatus,
        reviewNote,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: `Đơn nghỉ phép đã được cập nhật thành: ${leaveStatus}`,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  createEmergencyLeave = async (req, res, next) => {
    try {
      const { staffUserId, leaveDate, leaveReasonGroup, reasonDetail } = req.body;
      const data = await this.service.createEmergencyLeave({
        staffUserId,
        leaveDate,
        leaveReasonGroup,
        reasonDetail,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Tạo đơn nghỉ đột xuất và điều phối ca thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  resolveReassignment = async (req, res, next) => {
    try {
      const { id } = req.params;
      const {
        resolutionOption,
        replacementStaffId,
        rescheduleDate,
        rescheduleStartTime,
        notes,
      } = req.body;

      const data = await this.service.resolveReassignment({
        reassignmentId: id,
        resolutionOption,
        replacementStaffId,
        rescheduleDate,
        rescheduleStartTime,
        notes,
        currentUserId: req.user.id,
      });

      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Giải quyết ca bị ảnh hưởng do nghỉ đột xuất thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // Module 3: Restore Hidden Pets
  getHiddenPets = async (req, res, next) => {
    try {
      const data = await this.service.getHiddenPets();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  restorePet = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.restorePet({
        petId: id,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Khôi phục thú cưng thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // Module 4: Proposals & Purchase Orders
  getProposals = async (req, res, next) => {
    try {
      const { status, limit, offset } = req.query;
      const data = await this.service.getProposals({ status, limit, offset });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  reviewProposal = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { proposalStatus, reviewNote, createPoImmediately } = req.body;
      const data = await this.service.reviewProposal({
        proposalId: id,
        proposalStatus,
        reviewNote,
        createPoImmediately,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: `Đề xuất kho của bác sĩ đã được cập nhật thành: ${proposalStatus}`,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  createPurchaseOrder = async (req, res, next) => {
    try {
      const { supplierId, expectedDeliveryDate, items, note } = req.body;
      const data = await this.service.createPurchaseOrder({
        supplierId,
        expectedDeliveryDate,
        items,
        note,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Khởi tạo đơn nhập hàng (PO) thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  sendPurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.sendPurchaseOrder({
        poId: id,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Đã gửi PO đến Nhà cung cấp (Mốc 1)',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  acceptSupplierAdjustment = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.acceptSupplierAdjustment({
        poId: id,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Quản lý đã chấp nhận số lượng điều chỉnh từ NCC (Mốc 2)',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  receivePurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.receivePurchaseOrder({
        poId: id,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Xác nhận hàng đã về tới phòng khám (Mốc 4: RECEIVED)',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  stockPurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { items } = req.body;
      const data = await this.service.stockPurchaseOrder({
        poId: id,
        items,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Kiểm đếm và nhập kho thành công (Mốc 5: STOCKED)',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // Module 5: 3 Core Dashboards
  getServiceRevenueDashboard = async (req, res, next) => {
    try {
      const { startDate, endDate } = req.query;
      const data = await this.service.getServiceRevenueDashboard({ startDate, endDate });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getDoctorPerformanceDashboard = async (req, res, next) => {
    try {
      const { month, year } = req.query;
      const data = await this.service.getDoctorPerformanceDashboard({ month, year });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getInventoryReorderDashboard = async (req, res, next) => {
    try {
      const data = await this.service.getInventoryReorderDashboard();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

export const managerController = new ManagerController();
export default managerController;
