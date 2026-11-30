// Author: ToanNgoDev & Animora Team (Group 14)
import { jest } from '@jest/globals';
import { CareStaffService } from '../../src/services/care_staff.service.js';

describe('Care Staff Service Unit Tests (Animora v1.5 Specification)', () => {
  let mockRepo;
  let mockDataSource;
  let service;

  beforeEach(() => {
    mockRepo = {
      findCareTasks: jest.fn(),
      findCareTaskById: jest.fn(),
      findDoctorCareNotesByPetId: jest.fn(),
      findCareStepLogs: jest.fn(),
      findCareStepLogInStage: jest.fn(),
      updateCareStep: jest.fn(),
      updateStaffNotes: jest.fn(),
      findPreferredAppointmentsOnDate: jest.fn(),
      countApprovedLeavesInMonth: jest.fn(),
      insertCareStaffLeaveRequest: jest.fn(),
      findCareStaffLeaves: jest.fn(),
    };

    mockDataSource = {
      transaction: jest.fn(async (cb) => await cb({ query: jest.fn() })),
    };

    service = new CareStaffService(mockRepo, mockDataSource);
  });

  // ==========================================
  // MODULE 1: CARE TASKS & WORKFLOW
  // ==========================================
  describe('Module 1: Care Tasks & 4-Stage Workflow', () => {
    test('TC-1: getCareTasks() trả về danh sách ca chăm sóc được phân công', async () => {
      mockRepo.findCareTasks.mockResolvedValue([
        { appointment_item_id: 1, service_name: 'Tắm spa chó poodle', care_step_stage: 1 },
        { appointment_item_id: 2, service_name: 'Cắt tỉa lông mèo', care_step_stage: 2 },
      ]);

      const res = await service.getCareTasks(15, { date: '2026-11-26', stage: '1' });
      expect(res).toHaveLength(2);
      expect(mockRepo.findCareTasks).toHaveBeenCalledWith({
        careStaffUserId: 15,
        date: '2026-11-26',
        status: undefined,
        stage: 1,
      });
    });

    test('TC-2: getCareTaskDetail() ném 404 nếu không tìm thấy ca dịch vụ', async () => {
      mockRepo.findCareTaskById.mockResolvedValue(null);

      await expect(service.getCareTaskDetail(999, 15)).rejects.toMatchObject({
        statusCode: 404,
        message: expect.stringContaining('Không tìm thấy nhiệm vụ chăm sóc'),
      });
    });

    test('TC-3: getCareTaskDetail() ném 403 nếu NVCS không phụ trách ca này', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 20, // Ca của nhân viên khác
        pet_id: 10,
      });

      await expect(service.getCareTaskDetail(1, 15)).rejects.toMatchObject({
        statusCode: 403,
        message: expect.stringContaining('Bạn không được phân công phụ trách'),
      });
    });

    test('TC-4: getCareTaskDetail() trả về chi tiết kèm logs và dặn dò của Bác sĩ', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        pet_id: 10,
        pet_name: 'Miu Miu',
        pet_allergies: 'Dị ứng xà phòng hương cam',
        pet_special_behaviors: 'Sợ máy sấy tiếng ồn lớn',
      });
      mockRepo.findCareStepLogs.mockResolvedValue([
        { care_step_log_id: 101, step_stage: 1, step_label: 'Tiếp nhận thú cưng' },
      ]);
      mockRepo.findDoctorCareNotesByPetId.mockResolvedValue([
        { record_id: 5, doctor_name: 'BS. Lê Minh', care_notes_for_staff: 'Lưu ý vết khâu ở tai phải, tránh dính nước' },
      ]);

      const res = await service.getCareTaskDetail(1, 15);
      expect(res.task.pet_name).toBe('Miu Miu');
      expect(res.stepLogs).toHaveLength(1);
      expect(res.doctorCareNotes).toHaveLength(1);
      expect(res.doctorCareNotes[0].care_notes_for_staff).toContain('vết khâu ở tai phải');
    });

    test('TC-5: updateCareStep() ném 404 nếu ca không tồn tại', async () => {
      mockRepo.findCareTaskById.mockResolvedValue(null);

      await expect(
        service.updateCareStep({
          appointmentItemId: 999,
          stepStage: 1,
          stepLabel: 'Tiếp nhận',
          careStaffUserId: 15,
        })
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-6: updateCareStep() ném 403 nếu NVCS khác cố tình cập nhật', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 20,
      });

      await expect(
        service.updateCareStep({
          appointmentItemId: 1,
          stepStage: 1,
          stepLabel: 'Tiếp nhận',
          careStaffUserId: 15,
        })
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    test('TC-7: updateCareStep() từ chối cập nhật nếu ca đã bị CANCELLED', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        appointment_status: 'CANCELLED',
      });

      await expect(
        service.updateCareStep({
          appointmentItemId: 1,
          stepStage: 1,
          stepLabel: 'Tiếp nhận',
          careStaffUserId: 15,
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Ca chăm sóc này đã bị hủy'),
      });
    });

    test('TC-8: updateCareStep() chặn nhảy cóc bước (nhảy từ stage 0 lên stage 2)', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        care_step_stage: 0,
      });

      await expect(
        service.updateCareStep({
          appointmentItemId: 1,
          stepStage: 2, // Nhảy cóc qua bước 1
          stepLabel: 'Đang làm',
          careStaffUserId: 15,
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Quy trình chăm sóc phải thực hiện tuần tự'),
      });
    });

    test('TC-9: updateCareStep() chặn quay lại bước trước đó (từ stage 3 về stage 2)', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        care_step_stage: 3,
      });

      await expect(
        service.updateCareStep({
          appointmentItemId: 1,
          stepStage: 2,
          stepLabel: 'Đang làm',
          careStaffUserId: 15,
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Không thể quay lại bước chăm sóc trước đó'),
      });
    });

    test('TC-10: updateCareStep() xử lý idempotency khi gửi lại cùng bước hiện tại (stages 1..3)', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        care_step_stage: 2,
      });
      mockRepo.findCareStepLogInStage.mockResolvedValue({
        care_step_log_id: 55,
        step_stage: 2,
      });

      const res = await service.updateCareStep({
        appointmentItemId: 1,
        stepStage: 2,
        stepLabel: 'Tắm sấy',
        careStaffUserId: 15,
      });

      expect(res.idempotent).toBe(true);
      expect(res.stepLogId).toBe(55);
      expect(mockRepo.updateCareStep).not.toHaveBeenCalled();
    });

    test('TC-11: updateCareStep() chuyển tiếp hợp lệ sang bước 1 (Tiếp nhận)', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        care_step_stage: null,
      });
      mockRepo.updateCareStep.mockResolvedValue(101);

      const res = await service.updateCareStep({
        appointmentItemId: 1,
        stepStage: 1,
        stepLabel: 'Tiếp nhận thú cưng',
        petConditionNote: 'Lông rối nhẹ ở chân sau',
        careStaffUserId: 15,
      });

      expect(res.success).toBe(true);
      expect(res.currentStage).toBe(1);
      expect(res.careStepLogId).toBe(101);
      expect(mockRepo.updateCareStep).toHaveBeenCalled();
    });

    test('TC-12: updateCareStep() chuyển tiếp hợp lệ sang bước 4 (Bàn giao) với idempotencyKey', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        care_step_stage: 3,
        item_status: 'IN_PROGRESS',
      });
      mockRepo.updateCareStep.mockResolvedValue(104);

      const res = await service.updateCareStep({
        appointmentItemId: 1,
        stepStage: 4,
        stepLabel: 'Bàn giao thú cưng cho khách',
        petConditionNote: 'Đã tỉa sạch sẽ, khách hài lòng',
        careStaffUserId: 15,
        idempotencyKey: 'IDEMP-CARE-001',
      });

      expect(res.success).toBe(true);
      expect(res.currentStage).toBe(4);
      expect(mockRepo.updateCareStep).toHaveBeenCalledWith(
        expect.objectContaining({
          stepStage: 4,
          idempotencyKey: 'IDEMP-CARE-001',
        }),
        expect.anything()
      );
    });

    test('TC-13: updateCareStep() stage 4 idempotent khi gửi lại cùng idempotencyKey', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        care_step_stage: 4,
        item_status: 'COMPLETED',
        completion_idempotency_key: 'IDEMP-CARE-001',
      });

      const res = await service.updateCareStep({
        appointmentItemId: 1,
        stepStage: 4,
        stepLabel: 'Bàn giao',
        careStaffUserId: 15,
        idempotencyKey: 'IDEMP-CARE-001',
      });

      expect(res.idempotent).toBe(true);
      expect(mockRepo.updateCareStep).not.toHaveBeenCalled();
    });

    test('TC-14: updateCareStep() stage 4 ném 409 CONFLICT nếu gửi khác idempotencyKey', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
        care_step_stage: 4,
        item_status: 'COMPLETED',
        completion_idempotency_key: 'IDEMP-CARE-001',
      });

      await expect(
        service.updateCareStep({
          appointmentItemId: 1,
          stepStage: 4,
          stepLabel: 'Bàn giao',
          careStaffUserId: 15,
          idempotencyKey: 'IDEMP-CARE-DIFFERENT',
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        message: expect.stringContaining('đã được hoàn thành bàn giao trước đó với một khóa khác'),
      });
    });

    test('TC-15: updateStaffNotes() cập nhật ghi chú nội bộ thành công', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 15,
      });

      const res = await service.updateStaffNotes(1, 15, 'Bé cún ngoan, chịu đứng yên khi chải lông');
      expect(res.success).toBe(true);
      expect(mockRepo.updateStaffNotes).toHaveBeenCalledWith(1, 'Bé cún ngoan, chịu đứng yên khi chải lông');
    });

    test('TC-16: updateStaffNotes() ném 403 nếu không phải NVCS phụ trách', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 1,
        assigned_staff_user_id: 99,
      });

      await expect(service.updateStaffNotes(1, 15, 'Ghi chú lậu')).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });

  // ==========================================
  // MODULE 2: LEAVE REQUESTS
  // ==========================================
  describe('Module 2: Leave Requests', () => {
    test('TC-17: requestCareStaffLeave() từ chối nếu không báo trước tối thiểu 2 ngày', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const leaveDate = tomorrow.toISOString().slice(0, 10);

      await expect(
        service.requestCareStaffLeave({
          careStaffUserId: 15,
          leaveDate,
          reason: 'Bận việc gia đình gấp',
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('phải gửi trước ngày nghỉ tối thiểu 2 ngày'),
      });
    });

    test('TC-18: requestCareStaffLeave() từ chối nếu ngày nghỉ rơi vào Chủ nhật', async () => {
      // Tìm ngày Chủ nhật cách hơn 2 ngày
      const date = new Date();
      date.setDate(date.getDate() + 3);
      while (date.getUTCDay() !== 0) {
        date.setDate(date.getDate() + 1);
      }
      const leaveDate = date.toISOString().slice(0, 10);

      await expect(
        service.requestCareStaffLeave({
          careStaffUserId: 15,
          leaveDate,
          reason: 'Nghỉ cuối tuần',
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Không được phép đăng ký nghỉ phép vào ngày Chủ nhật'),
      });
    });

    test('TC-19: requestCareStaffLeave() từ chối nếu có khách hàng đặt lịch yêu cầu đích danh', async () => {
      // Tìm ngày trong tuần (thứ 2 - thứ 7) cách ít nhất 3 ngày
      const date = new Date();
      date.setDate(date.getDate() + 3);
      if (date.getUTCDay() === 0) date.setDate(date.getDate() + 1);
      const leaveDate = date.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([
        { appointment_code: 'APT-PREF-001', service_name: 'Grooming VIP' },
      ]);

      await expect(
        service.requestCareStaffLeave({
          careStaffUserId: 15,
          leaveDate,
          reason: 'Bận việc riêng',
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('yêu cầu đích danh bạn'),
      });
    });

    test('TC-20: requestCareStaffLeave() thành công trong hạn mức (approved leaves < 4)', async () => {
      const date = new Date();
      date.setDate(date.getDate() + 4);
      if (date.getUTCDay() === 0) date.setDate(date.getDate() + 1);
      const leaveDate = date.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([]);
      mockRepo.countApprovedLeavesInMonth.mockResolvedValue(2);
      mockRepo.insertCareStaffLeaveRequest.mockResolvedValue(50);

      const res = await service.requestCareStaffLeave({
        careStaffUserId: 15,
        leaveDate,
        reason: 'Khám sức khỏe định kỳ',
      });

      expect(res.success).toBe(true);
      expect(res.isOverQuotaUnpaid).toBe(false);
      expect(res.leaveRequestId).toBe(50);
      expect(mockRepo.insertCareStaffLeaveRequest).toHaveBeenCalledWith({
        staffUserId: 15,
        leaveDate,
        reason: 'Khám sức khỏe định kỳ',
        isOverQuotaUnpaid: 0,
      });
    });

    test('TC-21: requestCareStaffLeave() thành công nhưng tính nghỉ không lương nếu vượt hạn mức (>= 4)', async () => {
      const date = new Date();
      date.setDate(date.getDate() + 4);
      if (date.getUTCDay() === 0) date.setDate(date.getDate() + 1);
      const leaveDate = date.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([]);
      mockRepo.countApprovedLeavesInMonth.mockResolvedValue(4);
      mockRepo.insertCareStaffLeaveRequest.mockResolvedValue(51);

      const res = await service.requestCareStaffLeave({
        careStaffUserId: 15,
        leaveDate,
        reason: 'Đi du lịch thêm',
      });

      expect(res.success).toBe(true);
      expect(res.isOverQuotaUnpaid).toBe(true);
      expect(res.message).toContain('Vượt hạn mức');
      expect(mockRepo.insertCareStaffLeaveRequest).toHaveBeenCalledWith({
        staffUserId: 15,
        leaveDate,
        reason: 'Đi du lịch thêm',
        isOverQuotaUnpaid: 1,
      });
    });

    test('TC-22: getCareStaffLeaves() trả về danh sách đơn xin nghỉ phép của NVCS', async () => {
      mockRepo.findCareStaffLeaves.mockResolvedValue([
        { leave_request_id: 1, leave_date: '2026-11-20', leave_status: 'APPROVED' },
        { leave_request_id: 2, leave_date: '2026-11-28', leave_status: 'PENDING' },
      ]);

      const res = await service.getCareStaffLeaves(15);
      expect(res).toHaveLength(2);
      expect(mockRepo.findCareStaffLeaves).toHaveBeenCalledWith(15);
    });
  });
});
