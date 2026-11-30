// Author: ToanNgoDev & Animora Team (Group 14)
import { EntitySchema } from 'typeorm';

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.appointments (Tầng 5 - CSDL Animora v1.5)
 * Bảng lịch hẹn trung tâm phục vụ cả kênh Online và Tại quầy
 */
export const AppointmentEntity = new EntitySchema({
  name: 'Appointment',
  tableName: 'appointments',
  columns: {
    appointment_id: { type: 'bigint', primary: true, generated: 'increment' },
    appointment_code: { type: 'nvarchar', length: 30, unique: true, nullable: false },
    customer_id: { type: 'bigint', nullable: false },
    pet_id: { type: 'bigint', nullable: false },
    booking_channel: { type: 'nvarchar', length: 15, nullable: false }, // ONLINE | COUNTER
    counter_mode: { type: 'nvarchar', length: 20, default: 'NONE' }, // NONE | WALK_IN_NOW | APPOINTMENT_SCHEDULED
    created_by_user_id: { type: 'bigint', nullable: false },

    // Thời gian hẹn
    scheduled_date: { type: 'date', nullable: false },
    start_time: { type: 'time', nullable: false },
    end_time: { type: 'time', nullable: false },
    scheduled_at: { type: 'datetime2', precision: 0, nullable: false },
    end_at: { type: 'datetime2', precision: 0, nullable: false },
    total_duration_minutes: { type: 'int', nullable: false },
    hold_expires_at: { type: 'datetime2', precision: 0, nullable: true }, // +10 phút cho đơn Online trả trước

    // 2 trường trạng thái độc lập
    appointment_status: { type: 'nvarchar', length: 25, nullable: false }, // HOLD | CONFIRMED | ARRIVED | IN_PROGRESS | COMPLETED | CANCELLED | NO_SHOW
    payment_timing: { type: 'nvarchar', length: 15, nullable: false }, // PREPAID | POSTPAID
    payment_status: { type: 'nvarchar', length: 20, default: 'UNPAID' }, // UNPAID | PAID | PARTIAL_FEE | REFUNDED

    // Check-in, dời trễ & không đến
    checked_in_at: { type: 'datetime2', precision: 0, nullable: true },
    checked_in_by_user_id: { type: 'bigint', nullable: true },
    delayed_30m_count: { type: 'int', default: 0 },
    delayed_30m_at: { type: 'datetime2', precision: 0, nullable: true },
    delayed_30m_by_user_id: { type: 'bigint', nullable: true },
    reschedule_count: { type: 'int', default: 0 },
    no_show_marked_at: { type: 'datetime2', precision: 0, nullable: true },
    no_show_reverted_at: { type: 'datetime2', precision: 0, nullable: true },
    no_show_reverted_by: { type: 'bigint', nullable: true },
    no_show_revert_reason: { type: 'nvarchar', length: 500, nullable: true },

    // Cân thực tế tại quầy LT
    booked_weight_kg: { type: 'decimal', precision: 6, scale: 2, nullable: true },
    counter_actual_weight_kg: { type: 'decimal', precision: 6, scale: 2, nullable: true },
    counter_weighed_by: { type: 'bigint', nullable: true },
    counter_weighed_at: { type: 'datetime2', precision: 0, nullable: true },

    // Tài chính snapshot
    subtotal_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    preferred_surcharge_total: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    voucher_id: { type: 'bigint', nullable: true },
    user_voucher_id: { type: 'bigint', nullable: true },
    voucher_discount_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    emergency_discount_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    weight_adjustment_delta: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    final_total_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    paid_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    cancellation_fee: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    refunded_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },

    // Hủy lịch
    cancelled_at: { type: 'datetime2', precision: 0, nullable: true },
    cancelled_by_user_id: { type: 'bigint', nullable: true },
    cancel_source: { type: 'nvarchar', length: 35, nullable: true },
    cancel_reason: { type: 'nvarchar', length: 500, nullable: true },

    customer_note: { type: 'nvarchar', length: 1000, nullable: true },
    internal_note: { type: 'nvarchar', length: 1000, nullable: true },
    row_version: { type: 'int', default: 1 },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.appointment_items (Tầng 6 - CSDL Animora v1.5)
 * Từng dòng dịch vụ nối tiếp trong ca hẹn
 */
export const AppointmentItemEntity = new EntitySchema({
  name: 'AppointmentItem',
  tableName: 'appointment_items',
  columns: {
    appointment_item_id: { type: 'bigint', primary: true, generated: 'increment' },
    appointment_id: { type: 'bigint', nullable: false },
    service_id: { type: 'int', nullable: false },
    sequence_order: { type: 'tinyint', nullable: false },
    assigned_staff_user_id: { type: 'bigint', nullable: false },

    is_preferred_staff: { type: 'bit', default: false },
    preferred_staff_surcharge: { type: 'decimal', precision: 15, scale: 2, default: 0 },
    is_preferred_surcharge_waived: { type: 'bit', default: false },
    emergency_discount_amount: { type: 'decimal', precision: 15, scale: 2, default: 0 },

    booked_weight_tier_id: { type: 'int', nullable: true },
    base_price_snapshot: { type: 'decimal', precision: 15, scale: 2, nullable: false },
    adjusted_weight_tier_id: { type: 'int', nullable: true },
    adjusted_base_price: { type: 'decimal', precision: 15, scale: 2, nullable: true },
    line_final_amount: { type: 'decimal', precision: 15, scale: 2, nullable: false },

    item_start_time: { type: 'time', nullable: false },
    item_end_time: { type: 'time', nullable: false },
    duration_minutes: { type: 'int', nullable: false },
    item_status: { type: 'nvarchar', length: 20, default: 'WAITING' }, // WAITING | IN_PROGRESS | COMPLETED | CANCELLED
    care_step_stage: { type: 'tinyint', nullable: true }, // 1..4 cho CARE
    started_at: { type: 'datetime2', precision: 0, nullable: true },
    completed_at: { type: 'datetime2', precision: 0, nullable: true },
    completion_idempotency_key: { type: 'nvarchar', length: 120, nullable: true },
    cancelled_reason: { type: 'nvarchar', length: 300, nullable: true },
    staff_notes: { type: 'nvarchar', length: 1000, nullable: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.appointment_care_step_logs (Tầng 6 - CSDL Animora v1.5)
 * Nhật ký tiến trình 4 bước của NVCS
 */
export const AppointmentCareStepLogEntity = new EntitySchema({
  name: 'AppointmentCareStepLog',
  tableName: 'appointment_care_step_logs',
  columns: {
    care_step_log_id: { type: 'bigint', primary: true, generated: 'increment' },
    appointment_item_id: { type: 'bigint', nullable: false },
    step_stage: { type: 'tinyint', nullable: false }, // 1: Tiếp nhận | 2: Đang làm | 3: Hoàn thiện | 4: Bàn giao
    step_label: { type: 'nvarchar', length: 100, nullable: false },
    pet_condition_note: { type: 'nvarchar', length: 1000, nullable: true },
    photo_urls: { type: 'nvarchar', length: 'MAX', nullable: true },
    recorded_by_user_id: { type: 'bigint', nullable: false },
    recorded_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.appointment_payments (Tầng 7 - CSDL Animora v1.5)
 */
export const AppointmentPaymentEntity = new EntitySchema({
  name: 'AppointmentPayment',
  tableName: 'appointment_payments',
  columns: {
    payment_id: { type: 'bigint', primary: true, generated: 'increment' },
    payment_code: { type: 'nvarchar', length: 40, unique: true, nullable: false },
    appointment_id: { type: 'bigint', nullable: false },
    prescription_id: { type: 'bigint', nullable: true },
    transaction_direction: { type: 'nvarchar', length: 30, nullable: false }, // SERVICE_CHARGE | WEIGHT_TOPUP | REFUND | PRESCRIPTION_COUNTER_SALE
    payment_method: { type: 'nvarchar', length: 25, nullable: false }, // CASH | BANK_TRANSFER | VNPAY | PAYOS
    amount: { type: 'decimal', precision: 15, scale: 2, nullable: false },
    payment_tx_status: { type: 'nvarchar', length: 20, default: 'PENDING' }, // PENDING | SUCCESS | FAILED | CANCELLED
    gateway_transaction_ref: { type: 'nvarchar', length: 150, nullable: true },
    idempotency_key: { type: 'nvarchar', length: 120, nullable: true },
    operator_user_id: { type: 'bigint', nullable: true },
    reason: { type: 'nvarchar', length: 500, nullable: true },
    paid_at: { type: 'datetime2', precision: 0, nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

// Alias tương thích ngược
export const BookingEntity = AppointmentEntity;
export const AppointmentServiceEntity = AppointmentItemEntity;
export const AppointmentAssignmentEntity = AppointmentItemEntity;
export const AppointmentStatusHistoryEntity = AppointmentItemEntity;
export const AppointmentChangeRequestEntity = AppointmentItemEntity;
export const ServiceExecutionRecordEntity = AppointmentCareStepLogEntity;
export const PaymentMethodEntity = AppointmentPaymentEntity;
export const PaymentEntity = AppointmentPaymentEntity;
export const RefundEntity = AppointmentPaymentEntity;

export default {
  AppointmentEntity,
  AppointmentItemEntity,
  AppointmentCareStepLogEntity,
  AppointmentPaymentEntity,
  BookingEntity,
  AppointmentServiceEntity,
  AppointmentAssignmentEntity,
  AppointmentStatusHistoryEntity,
  AppointmentChangeRequestEntity,
  ServiceExecutionRecordEntity,
  PaymentMethodEntity,
  PaymentEntity,
  RefundEntity,
};
