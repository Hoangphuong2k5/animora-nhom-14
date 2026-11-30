// Author: ToanNgoDev & Animora Team (Group 14)
import { jest } from '@jest/globals';
import { ManagerService } from '../../src/services/manager.service.js';

describe('Manager Service Unit Tests (Animora v1.5 Specification)', () => {
  let mockRepo;
  let service;

  beforeEach(() => {
    mockRepo = {
      findSubordinateStaff: jest.fn(),
      findStaffProfileByUserId: jest.fn(),
      updateStaffSalary: jest.fn(),
      getSalaryAuditLogs: jest.fn(),
      findLeaveRequests: jest.fn(),
      findLeaveRequestById: jest.fn(),
      countStaffApprovedLeavesInMonth: jest.fn(),
      findAvailablePeersForDate: jest.fn(),
      approvePlannedLeave: jest.fn(),
      rejectPlannedLeave: jest.fn(),
      createEmergencyLeaveAggregate: jest.fn(),
      resolveReassignment: jest.fn(),
      findHiddenPets: jest.fn(),
      restorePet: jest.fn(),
      findProposals: jest.fn(),
      reviewProposal: jest.fn(),
      createPurchaseOrderAggregate: jest.fn(),
      sendPurchaseOrder: jest.fn(),
      acceptSupplierAdjustment: jest.fn(),
      receivePurchaseOrder: jest.fn(),
      stockPurchaseOrder: jest.fn(),
      getServiceRevenueReport: jest.fn(),
      getDoctorPerformanceReport: jest.fn(),
      getInventoryReorderReport: jest.fn(),
    };
    service = new ManagerService(mockRepo);
  });

  // ==========================================
  // MODULE 1: SUBORDINATE STAFF & SALARY
  // ==========================================
  describe('Module 1: Subordinate Staff & Salary Management', () => {
    test('TC-1: getSubordinateStaff() trả về danh sách nhân viên cấp dưới', async () => {
      mockRepo.findSubordinateStaff.mockResolvedValue([
        { user_id: 10, staff_role: 'BS', staff_code: 'BS01', current_salary: 15000000 },
        { user_id: 11, staff_role: 'NVCS', staff_code: 'CS01', current_salary: 9000000 },
      ]);

      const res = await service.getSubordinateStaff();
      expect(res).toHaveLength(2);
      expect(res[0].staff_role).toBe('BS');
    });

    test('TC-2: updateStaffSalary() chặn cứng khi QL tự sửa lương của chính mình (targetUserId === currentUserId)', async () => {
      await expect(
        service.updateStaffSalary({
          targetUserId: 5,
          newSalary: 25000000,
          reason: 'Tự nâng lương',
          currentUserId: 5,
        })
      ).rejects.toThrow('Quản lý không được phép tự điều chỉnh mức lương của chính mình!');
    });

    test('TC-3: updateStaffSalary() ném lỗi 404 khi không tìm thấy hồ sơ nhân sự', async () => {
      mockRepo.findStaffProfileByUserId.mockResolvedValue(null);

      await expect(
        service.updateStaffSalary({
          targetUserId: 99,
          newSalary: 12000000,
          reason: 'Tăng lương thử việc',
          currentUserId: 5,
        })
      ).rejects.toThrow('Không tìm thấy hồ sơ nhân sự');
    });

    test('TC-4: updateStaffSalary() chặn khi cố tình sửa lương của role không phải cấp dưới (VD: QL hoặc AD)', async () => {
      mockRepo.findStaffProfileByUserId.mockResolvedValue({ user_id: 6, staff_role: 'QL' });

      await expect(
        service.updateStaffSalary({
          targetUserId: 6,
          newSalary: 30000000,
          reason: 'Sửa lương quản lý khác',
          currentUserId: 5,
        })
      ).rejects.toThrow('Chỉ cho phép điều chỉnh lương của nhân sự cấp dưới');
    });

    test('TC-5: updateStaffSalary() cập nhật lương thành công cho BS/NVCS/LT và lưu log', async () => {
      mockRepo.findStaffProfileByUserId.mockResolvedValue({ user_id: 10, staff_role: 'BS' });
      mockRepo.updateStaffSalary.mockResolvedValue({
        salaryLogId: 101,
        targetUserId: 10,
        oldSalary: 15000000,
        newSalary: 18000000,
        reason: 'Đạt KPI xuất sắc Q3',
      });

      const res = await service.updateStaffSalary({
        targetUserId: 10,
        newSalary: 18000000,
        reason: 'Đạt KPI xuất sắc Q3',
        currentUserId: 5,
      });

      expect(res.salaryLogId).toBe(101);
      expect(res.newSalary).toBe(18000000);
      expect(mockRepo.updateStaffSalary).toHaveBeenCalledWith(10, 18000000, 'Đạt KPI xuất sắc Q3', 5);
    });

    test('TC-6: getSalaryAuditLogs() ném lỗi 404 nếu không tìm thấy nhân viên', async () => {
      mockRepo.findStaffProfileByUserId.mockResolvedValue(null);
      await expect(service.getSalaryAuditLogs(99)).rejects.toThrow('Không tìm thấy hồ sơ nhân sự');
    });

    test('TC-7: getSalaryAuditLogs() trả về danh sách lịch sử sửa lương', async () => {
      mockRepo.findStaffProfileByUserId.mockResolvedValue({ user_id: 10 });
      mockRepo.getSalaryAuditLogs.mockResolvedValue([
        { salary_log_id: 1, old_salary: 12000000, new_salary: 15000000, reason: 'Ký hợp đồng chính thức' },
      ]);

      const res = await service.getSalaryAuditLogs(10);
      expect(res).toHaveLength(1);
      expect(res[0].new_salary).toBe(15000000);
    });
  });

  // ==========================================
  // MODULE 2: LEAVE & EMERGENCY REASSIGNMENT
  // ==========================================
  describe('Module 2: Leave & Emergency Reassignment (Module 5)', () => {
    test('TC-8: reviewPlannedLeave() ném lỗi 404 khi không tìm thấy đơn nghỉ', async () => {
      mockRepo.findLeaveRequestById.mockResolvedValue(null);
      await expect(
        service.reviewPlannedLeave({ leaveRequestId: 88, leaveStatus: 'APPROVED', currentUserId: 5 })
      ).rejects.toThrow('Không tìm thấy đơn xin nghỉ phép');
    });

    test('TC-9: reviewPlannedLeave() ném lỗi khi đơn không ở trạng thái PENDING', async () => {
      mockRepo.findLeaveRequestById.mockResolvedValue({ leave_request_id: 88, leave_status: 'APPROVED' });
      await expect(
        service.reviewPlannedLeave({ leaveRequestId: 88, leaveStatus: 'APPROVED', currentUserId: 5 })
      ).rejects.toThrow('Đơn nghỉ phép này đã được xử lý trước đó');
    });

    test('TC-10: reviewPlannedLeave() ném lỗi 409 khi nhân sự có ca chọn đích danh (+10%)', async () => {
      mockRepo.findLeaveRequestById.mockResolvedValue({ leave_request_id: 88, leave_status: 'PENDING' });
      mockRepo.approvePlannedLeave.mockRejectedValue(new Error('HAS_PREFERRED_STAFF_APPOINTMENT'));

      await expect(
        service.reviewPlannedLeave({ leaveRequestId: 88, leaveStatus: 'APPROVED', currentUserId: 5 })
      ).rejects.toThrow('Nhân sự đang có lịch hẹn được khách hàng chọn đích danh (+10%)');
    });

    test('TC-11: reviewPlannedLeave() ném lỗi 409 khi không tìm được đồng nghiệp rảnh để thay ca', async () => {
      mockRepo.findLeaveRequestById.mockResolvedValue({ leave_request_id: 88, leave_status: 'PENDING' });
      mockRepo.approvePlannedLeave.mockRejectedValue(new Error('NO_AVAILABLE_PEER_TO_REALLOCATE'));

      await expect(
        service.reviewPlannedLeave({ leaveRequestId: 88, leaveStatus: 'APPROVED', currentUserId: 5 })
      ).rejects.toThrow('Không tìm được đồng nghiệp cùng vai trò nào đang rảnh');
    });

    test('TC-12: reviewPlannedLeave() duyệt đơn thành công khi tái phân bổ ca tự gán', async () => {
      mockRepo.findLeaveRequestById.mockResolvedValue({ leave_request_id: 88, leave_status: 'PENDING' });
      mockRepo.approvePlannedLeave.mockResolvedValue({ success: true, reallocatedCount: 2 });

      const res = await service.reviewPlannedLeave({
        leaveRequestId: 88,
        leaveStatus: 'APPROVED',
        reviewNote: 'Đã bố trí BS02 thay thế',
        currentUserId: 5,
      });

      expect(res.success).toBe(true);
      expect(res.reallocatedCount).toBe(2);
    });

    test('TC-13: reviewPlannedLeave() từ chối đơn nghỉ phép thành công', async () => {
      mockRepo.findLeaveRequestById.mockResolvedValue({ leave_request_id: 88, leave_status: 'PENDING' });
      mockRepo.rejectPlannedLeave.mockResolvedValue(true);

      const res = await service.reviewPlannedLeave({
        leaveRequestId: 88,
        leaveStatus: 'REJECTED',
        reviewNote: 'Quá đông lịch khám trong ngày',
        currentUserId: 5,
      });

      expect(res.success).toBe(true);
      expect(res.leaveStatus).toBe('REJECTED');
    });

    test('TC-14: createEmergencyLeave() chặn khi ngày nghỉ rơi vào Chủ Nhật', async () => {
      mockRepo.findStaffProfileByUserId.mockResolvedValue({ user_id: 10, staff_role: 'BS' });

      // Ngày 2026-11-29 là Chủ Nhật
      await expect(
        service.createEmergencyLeave({
          staffUserId: 10,
          leaveDate: '2026-11-29',
          reasonDetail: 'Ốm sốt cao',
          currentUserId: 5,
        })
      ).rejects.toThrow('Phòng khám nghỉ cố định Chủ Nhật');
    });

    test('TC-15: createEmergencyLeave() tự động gắn cờ is_over_quota_unpaid = 1 khi nhân sự đã dùng hết 4 ngày', async () => {
      mockRepo.findStaffProfileByUserId.mockResolvedValue({ user_id: 10, staff_role: 'BS' });
      mockRepo.countStaffApprovedLeavesInMonth.mockResolvedValue(4); // Đã hết 4 ngày
      mockRepo.createEmergencyLeaveAggregate.mockResolvedValue({
        leaveRequestId: 201,
        isOverQuotaUnpaid: true,
        affectedCount: 3,
      });

      const res = await service.createEmergencyLeave({
        staffUserId: 10,
        leaveDate: '2026-11-26', // Thứ 5
        reasonDetail: 'Cấp cứu gia đình',
        currentUserId: 5,
      });

      expect(res.isOverQuotaUnpaid).toBe(true);
      expect(mockRepo.createEmergencyLeaveAggregate).toHaveBeenCalledWith(
        expect.objectContaining({ isOverQuotaUnpaid: true })
      );
    });

    test('TC-16: resolveReassignment() xử lý phương án PA1 (đổi nhân sự thay thế, hoàn 10% và giảm 15%)', async () => {
      mockRepo.resolveReassignment.mockResolvedValue({
        success: true,
        resolutionOption: 'PA1_REPLACE_STAFF',
        waivedSurcharge: 20000,
        extraDiscount: 30000,
      });

      const res = await service.resolveReassignment({
        reassignmentId: 50,
        resolutionOption: 'PA1_REPLACE_STAFF',
        replacementStaffId: 12,
        currentUserId: 5,
      });

      expect(res.success).toBe(true);
      expect(res.waivedSurcharge).toBe(20000);
      expect(res.extraDiscount).toBe(30000);
    });
  });

  // ==========================================
  // MODULE 3: RESTORE HIDDEN PETS
  // ==========================================
  describe('Module 3: Restore Hidden Pets', () => {
    test('TC-17: getHiddenPets() trả về danh sách thú cưng bị ẩn', async () => {
      mockRepo.findHiddenPets.mockResolvedValue([
        { pet_id: 101, pet_name: 'Miu Miu', is_hidden: 1 },
      ]);
      const res = await service.getHiddenPets();
      expect(res).toHaveLength(1);
      expect(res[0].pet_name).toBe('Miu Miu');
    });

    test('TC-18: restorePet() ném lỗi 404 nếu không tìm thấy pet bị ẩn', async () => {
      mockRepo.restorePet.mockResolvedValue(false);
      await expect(service.restorePet({ petId: 999, currentUserId: 5 })).rejects.toThrow(
        'Không tìm thấy thú cưng bị ẩn'
      );
    });

    test('TC-19: restorePet() khôi phục thành công', async () => {
      mockRepo.restorePet.mockResolvedValue(true);
      const res = await service.restorePet({ petId: 101, currentUserId: 5 });
      expect(res.success).toBe(true);
      expect(res.petId).toBe(101);
    });
  });

  // ==========================================
  // MODULE 4: PROPOSALS & PURCHASE ORDERS
  // ==========================================
  describe('Module 4: Proposals & Purchase Orders (Module 6)', () => {
    test('TC-20: reviewProposal() ném lỗi nếu đề xuất không tìm thấy', async () => {
      mockRepo.reviewProposal.mockResolvedValue(false);
      await expect(
        service.reviewProposal({ proposalId: 88, proposalStatus: 'APPROVED', currentUserId: 5 })
      ).rejects.toThrow('Không tìm thấy đề xuất');
    });

    test('TC-21: reviewProposal() duyệt đề xuất thành công', async () => {
      mockRepo.reviewProposal.mockResolvedValue(true);
      const res = await service.reviewProposal({
        proposalId: 88,
        proposalStatus: 'APPROVED',
        reviewNote: 'Duyệt mua bổ sung',
        currentUserId: 5,
      });
      expect(res.success).toBe(true);
      expect(res.proposalStatus).toBe('APPROVED');
    });

    test('TC-22: createPurchaseOrder() tạo PO thành công', async () => {
      mockRepo.createPurchaseOrderAggregate.mockResolvedValue({
        poId: 1,
        poCode: 'PO-20261125-01',
        totalAmount: 5000000,
        poStatus: 'DRAFT',
      });

      const res = await service.createPurchaseOrder({
        supplierId: 2,
        items: [{ productId: 10, orderedQuantity: 50, unitCost: 100000 }],
        currentUserId: 5,
      });

      expect(res.poId).toBe(1);
      expect(res.poStatus).toBe('DRAFT');
    });

    test('TC-23: sendPurchaseOrder() ném lỗi nếu PO không ở trạng thái DRAFT', async () => {
      mockRepo.sendPurchaseOrder.mockResolvedValue(false);
      await expect(service.sendPurchaseOrder({ poId: 1, currentUserId: 5 })).rejects.toThrow(
        'Đơn nhập hàng không tồn tại hoặc không ở trạng thái DRAFT'
      );
    });

    test('TC-24: stockPurchaseOrder() nhập kho và phân loại hàng đạt chuẩn vs hàng lỗi', async () => {
      mockRepo.stockPurchaseOrder.mockResolvedValue({ success: true, poId: 1, status: 'STOCKED' });

      const res = await service.stockPurchaseOrder({
        poId: 1,
        items: [
          { productId: 10, receivedGoodQuantity: 45, receivedDefectiveQuantity: 5 },
        ],
        currentUserId: 5,
      });

      expect(res.success).toBe(true);
      expect(res.status).toBe('STOCKED');
    });
  });

  // ==========================================
  // MODULE 5: 3 CORE DASHBOARDS
  // ==========================================
  describe('Module 5: 3 Core Dashboards', () => {
    test('TC-25: getServiceRevenueDashboard() trả về doanh thu Online vs Quầy', async () => {
      mockRepo.getServiceRevenueReport.mockResolvedValue({
        onlineRevenue: 12000000,
        counterRevenue: 8000000,
        totalRevenue: 20000000,
      });

      const res = await service.getServiceRevenueDashboard({ startDate: '2026-11-01', endDate: '2026-11-25' });
      expect(res.onlineRevenue).toBe(12000000);
      expect(res.counterRevenue).toBe(8000000);
      expect(res.totalRevenue).toBe(20000000);
    });

    test('TC-26: getDoctorPerformanceDashboard() trả về số liệu ca khám và công suất', async () => {
      mockRepo.getDoctorPerformanceReport.mockResolvedValue([
        { user_id: 10, staff_code: 'BS01', completed_appointments_count: 42, no_show_count: 2 },
      ]);

      const res = await service.getDoctorPerformanceDashboard({ month: 11, year: 2026 });
      expect(res).toHaveLength(1);
      expect(res[0].completed_appointments_count).toBe(42);
    });

    test('TC-27: getInventoryReorderDashboard() tính toán gợi ý nhập theo công thức chuẩn', async () => {
      mockRepo.getInventoryReorderReport.mockResolvedValue([
        { product_id: 1, product_name: 'Thuốc NexGard', stock_quantity: 5, daily_velocity: 2.5, suggested_reorder_quantity: 20 },
      ]);

      const res = await service.getInventoryReorderDashboard();
      expect(res).toHaveLength(1);
      expect(res[0].suggested_reorder_quantity).toBe(20);
    });
  });
});
