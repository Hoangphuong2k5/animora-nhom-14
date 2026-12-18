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
  leaveReasonGroup: Joi.string().valid('SICK', 'UNPAID', 'SICK_UNPAID', 'EMERGENCY').default('EMERGENCY'),
  reasonDetail: Joi.string().trim().min(3).max(500).required().messages({
    'string.empty': 'Lý do nghỉ đột xuất là bắt buộc',
    'string.min': 'Lý do nghỉ đột xuất phải có ít nhất 3 ký tự',
    'any.required': 'Lý do nghỉ đột xuất là bắt buộc',
  }),
  replacementStaffNote: Joi.string().trim().max(255).allow('', null).optional(),
})
  .rename('replacement_staff_note', 'replacementStaffNote', { ignoreUndefined: true });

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
        orderedQuantity: Joi.number().integer().min(1).max(10000).required().messages({
          'number.min': 'Số lượng đặt tối thiểu là 1',
          'number.max': 'Số lượng đặt mỗi dòng không vượt quá 10.000 đơn vị',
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
  submitMode: Joi.string().valid('DRAFT', 'SENT').default('SENT'),
});

export const cancelPurchaseOrderSchema = Joi.object({
  reason: Joi.string().trim().min(4).max(500).required().messages({
    'string.empty': 'Lý do hủy đơn nhập hàng là bắt buộc',
    'string.min': 'Lý do hủy đơn nhập hàng phải có tối thiểu 4 ký tự',
    'any.required': 'Lý do hủy đơn nhập hàng là bắt buộc',
  }),
});

export const restorePetSchema = Joi.object({
  reason: Joi.string().trim().max(500).allow('', null).optional(),
});

export const addCustomerNoteSchema = Joi.object({
  note: Joi.string().trim().min(3).max(1000).required().messages({
    'string.empty': 'Nội dung ghi chú nội bộ là bắt buộc',
    'string.min': 'Ghi chú nội bộ phải có tối thiểu 3 ký tự',
    'any.required': 'Nội dung ghi chú nội bộ là bắt buộc',
  }),
});

export const managerAuditLogQuerySchema = Joi.object({
  auditGroup: Joi.string().trim().max(200).allow('', null).optional(),
  entityName: Joi.string().trim().max(120).allow('', null).optional(),
  limit: Joi.number().integer().min(1).max(300).default(100),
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
  shortDeliveryResolution: Joi.string().valid('WAIT_REMAINING', 'CLOSED_SHORT').optional().allow(null),
});

export const createExtraShiftSchema = Joi.object({
  staffUserId: Joi.number().integer().positive().required().messages({
    'any.required': 'Mã nhân viên (staffUserId) là bắt buộc',
  }),
  workDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'string.pattern.base': 'Ngày làm việc phải theo định dạng YYYY-MM-DD',
    'any.required': 'Ngày làm việc là bắt buộc',
  }),
  startTime: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).required().messages({
    'any.required': 'Giờ bắt đầu là bắt buộc',
  }),
  endTime: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).required().messages({
    'any.required': 'Giờ kết thúc là bắt buộc',
  }),
  reason: Joi.string().trim().min(3).max(500).required().messages({
    'string.min': 'Lý do tạo ca bổ sung phải từ 3 ký tự trở lên',
    'any.required': 'Lý do tạo ca bổ sung là bắt buộc',
  }),
  shiftKind: Joi.string().uppercase().valid('EXTRA_SHIFT', 'TEMP_LOCK').default('EXTRA_SHIFT'),
})
  .rename('staff_user_id', 'staffUserId', { ignoreUndefined: true })
  .rename('work_date', 'workDate', { ignoreUndefined: true })
  .rename('start_time', 'startTime', { ignoreUndefined: true })
  .rename('end_time', 'endTime', { ignoreUndefined: true })
  .rename('shift_kind', 'shiftKind', { ignoreUndefined: true });

export const manualStockAdjustmentSchema = Joi.object({
  productId: Joi.number().integer().positive().required().messages({
    'any.required': 'Mã sản phẩm (productId) là bắt buộc',
  }),
  changeQty: Joi.number().integer().invalid(0).required().messages({
    'any.invalid': 'Số lượng điều chỉnh (changeQty) phải khác 0',
    'any.required': 'Số lượng điều chỉnh là bắt buộc',
  }),
  reason: Joi.string().trim().min(5).max(500).required().messages({
    'string.empty': 'Lý do điều chỉnh kho là bắt buộc',
    'string.min': 'Lý do điều chỉnh kho phải có tối thiểu 5 ký tự',
    'any.required': 'Lý do điều chỉnh kho là bắt buộc',
  }),
})
  .rename('product_id', 'productId', { ignoreUndefined: true })
  .rename('change_qty', 'changeQty', { ignoreUndefined: true })
  .rename('quantity_delta', 'changeQty', { ignoreUndefined: true })
  .rename('quantityDelta', 'changeQty', { ignoreUndefined: true });

