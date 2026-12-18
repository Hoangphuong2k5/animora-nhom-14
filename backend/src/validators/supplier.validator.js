// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

const FORBIDDEN_PROFILE_FIELDS = {
  email: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi email tài khoản',
  }),
  supplierCode: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi mã đối tác (supplierCode)',
  }),
  supplier_code: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi mã đối tác (supplier_code)',
  }),
  supplierName: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi tên doanh nghiệp (supplierName)',
  }),
  supplier_name: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi tên doanh nghiệp (supplier_name)',
  }),
  isActive: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi trạng thái hoạt động (isActive)',
  }),
  is_active: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi trạng thái hoạt động (is_active)',
  }),
  isDefaultPharma: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi cờ mặc định dược phẩm',
  }),
  is_default_pharma: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không được tự thay đổi cờ mặc định dược phẩm',
  }),
};

const FORBIDDEN_CATALOG_FIELDS = {
  unitPrice: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền chỉnh sửa giá bán lẻ (unitPrice)',
  }),
  unit_price: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền chỉnh sửa giá bán lẻ (unit_price)',
  }),
  stockQuantity: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền chỉnh sửa tồn kho Animora (stockQuantity)',
  }),
  stock_quantity: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền chỉnh sửa tồn kho Animora (stock_quantity)',
  }),
  inClinicCatalog: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền tự bật danh mục kho Animora (inClinicCatalog)',
  }),
  in_clinic_catalog: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền tự bật danh mục kho Animora (in_clinic_catalog)',
  }),
  isHidden: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền thay đổi trạng thái hiển thị sản phẩm (isHidden)',
  }),
  is_hidden: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền thay đổi trạng thái hiển thị sản phẩm (is_hidden)',
  }),
  defectiveQuantity: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền chỉnh sửa số lượng hàng lỗi kho Animora',
  }),
  defective_quantity: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền chỉnh sửa số lượng hàng lỗi kho Animora',
  }),
  defaultSupplierId: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền thay đổi chủ sở hữu sản phẩm (defaultSupplierId)',
  }),
  default_supplier_id: Joi.any().forbidden().messages({
    'any.forbidden': 'Nhà cung cấp không có quyền thay đổi chủ sở hữu sản phẩm (default_supplier_id)',
  }),
};

export const updateSupplierProfileSchema = Joi.object({
  contactPerson: Joi.string().trim().max(100).allow(null, '').messages({
    'string.max': 'Tên người liên hệ tối đa 100 ký tự',
  }),
  phoneNumber: Joi.string()
    .trim()
    .allow(null, '')
    .custom((value, helpers) => {
      if (value === null || value === '') return value;
      const cleaned = value.replace(/[\s.-]+/g, '');
      if (!/^\+?[0-9]{9,15}$/.test(cleaned)) {
        return helpers.error('string.pattern.base');
      }
      return cleaned;
    })
    .messages({
      'string.pattern.base': 'Số điện thoại không hợp lệ (9-15 chữ số)',
    }),
  address: Joi.string().trim().max(300).allow(null, '').messages({
    'string.max': 'Địa chỉ tối đa 300 ký tự',
  }),
  taxCode: Joi.string().trim().max(50).allow(null, '').messages({
    'string.max': 'Mã số thuế tối đa 50 ký tự',
  }),
  ...FORBIDDEN_PROFILE_FIELDS,
})
  .rename('contact_person', 'contactPerson', { ignoreUndefined: true })
  .rename('phone_number', 'phoneNumber', { ignoreUndefined: true })
  .rename('tax_code', 'taxCode', { ignoreUndefined: true });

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
        .rename('product_id', 'productId', { ignoreUndefined: true })
        .rename('confirmed_quantity', 'confirmedQuantity', { ignoreUndefined: true })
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
})
  .rename('expected_delivery_date', 'expectedDeliveryDate', { ignoreUndefined: true })
  .rename('supplier_note', 'supplierNote', { ignoreUndefined: true });

export const shipPurchaseOrderSchema = Joi.object({
  trackingNumber: Joi.string().trim().max(100).allow(null, '').messages({
    'string.max': 'Mã vận đơn tối đa 100 ký tự',
  }),
  shippingNote: Joi.string().trim().max(500).allow(null, '').messages({
    'string.max': 'Ghi chú vận chuyển tối đa 500 ký tự',
  }),
})
  .rename('tracking_number', 'trackingNumber', { ignoreUndefined: true })
  .rename('shipping_note', 'shippingNote', { ignoreUndefined: true });

