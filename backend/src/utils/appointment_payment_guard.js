import ApiError from './ApiError.js';

/**
 * Tính toán số dư dịch vụ còn thiếu và xác định ca có bắt buộc thu bổ sung trước khi hoàn thành hay không.
 * Quy tắc Animora v1.5:
 * - Đơn Trả trước (PREPAID) khi tăng cân tại quầy làm tổng tiền > paid_amount bắt buộc phải thu bù phần chênh lệch trước khi hoàn tất bàn giao.
 * - Đơn Trả sau (POSTPAID) thanh toán 1 lần tại quầy sau khi hoàn tất dịch vụ theo giá mới.
 * @param {Record<string, unknown> | null | undefined} appointment
 */
export function computeServicePaymentBalance(appointment) {
  if (!appointment || appointment.final_total_amount === undefined || appointment.final_total_amount === null) {
    return {
      finalTotal: 0,
      paidAmount: 0,
      refundedAmount: 0,
      balanceDue: 0,
      overpaidRefundDue: 0,
      weightDelta: 0,
      paymentTiming: 'POSTPAID',
      paymentStatus: 'UNPAID',
      requiresAdditionalPaymentBeforeCompletion: false,
    };
  }

  const finalTotal = Number(appointment.final_total_amount || 0);
  const paymentTiming = String(appointment.payment_timing || 'POSTPAID').toUpperCase();
  const paymentStatus = String(appointment.payment_status || 'UNPAID').toUpperCase();
  const apptStatus = String(appointment.appointment_status || '').toUpperCase();
  const rawPaid = Number(appointment.paid_amount ?? 0);
  const paidAmount = paymentStatus === 'PAID' && rawPaid === 0 ? finalTotal : rawPaid;
  const refundedAmount = Math.max(0, Number(appointment.refunded_amount ?? 0));
  const balanceDue = Math.max(0, finalTotal - paidAmount);
  const isInactive = ['CANCELLED', 'HOLD_EXPIRED', 'NO_SHOW'].includes(apptStatus);
  const overpaidRefundDue =
    !isInactive && paidAmount > 0
      ? Math.max(0, Math.round((paidAmount - refundedAmount - finalTotal) * 100) / 100)
      : 0;
  const weightDelta = Number(appointment.weight_adjustment_delta ?? 0);

  const requiresAdditionalPaymentBeforeCompletion =
    paymentTiming === 'PREPAID' && balanceDue > 0;

  return {
    finalTotal,
    paidAmount,
    refundedAmount,
    balanceDue,
    overpaidRefundDue,
    weightDelta,
    paymentTiming,
    paymentStatus,
    requiresAdditionalPaymentBeforeCompletion,
  };
}

/**
 * Chặn hoàn thành bước cuối (NVCS bước 4 / BS hoàn tất ca khám) nếu đơn trả trước còn thiếu phụ thu cân nặng.
 * @param {Record<string, unknown> | null | undefined} appointment
 */
export function assertPaidEnoughBeforeCompletion(appointment) {
  const info = computeServicePaymentBalance(appointment);
  if (!info.requiresAdditionalPaymentBeforeCompletion) return info;

  const formattedDue = info.balanceDue.toLocaleString('vi-VN');
  const bookedW = appointment?.booked_weight_kg;
  const actualW = appointment?.counter_actual_weight_kg;
  const weightHint =
    bookedW != null && actualW != null
      ? ` (cân nặng ${Number(bookedW)}kg → ${Number(actualW)}kg)`
      : '';

  throw new ApiError(
    409,
    `Khách chưa thanh toán bổ sung ${formattedDue}đ do thay đổi giá${weightHint}. Vui lòng báo Lễ tân thu bù tại quầy trước khi hoàn thành ca!`,
    'ADDITIONAL_PAYMENT_REQUIRED'
  );
}