export const dashboardFilterSchema = Joi.object({
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().min(2020).max(2050).optional(),
});

export const inventoryReorderFilterSchema = Joi.object({
  periodDays: Joi.number().integer().valid(7, 14, 30).optional(),
  reserveDays: Joi.number().integer().min(1).max(60).optional(),
  includeHidden: Joi.boolean().optional(),
})
  .rename('period_days', 'periodDays', { ignoreUndefined: true })
  .rename('reserve_days', 'reserveDays', { ignoreUndefined: true })
  .rename('include_hidden', 'includeHidden', { ignoreUndefined: true });

export const createManagerProductSchema = Joi.object({
  productName: Joi.string().trim().min(2).max(250).required().messages({
    'string.empty': 'Tên sản phẩm là bắt buộc',
    'string.min': 'Tên sản phẩm phải có tối thiểu 2 ký tự',
    'any.required': 'Tên sản phẩm là bắt buộc',
  }),
  categoryKey: Joi.string()
    .valid('food', 'accessories', 'toys', 'hygiene', 'care', 'medicine')
    .optional(),
  productCategoryId: Joi.number().integer().positive().optional(),
  unitName: Joi.string().trim().min(1).max(50).default('Đơn vị chuẩn'),
  productType: Joi.string().valid('RETAIL', 'MEDICINE', 'VACCINE').optional(),
  brand: Joi.string().trim().max(150).allow('', null).optional(),
  description: Joi.string().trim().max(2000).allow('', null).optional(),
  thumbnailUrl: Joi.string().trim().max(1000).allow('', null).optional(),
  unitPrice: Joi.number().min(0).precision(2).required().messages({
    'number.min': 'Giá bán không được âm',
    'any.required': 'Giá bán là bắt buộc',
  }),
  originalPrice: Joi.number().min(0).precision(2).allow(null, '').optional().messages({
    'number.min': 'Giá gốc / niêm yết không được âm',
  }),
  costPrice: Joi.number().min(0).precision(2).optional(),
  stockQuantity: Joi.number().integer().min(0).max(100000).default(0),
  defaultSupplierId: Joi.number().integer().positive().allow(null).optional(),
  leadTimeDays: Joi.number().integer().min(1).max(30).optional(),
  safetyStockDays: Joi.number().integer().min(1).max(60).default(7),
  minStockThreshold: Joi.number().integer().min(0).max(500).optional(),
  requiresPrescription: Joi.boolean().optional(),
  targetSpeciesCodes: Joi.string().trim().max(100).allow(null, '').optional(),
  isHidden: Joi.boolean().default(false),
})
  .rename('product_name', 'productName', { ignoreUndefined: true })
  .rename('category_key', 'categoryKey', { ignoreUndefined: true })
  .rename('product_category_id', 'productCategoryId', { ignoreUndefined: true })
  .rename('unit_name', 'unitName', { ignoreUndefined: true })
  .rename('product_type', 'productType', { ignoreUndefined: true })
  .rename('thumbnail_url', 'thumbnailUrl', { ignoreUndefined: true })
  .rename('unit_price', 'unitPrice', { ignoreUndefined: true })
  .rename('original_price', 'originalPrice', { ignoreUndefined: true })
  .rename('cost_price', 'costPrice', { ignoreUndefined: true })
  .rename('stock_quantity', 'stockQuantity', { ignoreUndefined: true })
  .rename('default_supplier_id', 'defaultSupplierId', { ignoreUndefined: true })
  .rename('lead_time_days', 'leadTimeDays', { ignoreUndefined: true })
  .rename('safety_stock_days', 'safetyStockDays', { ignoreUndefined: true })
  .rename('min_stock_threshold', 'minStockThreshold', { ignoreUndefined: true })
  .rename('requires_prescription', 'requiresPrescription', { ignoreUndefined: true })
  .rename('target_species_codes', 'targetSpeciesCodes', { ignoreUndefined: true })
  .rename('is_hidden', 'isHidden', { ignoreUndefined: true });

