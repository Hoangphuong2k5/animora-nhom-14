// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

export const customerLookupSchema = Joi.object({
  phone: Joi.string().pattern(/^(0|\+84)[0-9]{9,10}$/).required().messages({
    'string.pattern.base': 'Số điện thoại tìm kiếm không hợp lệ (chuẩn 10 số, bắt đầu bằng 0 hoặc +84)',
    'any.required': 'Vui lòng cung cấp số điện thoại cần tra cứu',
  }),
});

export const createWalkInCustomerSchema = Joi.object({
  fullName: Joi.string()
    .trim()
    .min(2)
    .max(80)
    .pattern(/^[\p{L}\s'.-]+$/u)
    .required()
    .messages({
      'any.required': 'Họ và tên khách hàng là bắt buộc',
      'string.min': 'Họ tên tối thiểu 2 ký tự',
      'string.max': 'Họ tên tối đa 80 ký tự',
      'string.pattern.base': 'Họ và tên chỉ được chứa chữ cái và khoảng trắng (không chứa số)',
    }),
  phoneNumber: Joi.string()
    .trim()
    .pattern(/^(0(3|5|7|8|9)[0-9]{8}|\+84(3|5|7|8|9)[0-9]{8})$/)
    .required()
    .messages({
      'string.pattern.base':
        'Số điện thoại không hợp lệ (đúng 10 số Việt Nam, bắt đầu 03, 05, 07, 08, 09 hoặc +84)',
      'any.required': 'Số điện thoại khách hàng là bắt buộc',
    }),
  gender: Joi.string().valid('MALE', 'FEMALE', 'OTHER', 'Nam', 'Nữ', 'Khác').optional(),
  dateOfBirth: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  address: Joi.string().trim().max(255).optional(),
})
  .rename('full_name', 'fullName', { ignoreUndefined: true })
  .rename('phone_number', 'phoneNumber', { ignoreUndefined: true })
  .rename('phone', 'phoneNumber', { ignoreUndefined: true });

export const quickCreatePetSchema = Joi.object({
  customerId: Joi.number().integer().positive().required().messages({
    'any.required': 'Vui lòng chọn khách hàng sở hữu thú cưng (customerId)',
  }),
  petName: Joi.string().trim().min(1).max(100).required().messages({
    'any.required': 'Tên thú cưng là bắt buộc',
  }),
  speciesId: Joi.number().integer().positive().optional(),
  speciesCode: Joi.string().valid('DOG', 'CAT', 'RODENT', 'RABBIT').optional(),
  breedId: Joi.number().integer().positive().allow(null).optional(),
  customBreedName: Joi.string().trim().max(100).allow(null, '').optional(),
  gender: Joi.string().valid('MALE', 'FEMALE', 'UNKNOWN', 'Đực', 'Cái', 'Không rõ').default('UNKNOWN'),
  birthDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow(null).optional(),
  estimatedAgeMonths: Joi.number().integer().min(0).max(360).allow(null).optional(),
  weightKg: Joi.number().positive().max(150).required().messages({
    'any.required': 'Cân nặng thú cưng là bắt buộc',
    'number.positive': 'Cân nặng phải là số dương',
  }),
  allergies: Joi.string().trim().max(500).allow(null, '').optional(),
  specialBehaviors: Joi.string().trim().max(500).allow(null, '').optional(),
})
  .rename('customer_id', 'customerId', { ignoreUndefined: true })
  .rename('pet_name', 'petName', { ignoreUndefined: true })
  .rename('species_id', 'speciesId', { ignoreUndefined: true })
  .rename('species_code', 'speciesCode', { ignoreUndefined: true })
  .rename('breed_id', 'breedId', { ignoreUndefined: true })
  .rename('weight_kg', 'weightKg', { ignoreUndefined: true });

export const createCounterBookingSchema = Joi.object({
  customerId: Joi.number().integer().positive().required().messages({
    'any.required': 'Vui lòng cung cấp customerId',
  }),
  petId: Joi.number().integer().positive().required().messages({
    'any.required': 'Vui lòng cung cấp petId',
  }),
  counterMode: Joi.string().valid('WALK_IN_NOW', 'SCHEDULED').default('WALK_IN_NOW'),
  scheduledDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  services: Joi.array()
    .items(
      Joi.object({
        serviceId: Joi.number().integer().positive().required(),
        isPreferredStaff: Joi.boolean().default(false),
        preferredStaffUserId: Joi.number().integer().positive().allow(null).optional(),
      })
        .rename('service_id', 'serviceId', { ignoreUndefined: true })
        .rename('is_preferred_staff', 'isPreferredStaff', { ignoreUndefined: true })
        .rename('preferred_staff_user_id', 'preferredStaffUserId', { ignoreUndefined: true })
    )
    .min(1)
    .required()
    .messages({
      'any.required': 'Vui lòng chọn ít nhất một dịch vụ',
      'array.min': 'Vui lòng chọn ít nhất một dịch vụ',
    }),
  customerNote: Joi.string().trim().max(500).allow(null, '').optional(),
  internalNote: Joi.string().trim().max(500).allow(null, '').optional(),
  voucherCode: Joi.string().trim().max(50).allow(null, '').optional(),
  paymentTiming: Joi.string().valid('PREPAID', 'POSTPAID').default('POSTPAID'),
  paymentMethod: Joi.string().uppercase().valid('CASH', 'BANK_TRANSFER', 'PAYOS').optional(),
})
  .rename('customer_id', 'customerId', { ignoreUndefined: true })
  .rename('pet_id', 'petId', { ignoreUndefined: true })
  .rename('counter_mode', 'counterMode', { ignoreUndefined: true })
  .rename('scheduled_date', 'scheduledDate', { ignoreUndefined: true })
  .rename('start_time', 'startTime', { ignoreUndefined: true })
  .rename('customer_note', 'customerNote', { ignoreUndefined: true })
  .rename('internal_note', 'internalNote', { ignoreUndefined: true })
  .rename('voucher_code', 'voucherCode', { ignoreUndefined: true })
  .rename('payment_timing', 'paymentTiming', { ignoreUndefined: true })
  .rename('payment_method', 'paymentMethod', { ignoreUndefined: true });

export const appointmentIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    'number.base': 'ID lịch hẹn phải là số nguyên dương',
  }),
});

