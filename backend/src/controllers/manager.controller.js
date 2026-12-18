// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import { managerService } from '../services/manager.service.js';
import { toDbRoleCode } from '../utils/constants.js';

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

  getAllSalaryAuditLogs = async (req, res, next) => {
    try {
      const data = await this.service.getAllSalaryAuditLogs();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // Module 2: Extra Shifts, Leave & Emergency Reassignment
  getExtraShifts = async (req, res, next) => {
    try {
      const { staffUserId, fromDate, toDate } = req.query;
      const data = await this.service.getExtraShifts({ staffUserId, fromDate, toDate });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  createExtraShift = async (req, res, next) => {
    try {
      const { staffUserId, workDate, startTime, endTime, reason, shiftKind } = req.body;
      const data = await this.service.createExtraShift({
        staffUserId,
        workDate,
        startTime,
        endTime,
        shiftKind,
        reason,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message:
          String(shiftKind || '').toUpperCase() === 'TEMP_LOCK'
            ? 'Tạo khóa khung giờ tạm thành công'
            : 'Tạo ca bổ sung thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  deleteExtraShift = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.deleteExtraShift({ extraShiftId: id, currentUserId: req.user.id });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Đã xóa ca bổ sung thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getLeaveRequests = async (req, res, next) => {
    try {
      const { category, status, limit, offset } = req.query;
      const data = await this.service.getLeaveRequests({ category, status, limit, offset });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getEmergencyReassignments = async (req, res, next) => {
    try {
      const { status, limit } = req.query;
      const data = await this.service.getEmergencyReassignments({ status, limit });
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
      const { staffUserId, leaveDate, leaveReasonGroup, reasonDetail, replacementStaffNote } = req.body;
      const data = await this.service.createEmergencyLeave({
        staffUserId,
        leaveDate,
        leaveReasonGroup,
        reasonDetail,
        replacementStaffNote,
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
        actorRole: toDbRoleCode(req.user.role_code || req.user.role),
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

  // Module 3: Bookings, Pets Directory, Suppliers, Invoices
  getAllBookings = async (req, res, next) => {
    try {
      const data = await this.service.getAllBookings(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getAllPets = async (req, res, next) => {
    try {
      const data = await this.service.getAllPets(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getSuppliers = async (req, res, next) => {
    try {
      const data = await this.service.getSuppliers();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getInvoices = async (req, res, next) => {
    try {
      const data = await this.service.getInvoices(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getManualLedgers = async (req, res, next) => {
    try {
      const data = await this.service.getManualLedgers(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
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
      const { reason } = req.body || {};
      const data = await this.service.restorePet({
        petId: id,
        reason,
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

  getCustomerNotes = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getCustomerNotes(id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  addCustomerNote = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { note } = req.body;
      const data = await this.service.addCustomerNote({
        customerId: id,
        note,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Đã lưu ghi chú nội bộ khách hàng vào SQL Server',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getAuditLogs = async (req, res, next) => {
    try {
      const { auditGroup, entityName, limit } = req.query;
      const data = await this.service.getAuditLogs({ auditGroup, entityName, limit });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // Module 4: Products, Proposals & Purchase Orders
  getManagerProducts = async (req, res, next) => {
    try {
      const data = await this.service.getManagerProducts();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getSupplierOfferings = async (req, res, next) => {
    try {
      const { supplierId } = req.query;
      const data = await this.service.getSupplierOfferings({
        supplierId: supplierId ? Number(supplierId) : null,
      });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  adoptSupplierProduct = async (req, res, next) => {
    try {
      const data = await this.service.adoptSupplierProduct({
        payload: req.body,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Đã thêm sản phẩm từ danh mục NCC vào kho Animora thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  createManagerProduct = async (req, res, next) => {
    try {
      const data = await this.service.createManagerProduct({
        payload: req.body,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Thêm sản phẩm mới vào kho chung thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  updateManagerProduct = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason, ...patch } = req.body;
      const data = await this.service.updateManagerProduct({
        productId: id,
        patch,
        reason,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Cập nhật thông tin sản phẩm & định mức tồn kho thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  createBatchPurchaseOrders = async (req, res, next) => {
    try {
      const { batches, submitMode, draftConflictMode, note } = req.body;
      const data = await this.service.createBatchPurchaseOrders({
        batches,
        submitMode,
        draftConflictMode,
        note,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: `Đã xử lý gom ${data.length} đơn nhập hàng theo Nhà cung cấp thành công`,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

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
      const { supplierId, expectedDeliveryDate, items, note, submitMode } = req.body;
      const data = await this.service.createPurchaseOrder({
        supplierId,
        expectedDeliveryDate,
        items,
        note,
        submitMode,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message:
          data?.poStatus === 'DRAFT'
            ? 'Khởi tạo đơn nhập hàng nháp (PO) thành công'
            : 'Đã tạo và gửi đơn nhập hàng (PO) trực tiếp tới Nhà cung cấp thành công',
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

  deleteDraftPurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.deleteDraftPurchaseOrder({
        poId: id,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Đã xóa đơn nhập hàng nháp thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  cancelPurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const data = await this.service.cancelPurchaseOrder({
        poId: id,
        reason,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Đã hủy đơn nhập hàng (PO) thành công',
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

  getStockMovements = async (req, res, next) => {
    try {
      const { productId, movementType, limit, offset } = req.query;
      const data = await this.service.getStockMovements({ productId, movementType, limit, offset });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  adjustWarehouseStock = async (req, res, next) => {
    try {
      const { productId, changeQty, reason } = req.body;
      const data = await this.service.adjustWarehouseStock({
        productId,
        changeQty,
        reason,
        currentUserId: req.user.id,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Điều chỉnh tồn kho thủ công thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getWarehouseUsageByDoctor = async (req, res, next) => {
    try {
      const data = await this.service.getWarehouseUsageByDoctor(req.validated.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getPurchaseOrders = async (req, res, next) => {
    try {
      const { status, supplierId, limit, offset } = req.query;
      const data = await this.service.getPurchaseOrders({ status, supplierId, limit, offset });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getPurchaseOrderById = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getPurchaseOrderById(id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  stockPurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { items, shortDeliveryResolution } = req.body;
      const data = await this.service.stockPurchaseOrder({
        poId: id,
        items,
        shortDeliveryResolution,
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
      const { periodDays, reserveDays, includeHidden } = req.query || {};
      const data = await this.service.getInventoryReorderDashboard({
        periodDays: periodDays ? Number(periodDays) : null,
        reserveDays: reserveDays !== undefined && reserveDays !== '' ? Number(reserveDays) : null,
        includeHidden: includeHidden === true || includeHidden === 'true' || includeHidden === '1',
      });
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

export const managerController = new ManagerController();
export default managerController;
