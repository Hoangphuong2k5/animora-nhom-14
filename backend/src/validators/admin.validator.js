// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

export const createUserSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Họ và tên là bắt buộc',
    'string.min': 'Họ và tên tối thiểu 2 ký tự',
    'string.max': 'Họ và tên tối đa 100 ký tự',
    'any.required': 'Họ và tên là bắt buộc',
  }),
  email: Joi.string().trim().email().required().messages({
    'string.email': 'Email không hợp lệ',
    'string.empty': 'Email là bắt buộc',
    'any.required': 'Email là bắt buộc',
  }),
  phoneNumber: Joi.string()
    .trim()
    .pattern(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/)
    .required()
    .messages({
      'string.pattern.base': 'Số điện thoại phải là số điện thoại Việt Nam hợp lệ 10 số (0xx... hoặc +84xx...)',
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
  currentSalary: Joi.number().min(0).precision(2).allow(null),
  supplierName: Joi.string().trim().max(200).allow('', null),
});

export const updateUserSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(100).optional(),
  email: Joi.string().trim().email().optional(),
  phoneNumber: Joi.string()
    .trim()
    .pattern(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/)
    .optional(),
  roleCode: Joi.string()
    .valid('KH', 'BS', 'NVCS', 'LT', 'QL', 'AD', 'SUP')
    .optional(),
});

export const updateUserStatusSchema = Joi.object({
  accountStatus: Joi.string().valid('ACTIVE', 'LOCKED').required().messages({
    'any.only': 'Trạng thái tài khoản chỉ được là ACTIVE hoặc LOCKED',
    'any.required': 'Trạng thái tài khoản là bắt buộc',
  }),
  reason: Joi.string().trim().min(3).max(500).required().messages({
    'string.empty': 'Lý do thay đổi trạng thái tài khoản là bắt buộc',
    'string.min': 'Lý do phải có ít nhất 3 ký tự',
    'any.required': 'Lý do thay đổi trạng thái tài khoản là bắt buộc',
  }),
});

export const auditLogFilterSchema = Joi.object({
  auditGroup: Joi.string()
    .valid('PROFILE', 'BOOKING_POS', 'CLINICAL_CARE', 'WAREHOUSE_SHOP_PO', 'HR_ADMIN')
    .optional(),
  actorUserId: Joi.number().integer().positive().optional(),
  entityName: Joi.string().trim().max(100).optional(),
  entityId: Joi.string().trim().max(50).optional(),
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: Joi.number().integer().min(1).max(100).default(50),
  offset: Joi.number().integer().min(0).default(0),
});

export const updateSettingSchema = Joi.object({
  settingValue: Joi.string().trim().required().messages({
    'string.empty': 'Giá trị tham số cấu hình không được để trống',
    'any.required': 'Giá trị tham số cấu hình là bắt buộc',
  }),
  description: Joi.string().trim().max(500).allow('', null),
});
