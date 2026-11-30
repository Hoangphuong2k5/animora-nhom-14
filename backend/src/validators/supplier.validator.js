// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

export const updateSupplierProfileSchema = Joi.object({
  contactPerson: Joi.string().trim().max(100).allow(null, '').messages({
    'string.max': 'Tên người liên hệ tối đa 100 ký tự',
  }),
  phoneNumber: Joi.string().trim().pattern(/^[0-9+]{9,15}$/).allow(null, '').messages({
    'string.pattern.base': 'Số điện thoại không hợp lệ (9-15 chữ số)',
  }),
  address: Joi.string().trim().max(300).allow(null, '').messages({
    'string.max': 'Địa chỉ tối đa 300 ký tự',
  }),
  taxCode: Joi.string().trim().max(50).allow(null, '').messages({
    'string.max': 'Mã số thuế tối đa 50 ký tự',
  }),
});

export const respondPurchaseOrderSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        productId: Joi.number().integer().positive().required().messages({
          'any.required': 'productId là bắt buộc',
        }),
        confirmedQuantity: Joi.number().integer().min(0).required().messages({
          'any.required': 'confirmedQuantity là bắt buộc',
          'number.min': 'confirmedQuantity không được âm',
        }),
      })
    )
    .min(1)
    .required()
    .messages({
      'any.required': 'Danh sách mặt hàng phản hồi (items) là bắt buộc',
      'array.min': 'Danh sách mặt hàng phải có ít nhất 1 sản phẩm',
    }),
  expectedDeliveryDate: Joi.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .allow(null, '')
    .messages({
      'string.pattern.base': 'Ngày giao dự kiến phải có định dạng YYYY-MM-DD',
    }),
  supplierNote: Joi.string().trim().max(500).allow(null, '').messages({
    'string.max': 'Ghi chú nhà cung cấp tối đa 500 ký tự',
  }),
});

export const shipPurchaseOrderSchema = Joi.object({
  trackingNumber: Joi.string().trim().max(100).allow(null, '').messages({
    'string.max': 'Mã vận đơn tối đa 100 ký tự',
  }),
  shippingNote: Joi.string().trim().max(500).allow(null, '').messages({
    'string.max': 'Ghi chú vận chuyển tối đa 500 ký tự',
  }),
});
