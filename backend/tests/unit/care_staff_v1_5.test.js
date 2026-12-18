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
      transaction: jest.fn(async (cb) => await cb({ query: jest.fn().mockResolvedValue([]) })),
    };
    mockRepo.lockCareTask = mockRepo.findCareTaskById;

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
        appointment_status: 'CHECKED_IN',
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
        appointment_status: 'IN_PROGRESS',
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
        group: 'ROTATIONAL',
        isOverQuotaUnpaid: 0,
      });
    });

    test('TC-20b: requestCareStaffLeave() cho phép Nghỉ ốm nộp gấp hôm nay & Nghỉ không lương không bị chặn khi hết 4 ngày quỹ tháng', async () => {
      const now = new Date();
      const today = new Date(now.getTime() + 7 * 60 * 60 * 1000);
      if (today.getUTCDay() === 0) today.setUTCDate(today.getUTCDate() + 1);
      const sickDate = today.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([]);
      mockRepo.countApprovedLeavesInMonth.mockResolvedValue(4);
      mockRepo.insertCareStaffLeaveRequest.mockResolvedValue(51);

      const sickRes = await service.requestCareStaffLeave({
        careStaffUserId: 15,
        leaveDate: sickDate,
        leaveType: 'sick',
        reason: 'Sốt cao đột xuất cần nghỉ khám',
      });
      expect(sickRes.success).toBe(true);
      expect(sickRes.leaveReasonGroup).toBe('SICK');
      expect(mockRepo.insertCareStaffLeaveRequest).toHaveBeenCalledWith({
        staffUserId: 15,
        leaveDate: sickDate,
        reason: 'Sốt cao đột xuất cần nghỉ khám',
        group: 'SICK',
        isOverQuotaUnpaid: 0,
      });

      const future = new Date(now);
      future.setDate(future.getDate() + 4);
      if (future.getUTCDay() === 0) future.setDate(future.getDate() + 1);
      const unpaidDate = future.toISOString().slice(0, 10);
      mockRepo.insertCareStaffLeaveRequest.mockResolvedValue(52);

      const unpaidRes = await service.requestCareStaffLeave({
        careStaffUserId: 15,
        leaveDate: unpaidDate,
        leaveType: 'unpaid',
        reason: 'Việc gia đình xin nghỉ không lương',
      });
      expect(unpaidRes.success).toBe(true);
      expect(unpaidRes.leaveReasonGroup).toBe('UNPAID');
    });

    test('TC-21: requestCareStaffLeave() chặn đơn nghỉ phép có kế hoạch vượt hạn mức (>= 4 ngày/tháng) theo v1.5', async () => {
      const date = new Date();
      date.setDate(date.getDate() + 4);
      if (date.getUTCDay() === 0) date.setDate(date.getDate() + 1);
      const leaveDate = date.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([]);
      mockRepo.countApprovedLeavesInMonth.mockResolvedValue(4);

      await expect(
        service.requestCareStaffLeave({
          careStaffUserId: 15,
          leaveDate,
          reason: 'Đi du lịch thêm',
        })
      ).rejects.toThrow('hạn mức');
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

    test('TC-23: updateCareStep() chặn Bước 4 (409 ADDITIONAL_PAYMENT_REQUIRED) nếu đơn PREPAID tăng cân còn thiếu tiền', async () => {
      mockRepo.findCareTaskById.mockResolvedValue({
        appointment_item_id: 72,
        assigned_staff_user_id: 40,
        care_step_stage: 3,
        item_status: 'IN_PROGRESS',
        appointment_status: 'IN_PROGRESS',
        payment_timing: 'PREPAID',
        payment_status: 'UNPAID',
        final_total_amount: 272000,
        paid_amount: 242000,
        weight_adjustment_delta: 30000,
        booked_weight_kg: 3.8,
        counter_actual_weight_kg: 5.1,
      });

      await expect(
        service.updateCareStep({
          appointmentItemId: 72,
          stepStage: 4,
          stepLabel: 'Hoàn tất & bàn giao',
          petConditionNote: 'Sạch sẽ',
          careStaffUserId: 40,
          idempotencyKey: 'IDEMP-TOPUP-BLOCK',
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'ADDITIONAL_PAYMENT_REQUIRED',
      });
      expect(mockRepo.updateCareStep).not.toHaveBeenCalled();
    });

    test('TC-24: updateCareStep() vẫn cho phép Bước 4 nếu đơn POSTPAID chưa thu hoặc đơn PREPAID đã thu đủ 272k', async () => {
      mockRepo.findCareTaskById.mockResolvedValueOnce({
        appointment_item_id: 72,
        assigned_staff_user_id: 40,
        care_step_stage: 3,
        item_status: 'IN_PROGRESS',
        appointment_status: 'IN_PROGRESS',
        payment_timing: 'PREPAID',
        payment_status: 'PAID',
        final_total_amount: 272000,
        paid_amount: 272000,
        weight_adjustment_delta: 30000,
      });
      mockRepo.updateCareStep.mockResolvedValue(204);

      const res = await service.updateCareStep({
        appointmentItemId: 72,
        stepStage: 4,
        stepLabel: 'Hoàn tất & bàn giao',
        petConditionNote: 'Đã thu đủ',
        careStaffUserId: 40,
        idempotencyKey: 'IDEMP-TOPUP-PAID',
      });
      expect(res.success).toBe(true);
      expect(res.currentStage).toBe(4);
    });

    test('TC-25: completeCareTask() cho phép NVCS hoàn tất trực tiếp từ Bước 1 (Đang làm) lên Hoàn thành (stage 4)', async () => {
      mockRepo.lockCareTask.mockResolvedValueOnce({
        appointment_item_id: 73,
        appointment_id: 500,
        sequence_order: 1,
        assigned_staff_user_id: 40,
        care_step_stage: 1,
        item_status: 'IN_PROGRESS',
        appointment_status: 'IN_PROGRESS',
        payment_timing: 'POSTPAID',
        payment_status: 'UNPAID',
        final_total_amount: 60000,
        paid_amount: 0,
      });
      mockRepo.updateCareStep.mockResolvedValue(205);

      const res = await service.completeCareTask({
        appointmentItemId: 73,
        petConditionNote: 'Bé tỉnh táo, sạch sẽ',
        careStaffUserId: 40,
      });
      expect(res.success).toBe(true);
      expect(res.currentStage).toBe(4);
      expect(mockRepo.updateCareStep).toHaveBeenCalledWith(
        expect.objectContaining({
          appointmentItemId: 73,
          stepStage: 4,
          petConditionNote: 'Bé tỉnh táo, sạch sẽ',
        }),
        expect.anything()
      );
    });

    test('TC-26: completeCareTask() vẫn chặn 409 ADDITIONAL_PAYMENT_REQUIRED nếu đơn PREPAID tăng cân còn thiếu tiền', async () => {
      mockRepo.lockCareTask.mockResolvedValueOnce({
        appointment_item_id: 74,
        appointment_id: 501,
        sequence_order: 1,
        assigned_staff_user_id: 40,
        care_step_stage: 1,
        item_status: 'IN_PROGRESS',
        appointment_status: 'IN_PROGRESS',
        payment_timing: 'PREPAID',
        payment_status: 'PAID',
        final_total_amount: 272000,
        paid_amount: 242000,
        weight_adjustment_delta: 30000,
      });

      await expect(
        service.completeCareTask({
          appointmentItemId: 74,
          petConditionNote: 'Hoàn tất',
          careStaffUserId: 40,
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'ADDITIONAL_PAYMENT_REQUIRED',
      });
      expect(mockRepo.updateCareStep).not.toHaveBeenCalled();
    });

    test('TC-27: completeCareTask() hoàn tất cả cụm nhiều appointmentItemIds trong cùng 1 transaction', async () => {
      mockRepo.lockCareTask
        .mockResolvedValueOnce({
          appointment_item_id: 75,
          appointment_id: 502,
          sequence_order: 1,
          assigned_staff_user_id: 40,
          care_step_stage: 1,
          item_status: 'IN_PROGRESS',
          appointment_status: 'IN_PROGRESS',
          payment_timing: 'PREPAID',
          payment_status: 'PAID',
          final_total_amount: 272000,
          paid_amount: 272000,
        })
        .mockResolvedValueOnce({
          appointment_item_id: 76,
          appointment_id: 502,
          sequence_order: 2,
          assigned_staff_user_id: 40,
          care_step_stage: 0,
          item_status: 'WAITING',
          appointment_status: 'IN_PROGRESS',
          payment_timing: 'PREPAID',
          payment_status: 'PAID',
          final_total_amount: 272000,
          paid_amount: 272000,
        });
      mockRepo.updateCareStep
        .mockResolvedValueOnce(206)
        .mockResolvedValueOnce(207);

      const res = await service.completeCareTask({
        appointmentItemId: 75,
        appointmentItemIds: [75, 76],
        petConditionNote: 'Tỉnh táo, sạch sẽ',
        careStaffUserId: 40,
      });

      expect(res.success).toBe(true);
      expect(res.completedItemIds).toEqual([75, 76]);
      expect(mockRepo.updateCareStep).toHaveBeenCalledTimes(2);
    });
  });
});