export const delay30mSchema = Joi.object({
  reason: Joi.string().trim().max(255).allow(null, '').optional(),
});

export const noShowSchema = Joi.object({
  reason: Joi.string().trim().max(255).allow(null, '').optional(),
});

export const revertNoShowSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(255).required().messages({
    'any.required': 'Bắt buộc nhập lý do hoàn tác trạng thái Không đến',
    'string.min': 'Lý do hoàn tác phải từ 3 ký tự trở lên',
  }),
});

export const adjustWeightSchema = Joi.object({
  counterActualWeightKg: Joi.number().positive().max(150).required().messages({
    'any.required': 'Vui lòng nhập cân nặng thực tế tại quầy (counterActualWeightKg)',
    'number.positive': 'Cân nặng phải là số dương',
  }),
  customerAccepted: Joi.boolean().default(true),
  rejectedServiceIds: Joi.array().items(Joi.number().integer().positive()).optional(),
  reason: Joi.string().trim().max(255).allow(null, '').optional(),
})
  .rename('counter_actual_weight_kg', 'counterActualWeightKg', { ignoreUndefined: true })
  .rename('customer_accepted', 'customerAccepted', { ignoreUndefined: true })
  .rename('rejected_service_ids', 'rejectedServiceIds', { ignoreUndefined: true });

