export interface AutoApplyVoucherCandidate {
  code: string;
  eligible: boolean;
  previewDiscount: number;
  isEmergencyComp?: boolean;
}

export type AutoApplyDecision =
  | { type: 'noop' }
  | { type: 'clear' }
  | { type: 'apply'; code: string; fallbackCodes: string[] };

/**
 * Quyết định hành động tự động áp dụng voucher tốt nhất:
 * - Tôn trọng lựa chọn người dùng (đã bấm Gỡ hoặc tự chọn mã khác).
 * - Khi đang dùng mã tự động áp dụng, tự nâng cấp nếu đơn tăng giúp mở khóa mã giảm sâu hơn,
 *   hoặc tự chuyển/gỡ nếu đơn giảm khiến mã hiện tại không còn đủ điều kiện.
 */
export function resolveAutoApplyVoucherDecision(params: {
  enabled: boolean;
  canQuery: boolean;
  subtotal: number;
  userDismissed: boolean;
  appliedCouponCode?: string | null;
  autoAppliedCode?: string | null;
  rankedCandidates: AutoApplyVoucherCandidate[];
}): AutoApplyDecision {
  const {
    enabled,
    canQuery,
    subtotal,
    userDismissed,
    appliedCouponCode,
    autoAppliedCode,
    rankedCandidates,
  } = params;

  if (!enabled || !canQuery || subtotal <= 0 || userDismissed) {
    return { type: 'noop' };
  }

  const currentUpper = (appliedCouponCode || '').trim().toUpperCase();
  const autoUpper = (autoAppliedCode || '').trim().toUpperCase();
  const isManagingAutoApplied = Boolean(
    currentUpper && autoUpper && currentUpper === autoUpper
  );

  // Người dùng đang áp dụng mã thủ công -> giữ nguyên, không ghi đè
  if (currentUpper && !isManagingAutoApplied) {
    return { type: 'noop' };
  }

  const eligibleList = rankedCandidates.filter((c) => c.eligible);
  const best = eligibleList[0] ?? null;

  if (!best) {
    return isManagingAutoApplied ? { type: 'clear' } : { type: 'noop' };
  }

  const bestUpper = best.code.trim().toUpperCase();
  if (isManagingAutoApplied) {
    const currentEntry = rankedCandidates.find(
      (c) => c.code.trim().toUpperCase() === currentUpper
    );
    if (currentEntry?.eligible) {
      if (bestUpper === currentUpper) {
        return { type: 'noop' };
      }
      const sameValueNonComp =
        !best.isEmergencyComp &&
        best.previewDiscount <= currentEntry.previewDiscount;
      if (sameValueNonComp) {
        return { type: 'noop' };
      }
    }
  }

  return {
    type: 'apply',
    code: bestUpper,
    fallbackCodes: eligibleList
      .slice(1)
      .map((c) => c.code.trim().toUpperCase())
      .filter((code) => code && code !== bestUpper),
  };
}
