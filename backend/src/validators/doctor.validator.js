// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

export const medicalRecordSchema = Joi.object({
  appointmentId: Joi.number().integer().positive().required().messages({
    'any.required': 'Mã lịch hẹn (appointmentId) là bắt buộc',
  }),
  subjectiveSymptoms: Joi.string().trim().max(2000).allow('', null),
  objectiveFindings: Joi.string().trim().max(2000).allow('', null),
  actualWeightKg: Joi.number().positive().max(200).precision(2).required().messages({
    'number.base': 'Cân nặng phải là số',
    'number.positive': 'Cân nặng phải lớn hơn 0',
    'any.required': 'Cân nặng thực tế (actualWeightKg) là bắt buộc khi khám',
  }),
  temperatureC: Joi.number().min(30.0).max(45.0).precision(1).required().messages({
    'number.min': 'Thân nhiệt không thể dưới 30.0°C',
    'number.max': 'Thân nhiệt không thể vượt quá 45.0°C',
    'any.required': 'Thân nhiệt đo được (temperatureC) là bắt buộc',
  }),
  assessmentDiagnosis: Joi.string().trim().min(2).max(1000).required().messages({
    'string.empty': 'Chẩn đoán bệnh (assessmentDiagnosis) là bắt buộc',
    'string.min': 'Chẩn đoán bệnh phải có tối thiểu 2 ký tự',
    'any.required': 'Chẩn đoán bệnh là bắt buộc',
  }),
  severityLevel: Joi.string().valid('MILD', 'SEVERE').required().messages({
    'any.only': 'Mức độ bệnh chỉ được là MILD (nhẹ) hoặc SEVERE (nặng/cấp tính)',
    'any.required': 'Mức độ bệnh (severityLevel) là bắt buộc',
  }),
  planTreatment: Joi.string().trim().max(2000).allow('', null),
  doctorAdvice: Joi.string().trim().max(1000).allow('', null),
  careNotesForStaff: Joi.string().trim().max(1000).allow('', null),
  followUpDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null),
  nextVaccineDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null),
  nextDewormDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null),
  vaccineTitle: Joi.string().trim().max(200).allow('', null),
  dewormTitle: Joi.string().trim().max(200).allow('', null),
});

export const updateMedicalRecordSchema = Joi.object({
  subjectiveSymptoms: Joi.string().trim().max(2000).allow('', null),
  objectiveFindings: Joi.string().trim().max(2000).allow('', null),
  actualWeightKg: Joi.number().positive().max(200).precision(2).optional(),
  temperatureC: Joi.number().min(30.0).max(45.0).precision(1).optional(),
  assessmentDiagnosis: Joi.string().trim().min(2).max(1000).optional(),
  severityLevel: Joi.string().valid('MILD', 'SEVERE').optional(),
  planTreatment: Joi.string().trim().max(2000).allow('', null),
  doctorAdvice: Joi.string().trim().max(1000).allow('', null),
  careNotesForStaff: Joi.string().trim().max(1000).allow('', null),
  followUpDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null),
  nextVaccineDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null),
  nextDewormDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null),
  vaccineTitle: Joi.string().trim().max(200).allow('', null),
  dewormTitle: Joi.string().trim().max(200).allow('', null),
});

export const prescriptionItemSchema = Joi.object({
  productId: Joi.number().integer().positive().required().messages({
    'any.required': 'Mã thuốc / sản phẩm (productId) là bắt buộc',
  }),
  quantity: Joi.number().integer().positive().required().messages({
    'any.required': 'Số lượng thuốc kê đơn là bắt buộc',
  }),
  dosage: Joi.string().trim().min(1).max(500).required().messages({
    'string.empty': 'Liều dùng (dosage) là bắt buộc',
    'any.required': 'Liều dùng (dosage) là bắt buộc',
  }),
  durationDays: Joi.number().integer().positive().allow(null),
  instructions: Joi.string().trim().max(1000).allow('', null),
});

export const prescriptionSchema = Joi.object({
  medicalRecordId: Joi.number().integer().positive().required().messages({
    'any.required': 'Mã bệnh án (medicalRecordId) là bắt buộc',
  }),
  maxRefills: Joi.number().integer().min(0).max(10).default(0),
  notes: Joi.string().trim().max(1000).allow('', null),
  items: Joi.array().items(prescriptionItemSchema).min(1).required().messages({
    'array.min': 'Đơn thuốc phải có ít nhất 1 loại thuốc',
    'any.required': 'Danh sách thuốc trong đơn là bắt buộc',
  }),
});

export const consumeSuppliesSchema = Joi.object({
  supplies: Joi.array()
    .items(
      Joi.object({
        productId: Joi.number().integer().positive().required(),
        quantity: Joi.number().integer().positive().required(),
        note: Joi.string().trim().max(500).allow('', null),
      })
    )
    .unique('productId')
    .max(50)
    .min(1)
    .required()
    .messages({
      'array.min': 'Phải có ít nhất 1 vật tư y tế cần xuất dùng',
      'any.required': 'Danh sách vật tư y tế là bắt buộc',
    }),
});

