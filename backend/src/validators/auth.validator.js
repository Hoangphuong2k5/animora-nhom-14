import Joi from 'joi';

/**
 * [ACC-01] Đăng ký tài khoản khách hàng mới - Chuẩn camelCase thống nhất
 */
export const registerSchema = Joi.object({
  email: Joi.string().trim().email({ tlds: { allow: false } }).required().messages({
    'string.email': 'Email không đúng định dạng',
    'any.required': 'Email là bắt buộc',
  }),
  password: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Mật khẩu phải chứa ít nhất 6 ký tự',
    'any.required': 'Mật khẩu là bắt buộc',
  }),
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': 'Mật khẩu xác nhận không trùng khớp',
    'any.required': 'Mật khẩu xác nhận là bắt buộc',
  }),
  fullName: Joi.string().trim().min(2).max(100).required().messages({
    'string.min': 'Họ và tên phải có ít nhất 2 ký tự',
    'any.required': 'Họ và tên là bắt buộc',
  }),
  phone: Joi.string()
    .trim()
    .pattern(/^(0|\+84)[3|5|7|8|9][0-9]{8}$/)
    .optional()
    .allow('', null)
    .messages({
      'string.pattern.base': 'Số điện thoại không đúng định dạng Việt Nam',
    }),
})
  .rename('full_name', 'fullName', { ignoreUndefined: true })
  .rename('phone_number', 'phone', { ignoreUndefined: true });

/**
 * [ACC-02] Đăng nhập tài khoản - Hỗ trợ đăng nhập bằng Email hoặc Số điện thoại
 */
export const loginSchema = Joi.object({
  email: Joi.string().trim().allow('', null).optional(),
  phone: Joi.string().trim().allow('', null).optional(),
  identifier: Joi.string().trim().allow('', null).optional(),
  password: Joi.string().required().messages({
    'any.required': 'Mật khẩu là bắt buộc',
  }),
})
  .or('email', 'phone', 'identifier')
  .messages({
    'object.missing': 'Vui lòng cung cấp email hoặc số điện thoại để đăng nhập',
  });

/**
 * [ACC-02-GOOGLE] Đăng nhập bằng Google OAuth 2.0
 * Chấp nhận idToken hoặc credential (từ Google Identity Services của Next.js/React)
 */
export const googleLoginSchema = Joi.object({
  idToken: Joi.string().trim().required().messages({
    'string.empty': 'Mã Google ID Token (idToken hoặc credential) không được để trống',
    'any.required': 'Mã Google ID Token (idToken hoặc credential) là bắt buộc',
  }),
}).rename('credential', 'idToken', { ignoreUndefined: true, override: true });

/**
 * [ACC-06] Đổi mật khẩu tài khoản
 */
export const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required().messages({
    'any.required': 'Mật khẩu cũ là bắt buộc',
  }),
  newPassword: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Mật khẩu mới phải chứa ít nhất 6 ký tự',
    'any.required': 'Mật khẩu mới là bắt buộc',
  }),
  confirmPassword: Joi.string().valid(Joi.ref('newPassword')).required().messages({
    'any.only': 'Mật khẩu xác nhận không khớp với mật khẩu mới',
    'any.required': 'Mật khẩu xác nhận là bắt buộc',
  }),
})
  .rename('old_password', 'oldPassword', { ignoreUndefined: true })
  .rename('new_password', 'newPassword', { ignoreUndefined: true })
  .rename('confirm_password', 'confirmPassword', { ignoreUndefined: true });

/**
 * [ACC-07] Quên mật khẩu
 */
export const forgotPasswordSchema = Joi.object({
  email: Joi.string().trim().email({ tlds: { allow: false } }).required().messages({
    'string.email': 'Email không đúng định dạng',
    'any.required': 'Email là bắt buộc',
  }),
});

/**
 * [ACC-07] Đặt lại mật khẩu mới
 */
export const resetPasswordSchema = Joi.object({
  token: Joi.string().trim().required().messages({
    'any.required': 'Mã token đặt lại mật khẩu (token) là bắt buộc',
  }),
  newPassword: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Mật khẩu mới phải chứa ít nhất 6 ký tự',
    'any.required': 'Mật khẩu mới là bắt buộc',
  }),
  confirmPassword: Joi.string().valid(Joi.ref('newPassword')).required().messages({
    'any.only': 'Mật khẩu xác nhận không khớp với mật khẩu mới',
    'any.required': 'Mật khẩu xác nhận là bắt buộc',
  }),
})
  .rename('new_password', 'newPassword', { ignoreUndefined: true })
  .rename('confirm_password', 'confirmPassword', { ignoreUndefined: true });

export default {
  registerSchema,
  loginSchema,
  googleLoginSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};
