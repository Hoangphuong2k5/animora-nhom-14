// Author: ToanNgoDev & Animora Team (Group 14)

import { computeServicePaymentBalance } from '../utils/appointment_payment_guard.js';

/**
 * 📌 CHỖ NÀY LÀM GÌ: Format dữ liệu lịch hẹn từ CSDL Animora v1.5 sang DTO chuẩn
 */
const toBookingDTO = (appointment) => {
  if (!appointment) return null;
  const id = Number(appointment.appointment_id ?? appointment.AppointmentID ?? appointment.id);
  const code = String(appointment.appointment_code ?? appointment.AppointmentCode ?? appointment.code);
  const customerId = Number(appointment.customer_id ?? appointment.CustomerID);
  const petId = Number(appointment.pet_id ?? appointment.PetID);
  const rawStatus = String(appointment.appointment_status ?? appointment.AppointmentStatus ?? appointment.status ?? 'HOLDING');
  const status = rawStatus;
  const paymentTiming = String(appointment.payment_timing ?? appointment.PaymentTiming ?? appointment.paymentTiming ?? 'Postpaid');
  const paymentStatus = String(appointment.payment_status ?? appointment.PaymentStatus ?? appointment.paymentStatus ?? 'UNPAID');

  const totalAmount = Number(appointment.final_total_amount ?? appointment.finalTotalAmount ?? appointment.TotalAmount ?? appointment.total_amount ?? 0);
  const subtotal = Number(appointment.subtotal_amount ?? appointment.subtotalAmount ?? 0);
  const surcharge = Number(appointment.preferred_surcharge_total ?? appointment.preferredSurchargeTotal ?? 0);
  const voucherDiscount = Number(appointment.voucher_discount_amount ?? appointment.voucherDiscountAmount ?? 0);
  const balanceInfo = computeServicePaymentBalance({
    final_total_amount: totalAmount,
    paid_amount: appointment.paid_amount ?? appointment.paidAmount ?? 0,
    refunded_amount: appointment.refunded_amount ?? appointment.refundedAmount ?? 0,
    payment_timing: paymentTiming,
    payment_status: paymentStatus,
    appointment_status: status,
    weight_adjustment_delta: appointment.weight_adjustment_delta ?? appointment.weightAdjustmentDelta ?? 0,
  });
  const resolvedPaidAmount = balanceInfo.paidAmount;
  const serviceBalanceDue = balanceInfo.balanceDue;
  const serviceRefundDue = balanceInfo.overpaidRefundDue;

  const scheduledDateStr = appointment.scheduled_date_str ?? appointment.scheduled_date ?? null;
  const startTimeStr = appointment.start_time_str ?? appointment.start_time ?? null;
  const endTimeStr = appointment.end_time_str ?? appointment.end_time ?? null;

  return Object.freeze({
    id,
    appointment_id: id,
    appointmentId: id,
    code,
    appointment_code: code,
    appointmentCode: code,
    customer_id: customerId,
    customerId,
    pet_id: petId,
    petId,
    booking_channel: appointment.booking_channel ?? 'ONLINE',
    bookingChannel: appointment.booking_channel ?? 'ONLINE',
    counter_mode: appointment.counter_mode ?? 'NONE',
    counterMode: appointment.counter_mode ?? 'NONE',

    // Thời gian
    scheduled_date: scheduledDateStr,
    scheduledDate: scheduledDateStr,
    start_time: startTimeStr,
    startTime: startTimeStr,
    end_time: endTimeStr,
    endTime: endTimeStr,
    scheduled_at: appointment.scheduled_at ?? appointment.AppointmentAt ?? null,
    scheduledAt: appointment.scheduled_at ?? appointment.AppointmentAt ?? null,
    end_at: appointment.end_at ?? appointment.AppointmentEndAt ?? null,
    endAt: appointment.end_at ?? appointment.AppointmentEndAt ?? null,
    total_duration_minutes: Number(appointment.total_duration_minutes ?? appointment.totalDurationMinutes ?? 30),
    totalDurationMinutes: Number(appointment.total_duration_minutes ?? appointment.totalDurationMinutes ?? 30),
    hold_expires_at: appointment.hold_expires_at ?? appointment.holdExpiresAt ?? null,
    holdExpiresAt: appointment.hold_expires_at ?? appointment.holdExpiresAt ?? null,

    // Trạng thái
    status,
    appointment_status: status.toUpperCase(),
    appointmentStatus: status,
    payment_timing: paymentTiming,
    paymentTiming,
    payment_status: paymentStatus.toUpperCase(),
    paymentStatus,

    // Tài chính
    subtotal_amount: subtotal,
    subtotalAmount: subtotal,
    preferred_surcharge_total: surcharge,
    preferredSurchargeTotal: surcharge,
    voucher_discount_amount: voucherDiscount,
    voucherDiscountAmount: voucherDiscount,
    emergency_discount_amount: Number(appointment.emergency_discount_amount ?? 0),
    emergencyDiscountAmount: Number(appointment.emergency_discount_amount ?? 0),
    weight_adjustment_delta: Number(appointment.weight_adjustment_delta ?? 0),
    weightAdjustmentDelta: Number(appointment.weight_adjustment_delta ?? 0),
    booked_weight_kg:
      appointment.booked_weight_kg !== null && appointment.booked_weight_kg !== undefined
        ? Number(appointment.booked_weight_kg)
        : null,
    counter_actual_weight_kg:
      appointment.counter_actual_weight_kg !== null && appointment.counter_actual_weight_kg !== undefined
        ? Number(appointment.counter_actual_weight_kg)
        : null,
    voucher_id: appointment.voucher_id ? Number(appointment.voucher_id) : null,
    voucher_code: appointment.voucher_code ?? null,
    voucherCode: appointment.voucher_code ?? null,
    final_total_amount: totalAmount,
    finalTotalAmount: totalAmount,
    total_amount: totalAmount,
    totalAmount,
    paid_amount: resolvedPaidAmount,
    paidAmount: resolvedPaidAmount,
    service_balance_due: serviceBalanceDue,
    serviceBalanceDue,
    service_refund_due: serviceRefundDue,
    serviceRefundDue,
    cancellation_fee: Number(appointment.cancellation_fee ?? 0),
    cancellationFee: Number(appointment.cancellation_fee ?? 0),
    refunded_amount: Number(appointment.refunded_amount ?? 0),
    refundedAmount: Number(appointment.refunded_amount ?? 0),

    // Check-in & Dời trễ
    checked_in_at: appointment.checked_in_at ?? null,
    checkedInAt: appointment.checked_in_at ?? null,
    delayed_30m_count: Number(appointment.delayed_30m_count ?? 0),
    delayed30mCount: Number(appointment.delayed_30m_count ?? 0),
    delayed_30m_at: appointment.delayed_30m_at ?? null,

    // Ghi chú & Huỷ
    customer_note: appointment.customer_note ?? appointment.CustomerNote ?? null,
    customerNote: appointment.customer_note ?? appointment.CustomerNote ?? null,
    internal_note: appointment.internal_note ?? appointment.InternalNote ?? null,
    cancelled_at: appointment.cancelled_at ?? appointment.CancelledAt ?? null,
    cancel_reason: appointment.cancel_reason ?? appointment.cancelReason ?? null,

    created_at: appointment.created_at ?? appointment.CreatedAt ?? null,
    updated_at: appointment.updated_at ?? appointment.UpdatedAt ?? null,

    pet: appointment.pet
      ? {
          id: Number(appointment.pet.pet_id ?? appointment.pet.PetID ?? appointment.pet.id),
          name: appointment.pet.pet_name ?? appointment.pet.PetName ?? appointment.pet.name,
          species_name: appointment.pet.species_name ?? null,
          breed_name: appointment.pet.breed_name ?? null,
          weight_kg: appointment.pet.weight_kg !== null && appointment.pet.weight_kg !== undefined ? Number(appointment.pet.weight_kg) : null,
        }
      : undefined,
    customer: appointment.customer
      ? {
          id: Number(appointment.customer.customer_id ?? appointment.customer.CustomerID ?? appointment.customer.id),
          user_id: Number(appointment.customer.user_id ?? appointment.customer.UserID),
          full_name: appointment.customer.full_name ?? appointment.customer.FullName,
          phone_number: appointment.customer.phone_number ?? appointment.customer.phone ?? null,
        }
      : undefined,
    services: Array.isArray(appointment.services || appointment.items)
      ? (appointment.services || appointment.items).map((item) => ({
          id: Number(item.appointment_item_id ?? item.id),
          item_id: Number(item.appointment_item_id ?? item.id),
          appointment_item_id: Number(item.appointment_item_id ?? item.id),
          service_id: Number(item.service_id ?? item.ServiceID),
          service_name: item.service_name ?? item.ServiceName ?? null,
          service_code: item.service_code ?? null,
          service_kind: item.service_kind ?? null,
          sequence_order: Number(item.sequence_order ?? 1),
          assigned_staff_user_id: Number(item.assigned_staff_user_id ?? item.EmployeeID),
          staff_name: item.staff_name ?? item.employee_name ?? null,
          staff_code: item.staff_code ?? null,
          is_preferred_staff: Boolean(item.is_preferred_staff),
          isPreferredStaff: Boolean(item.is_preferred_staff),
          preferred_staff_surcharge: Number(item.preferred_staff_surcharge ?? 0),
          base_price_snapshot: Number(item.base_price_snapshot ?? item.unit_price ?? item.UnitPrice ?? 0),
          line_final_amount: Number(item.line_final_amount ?? item.total_price ?? item.base_price_snapshot ?? 0),
          item_start_time: item.item_start_time_str ?? item.item_start_time ?? null,
          item_end_time: item.item_end_time_str ?? item.item_end_time ?? null,
          duration_minutes: Number(item.duration_minutes ?? 30),
          item_status: item.item_status ?? 'WAITING',
          care_step_stage: item.care_step_stage ? Number(item.care_step_stage) : null,
        }))
      : [],
    medical_record: appointment.medical_record
      ? {
          medical_record_id: Number(appointment.medical_record.medical_record_id),
          record_code: appointment.medical_record.record_code,
          doctor_user_id: Number(appointment.medical_record.doctor_user_id),
          doctor_name: appointment.medical_record.doctor_name ?? null,
          visit_date: appointment.medical_record.visit_date ?? null,
          subjective_symptoms: appointment.medical_record.subjective_symptoms ?? null,
          objective_findings: appointment.medical_record.objective_findings ?? null,
          actual_weight_kg:
            appointment.medical_record.actual_weight_kg !== null &&
            appointment.medical_record.actual_weight_kg !== undefined
              ? Number(appointment.medical_record.actual_weight_kg)
              : null,
          temperature_c:
            appointment.medical_record.temperature_c !== null &&
            appointment.medical_record.temperature_c !== undefined
              ? Number(appointment.medical_record.temperature_c)
              : null,
          assessment_diagnosis: appointment.medical_record.assessment_diagnosis,
          severity_level: appointment.medical_record.severity_level,
          plan_treatment: appointment.medical_record.plan_treatment ?? null,
          doctor_advice: appointment.medical_record.doctor_advice ?? null,
          care_notes_for_staff: appointment.medical_record.care_notes_for_staff ?? null,
          follow_up_date: appointment.medical_record.follow_up_date ?? null,
          created_at: appointment.medical_record.created_at ?? null,
        }
      : null,
    prescriptions: Array.isArray(appointment.prescriptions)
      ? appointment.prescriptions.map((rx) => ({
          prescription_id: Number(rx.prescription_id),
          prescription_code: rx.prescription_code,
          medical_record_id: rx.medical_record_id ? Number(rx.medical_record_id) : null,
          appointment_id: rx.appointment_id ? Number(rx.appointment_id) : null,
          doctor_user_id: Number(rx.doctor_user_id),
          doctor_name: rx.doctor_name ?? null,
          prescribed_date: rx.prescribed_date ?? null,
          diagnosis: rx.diagnosis ?? null,
          severity_level: rx.severity_level,
          max_refills: Number(rx.max_refills ?? 0),
          used_refills: Number(rx.used_refills ?? 0),
          prescription_status: rx.prescription_status,
          counter_payment_status: rx.counter_payment_status ?? 'NONE',
          counter_paid_at: rx.counter_paid_at ?? null,
          notes: rx.notes ?? null,
          total_amount: Number(
            rx.total_amount ??
              (Array.isArray(rx.items)
                ? rx.items.reduce((sum, it) => sum + Number(it.line_total ?? 0), 0)
                : 0)
          ),
          items: Array.isArray(rx.items)
            ? rx.items.map((it) => ({
                prescription_item_id: Number(it.prescription_item_id),
                product_id: Number(it.product_id),
                product_code: it.product_code ?? null,
                product_name: it.product_name,
                unit: it.unit ?? null,
                quantity: Number(it.quantity ?? 1),
                dosage: it.dosage,
                duration_days:
                  it.duration_days !== null && it.duration_days !== undefined
                    ? Number(it.duration_days)
                    : null,
                unit_price_snapshot: Number(it.unit_price_snapshot ?? 0),
                instructions: it.instructions ?? null,
                line_total: Number(it.line_total ?? 0),
              }))
            : [],
        }))
      : [],
    invoice: appointment.invoice
      ? {
          invoice_id: Number(appointment.invoice.invoice_id),
          invoice_code: appointment.invoice.invoice_code,
          service_total: Number(appointment.invoice.service_total ?? 0),
          prescription_total: Number(appointment.invoice.prescription_total ?? 0),
          discount_total: Number(appointment.invoice.discount_total ?? 0),
          grand_total: Number(appointment.invoice.grand_total ?? 0),
          issued_at: appointment.invoice.issued_at ?? null,
          notes: appointment.invoice.notes ?? null,
        }
      : null,
    review: appointment.review
      ? {
          review_id: Number(appointment.review.review_id ?? appointment.review.id),
          rating: Number(appointment.review.rating ?? 5),
          comment: appointment.review.comment ?? null,
          review_status: appointment.review.review_status ?? 'PUBLISHED',
          is_reported: Boolean(appointment.review.is_reported),
          created_at: appointment.review.created_at ?? null,
        }
      : appointment.service_review_id
        ? {
            review_id: Number(appointment.service_review_id),
            rating: Number(appointment.service_review_rating ?? 5),
            comment: appointment.service_review_comment ?? null,
            review_status: appointment.service_review_status ?? 'PUBLISHED',
            is_reported: Boolean(appointment.service_review_is_reported),
            created_at: appointment.service_review_created_at ?? null,
          }
        : null,
  });
};