export const completeDoctorAppointmentSchema = Joi.object({
  appointmentItemId: Joi.number().integer().positive(),
  appointmentItemIds: Joi.array().items(Joi.number().integer().positive()).min(1).max(20).optional(),
  supplies: consumeSuppliesSchema.extract('supplies').min(0).optional().default([]),
});

export const healthScheduleSchema = Joi.object({
  petId: Joi.number().integer().positive().required().messages({
    'any.required': 'Mã thú cưng (petId) là bắt buộc',
  }),
  medicalRecordId: Joi.number().integer().positive().allow(null),
  scheduleType: Joi.string().valid('VACCINATION', 'DEWORMING', 'FOLLOW_UP').required().messages({
    'any.only': 'Loại lịch nhắc chỉ được là VACCINATION, DEWORMING hoặc FOLLOW_UP',
    'any.required': 'Loại lịch nhắc (scheduleType) là bắt buộc',
  }),
  scheduledDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null).messages({
    'string.pattern.base': 'Ngày hẹn phải có định dạng YYYY-MM-DD',
  }),
  nextDueDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null).messages({
    'string.pattern.base': 'Ngày hẹn tiếp theo phải có định dạng YYYY-MM-DD',
  }),
  performedDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null).messages({
    'string.pattern.base': 'Ngày thực hiện phải có định dạng YYYY-MM-DD',
  }),
  reminderStatus: Joi.string().valid('PENDING', 'COMPLETED').optional(),
  title: Joi.string().trim().min(2).max(200).required().messages({
    'string.empty': 'Tiêu đề lịch nhắc là bắt buộc',
    'any.required': 'Tiêu đề lịch nhắc là bắt buộc',
  }),
  notes: Joi.string().trim().max(1000).allow('', null),
});

export const warehouseProposalSchema = Joi.object({
  proposalType: Joi.string().valid('RESTOCK', 'NEW_DRUG', 'DISCONTINUE').required().messages({
    'any.only': 'Loại đề xuất phải là RESTOCK, NEW_DRUG hoặc DISCONTINUE',
    'any.required': 'Loại đề xuất là bắt buộc',
  }),
  productId: Joi.number().integer().positive().allow(null),
  proposedProductName: Joi.string().trim().max(250).allow('', null),
  suggestedSupplierId: Joi.number().integer().positive().allow(null),
  proposedQuantity: Joi.number().integer().positive().allow(null),
  reason: Joi.string().trim().min(5).max(1000).required().messages({
    'string.min': 'Lý do đề xuất phải có ít nhất 5 ký tự',
    'any.required': 'Lý do đề xuất là bắt buộc',
  }),
});

export const doctorLeaveSchema = Joi.object({
  leaveDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'string.pattern.base': 'Ngày nghỉ phải có định dạng YYYY-MM-DD',
    'any.required': 'Ngày nghỉ là bắt buộc',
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
    'string.max': 'Lý do nghỉ phép tối đa 500 ký tự',
  }),
})
  .rename('leave_type', 'leaveType', { ignoreUndefined: true })
  .rename('leave_reason_group', 'leaveReasonGroup', { ignoreUndefined: true });

export const petWeightLogSchema = Joi.object({
  weightKg: Joi.number().positive().max(200).precision(2).required().messages({
    'number.base': 'Cân nặng phải là số',
    'number.positive': 'Cân nặng phải lớn hơn 0',
    'any.required': 'Cân nặng (weightKg) là bắt buộc',
  }),
  appointmentId: Joi.number().integer().positive().allow(null).optional(),
  note: Joi.string().trim().max(500).allow('', null).optional(),
}).rename('weight_kg', 'weightKg', { ignoreUndefined: true });

export const confirmPetNoteSchema = Joi.object({
  targetField: Joi.string()
    .trim()
    .valid('ALLERGY', 'BEHAVIOR', 'allergies', 'behaviors')
    .required()
    .messages({
      'any.only': 'Trường đích chỉ hỗ trợ ALLERGY (dị ứng) hoặc BEHAVIOR (hành vi)',
      'any.required': 'Trường đích (targetField) là bắt buộc',
    }),
}).rename('target_field', 'targetField', { ignoreUndefined: true });

export const doctorUpdatePetMedicalSchema = Joi.object({
  weightKg: Joi.number().positive().max(200).precision(2).optional(),
  allergies: Joi.string().trim().max(2000).allow('', null).optional(),
  specialBehaviors: Joi.string().trim().max(2000).allow('', null).optional(),
  neuteredStatus: Joi.string().trim().valid('NEUTERED', 'INTACT', 'UNKNOWN').optional(),
  isNeutered: Joi.boolean().optional(),
})
  .rename('weight_kg', 'weightKg', { ignoreUndefined: true })
  .rename('special_behaviors', 'specialBehaviors', { ignoreUndefined: true })
  .rename('behaviors', 'specialBehaviors', { ignoreUndefined: true })
  .rename('neutered_status', 'neuteredStatus', { ignoreUndefined: true })
  .rename('is_neutered', 'isNeutered', { ignoreUndefined: true })
  .min(1)
  .messages({
    'object.min': 'Vui lòng cung cấp ít nhất một thông tin y tế cần cập nhật',
  });