export const cashCollectionSchema = Joi.object({
  paymentMethod: Joi.string().valid('CASH', 'POS', 'BANK_TRANSFER').default('CASH'),
  includePrescription: Joi.boolean().optional(),
  collectMode: Joi.string().valid('ALL', 'SERVICE_ONLY', 'PRESCRIPTION_ONLY').optional(),
  prescriptionId: Joi.number().integer().positive().allow(null).optional(),
  amountReceived: Joi.number().min(0).optional(),
  notes: Joi.string().trim().max(255).allow(null, '').optional(),
})
  .rename('payment_method', 'paymentMethod', { ignoreUndefined: true })
  .rename('include_prescription', 'includePrescription', { ignoreUndefined: true })
  .rename('collect_mode', 'collectMode', { ignoreUndefined: true })
  .rename('prescription_id', 'prescriptionId', { ignoreUndefined: true })
  .rename('amount_received', 'amountReceived', { ignoreUndefined: true });

export const counterPayosSchema = Joi.object({
  includePrescription: Joi.boolean().optional(),
  collectMode: Joi.string().valid('ALL', 'SERVICE_ONLY', 'PRESCRIPTION_ONLY').optional(),
  prescriptionId: Joi.number().integer().positive().allow(null).optional(),
})
  .rename('include_prescription', 'includePrescription', { ignoreUndefined: true })
  .rename('collect_mode', 'collectMode', { ignoreUndefined: true })
  .rename('prescription_id', 'prescriptionId', { ignoreUndefined: true });

export const upgradeCustomerSchema = Joi.object({
  email: Joi.string().trim().email({ tlds: { allow: false } }).required().messages({
    'string.email': 'Email không đúng định dạng',
    'any.required': 'Vui lòng cung cấp email để nâng cấp tài khoản web',
  }),
  password: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Mật khẩu phải từ 6 ký tự trở lên',
    'any.required': 'Vui lòng cung cấp mật khẩu đăng nhập web',
  }),
});

export const receptionistLeaveSchema = Joi.object({
  leaveDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'string.pattern.base': 'Ngày nghỉ không đúng định dạng YYYY-MM-DD',
    'any.required': 'Vui lòng chọn ngày nghỉ phép',
  }),
  leaveReasonGroup: Joi.string()
    .valid('ROTATIONAL', 'SICK', 'UNPAID', 'SICK_UNPAID', 'EMERGENCY', 'PERSONAL', 'ANNUAL', 'FAMILY', 'OTHER')
    .default('ROTATIONAL'),
  reasonDetail: Joi.string().trim().max(255).allow(null, '').optional(),
})
  .rename('leave_date', 'leaveDate', { ignoreUndefined: true })
  .rename('leave_reason_group', 'leaveReasonGroup', { ignoreUndefined: true })
  .rename('reason_detail', 'reasonDetail', { ignoreUndefined: true });

export const createManualLedgerSchema = Joi.object({
  appointmentId: Joi.number().integer().positive().required().messages({
    'any.required': 'Vui lòng chọn lịch hẹn cần ghi nhận thu bù / hoàn tiền',
  }),
  direction: Joi.string()
    .uppercase()
    .valid('SURCHARGE', 'WEIGHT_TOPUP', 'REFUND')
    .required()
    .messages({
      'any.required': 'Vui lòng chọn loại giao dịch (SURCHARGE hoặc REFUND)',
    }),
  amount: Joi.number().positive().required().messages({
    'number.positive': 'Số tiền phải lớn hơn 0',
    'any.required': 'Vui lòng nhập số tiền',
  }),
  paymentMethod: Joi.string()
    .uppercase()
    .valid('CASH', 'BANK_TRANSFER', 'POS', 'PAYOS')
    .default('CASH'),
  transactionRef: Joi.string().trim().max(150).allow('', null).optional(),
  reason: Joi.string().trim().min(3).max(500).required().messages({
    'string.min': 'Lý do thu bù / hoàn tiền thủ công tối thiểu 3 ký tự',
    'any.required': 'Bắt buộc nhập lý do thu bù / hoàn tiền thủ công',
  }),
})
  .rename('appointment_id', 'appointmentId', { ignoreUndefined: true })
  .rename('transaction_direction', 'direction', { ignoreUndefined: true })
  .rename('type', 'direction', { ignoreUndefined: true })
  .rename('payment_method', 'paymentMethod', { ignoreUndefined: true })
  .rename('transaction_ref', 'transactionRef', { ignoreUndefined: true });
