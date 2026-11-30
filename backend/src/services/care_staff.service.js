// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';
import { AppDataSource } from '../config/data-source.js';
import { careStaffRepository, CareStaffRepository } from '../repositories/care_staff.repository.js';

export class CareStaffService {
  constructor(repo = careStaffRepository, dataSource = AppDataSource) {
    this.repo = repo;
    this.dataSource = dataSource;
  }

  // ==========================================
  // MODULE 1: CARE TASKS & WORKFLOW
  // ==========================================

  /**
   * Lấy danh sách nhiệm vụ chăm sóc được phân công cho NVCS
   */
  async getCareTasks(careStaffUserId, query = {}) {
    const { date, status, stage } = query;
    return await this.repo.findCareTasks({
      careStaffUserId,
      date,
      status,
      stage: stage !== undefined && stage !== null && stage !== '' ? Number(stage) : undefined,
    });
  }

  /**
   * Xem chi tiết nhiệm vụ chăm sóc, kèm lịch sử các bước và cảnh báo từ Bác sĩ
   */
  async getCareTaskDetail(appointmentItemId, careStaffUserId = null) {
    const task = await this.repo.findCareTaskById(appointmentItemId);
    if (!task) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy nhiệm vụ chăm sóc với ID: ${appointmentItemId}`);
    }

    if (careStaffUserId && Number(task.assigned_staff_user_id) !== Number(careStaffUserId)) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Bạn không được phân công phụ trách ca chăm sóc này!');
    }

    // Lấy song song: nhật ký các bước chăm sóc & dặn dò y tế của Bác sĩ
    const [stepLogs, doctorCareNotes] = await Promise.all([
      this.repo.findCareStepLogs(appointmentItemId),
      this.repo.findDoctorCareNotesByPetId(task.pet_id),
    ]);

    return {
      task,
      stepLogs,
      doctorCareNotes,
    };
  }

  /**
   * Cập nhật tiến độ bước chăm sóc (Quy trình chuẩn 4 bước: Tiếp nhận -> Đang làm -> Hoàn thiện -> Bàn giao)
   * Có kiểm soát tuần tự và chống lặp Idempotency Key ở bước 4
   */
  async updateCareStep({ appointmentItemId, stepStage, stepLabel, petConditionNote, photoUrls, careStaffUserId, idempotencyKey }) {
    const task = await this.repo.findCareTaskById(appointmentItemId);
    if (!task) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy nhiệm vụ chăm sóc với ID: ${appointmentItemId}`);
    }

    if (careStaffUserId && Number(task.assigned_staff_user_id) !== Number(careStaffUserId)) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Bạn không được phân công phụ trách ca chăm sóc này!');
    }

    if (task.appointment_status === 'CANCELLED' || task.item_status === 'CANCELLED') {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Ca chăm sóc này đã bị hủy, không thể cập nhật tiến trình!');
    }

    const currentStage = Number(task.care_step_stage || 0);
    const targetStage = Number(stepStage);

    // 1. Kiểm tra chống lặp Idempotency ở bước 4 (Bàn giao)
    if (targetStage === 4) {
      if (task.item_status === 'COMPLETED' || currentStage === 4) {
        if (task.completion_idempotency_key && task.completion_idempotency_key === idempotencyKey) {
          return {
            idempotent: true,
            message: 'Ca chăm sóc đã được hoàn thành bàn giao trước đó (Idempotent)',
            appointmentItemId,
            currentStage: 4,
          };
        }
        throw new ApiError(StatusCodes.CONFLICT, 'Ca chăm sóc này đã được hoàn thành bàn giao trước đó với một khóa khác!');
      }
    }

    // 2. Nếu đang ở bước bằng với targetStage (và chưa phải bước 4)
    if (targetStage === currentStage && currentStage > 0) {
      const existingLog = await this.repo.findCareStepLogInStage(appointmentItemId, targetStage);
      if (existingLog) {
        return {
          idempotent: true,
          message: `Bước ${targetStage} (${stepLabel}) đã được ghi nhận trước đó`,
          appointmentItemId,
          currentStage,
          stepLogId: existingLog.care_step_log_id,
        };
      }
    }

    // 3. Kiểm tra tính tuần tự: chỉ cho phép chuyển từ stage N lên stage N+1
    if (targetStage > currentStage + 1) {
      const stageNames = { 1: 'Tiếp nhận', 2: 'Đang làm', 3: 'Hoàn thiện', 4: 'Bàn giao' };
      const nextRequiredStage = currentStage + 1;
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Quy trình chăm sóc phải thực hiện tuần tự: Tiếp nhận (1) -> Đang làm (2) -> Hoàn thiện (3) -> Bàn giao (4). Bạn cần thực hiện bước ${nextRequiredStage} (${stageNames[nextRequiredStage] || nextRequiredStage}) trước!`
      );
    }

    if (targetStage < currentStage) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Không thể quay lại bước chăm sóc trước đó (hiện tại ca đang ở bước ${currentStage})`
      );
    }

    // 4. Thực thi cập nhật trong Transaction
    return await this.dataSource.transaction(async (manager) => {
      const logId = await this.repo.updateCareStep({
        appointmentItemId,
        stepStage: targetStage,
        stepLabel,
        petConditionNote,
        photoUrls,
        careStaffUserId: careStaffUserId || task.assigned_staff_user_id,
        idempotencyKey: targetStage === 4 ? idempotencyKey : null,
      }, manager);

      return {
        success: true,
        message: `Đã cập nhật tiến trình chăm sóc bước ${targetStage}: ${stepLabel}`,
        appointmentItemId,
        previousStage: currentStage,
        currentStage: targetStage,
        careStepLogId: logId,
      };
    });
  }

  /**
   * Cập nhật ghi chú nội bộ của nhân viên chăm sóc
   */
  async updateStaffNotes(appointmentItemId, careStaffUserId, staffNotes) {
    const task = await this.repo.findCareTaskById(appointmentItemId);
    if (!task) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy nhiệm vụ chăm sóc với ID: ${appointmentItemId}`);
    }

    if (careStaffUserId && Number(task.assigned_staff_user_id) !== Number(careStaffUserId)) {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Bạn không có quyền chỉnh sửa ghi chú cho ca chăm sóc này!');
    }

    await this.repo.updateStaffNotes(appointmentItemId, staffNotes);

    return {
      success: true,
      message: 'Cập nhật ghi chú nhân viên chăm sóc thành công',
      appointmentItemId,
      staffNotes,
    };
  }

  // ==========================================
  // MODULE 2: LEAVE REQUESTS
  // ==========================================

  /**
   * Đăng ký nghỉ phép kế hoạch cho NVCS
   * - Phải báo trước tối thiểu 2 ngày
   * - Không được xin nghỉ vào Chủ nhật
   * - Không được xin nghỉ nếu có khách hàng đặt lịch hẹn đích danh
   * - Hạn ngạch 4 ngày/tháng (vượt hạn ngạch -> nghỉ không lương)
   */
  async requestCareStaffLeave({ careStaffUserId, leaveDate, reason }) {
    // 1. Kiểm tra ngày nghỉ phải báo trước ít nhất 2 ngày
    const targetDate = new Date(`${leaveDate}T00:00:00Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const diffDays = Math.round((targetDate - today) / (1000 * 60 * 60 * 24));
    if (diffDays < 2) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Đơn xin nghỉ phép theo kế hoạch phải gửi trước ngày nghỉ tối thiểu 2 ngày!');
    }

    // 2. Kiểm tra không được nghỉ vào Chủ nhật
    if (targetDate.getUTCDay() === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Không được phép đăng ký nghỉ phép vào ngày Chủ nhật!');
    }

    // 3. Kiểm tra xem có lịch hẹn nào khách hàng yêu cầu đích danh NVCS vào ngày đó không
    const preferredAppointments = await this.repo.findPreferredAppointmentsOnDate(careStaffUserId, leaveDate);
    if (preferredAppointments.length > 0) {
      const aptCodes = preferredAppointments.map((a) => a.appointment_code).join(', ');
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Không thể xin nghỉ vào ngày ${leaveDate} vì đã có khách hàng đặt lịch yêu cầu đích danh bạn (Mã ca: ${aptCodes}). Vui lòng liên hệ Quản lý để xử lý hoán đổi ca trước khi nộp đơn.`
      );
    }

    // 4. Kiểm tra hạn ngạch 4 ngày nghỉ phép hưởng lương trong tháng
    const year = targetDate.getUTCFullYear();
    const month = targetDate.getUTCMonth() + 1;
    const approvedCount = await this.repo.countApprovedLeavesInMonth(careStaffUserId, year, month);

    const isOverQuotaUnpaid = approvedCount >= 4 ? 1 : 0;

    // 5. Tạo đơn xin nghỉ phép
    const leaveRequestId = await this.repo.insertCareStaffLeaveRequest({
      staffUserId: careStaffUserId,
      leaveDate,
      reason,
      isOverQuotaUnpaid,
    });

    return {
      success: true,
      message: isOverQuotaUnpaid
        ? 'Đã gửi đơn xin nghỉ phép (Vượt hạn mức 4 ngày/tháng -> Tính nghỉ không lương)'
        : 'Đã gửi đơn xin nghỉ phép thành công (Trong hạn mức nghỉ phép tháng)',
      leaveRequestId,
      leaveDate,
      isOverQuotaUnpaid: Boolean(isOverQuotaUnpaid),
      approvedLeavesInMonth: approvedCount,
    };
  }

  /**
   * Xem danh sách đơn xin nghỉ phép của NVCS
   */
  async getCareStaffLeaves(careStaffUserId) {
    return await this.repo.findCareStaffLeaves(careStaffUserId);
  }
}

export const careStaffService = new CareStaffService();
