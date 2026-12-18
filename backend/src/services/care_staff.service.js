// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';
import { AppDataSource } from '../config/data-source.js';
import { careStaffRepository } from '../repositories/care_staff.repository.js';
import { executionStatuses, refreshExecutionStatus, requirePreviousItemsComplete } from '../repositories/appointment-execution.repository.js';
import notificationRepository from '../repositories/notification.repository.js';
import logger from '../utils/logger.js';
import settingsCacheService, { getVnDayDiffFromToday } from './settings-cache.service.js';
import { isMonthlyQuotaChargedGroup, normalizeLeaveReasonGroup } from '../repositories/staff-leave.repository.js';
import { assertPaidEnoughBeforeCompletion } from '../utils/appointment_payment_guard.js';

export class CareStaffService {
  constructor(repo = careStaffRepository, dataSource = AppDataSource) {
    this.repo = repo;
    this.dataSource = dataSource;
  }

  async recordCareAudit(payload) {
    if (typeof notificationRepository?.createAuditLog !== 'function') return;
    if (notificationRepository.dataSource?.isInitialized === false) return;
    try {
      await notificationRepository.createAuditLog({
        actor_role: 'NVCS',
        audit_group: 'CLINICAL_CARE',
        ...payload,
      });
    } catch (err) {
      logger.error('CareStaffService audit log failed', {
        message: err?.message,
        action: payload?.action,
      });
    }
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
    return this.dataSource.transaction(async (manager) => this.applyCareStep({
      appointmentItemId, stepStage, stepLabel, petConditionNote, photoUrls, careStaffUserId, idempotencyKey, allowDirectComplete: false,
    }, manager));
  }

