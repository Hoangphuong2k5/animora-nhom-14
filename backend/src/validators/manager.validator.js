// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

export const updateSalarySchema = Joi.object({
  newSalary: Joi.number().min(0).precision(2).required().messages({
    'number.base': 'Mức lương mới phải là số hợp lệ',
    'number.min': 'Mức lương không được âm',
    'any.required': 'Mức lương mới là bắt buộc',
  }),
  reason: Joi.string().trim().min(3).max(500).required().messages({
    'string.empty': 'Lý do điều chỉnh lương là bắt buộc',
    'string.min': 'Lý do phải có ít nhất 3 ký tự',
    'string.max': 'Lý do tối đa 500 ký tự',
    'any.required': 'Lý do điều chỉnh lương là bắt buộc',
  }),
});

export const reviewLeaveSchema = Joi.object({
  leaveStatus: Joi.string().valid('APPROVED', 'REJECTED').required().messages({
    'any.only': 'Trạng thái duyệt chỉ được là APPROVED hoặc REJECTED',
    'any.required': 'Trạng thái duyệt là bắt buộc',
  }),
  reviewNote: Joi.string().trim().max(500).allow('', null),
});

export const createEmergencyLeaveSchema = Joi.object({
  staffUserId: Joi.number().integer().positive().required().messages({
    'number.base': 'Mã nhân viên (staffUserId) không hợp lệ',
    'any.required': 'Mã nhân viên là bắt buộc',
  }),
  leaveDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .messages({
      'string.pattern.base': 'Ngày nghỉ phải theo định dạng YYYY-MM-DD',
      'any.required': 'Ngày nghỉ là bắt buộc',
    }),
  leaveReasonGroup: Joi.string().valid('SICK_UNPAID', 'EMERGENCY').default('EMERGENCY'),
  reasonDetail: Joi.string().trim().min(3).max(500).required().messages({
    'string.empty': 'Lý do nghỉ đột xuất là bắt buộc',
    'string.min': 'Lý do nghỉ đột xuất phải có ít nhất 3 ký tự',
    'any.required': 'Lý do nghỉ đột xuất là bắt buộc',
  }),
});

export const resolveReassignmentSchema = Joi.object({
  resolutionOption: Joi.string()
    .valid('PA1_REPLACE_STAFF', 'PA2_RESCHEDULE_VOUCHER', 'CANCELLED_FULL_REFUND')
    .required()
    .messages({
      'any.only': 'Phương án xử lý không hợp lệ (phải là PA1_REPLACE_STAFF, PA2_RESCHEDULE_VOUCHER hoặc CANCELLED_FULL_REFUND)',
      'any.required': 'Phương án xử lý là bắt buộc',
    }),
  replacementStaffId: Joi.number().integer().positive().when('resolutionOption', {
    is: 'PA1_REPLACE_STAFF',
    then: Joi.required().messages({
      'any.required': 'Mã nhân viên thay thế là bắt buộc đối với phương án PA1',
    }),
    otherwise: Joi.optional().allow(null),
  }),
  rescheduleDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .when('resolutionOption', {
      is: 'PA2_RESCHEDULE_VOUCHER',
      then: Joi.optional().allow(null),
      otherwise: Joi.optional().allow(null),
    }),
  rescheduleStartTime: Joi.string()
    .pattern(/^\d{2}:\d{2}(:\d{2})?$/)
    .optional()
    .allow(null),
  notes: Joi.string().trim().max(1000).allow('', null),
});

export const reviewProposalSchema = Joi.object({
  proposalStatus: Joi.string().valid('APPROVED', 'REJECTED').required().messages({
    'any.only': 'Trạng thái đề xuất chỉ được là APPROVED hoặc REJECTED',
    'any.required': 'Trạng thái duyệt đề xuất là bắt buộc',
  }),
  reviewNote: Joi.string().trim().max(1000).allow('', null),
  createPoImmediately: Joi.boolean().default(false),
});

export const createPurchaseOrderSchema = Joi.object({
  supplierId: Joi.number().integer().positive().required().messages({
    'number.base': 'Mã nhà cung cấp không hợp lệ',
    'any.required': 'Nhà cung cấp là bắt buộc',
  }),
  expectedDeliveryDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .allow(null),
  items: Joi.array()
    .items(
      Joi.object({
        productId: Joi.number().integer().positive().required().messages({
          'any.required': 'Mã sản phẩm trong dòng PO là bắt buộc',
        }),
        orderedQuantity: Joi.number().integer().min(1).required().messages({
          'number.min': 'Số lượng đặt tối thiểu là 1',
          'any.required': 'Số lượng đặt là bắt buộc',
        }),
        unitCost: Joi.number().min(0).precision(2).required().messages({
          'number.min': 'Đơn giá không được âm',
          'any.required': 'Đơn giá là bắt buộc',
        }),
        itemNote: Joi.string().trim().max(500).allow('', null),
      })
    )
    .min(1)
    .required()
    .messages({
      'array.min': 'Đơn nhập hàng phải có ít nhất 1 sản phẩm',
      'any.required': 'Danh sách sản phẩm trong PO là bắt buộc',
    }),
  note: Joi.string().trim().max(1000).allow('', null),
});

export const stockPurchaseOrderSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        productId: Joi.number().integer().positive().required(),
        receivedGoodQuantity: Joi.number().integer().min(0).required().messages({
          'number.min': 'Số lượng đạt chuẩn không được âm',
          'any.required': 'Số lượng đạt chuẩn là bắt buộc',
        }),
        receivedDefectiveQuantity: Joi.number().integer().min(0).default(0),
        itemNote: Joi.string().trim().max(500).allow('', null),
      })
    )
    .min(1)
    .required()
    .messages({
      'array.min': 'Danh sách kiểm đếm nhập kho phải có ít nhất 1 sản phẩm',
      'any.required': 'Danh sách kiểm đếm nhập kho là bắt buộc',
    }),
});

export const dashboardFilterSchema = Joi.object({
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().min(2020).max(2050).optional(),
});
