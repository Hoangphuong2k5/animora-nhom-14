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
  assessmentDiagnosis: Joi.string().trim().min(3).max(1000).required().messages({
    'string.empty': 'Chẩn đoán bệnh (assessmentDiagnosis) là bắt buộc',
    'string.min': 'Chẩn đoán bệnh phải có tối thiểu 3 ký tự',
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
});

export const updateMedicalRecordSchema = Joi.object({
  subjectiveSymptoms: Joi.string().trim().max(2000).allow('', null),
  objectiveFindings: Joi.string().trim().max(2000).allow('', null),
  actualWeightKg: Joi.number().positive().max(200).precision(2).optional(),
  temperatureC: Joi.number().min(30.0).max(45.0).precision(1).optional(),
  assessmentDiagnosis: Joi.string().trim().min(3).max(1000).optional(),
  severityLevel: Joi.string().valid('MILD', 'SEVERE').optional(),
  planTreatment: Joi.string().trim().max(2000).allow('', null),
  doctorAdvice: Joi.string().trim().max(1000).allow('', null),
  careNotesForStaff: Joi.string().trim().max(1000).allow('', null),
  followUpDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('', null),
});

export const prescriptionItemSchema = Joi.object({
  productId: Joi.number().integer().positive().required().messages({
    'any.required': 'Mã thuốc / sản phẩm (productId) là bắt buộc',
  }),
  quantity: Joi.number().integer().positive().required().messages({
    'any.required': 'Số lượng thuốc kê đơn là bắt buộc',
  }),
  dosage: Joi.string().trim().min(2).max(500).required().messages({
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
    .min(1)
    .required()
    .messages({
      'array.min': 'Phải có ít nhất 1 vật tư y tế cần xuất dùng',
      'any.required': 'Danh sách vật tư y tế là bắt buộc',
    }),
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
  scheduledDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'string.pattern.base': 'Ngày hẹn phải có định dạng YYYY-MM-DD',
    'any.required': 'Ngày hẹn là bắt buộc',
  }),
  title: Joi.string().trim().min(3).max(200).required().messages({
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
  reason: Joi.string().trim().min(5).max(500).required().messages({
    'string.min': 'Lý do nghỉ phép phải có ít nhất 5 ký tự',
    'any.required': 'Lý do nghỉ phép là bắt buộc',
  }),
});