  /**
   * Cho phép NVCS hoàn tất dịch vụ trực tiếp từ trạng thái Đang làm -> Hoàn thành (stage 4),
   * hỗ trợ gộp nhiều appointment_item_id liên tiếp của cùng NVCS trong 1 SQL transaction.
   * Vẫn kiểm tra đầy đủ check-in, thứ tự nhiều dịch vụ, guard phụ thu cân nặng và audit log.
   */
  async completeCareTask({ appointmentItemId, appointmentItemIds, petConditionNote, careStaffUserId, idempotencyKey }) {
    const rawList =
      Array.isArray(appointmentItemIds) && appointmentItemIds.length > 0
        ? appointmentItemIds
        : [appointmentItemId];
    const targetIds = [...new Set(rawList.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (targetIds.length === 0) {
      targetIds.push(Number(appointmentItemId));
    }

    return this.dataSource.transaction(async (manager) => {
      let lastResult = null;
      for (const itemId of targetIds) {
        const resolvedKey =
          targetIds.length === 1
            ? idempotencyKey || `care-item-${itemId}-stage-4`
            : `${idempotencyKey || `care-item-${appointmentItemId}-stage-4`}-${itemId}`;
        lastResult = await this.applyCareStep(
          {
            appointmentItemId: itemId,
            stepStage: 4,
            stepLabel: 'Hoàn tất dịch vụ chăm sóc & bàn giao bé',
            petConditionNote,
            careStaffUserId,
            idempotencyKey: resolvedKey,
            allowDirectComplete: true,
          },
          manager
        );
      }
      return {
        ...lastResult,
        completedItemIds: targetIds,
      };
    });
  }

  async applyCareStep({ appointmentItemId, stepStage, stepLabel, petConditionNote, photoUrls, careStaffUserId, idempotencyKey, allowDirectComplete = false }, manager) {
    const task = await this.repo.lockCareTask(appointmentItemId, manager);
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
      assertPaidEnoughBeforeCompletion(task);
    }

    // 2. Nếu đang ở bước bằng với targetStage (và chưa phải bước 4)
    if (targetStage === currentStage && currentStage > 0) {
      const existingLog = await this.repo.findCareStepLogInStage(appointmentItemId, targetStage, manager);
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

    // 3. Kiểm tra tính tuần tự: chỉ cho phép chuyển từ stage N lên stage N+1 (trừ khi đóng ca trực tiếp bằng completeCareTask)
    if (targetStage > currentStage + 1 && !(allowDirectComplete && targetStage === 4)) {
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

    if (!executionStatuses.has(task.appointment_status)) {
      throw new ApiError(409, 'Lễ tân phải check-in trước khi thực hiện ca', 'CHECK_IN_REQUIRED');
    }
    if (targetStage === 1 || (allowDirectComplete && currentStage === 0)) {
      await requirePreviousItemsComplete(manager, task.appointment_id, task.sequence_order);
    }
    const logId = await this.repo.updateCareStep({
      appointmentItemId, stepStage: targetStage, stepLabel, petConditionNote, photoUrls,
      careStaffUserId: careStaffUserId || task.assigned_staff_user_id,
      idempotencyKey: targetStage === 4 ? idempotencyKey : null,
    }, manager);
    await refreshExecutionStatus(manager, task.appointment_id);
    await notificationRepository.createAuditLog({
      actor_user_id: careStaffUserId, actor_role: 'NVCS', audit_group: 'CLINICAL_CARE',
      action: 'CARE_STEP', entity_name: 'appointment_items', entity_id: appointmentItemId,
      old_values: { stage: currentStage }, new_values: { stage: targetStage },
    }, manager);

    return {
      success: true,
      message: `Đã cập nhật tiến trình chăm sóc bước ${targetStage}: ${stepLabel}`,
      appointmentItemId,
      previousStage: currentStage,
      currentStage: targetStage,
      careStepLogId: logId,
    };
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
    await this.recordCareAudit({
      actor_user_id: careStaffUserId,
      action: 'CARE_STAFF_NOTE_UPDATE',
      entity_name: 'appointment_items',
      entity_id: String(appointmentItemId),
      old_values: { staff_notes: task.staff_notes ?? null },
      new_values: { staff_notes: staffNotes },
      reason: 'Nhân viên chăm sóc cập nhật ghi chú ca làm',
    });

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
  async requestCareStaffLeave({ careStaffUserId, leaveDate, reason, leaveType, leaveReasonGroup }) {
    const cleanLeaveDate = String(leaveDate || '').trim().slice(0, 10);
    const targetDate = new Date(`${cleanLeaveDate}T00:00:00Z`);
    const resolvedGroup = normalizeLeaveReasonGroup(leaveType ?? leaveReasonGroup, 'ROTATIONAL');

    // 1. Kiểm tra ngày nghỉ phải báo trước tối thiểu (Nghỉ ốm được phép nộp gấp từ hôm nay)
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
        `Đơn xin nghỉ phép theo kế hoạch phải gửi trước ngày nghỉ tối thiểu ${minLeadDays} ngày!`
      );
    }

    // 2. Kiểm tra không được nghỉ vào Chủ nhật
    if (targetDate.getUTCDay() === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Không được phép đăng ký nghỉ phép vào ngày Chủ nhật!');
    }

    // 2b. Chặn trùng ngày nghỉ đang PENDING/APPROVED
    if (typeof this.repo.hasActiveLeaveOnDate === 'function') {
      const hasDup = await this.repo.hasActiveLeaveOnDate(careStaffUserId, cleanLeaveDate);
      if (hasDup) {
        throw new ApiError(
          StatusCodes.CONFLICT,
          `Bạn đã có đơn xin nghỉ phép hiệu lực vào ngày ${cleanLeaveDate}!`,
          'DUPLICATE_LEAVE_DATE'
        );
      }
    }

    // 3. Kiểm tra xem có lịch hẹn nào khách hàng yêu cầu đích danh NVCS vào ngày đó không
    const preferredAppointments = await this.repo.findPreferredAppointmentsOnDate(careStaffUserId, cleanLeaveDate);
    if (preferredAppointments.length > 0) {
      const aptCodes = preferredAppointments.map((a) => a.appointment_code).join(', ');
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Không thể xin nghỉ vào ngày ${cleanLeaveDate} vì đã có khách hàng đặt lịch yêu cầu đích danh bạn (Mã ca: ${aptCodes}). Vui lòng liên hệ Quản lý để xử lý hoán đổi ca trước khi nộp đơn.`
      );
    }

    // 4. Kiểm tra hạn ngạch 4 ngày/tháng (chỉ tính với Nghỉ luân phiên; Nghỉ ốm & Không lương không trừ quỹ tháng)
    const monthlyQuota = settings.leaveMonthlyQuotaDays;
    const year = targetDate.getUTCFullYear();
    const month = targetDate.getUTCMonth() + 1;
    const approvedCount = await this.repo.countApprovedLeavesInMonth(careStaffUserId, year, month);
    if (isMonthlyQuotaChargedGroup(resolvedGroup) && approvedCount >= monthlyQuota) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Bạn đã sử dụng hết hạn mức ${monthlyQuota} ngày nghỉ luân phiên trong tháng này! Bạn vẫn có thể chọn Nghỉ ốm hoặc Nghỉ không lương.`
      );
    }

    // 5. Tạo đơn xin nghỉ phép
    const leaveRequestId = await this.repo.insertCareStaffLeaveRequest({
      staffUserId: careStaffUserId,
      leaveDate: cleanLeaveDate,
      reason,
      group: resolvedGroup,
      isOverQuotaUnpaid: 0,
    });

    await this.recordCareAudit({
      actor_user_id: careStaffUserId,
      audit_group: 'HR_ADMIN',
      action: 'STAFF_LEAVE_REQUEST',
      entity_name: 'leave_requests',
      entity_id: String(leaveRequestId),
      new_values: { leave_date: cleanLeaveDate, leave_reason_group: resolvedGroup, leave_status: 'PENDING' },
      reason: reason || 'Nhân viên chăm sóc nộp đơn xin nghỉ phép',
    });

    return {
      success: true,
      message: isMonthlyQuotaChargedGroup(resolvedGroup)
        ? 'Đã gửi đơn xin nghỉ luân phiên thành công'
        : resolvedGroup === 'SICK'
          ? 'Đã gửi đơn xin nghỉ ốm thành công (không trừ quỹ 4 ngày/tháng)'
          : 'Đã gửi đơn xin nghỉ không lương thành công (không trừ quỹ 4 ngày/tháng)',
      leaveRequestId,
      leaveDate: cleanLeaveDate,
      leaveReasonGroup: resolvedGroup,
      isOverQuotaUnpaid: false,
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
