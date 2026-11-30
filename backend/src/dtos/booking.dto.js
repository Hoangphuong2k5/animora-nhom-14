// Author: ToanNgoDev & Animora Team (Group 14)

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
  const paidAmount = Number(appointment.paid_amount ?? appointment.paidAmount ?? 0);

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
    scheduled_date: appointment.scheduled_date ?? null,
    scheduledDate: appointment.scheduled_date ?? null,
    start_time: appointment.start_time ?? null,
    startTime: appointment.start_time ?? null,
    end_time: appointment.end_time ?? null,
    endTime: appointment.end_time ?? null,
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
    voucher_id: appointment.voucher_id ? Number(appointment.voucher_id) : null,
    voucher_code: appointment.voucher_code ?? null,
    voucherCode: appointment.voucher_code ?? null,
    final_total_amount: totalAmount,
    finalTotalAmount: totalAmount,
    total_amount: totalAmount,
    totalAmount,
    paid_amount: paidAmount,
    paidAmount,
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
          item_start_time: item.item_start_time ?? null,
          item_end_time: item.item_end_time ?? null,
          duration_minutes: Number(item.duration_minutes ?? 30),
          item_status: item.item_status ?? 'WAITING',
          care_step_stage: item.care_step_stage ? Number(item.care_step_stage) : null,
        }))
      : [],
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