export const adoptSupplierProductSchema = Joi.object({
  productId: Joi.number().integer().positive().required().messages({
    'any.required': 'Vui lòng chọn sản phẩm từ danh mục Nhà cung cấp',
  }),
  unitPrice: Joi.number().min(0).precision(2).required().messages({
    'number.min': 'Giá bán lẻ không được âm',
    'any.required': 'Giá bán lẻ là bắt buộc',
  }),
  originalPrice: Joi.number().min(0).precision(2).allow(null, '').optional().messages({
    'number.min': 'Giá gốc / niêm yết không được âm',
  }),
  unitName: Joi.string().trim().min(1).max(50).optional(),
  safetyStockDays: Joi.number().integer().min(1).max(60).default(7),
  minStockThreshold: Joi.number().integer().min(0).max(500).optional(),
  requiresPrescription: Joi.boolean().optional(),
  targetSpeciesCodes: Joi.string().trim().max(100).allow(null, '').optional(),
  isHidden: Joi.boolean().default(false),
  reason: Joi.string().trim().max(500).allow('', null).optional(),
})
  .rename('product_id', 'productId', { ignoreUndefined: true })
  .rename('unit_price', 'unitPrice', { ignoreUndefined: true })
  .rename('original_price', 'originalPrice', { ignoreUndefined: true })
  .rename('unit_name', 'unitName', { ignoreUndefined: true })
  .rename('safety_stock_days', 'safetyStockDays', { ignoreUndefined: true })
  .rename('min_stock_threshold', 'minStockThreshold', { ignoreUndefined: true })
  .rename('requires_prescription', 'requiresPrescription', { ignoreUndefined: true })
  .rename('target_species_codes', 'targetSpeciesCodes', { ignoreUndefined: true })
  .rename('is_hidden', 'isHidden', { ignoreUndefined: true });

export const updateManagerProductSchema = Joi.object({
  productName: Joi.string().trim().min(2).max(250).optional(),
  unitPrice: Joi.number().min(0).precision(2).optional(),
  originalPrice: Joi.number().min(0).precision(2).allow(null, '').optional().messages({
    'number.min': 'Giá gốc / niêm yết không được âm',
  }),
  costPrice: Joi.number().min(0).precision(2).optional(),
  unitName: Joi.string().trim().min(1).max(50).optional(),
  defaultSupplierId: Joi.number().integer().positive().allow(null).optional(),
  leadTimeDays: Joi.number().integer().min(1).max(30).optional(),
  safetyStockDays: Joi.number().integer().min(1).max(60).optional(),
  minStockThreshold: Joi.number().integer().min(0).max(500).optional(),
  requiresPrescription: Joi.boolean().optional(),
  targetSpeciesCodes: Joi.string().trim().max(100).allow(null, '').optional(),
  isHidden: Joi.boolean().optional(),
  reason: Joi.string().trim().max(500).allow('', null).optional(),
})
  .rename('product_name', 'productName', { ignoreUndefined: true })
  .rename('unit_price', 'unitPrice', { ignoreUndefined: true })
  .rename('original_price', 'originalPrice', { ignoreUndefined: true })
  .rename('cost_price', 'costPrice', { ignoreUndefined: true })
  .rename('unit_name', 'unitName', { ignoreUndefined: true })
  .rename('default_supplier_id', 'defaultSupplierId', { ignoreUndefined: true })
  .rename('lead_time_days', 'leadTimeDays', { ignoreUndefined: true })
  .rename('safety_stock_days', 'safetyStockDays', { ignoreUndefined: true })
  .rename('min_stock_threshold', 'minStockThreshold', { ignoreUndefined: true })
  .rename('requires_prescription', 'requiresPrescription', { ignoreUndefined: true })
  .rename('target_species_codes', 'targetSpeciesCodes', { ignoreUndefined: true })
  .rename('is_hidden', 'isHidden', { ignoreUndefined: true });

export const createBatchPurchaseOrdersSchema = Joi.object({
  submitMode: Joi.string().valid('DRAFT', 'SENT').default('SENT'),
  draftConflictMode: Joi.string()
    .valid('MERGE_EXISTING_DRAFT', 'CREATE_NEW')
    .default('MERGE_EXISTING_DRAFT'),
  note: Joi.string().trim().max(1000).allow('', null).optional(),
  batches: Joi.array()
    .items(
      Joi.object({
        supplierId: Joi.number().integer().positive().required().messages({
          'any.required': 'Mã nhà cung cấp là bắt buộc cho từng nhóm gom đơn',
        }),
        expectedDeliveryDate: Joi.string()
          .pattern(/^\d{4}-\d{2}-\d{2}$/)
          .allow(null, '')
          .optional(),
        note: Joi.string().trim().max(1000).allow('', null).optional(),
        items: Joi.array()
          .items(
            Joi.object({
              productId: Joi.number().integer().positive().required(),
              orderedQuantity: Joi.number().integer().min(1).max(10000).required(),
              unitCost: Joi.number().min(0).precision(2).optional(),
              itemNote: Joi.string().trim().max(500).allow('', null).optional(),
            })
          )
          .min(1)
          .required(),
      })
    )
    .min(1)
    .required()
    .messages({
      'array.min': 'Vui lòng chọn ít nhất 1 sản phẩm để gom tạo đơn nhập',
      'any.required': 'Danh sách gom đơn theo NCC (batches) là bắt buộc',
    }),
});