/**
 * 📌 CHỖ NÀY LÀM GÌ: Format dữ liệu thanh toán từ CSDL Animora v1.5 sang DTO chuẩn
 */
const toPaymentDTO = (payment) => {
  if (!payment) return null;
  const id = Number(payment.payment_id ?? payment.PaymentID ?? payment.id);
  const paymentCode = String(payment.payment_code ?? payment.PaymentCode ?? payment.code ?? '');
  const customerId = Number(payment.customer_id ?? payment.CustomerID ?? 0);
  const appointmentId = payment.appointment_id ?? payment.AppointmentID ? Number(payment.appointment_id ?? payment.AppointmentID) : null;
  const prescriptionId = payment.prescription_id ?? payment.PrescriptionID ? Number(payment.prescription_id ?? payment.PrescriptionID) : null;
  const amount = Number(payment.amount ?? payment.Amount ?? 0);
  const method = String(payment.payment_method ?? payment.PaymentMethod ?? payment.MethodCode ?? 'CASH');
  const status = String(payment.PaymentStatus ?? payment.payment_tx_status ?? payment.status ?? 'Pending');

  return Object.freeze({
    id,
    PaymentID: id,
    payment_id: id,
    payment_code: paymentCode,
    PaymentCode: paymentCode,
    customer_id: customerId,
    CustomerID: customerId,
    appointment_id: appointmentId,
    AppointmentID: appointmentId,
    prescription_id: prescriptionId,
    order_id: appointmentId, // Alias cho test/legacy
    payment_method: method,
    payment_method_id: Number(payment.payment_method_id ?? payment.PaymentMethodID ?? 1),
    method_code: method,
    method_name: method,
    amount,
    Amount: amount,
    status,
    payment_status: status.toUpperCase(),
    PaymentStatus: status,
    transaction_direction: payment.transaction_direction ?? 'SERVICE_CHARGE',
    paid_at: payment.paid_at ?? payment.PaidAt ?? null,
    created_at: payment.created_at ?? payment.CreatedAt ?? null,
  });
};

export { toBookingDTO, toPaymentDTO };
export default { toBookingDTO, toPaymentDTO };
