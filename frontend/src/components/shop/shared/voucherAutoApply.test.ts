import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveAutoApplyVoucherDecision } from './voucherAutoApply';

describe('resolveAutoApplyVoucherDecision', () => {
  const sampleRanked = [
    { code: 'ANIMORA50K', eligible: true, previewDiscount: 50000 },
    { code: 'PETLOVE30K', eligible: true, previewDiscount: 30000 },
    { code: 'ANIMORA10', eligible: true, previewDiscount: 29500 },
  ];

  it('picks the best eligible voucher when no voucher is applied', () => {
    const res = resolveAutoApplyVoucherDecision({
      enabled: true,
      canQuery: true,
      subtotal: 295000,
      userDismissed: false,
      appliedCouponCode: '',
      autoAppliedCode: null,
      rankedCandidates: sampleRanked,
    });
    assert.deepEqual(res, {
      type: 'apply',
      code: 'ANIMORA50K',
      fallbackCodes: ['PETLOVE30K', 'ANIMORA10'],
    });
  });

  it('does not re-apply after user explicitly removed the voucher', () => {
    const res = resolveAutoApplyVoucherDecision({
      enabled: true,
      canQuery: true,
      subtotal: 295000,
      userDismissed: true,
      appliedCouponCode: '',
      autoAppliedCode: null,
      rankedCandidates: sampleRanked,
    });
    assert.deepEqual(res, { type: 'noop' });
  });

  it('does not override a manually chosen voucher', () => {
    const res = resolveAutoApplyVoucherDecision({
      enabled: true,
      canQuery: true,
      subtotal: 295000,
      userDismissed: false,
      appliedCouponCode: 'ANIMORA10',
      autoAppliedCode: null,
      rankedCandidates: sampleRanked,
    });
    assert.deepEqual(res, { type: 'noop' });
  });

  it('upgrades an auto-applied voucher when a larger discount becomes best', () => {
    const res = resolveAutoApplyVoucherDecision({
      enabled: true,
      canQuery: true,
      subtotal: 590000,
      userDismissed: false,
      appliedCouponCode: 'ANIMORA50K',
      autoAppliedCode: 'ANIMORA50K',
      rankedCandidates: [
        { code: 'ANIMORA10', eligible: true, previewDiscount: 59000 },
        { code: 'ANIMORA50K', eligible: true, previewDiscount: 50000 },
      ],
    });
    assert.deepEqual(res, {
      type: 'apply',
      code: 'ANIMORA10',
      fallbackCodes: ['ANIMORA50K'],
    });
  });

  it('clears an auto-applied voucher when subtotal drops and none remain eligible', () => {
    const res = resolveAutoApplyVoucherDecision({
      enabled: true,
      canQuery: true,
      subtotal: 60000,
      userDismissed: false,
      appliedCouponCode: 'SPA_CARE15',
      autoAppliedCode: 'SPA_CARE15',
      rankedCandidates: [
        { code: 'SPA_CARE15', eligible: false, previewDiscount: 0 },
      ],
    });
    assert.deepEqual(res, { type: 'clear' });
  });
});
