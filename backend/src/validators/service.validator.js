import Joi from 'joi';

const priceEntrySchema = Joi.object({
  species_id: Joi.number().integer().positive().optional(),
  species_code: Joi.string().trim().valid('DOG', 'CAT', 'RABBIT', 'RODENT').optional(),
  weight_tier_id: Joi.number().integer().positive().allow(null).optional(),
  sort_order: Joi.number().integer().min(1).max(4).allow(null).optional(),
  price: Joi.number().min(0).required().messages({
    'number.min': 'Đơn giá dịch vụ phải lớn hơn hoặc bằng 0',
    'any.required': 'Đơn giá dịch vụ là bắt buộc',
  }),
}).or('species_id', 'species_code');

const createServiceSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).required().messages({
    'string.min': 'Tên dịch vụ phải có ít nhất 2 ký tự',
    'string.max': 'Tên dịch vụ không được vượt quá 200 ký tự',
    'any.required': 'Tên dịch vụ là bắt buộc',
  }),
  serviceCategoryId: Joi.number().integer().positive().optional(),
  category: Joi.string().trim().max(150).allow(null, '').messages({
    'string.max': 'Danh mục không được vượt quá 150 ký tự',
  }),
  service_kind: Joi.string().valid('medical', 'care', 'MEDICAL', 'CARE').default('care').messages({
    'any.only': 'Loại hình dịch vụ chỉ nhận giá trị medical hoặc care',
  }),
  is_weight_based: Joi.boolean().default(false),
  description: Joi.string().trim().max(2000).allow(null, ''),
  thumbnail_url: Joi.string().trim().max(500).allow(null, '').optional(),
  thumbnailUrl: Joi.string().trim().max(500).allow(null, '').optional(),
  price: Joi.number().min(0).messages({
    'number.min': 'Giá dịch vụ phải lớn hơn hoặc bằng 0',
  }),
  prices: Joi.array().items(priceEntrySchema).min(1).optional(),
  duration_min: Joi.number().integer().positive().max(240).messages({
    'number.positive': 'Thời lượng dịch vụ phải lớn hơn 0 phút',
    'number.max': 'Thời lượng dịch vụ không được vượt quá 240 phút',
  }),
  duration_minutes: Joi.number().integer().positive().max(240).messages({
    'number.positive': 'Thời lượng dịch vụ phải lớn hơn 0 phút',
    'number.max': 'Thời lượng dịch vụ không được vượt quá 240 phút',
  }),
  allow_postpay: Joi.boolean().default(false),
  allow_pay_later: Joi.boolean().default(false),
  free_cancel_hours: Joi.number().integer().min(0).default(24).messages({
    'number.min': 'Thời gian hủy miễn phí phải >= 0 giờ',
  }),
  late_threshold_hours: Joi.number().integer().min(0).default(3).messages({
    'number.min': 'Ngưỡng hủy trễ phải >= 0 giờ',
  }),
  late_fee_percent: Joi.number().min(0).max(100).default(50).messages({
    'number.min': 'Phí hủy trễ phải từ 0% đến 100%',
    'number.max': 'Phí hủy trễ phải từ 0% đến 100%',
  }),
  cancel_policy: Joi.string().trim().allow(null, ''),
  cancellation_policy: Joi.string().trim().allow(null, ''),
  is_active: Joi.boolean().default(true),
  status: Joi.string().valid('active', 'inactive').default('active'),
  reason: Joi.string().trim().max(500).allow(null, '').optional(),
})
  .or('duration_min', 'duration_minutes')
  .or('price', 'prices')
  .messages({
    'object.missing': 'Vui lòng cung cấp đầy đủ thời lượng (duration_min) và giá dịch vụ (price hoặc prices)',
  });

const updateServiceSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).messages({
    'string.min': 'Tên dịch vụ phải có ít nhất 2 ký tự',
    'string.max': 'Tên dịch vụ không được vượt quá 200 ký tự',
  }),
  serviceCategoryId: Joi.number().integer().positive().optional(),
  category: Joi.string().trim().max(150).allow(null, ''),
  service_kind: Joi.string().valid('medical', 'care', 'MEDICAL', 'CARE'),
  is_weight_based: Joi.boolean(),
  description: Joi.string().trim().max(2000).allow(null, ''),
  thumbnail_url: Joi.string().trim().max(500).allow(null, '').optional(),
  thumbnailUrl: Joi.string().trim().max(500).allow(null, '').optional(),
  price: Joi.number().min(0).messages({
    'number.min': 'Giá dịch vụ phải lớn hơn hoặc bằng 0',
  }),
  prices: Joi.array().items(priceEntrySchema).min(1).optional(),
  duration_min: Joi.number().integer().positive().max(240).messages({
    'number.positive': 'Thời lượng dịch vụ phải lớn hơn 0 phút',
  }),
  duration_minutes: Joi.number().integer().positive().max(240).messages({
    'number.positive': 'Thời lượng dịch vụ phải lớn hơn 0 phút',
  }),
  allow_postpay: Joi.boolean(),
  allow_pay_later: Joi.boolean(),
  free_cancel_hours: Joi.number().integer().min(0),
  late_threshold_hours: Joi.number().integer().min(0),
  late_fee_percent: Joi.number().min(0).max(100),
  cancel_policy: Joi.string().trim().allow(null, ''),
  cancellation_policy: Joi.string().trim().allow(null, ''),
  is_active: Joi.boolean(),
  status: Joi.string().valid('active', 'inactive'),
  reason: Joi.string().trim().max(500).allow(null, '').optional(),
})
  .min(1)
  .messages({
    'object.min': 'Vui lòng cung cấp ít nhất một trường cần chỉnh sửa',
  });

const updateServiceStatusSchema = Joi.object({
  is_active: Joi.boolean(),
  status: Joi.string().valid('active', 'inactive'),
  reason: Joi.string().trim().max(500).allow(null, '').optional(),
})
  .or('is_active', 'status')
  .messages({
    'object.missing': 'Vui lòng cung cấp trạng thái dịch vụ (is_active hoặc status)',
  });

const bulkAdjustServicePricesSchema = Joi.object({
  scope: Joi.string().valid('all', 'vet', 'spa', 'medical', 'care').default('all'),
  percent: Joi.number().min(-50).max(100).invalid(0).required().messages({
    'number.min': 'Mức điều chỉnh tối thiểu là -50%',
    'number.max': 'Mức điều chỉnh tối đa là +100%',
    'any.invalid': 'Mức điều chỉnh % phải khác 0',
    'any.required': 'Mức điều chỉnh % là bắt buộc',
  }),
  reason: Joi.string().trim().min(5).max(500).required().messages({
    'string.empty': 'Lý do điều chỉnh giá hàng loạt là bắt buộc',
    'string.min': 'Lý do điều chỉnh giá hàng loạt phải có ít nhất 5 ký tự',
    'any.required': 'Lý do điều chỉnh giá hàng loạt là bắt buộc',
  }),
});

export {
  createServiceSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
  bulkAdjustServicePricesSchema,
};
export default {
  createServiceSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
  bulkAdjustServicePricesSchema,
};