export const updateSupplierCatalogItemSchema = Joi.object({
  availableStock: Joi.number().integer().min(0).max(100000).required().messages({
    'number.min': 'Số lượng sẵn có không được âm',
    'number.max': 'Số lượng sẵn có tối đa 100.000',
    'any.required': 'Số lượng sẵn có tại NCC là bắt buộc',
  }),
  supplierUnitCost: Joi.number().min(1000).max(100000000).precision(2).required().messages({
    'number.min': 'Đơn giá nhập tối thiểu 1.000đ',
    'any.required': 'Đơn giá nhập là bắt buộc',
  }),
  leadTimeDays: Joi.number().integer().min(1).max(30).required().messages({
    'number.min': 'Thời gian giao tối thiểu 1 ngày',
    'number.max': 'Thời gian giao tối đa 30 ngày',
    'any.required': 'Thời gian giao dự kiến là bắt buộc',
  }),
  supplyStatus: Joi.string()
    .valid('AVAILABLE', 'LOW_STOCK', 'DISCONTINUED')
    .required()
    .messages({
      'any.only': 'Trạng thái cung ứng chỉ được là AVAILABLE, LOW_STOCK hoặc DISCONTINUED',
      'any.required': 'Trạng thái cung ứng là bắt buộc',
    }),
  supplierNote: Joi.string().trim().max(500).allow(null, '').optional(),
  ...FORBIDDEN_CATALOG_FIELDS,
})
  .rename('available_stock', 'availableStock', { ignoreUndefined: true })
  .rename('supplier_unit_cost', 'supplierUnitCost', { ignoreUndefined: true })
  .rename('lead_time_days', 'leadTimeDays', { ignoreUndefined: true })
  .rename('supply_status', 'supplyStatus', { ignoreUndefined: true })
  .rename('supplier_note', 'supplierNote', { ignoreUndefined: true });

export const createSupplierCatalogProductSchema = Joi.object({
  productName: Joi.string().trim().min(2).max(250).required().messages({
    'string.empty': 'Tên sản phẩm cung ứng là bắt buộc',
    'string.min': 'Tên sản phẩm phải có tối thiểu 2 ký tự',
    'any.required': 'Tên sản phẩm cung ứng là bắt buộc',
  }),
  categoryKey: Joi.string()
    .valid('food', 'accessories', 'toys', 'care', 'hygiene', 'medicine')
    .required()
    .messages({
      'any.only': 'Danh mục sản phẩm không hợp lệ',
      'any.required': 'Danh mục sản phẩm là bắt buộc',
    }),
  unitName: Joi.string().trim().min(1).max(50).default('Đơn vị chuẩn'),
  brand: Joi.string().trim().max(150).allow('', null).optional(),
  description: Joi.string().trim().max(2000).allow('', null).optional(),
  targetSpeciesCodes: Joi.string().trim().max(100).allow('', null).default('DOG,CAT'),
  availableStock: Joi.number().integer().min(0).max(100000).required().messages({
    'number.min': 'Số lượng sẵn có tại NCC không được âm',
    'any.required': 'Số lượng sẵn có tại NCC là bắt buộc',
  }),
  supplierUnitCost: Joi.number().min(1000).max(100000000).precision(2).required().messages({
    'number.min': 'Đơn giá nhập sỉ tối thiểu 1.000đ',
    'any.required': 'Đơn giá nhập sỉ là bắt buộc',
  }),
  leadTimeDays: Joi.number().integer().min(1).max(30).required().messages({
    'number.min': 'Thời gian giao tối thiểu 1 ngày',
    'number.max': 'Thời gian giao tối đa 30 ngày',
    'any.required': 'Thời gian giao dự kiến là bắt buộc',
  }),
  supplyStatus: Joi.string().valid('AVAILABLE', 'LOW_STOCK').default('AVAILABLE'),
  supplierNote: Joi.string().trim().max(500).allow('', null).optional(),
  ...FORBIDDEN_CATALOG_FIELDS,
})
  .rename('product_name', 'productName', { ignoreUndefined: true })
  .rename('category_key', 'categoryKey', { ignoreUndefined: true })
  .rename('unit_name', 'unitName', { ignoreUndefined: true })
  .rename('target_species_codes', 'targetSpeciesCodes', { ignoreUndefined: true })
  .rename('available_stock', 'availableStock', { ignoreUndefined: true })
  .rename('supplier_unit_cost', 'supplierUnitCost', { ignoreUndefined: true })
  .rename('lead_time_days', 'leadTimeDays', { ignoreUndefined: true })
  .rename('supply_status', 'supplyStatus', { ignoreUndefined: true })
  .rename('supplier_note', 'supplierNote', { ignoreUndefined: true });
