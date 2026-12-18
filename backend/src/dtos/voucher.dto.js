// Author: ToanNgoDev & Animora Team (Group 14)

function computeEffectiveVoucherStatus(voucher, now = new Date()) {
  const usedCount = Number(voucher.used_count ?? voucher.UsedCount ?? 0);
  const usageLimit =
    voucher.usage_limit !== null && voucher.usage_limit !== undefined
      ? Number(voucher.usage_limit)
      : voucher.UsageLimit !== null && voucher.UsageLimit !== undefined
        ? Number(voucher.UsageLimit)
        : null;

  if (usageLimit !== null && usedCount >= usageLimit) {
    return 'exhausted';
  }

  const endAt = voucher.end_at ?? voucher.EndAt ? new Date(voucher.end_at ?? voucher.EndAt) : null;
  if (endAt && !Number.isNaN(endAt.getTime()) && endAt.getTime() < now.getTime()) {
    return 'expired';
  }

  const startAt = voucher.start_at ?? voucher.StartAt ? new Date(voucher.start_at ?? voucher.StartAt) : null;
  if (startAt && !Number.isNaN(startAt.getTime()) && startAt.getTime() > now.getTime()) {
    const isActive = voucher.is_active !== undefined ? Boolean(voucher.is_active) : Boolean(voucher.IsActive);
    return isActive ? 'upcoming' : 'paused';
  }

  const isActive = voucher.is_active !== undefined ? Boolean(voucher.is_active) : Boolean(voucher.IsActive);
  return isActive ? 'active' : 'paused';
}

function toVoucherDTO(voucher, now = new Date()) {
  if (!voucher) return null;
  const id = Number(voucher.voucher_id ?? voucher.VoucherID ?? voucher.id);
  const code = voucher.voucher_code ?? voucher.VoucherCode ?? voucher.code;
  const name = voucher.voucher_name ?? voucher.VoucherName ?? voucher.name;
  const discountType = voucher.discount_type ?? voucher.DiscountType;
  const discountValue = Number(voucher.discount_value ?? voucher.DiscountValue ?? 0);
  const maxDiscount =
    voucher.max_discount_amount !== null && voucher.max_discount_amount !== undefined
      ? Number(voucher.max_discount_amount)
      : voucher.MaximumDiscountAmount !== null && voucher.MaximumDiscountAmount !== undefined
        ? Number(voucher.MaximumDiscountAmount)
        : null;
  const minOrder = Number(voucher.min_order_amount ?? voucher.MinimumOrderAmount ?? 0);
  const startAt = voucher.start_at ?? voucher.StartAt;
  const endAt = voucher.end_at ?? voucher.EndAt;
  const usageLimit =
    voucher.usage_limit !== null && voucher.usage_limit !== undefined
      ? Number(voucher.usage_limit)
      : voucher.UsageLimit !== null && voucher.UsageLimit !== undefined
        ? Number(voucher.UsageLimit)
        : null;
  const usedCount = Number(voucher.used_count ?? voucher.UsedCount ?? 0);
  const isActive = voucher.is_active !== undefined ? Boolean(voucher.is_active) : Boolean(voucher.IsActive);
  const rawScopeUpper = String(
    voucher.voucher_scope ?? voucher.VoucherScope ?? voucher.voucherScope ?? voucher.applicableScope ?? 'SHOP'
  )
    .trim()
    .toUpperCase();
  const scope = rawScopeUpper.toLowerCase();

  return {
    id,
    voucher_id: id,
    voucherId: id,
    code,
    voucher_code: code,
    voucherCode: code,
    name,
    voucher_name: name,
    voucherName: name,
    scope,
    voucher_scope: rawScopeUpper,
    voucherScope: rawScopeUpper,
    discountType,
    discount_type: discountType,
    discountValue,
    discount_value: discountValue,
    maxDiscount,
    max_discount_amount: maxDiscount,
    maximumDiscountAmount: maxDiscount,
    minOrderValue: minOrder,
    min_order_amount: minOrder,
    minimumOrderAmount: minOrder,
    startAt,
    start_at: startAt,
    endAt,
    end_at: endAt,
    usageLimit,
    usage_limit: usageLimit,
    usedCount,
    used_count: usedCount,
    isActive,
    is_active: isActive,
    is_emergency_comp: Boolean(voucher.is_emergency_comp),
    isEmergencyComp: Boolean(voucher.is_emergency_comp),
    target_customer_phone: voucher.target_customer_phone || null,
    targetCustomerPhone: voucher.target_customer_phone || null,
    source_booking_code: voucher.source_booking_code || null,
    sourceBookingCode: voucher.source_booking_code || null,
    effectiveStatus: computeEffectiveVoucherStatus(voucher, now),
    applicableScope: scope,
    created_at: voucher.created_at ?? voucher.CreatedAt,
    user_voucher_id: voucher.user_voucher_id ? Number(voucher.user_voucher_id) : undefined,
    voucher_status: voucher.voucher_status || undefined,
  };
}

function toVoucherUsageDTO(history) {
  if (!history) return null;
  return {
    id: Number(history.user_voucher_id ?? history.VoucherUsageHistoryID ?? history.id),
    voucherId: Number(history.voucher_id ?? history.VoucherID),
    customerId: Number(history.customer_id ?? history.CustomerID),
    voucher_status: history.voucher_status ?? history.UsageStatus,
    usageStatus: history.UsageStatus ?? history.voucher_status,
    saved_at: history.saved_at ?? history.UsedAt,
  };
}

export { toVoucherDTO, toVoucherUsageDTO, computeEffectiveVoucherStatus };
export default { toVoucherDTO, toVoucherUsageDTO, computeEffectiveVoucherStatus };
