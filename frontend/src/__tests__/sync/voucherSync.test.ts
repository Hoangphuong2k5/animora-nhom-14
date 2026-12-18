import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canUseVoucherRole,
  computeVoucherDiscountAmount,
  getEffectiveVoucherStatus,
  isVoucherAllowedForCustomer,
  isVoucherScopeCompatible,
  validateVoucherFormInput,
  type ShopVoucher,
} from '@/sync/voucherSync';
import { validateCouponCode } from '@/policies/cartLogic';
import type { UserAccount } from '@/types/animora.type';

const SAMPLE_VOUCHERS: ShopVoucher[] = [
  {
    id: 'v-shop',
    code: 'ANIMORA10',
    discountType: 'percent',
    discountValue: 10,
    minOrderValue: 0,
    maxDiscount: 50000,
    applicableTo: 'Cửa hàng',
    applicableScope: 'shop',
    startDate: '2026-11-01',
    endDate: '2027-03-31',
    usedCount: 2,
    maxUsage: 500,
    status: 'active',
  },
  {
    id: 'v-svc',
    code: 'SPA_CARE15',
    discountType: 'percent',
    discountValue: 15,
    minOrderValue: 0,
    maxDiscount: 100000,
    applicableTo: 'Dịch vụ',
    applicableScope: 'service',
    startDate: '2026-11-01',
    endDate: '2027-03-31',
    usedCount: 0,
    maxUsage: 100,
    status: 'active',
  },
  {
    id: 'v-all',
    code: 'ANIMORA_ALL20',
    discountType: 'percent',
    discountValue: 20,
    minOrderValue: 0,
    maxDiscount: 150000,
    applicableTo: 'Toàn hệ thống',
    applicableScope: 'all',
    startDate: '2026-11-01',
    endDate: '2027-03-31',
    usedCount: 0,
    maxUsage: 100,
    status: 'active',
  },
  {
    id: 'v-pa2',
    code: 'ANIMORA15-9901',
    discountType: 'percent',
    discountValue: 15,
    minOrderValue: 0,
    applicableTo: 'Đền bù PA2',
    applicableScope: 'all',
    startDate: '2026-11-26',
    endDate: '2026-12-26',
    usedCount: 0,
    maxUsage: 1,
    status: 'active',
    isEmergencyComp: true,
    targetCustomerPhone: '0901234567',
  },
];

describe('voucherSync pure policy rules (Animora v1.5)', () => {
  const makeUser = (
    role: UserAccount['role'],
    id = 'u-1',
    phone = '0900000000'
  ): UserAccount => ({
    id,
    fullName: 'User',
    email: `${id}@animora.vn`,
    phone,
    passwordHash: '123',
    role,
    createdAt: '2026-01-01',
    addresses: [],
  });

  it('BR-VCH-02 & EC-VCH-08: enforces role permissions (KH self-use, LT on-behalf only, internal roles blocked)', () => {
    assert.equal(canUseVoucherRole(makeUser('owner')), true);
    assert.equal(canUseVoucherRole(null), true);
    assert.equal(canUseVoucherRole(makeUser('vet')), false);
    assert.equal(canUseVoucherRole(makeUser('care_staff')), false);
    assert.equal(canUseVoucherRole(makeUser('manager')), false);
    assert.equal(canUseVoucherRole(makeUser('admin')), false);
    assert.equal(canUseVoucherRole(makeUser('supplier')), false);
    assert.equal(canUseVoucherRole(makeUser('receptionist'), false), false);
    assert.equal(canUseVoucherRole(makeUser('receptionist'), true), true);
    assert.equal(canUseVoucherRole(makeUser('manager'), true), false);
    assert.equal(canUseVoucherRole(makeUser('vet'), true), false);
  });

  it('validates voucher creation constraints (unique code, >0, <=100%, dates, maxUsage)', () => {
    const dup = validateVoucherFormInput(
      {
        code: 'ANIMORA10',
        discountType: 'percent',
        discountValue: 10,
        minOrderValue: 0,
        maxDiscount: 50000,
        applicableTo: 'Shop',
        startDate: '2026-11-17',
        endDate: '2026-11-30',
        maxUsage: 10,
      },
      SAMPLE_VOUCHERS
    );
    assert.equal(dup.valid, false);

    const over100 = validateVoucherFormInput(
      {
        code: 'NEW_CODE',
        discountType: 'percent',
        discountValue: 110,
        minOrderValue: 0,
        maxDiscount: 50000,
        applicableTo: 'Shop',
        startDate: '2026-11-17',
        endDate: '2026-11-30',
        maxUsage: 10,
      },
      SAMPLE_VOUCHERS
    );
    assert.equal(over100.valid, false);

    const badDates = validateVoucherFormInput(
      {
        code: 'NEW_CODE',
        discountType: 'fixed',
        discountValue: 20000,
        minOrderValue: 0,
        applicableTo: 'Shop',
        startDate: '2026-11-20',
        endDate: '2026-11-10',
        maxUsage: 10,
      },
      SAMPLE_VOUCHERS
    );
    assert.equal(badDates.valid, false);

    const ok = validateVoucherFormInput(
      {
        code: 'NEW_SHOP_25',
        discountType: 'percent',
        discountValue: 25,
        minOrderValue: 100000,
        maxDiscount: 80000,
        applicableTo: 'Sản phẩm Shop',
        applicableScope: 'all',
        startDate: '2026-11-17',
        endDate: '2026-11-30',
        maxUsage: 50,
      },
      SAMPLE_VOUCHERS
    );
    assert.equal(ok.valid, true);
  });

  it('enforces phone-locked PA2 vouchers, 3-scope boundaries, and usedVoucherCodes guard', () => {
    const ownerA = makeUser('owner', 'kh-a', '0901234567');
    const ownerB = makeUser('owner', 'kh-b', '0988888888');

    assert.equal(isVoucherAllowedForCustomer(SAMPLE_VOUCHERS[3], { currentUser: ownerB }), false);
    assert.equal(isVoucherAllowedForCustomer(SAMPLE_VOUCHERS[3], { currentUser: ownerA }), true);

    const checkASvc = validateCouponCode('ANIMORA15-9901', 400000, 'vi', {
      currentUser: ownerA,
      scope: 'service',
      todayIso: '2026-11-26',
      vouchers: SAMPLE_VOUCHERS,
    });
    assert.equal(checkASvc.valid, true);
    assert.equal(checkASvc.discountAmount, 60000);

    const checkReused = validateCouponCode('ANIMORA10', 400000, 'vi', {
      currentUser: ownerA,
      scope: 'shop',
      todayIso: '2026-11-26',
      vouchers: SAMPLE_VOUCHERS,
      usedVoucherCodes: ['ANIMORA10'],
    });
    assert.equal(checkReused.valid, false);

    assert.equal(isVoucherScopeCompatible('shop', 'service'), false);
    assert.equal(isVoucherScopeCompatible('service', 'shop'), false);
    assert.equal(isVoucherScopeCompatible('all', 'shop'), true);
    assert.equal(getEffectiveVoucherStatus(SAMPLE_VOUCHERS[0], '2026-11-17'), 'active');
    assert.equal(computeVoucherDiscountAmount(SAMPLE_VOUCHERS[0], 600000), 50000);
  });
});
