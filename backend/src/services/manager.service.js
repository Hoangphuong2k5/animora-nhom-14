// Author: ToanNgoDev & Animora Team (Group 14)
import ApiError from '../utils/ApiError.js';
import { StatusCodes } from 'http-status-codes';
import { managerRepository } from '../repositories/manager.repository.js';

export class ManagerService {
  constructor(repo = managerRepository) {
    this.repo = repo;
  }

  // ==========================================
  // MODULE 1: SUBORDINATE STAFF & SALARY
  // ==========================================

  async getSubordinateStaff() {
    return await this.repo.findSubordinateStaff();
  }

  async updateStaffSalary({ targetUserId, newSalary, reason, currentUserId }) {
    // 1. Chặn cứng quản lý tự sửa lương của chính mình
    if (Number(targetUserId) === Number(currentUserId)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Quy tắc hệ thống: Quản lý không được phép tự điều chỉnh mức lương của chính mình! Lương Quản lý do Admin/Kế toán quản lý ngoài hệ thống.'
      );
    }

    // 2. Kiểm tra nhân sự cấp dưới có hợp lệ không
    const profile = await this.repo.findStaffProfileByUserId(targetUserId);
    if (!profile) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy hồ sơ nhân sự của nhân viên cần điều chỉnh lương');
    }

    if (!['BS', 'NVCS', 'LT'].includes(profile.staff_role)) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        `Chỉ cho phép điều chỉnh lương của nhân sự cấp dưới (BS, NVCS, LT). Vai trò hiện tại: ${profile.staff_role}`
      );
    }

    // 3. Thực hiện cập nhật trong transaction có log
    return await this.repo.updateStaffSalary(targetUserId, newSalary, reason, currentUserId);
  }

  async getSalaryAuditLogs(targetUserId) {
    const profile = await this.repo.findStaffProfileByUserId(targetUserId);
    if (!profile) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy hồ sơ nhân sự');
    }
    return await this.repo.getSalaryAuditLogs(targetUserId);
  }

  // ==========================================
  // MODULE 2: LEAVE & EMERGENCY REASSIGNMENT
  // ==========================================

  async getLeaveRequests(filter) {
    return await this.repo.findLeaveRequests(filter);
  }

  async reviewPlannedLeave({ leaveRequestId, leaveStatus, reviewNote, currentUserId }) {
    const leave = await this.repo.findLeaveRequestById(leaveRequestId);
    if (!leave) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy đơn xin nghỉ phép');
    }

    if (leave.leave_status !== 'PENDING') {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Đơn nghỉ phép này đã được xử lý trước đó với trạng thái: ${leave.leave_status}`
      );
    }

    if (leaveStatus === 'APPROVED') {
      try {
        return await this.repo.approvePlannedLeave(leaveRequestId, currentUserId, reviewNote);
      } catch (err) {
        if (err.message === 'HAS_PREFERRED_STAFF_APPOINTMENT') {
          throw new ApiError(
            StatusCodes.CONFLICT,
            'Không thể duyệt đơn: Nhân sự đang có lịch hẹn được khách hàng chọn đích danh (+10%). Cần điều phối hoặc dời lịch trước khi duyệt!'
          );
        }
        if (err.message === 'NO_AVAILABLE_PEER_TO_REALLOCATE') {
          throw new ApiError(
            StatusCodes.CONFLICT,
            'Không thể duyệt đơn: Không tìm được đồng nghiệp cùng vai trò nào đang rảnh để thay thế các ca hẹn tự gán!'
          );
        }
        throw err;
      }
    } else {
      await this.repo.rejectPlannedLeave(leaveRequestId, currentUserId, reviewNote);
      return { success: true, leaveStatus: 'REJECTED' };
    }
  }

  async createEmergencyLeave({
    staffUserId,
    leaveDate,
    leaveReasonGroup = 'EMERGENCY',
    reasonDetail,
    currentUserId
  }) {
    // 1. Kiểm tra nhân sự
    const profile = await this.repo.findStaffProfileByUserId(staffUserId);
    if (!profile) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy thông tin nhân viên');
    }

    if (!['BS', 'NVCS', 'LT'].includes(profile.staff_role)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Nghỉ đột xuất chỉ áp dụng cho nhân sự vận hành (BS, NVCS, LT)');
    }

    // 2. Chặn Chủ Nhật
    const targetDate = new Date(leaveDate);
    if (targetDate.getDay() === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Phòng khám nghỉ cố định Chủ Nhật, không thể tạo đơn nghỉ đột xuất vào ngày này');
    }

    // 3. Kiểm tra hạn mức 4 ngày/tháng
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth() + 1;
    const approvedDays = await this.repo.countStaffApprovedLeavesInMonth(staffUserId, year, month);

    const isOverQuotaUnpaid = approvedDays >= 4;
    const blocksBookingSlots = profile.staff_role !== 'LT';

    // 4. Tạo bản ghi và quét ca ảnh hưởng
    return await this.repo.createEmergencyLeaveAggregate({
      staffUserId,
      staffRole: profile.staff_role,
      leaveDate,
      leaveReasonGroup,
      reasonDetail,
      isOverQuotaUnpaid,
      blocksBookingSlots,
      createdByUserId: currentUserId,
    });
  }

  async resolveReassignment({
    reassignmentId,
    resolutionOption,
    replacementStaffId,
    rescheduleDate,
    rescheduleStartTime,
    notes,
    currentUserId
  }) {
    return await this.repo.resolveReassignment({
      reassignmentId,
      resolutionOption,
      replacementStaffId,
      rescheduleDate,
      rescheduleStartTime,
      notes,
      qlUserId: currentUserId,
    });
  }

  // ==========================================
  // MODULE 3: RESTORE HIDDEN PETS
  // ==========================================

  async getHiddenPets() {
    return await this.repo.findHiddenPets();
  }

  async restorePet({ petId, currentUserId }) {
    const success = await this.repo.restorePet(petId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy thú cưng bị ẩn hoặc thú cưng đã được khôi phục trước đó');
    }
    return { success: true, petId, restoredAt: new Date().toISOString() };
  }

  // ==========================================
  // MODULE 4: PROPOSALS & PURCHASE ORDERS
  // ==========================================

  async getProposals(filter) {
    return await this.repo.findProposals(filter);
  }

  async reviewProposal({ proposalId, proposalStatus, reviewNote, createPoImmediately = false, currentUserId }) {
    const success = await this.repo.reviewProposal(proposalId, proposalStatus, reviewNote, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy đề xuất hoặc đề xuất đã được duyệt trước đó');
    }
    return { success: true, proposalId, proposalStatus };
  }

  async createPurchaseOrder({ supplierId, expectedDeliveryDate, items, note, currentUserId }) {
    return await this.repo.createPurchaseOrderAggregate({
      supplierId,
      expectedDeliveryDate,
      items,
      note,
      qlUserId: currentUserId,
    });
  }

  async sendPurchaseOrder({ poId, currentUserId }) {
    const success = await this.repo.sendPurchaseOrder(poId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Đơn nhập hàng không tồn tại hoặc không ở trạng thái DRAFT');
    }
    return { success: true, poId, status: 'SENT' };
  }

  async acceptSupplierAdjustment({ poId, currentUserId }) {
    const success = await this.repo.acceptSupplierAdjustment(poId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Đơn nhập hàng không tồn tại hoặc NCC không có điều chỉnh số lượng');
    }
    return { success: true, poId, adjustmentAccepted: true };
  }

  async receivePurchaseOrder({ poId, currentUserId }) {
    const success = await this.repo.receivePurchaseOrder(poId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Không thể xác nhận nhận hàng: PO không tồn tại hoặc chưa được giao');
    }
    return { success: true, poId, status: 'RECEIVED' };
  }

  async stockPurchaseOrder({ poId, items, currentUserId }) {
    return await this.repo.stockPurchaseOrder(poId, items, currentUserId);
  }

  // ==========================================
  // MODULE 5: 3 MÀN DASHBOARD CỐT LÕI
  // ==========================================

  async getServiceRevenueDashboard({ startDate, endDate } = {}) {
    return await this.repo.getServiceRevenueReport({ startDate, endDate });
  }

  async getDoctorPerformanceDashboard({ month, year } = {}) {
    return await this.repo.getDoctorPerformanceReport({ month, year });
  }

  async getInventoryReorderDashboard() {
    return await this.repo.getInventoryReorderReport();
  }
}

export const managerService = new ManagerService();
export default managerService;
