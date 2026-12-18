// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

export const createUserSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(150).required().messages({
    'string.empty': 'Họ và tên là bắt buộc',
    'string.min': 'Họ và tên tối thiểu 2 ký tự',
    'string.max': 'Họ và tên tối đa 150 ký tự',
    'any.required': 'Họ và tên là bắt buộc',
  }),
  email: Joi.string().trim().email({ tlds: { allow: false } }).required().messages({
    'string.email': 'Email không hợp lệ',
    'string.empty': 'Email là bắt buộc',
    'any.required': 'Email là bắt buộc',
  }),
  phoneNumber: Joi.string()
    .trim()
    .pattern(/^(0|\+84)[2|3|5|7|8|9][0-9]{8,9}$/)
    .required()
    .messages({
      'string.pattern.base': 'Số điện thoại phải là số điện thoại Việt Nam hợp lệ (0xx... hoặc +84xx...)',
      'string.empty': 'Số điện thoại là bắt buộc',
      'any.required': 'Số điện thoại là bắt buộc',
    }),
  password: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Mật khẩu tối thiểu 6 ký tự',
    'string.empty': 'Mật khẩu là bắt buộc',
    'any.required': 'Mật khẩu là bắt buộc',
  }),
  roleCode: Joi.string()
    .valid('KH', 'BS', 'NVCS', 'LT', 'QL', 'AD', 'SUP')
    .required()
    .messages({
      'any.only': 'Vai trò (roleCode) phải là một trong 7 role: KH, BS, NVCS, LT, QL, AD, SUP',
      'any.required': 'Vai trò (roleCode) là bắt buộc',
    }),
  specialization: Joi.string().trim().max(200).allow('', null),
  licenseNumber: Joi.when('roleCode', {
    is: 'BS',
    then: Joi.string().trim().min(4).max(50).required().messages({
      'string.empty': 'Bác sĩ thú y bắt buộc nhập Số Chứng chỉ hành nghề (CCHN)',
      'string.min': 'Số CCHN phải có ít nhất 4 ký tự',
      'any.required': 'Bác sĩ thú y bắt buộc nhập Số Chứng chỉ hành nghề (CCHN)',
    }),
    otherwise: Joi.string().trim().max(50).allow('', null).optional(),
  }),
  licenseVerifiedExternally: Joi.when('roleCode', {
    is: 'BS',
    then: Joi.boolean().valid(true).required().messages({
      'any.only': 'Bắt buộc xác nhận đã đối chiếu văn bằng & CCHN bản gốc thủ công ngoài hệ thống',
      'any.required': 'Bắt buộc xác nhận đã đối chiếu văn bằng & CCHN bản gốc thủ công ngoài hệ thống',
    }),
    otherwise: Joi.boolean().optional(),
  }),
  employmentType: Joi.string().valid('FULL_TIME', 'FullTime').optional().messages({
    'any.only': 'Animora v1.5 chỉ áp dụng hình thức nhân sự Toàn thời gian (FULL_TIME)',
  }),
  currentSalary: Joi.number().min(0).precision(2).allow(null),
  supplierName: Joi.string().trim().max(200).allow('', null),
  supplierCode: Joi.string().trim().max(30).allow('', null),
})
  .rename('full_name', 'fullName', { ignoreUndefined: true })
  .rename('phone', 'phoneNumber', { ignoreUndefined: true })
  .rename('phone_number', 'phoneNumber', { ignoreUndefined: true })
  .rename('role', 'roleCode', { ignoreUndefined: true })
  .rename('role_code', 'roleCode', { ignoreUndefined: true })
  .rename('license_number', 'licenseNumber', { ignoreUndefined: true })
  .rename('license_verified', 'licenseVerifiedExternally', { ignoreUndefined: true })
  .rename('current_salary', 'currentSalary', { ignoreUndefined: true })
  .rename('supplier_name', 'supplierName', { ignoreUndefined: true })
  .rename('supplier_code', 'supplierCode', { ignoreUndefined: true });

