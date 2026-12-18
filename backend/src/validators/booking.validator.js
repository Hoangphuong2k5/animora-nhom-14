// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

const bookingIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    'number.base': 'ID lịch hẹn phải là số nguyên dương',
  }),
});

const bookingAvailabilityQuerySchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'any.required': 'Vui lòng truyền ngày cần kiểm tra (YYYY-MM-DD)',
  }),
  pet_id: Joi.number().integer().positive().optional(),
  expert_id: Joi.number().integer().positive().optional(),
  service_id: Joi.number().integer().positive().optional(),
  service_ids: Joi.alternatives()
    .try(
      Joi.string().pattern(/^\d+(,\d+)*$/),
      Joi.array().items(Joi.number().integer().positive())
    )
    .optional(),
})
  .rename('petId', 'pet_id', { ignoreUndefined: true })
  .rename('expertId', 'expert_id', { ignoreUndefined: true })
  .rename('serviceId', 'service_id', { ignoreUndefined: true })
  .rename('serviceIds', 'service_ids', { ignoreUndefined: true });

const bookingQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string()
    .valid(
      'HOLDING', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED',
      'HOLD_EXPIRED', 'CANCELLED', 'NO_SHOW', 'NEEDS_REASSIGNMENT',
      'Pending', 'Confirmed', 'InProgress', 'Completed', 'Cancelled', 'Rejected', 'NoShow', 'Holding'
    )
    .optional(),
  pet_id: Joi.number().integer().positive().optional(),
  from_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
})
  .rename('petId', 'pet_id', { ignoreUndefined: true })
  .rename('fromDate', 'from_date', { ignoreUndefined: true })
  .rename('toDate', 'to_date', { ignoreUndefined: true });

const createBookingSchema = Joi.object({
  pet_id: Joi.number().integer().positive().required().messages({
    'any.required': 'Vui lòng chọn thú cưng (pet_id)',
  }),
  service_id: Joi.number().integer().positive().optional(),
  services: Joi.array()
    .items(
      Joi.object({
        service_id: Joi.number().integer().positive().required(),
        is_preferred_staff: Joi.boolean().default(false),
        preferred_staff_user_id: Joi.number().integer().positive().allow(null).optional(),
        quantity: Joi.number().integer().min(1).default(1),
        notes: Joi.string().max(500).allow('', null).optional(),
      })
        .rename('serviceId', 'service_id', { ignoreUndefined: true })
        .rename('isPreferredStaff', 'is_preferred_staff', { ignoreUndefined: true })
        .rename('preferredStaffUserId', 'preferred_staff_user_id', { ignoreUndefined: true })
    )
    .min(1)
    .optional(),
  expert_id: Joi.number().integer().positive().allow(null).optional(),
  preferred_staff_user_id: Joi.number().integer().positive().allow(null).optional(),
  is_preferred_staff: Joi.boolean().default(false),
  scheduled_at: Joi.date().iso().optional(),
  scheduled_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  start_time: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  payment_timing: Joi.string()
    .valid('PREPAID', 'POSTPAID', 'Prepaid', 'Postpaid', 'prepaid', 'postpaid')
    .default('POSTPAID'),
  voucher_code: Joi.string().trim().max(50).allow('', null).optional(),
  customer_note: Joi.string().trim().max(1000).allow('', null).optional(),
})
  .rename('petId', 'pet_id', { ignoreUndefined: true })
  .rename('serviceId', 'service_id', { ignoreUndefined: true })
  .rename('expertId', 'expert_id', { ignoreUndefined: true })
  .rename('preferredStaffUserId', 'preferred_staff_user_id', { ignoreUndefined: true })
  .rename('isPreferredStaff', 'is_preferred_staff', { ignoreUndefined: true })
  .rename('scheduledAt', 'scheduled_at', { ignoreUndefined: true })
  .rename('appointmentAt', 'scheduled_at', { ignoreUndefined: true })
  .rename('scheduledDate', 'scheduled_date', { ignoreUndefined: true })
  .rename('startTime', 'start_time', { ignoreUndefined: true })
  .rename('paymentTiming', 'payment_timing', { ignoreUndefined: true })
  .rename('voucherCode', 'voucher_code', { ignoreUndefined: true })
  .rename('note', 'customer_note', { ignoreUndefined: true })
  .or('service_id', 'services')
  .messages({
    'object.missing': 'Vui lòng chọn ít nhất một dịch vụ (service_id hoặc services)',
  });

const cancelBookingSchema = Joi.object({
  reason: Joi.string().trim().max(1000).allow('', null).optional(),
});

const rescheduleBookingSchema = Joi.object({
  scheduled_at: Joi.date().iso().optional(),
  scheduled_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  start_time: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  reason: Joi.string().trim().max(1000).allow('', null).optional(),
})
  .rename('scheduledAt', 'scheduled_at', { ignoreUndefined: true })
  .rename('appointmentAt', 'scheduled_at', { ignoreUndefined: true })
  .rename('scheduledDate', 'scheduled_date', { ignoreUndefined: true })
  .rename('startTime', 'start_time', { ignoreUndefined: true });

const confirmCashPaymentSchema = Joi.object({
  note: Joi.string().trim().max(500).allow('', null).optional(),
});

const bookingLookupSchema = Joi.object({
  code: Joi.string().trim().min(3).max(50).required().messages({
    'any.required': 'Vui lòng nhập mã đặt lịch',
    'string.empty': 'Vui lòng nhập mã đặt lịch',
  }),
  phone: Joi.string().trim().min(9).max(20).required().messages({
    'any.required': 'Vui lòng nhập số điện thoại đã đăng ký',
    'string.empty': 'Vui lòng nhập số điện thoại đã đăng ký',
  }),
})
  .rename('bookingCode', 'code', { ignoreUndefined: true })
  .rename('phoneNumber', 'phone', { ignoreUndefined: true });

export {
  bookingIdParamSchema,
  bookingAvailabilityQuerySchema,
  bookingQuerySchema,
  createBookingSchema,
  cancelBookingSchema,
  rescheduleBookingSchema,
  confirmCashPaymentSchema,
  bookingLookupSchema,
};

export default {
  bookingIdParamSchema,
  bookingAvailabilityQuerySchema,
  bookingQuerySchema,
  createBookingSchema,
  cancelBookingSchema,
  rescheduleBookingSchema,
  confirmCashPaymentSchema,
  bookingLookupSchema,
};
