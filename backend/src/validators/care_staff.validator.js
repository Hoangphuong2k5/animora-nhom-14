// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

export const careStepSchema = Joi.object({
  stepStage: Joi.number().integer().min(1).max(4).required().messages({
    'any.required': 'Mã giai đoạn chăm sóc (stepStage 1-4) là bắt buộc',
    'number.base': 'stepStage phải là số nguyên từ 1 đến 4',
    'number.min': 'stepStage tối thiểu là 1 (Tiếp nhận)',
    'number.max': 'stepStage tối đa là 4 (Bàn giao)',
  }),
  stepLabel: Joi.string().trim().min(2).max(100).required().messages({
    'any.required': 'Tên giai đoạn (stepLabel) là bắt buộc',
    'string.empty': 'Tên giai đoạn không được để trống',
  }),
  petConditionNote: Joi.string().trim().max(1000).allow(null, '').messages({
    'string.max': 'Ghi chú tình trạng thú cưng tối đa 1000 ký tự',
  }),
  idempotencyKey: Joi.when('stepStage', {
    is: 4,
    then: Joi.string().trim().min(5).max(120).required().messages({
      'any.required': 'Khóa chống lặp (idempotencyKey) là bắt buộc khi hoàn thành bàn giao (stage 4)',
      'string.empty': 'idempotencyKey không được để trống',
    }),
    otherwise: Joi.string().trim().max(120).allow(null, ''),
  }),
});

export const updateStaffNotesSchema = Joi.object({
  staffNotes: Joi.string().trim().max(1000).required().messages({
    'any.required': 'Ghi chú của nhân viên chăm sóc là bắt buộc',
    'string.empty': 'Ghi chú không được để trống',
    'string.max': 'Ghi chú tối đa 1000 ký tự',
  }),
});

export const completeCareTaskSchema = Joi.object({
  petConditionNote: Joi.string().trim().max(1000).allow(null, '').messages({
    'string.max': 'Ghi chú tình trạng thú cưng tối đa 1000 ký tự',
  }),
  idempotencyKey: Joi.string().trim().min(5).max(120).allow(null, ''),
  appointmentItemIds: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1)
    .max(20)
    .optional(),
});

export const careStaffLeaveSchema = Joi.object({
  leaveDate: Joi.string().regex(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'any.required': 'Ngày nghỉ là bắt buộc (định dạng YYYY-MM-DD)',
    'string.pattern.base': 'Ngày nghỉ phải có định dạng YYYY-MM-DD',
  }),
  leaveType: Joi.string()
    .trim()
    .valid('rotational', 'sick', 'unpaid', 'ROTATIONAL', 'SICK', 'UNPAID', 'SICK_UNPAID')
    .optional(),
  leaveReasonGroup: Joi.string()
    .trim()
    .valid('ROTATIONAL', 'SICK', 'UNPAID', 'SICK_UNPAID')
    .optional(),
  reason: Joi.string().trim().max(500).allow('', null).optional().messages({
    'string.max': 'Lý do xin nghỉ tối đa 500 ký tự',
  }),
})
  .rename('leave_type', 'leaveType', { ignoreUndefined: true })
  .rename('leave_reason_group', 'leaveReasonGroup', { ignoreUndefined: true });