export const updateUserSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(150).optional(),
  email: Joi.string().trim().email({ tlds: { allow: false } }).optional(),
  phoneNumber: Joi.string()
    .trim()
    .pattern(/^(0|\+84)[2|3|5|7|8|9][0-9]{8,9}$/)
    .optional(),
  roleCode: Joi.string()
    .valid('KH', 'BS', 'NVCS', 'LT', 'QL', 'AD', 'SUP')
    .optional(),
  licenseNumber: Joi.string().trim().max(50).allow('', null).optional(),
  licenseVerifiedExternally: Joi.boolean().optional(),
  reason: Joi.when('roleCode', {
    is: Joi.exist(),
    then: Joi.string().trim().min(5).max(500).required().messages({
      'string.empty': 'Lý do thay đổi vai trò là bắt buộc (tối thiểu 5 ký tự)',
      'string.min': 'Lý do thay đổi vai trò phải có ít nhất 5 ký tự',
      'any.required': 'Lý do thay đổi vai trò là bắt buộc (tối thiểu 5 ký tự)',
    }),
    otherwise: Joi.string().trim().max(500).allow('', null).optional(),
  }),
})
  .rename('full_name', 'fullName', { ignoreUndefined: true })
  .rename('phone', 'phoneNumber', { ignoreUndefined: true })
  .rename('phone_number', 'phoneNumber', { ignoreUndefined: true })
  .rename('role', 'roleCode', { ignoreUndefined: true })
  .rename('role_code', 'roleCode', { ignoreUndefined: true })
  .rename('license_number', 'licenseNumber', { ignoreUndefined: true })
  .rename('license_verified', 'licenseVerifiedExternally', { ignoreUndefined: true });

export const updateUserStatusSchema = Joi.object({
  accountStatus: Joi.string().valid('ACTIVE', 'LOCKED').required().messages({
    'any.only': 'Trạng thái tài khoản chỉ được là ACTIVE hoặc LOCKED',
    'any.required': 'Trạng thái tài khoản là bắt buộc',
  }),
  reason: Joi.string().trim().min(5).max(500).required().messages({
    'string.empty': 'Lý do thay đổi trạng thái tài khoản là bắt buộc',
    'string.min': 'Lý do phải có ít nhất 5 ký tự',
    'any.required': 'Lý do thay đổi trạng thái tài khoản là bắt buộc',
  }),
})
  .rename('account_status', 'accountStatus', { ignoreUndefined: true })
  .rename('status', 'accountStatus', { ignoreUndefined: true });

export const resetUserPasswordSchema = Joi.object({
  newPassword: Joi.string().min(6).max(100).required().messages({
    'string.empty': 'Mật khẩu mới là bắt buộc',
    'string.min': 'Mật khẩu mới phải có ít nhất 6 ký tự',
    'any.required': 'Mật khẩu mới là bắt buộc',
  }),
  reason: Joi.string().trim().min(5).max(500).required().messages({
    'string.empty': 'Lý do đặt lại mật khẩu là bắt buộc',
    'string.min': 'Lý do đặt lại mật khẩu phải có ít nhất 5 ký tự',
    'any.required': 'Lý do đặt lại mật khẩu là bắt buộc',
  }),
})
  .rename('new_password', 'newPassword', { ignoreUndefined: true })
  .rename('password', 'newPassword', { ignoreUndefined: true });

export const auditLogFilterSchema = Joi.object({
  auditGroup: Joi.string()
    .valid('PROFILE', 'BOOKING_POS', 'CLINICAL_CARE', 'WAREHOUSE_SHOP_PO', 'HR_ADMIN')
    .optional(),
  actorUserId: Joi.number().integer().positive().optional(),
  entityName: Joi.string().trim().max(100).optional(),
  entityId: Joi.string().trim().max(100).optional(),
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: Joi.number().integer().min(1).max(100).default(50),
  offset: Joi.number().integer().min(0).default(0),
});

export const updateSettingSchema = Joi.object({
  settingValue: Joi.alternatives()
    .try(Joi.string().trim().min(1), Joi.number(), Joi.boolean())
    .required()
    .messages({
      'string.empty': 'Giá trị tham số cấu hình không được để trống',
      'any.required': 'Giá trị tham số cấu hình là bắt buộc',
    }),
  description: Joi.string().trim().max(500).allow('', null).optional(),
  reason: Joi.string().trim().min(5).max(500).allow('', null).optional(),
});

export const batchUpdateSettingsSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        settingKey: Joi.string().trim().min(2).max(150).required(),
        settingValue: Joi.alternatives()
          .try(Joi.string().trim().allow(''), Joi.number(), Joi.boolean())
          .required(),
        description: Joi.string().trim().max(500).allow('', null).optional(),
      })
    )
    .min(1)
    .max(50)
    .required()
    .messages({
      'array.min': 'Danh sách tham số cập nhật phải có ít nhất 1 mục',
      'any.required': 'Danh sách tham số cập nhật là bắt buộc',
    }),
  reason: Joi.string().trim().min(5).max(500).required().messages({
    'string.empty': 'Lý do cập nhật cấu hình hệ thống là bắt buộc',
    'string.min': 'Lý do cập nhật cấu hình phải có ít nhất 5 ký tự',
    'any.required': 'Lý do cập nhật cấu hình hệ thống là bắt buộc',
  }),
});
