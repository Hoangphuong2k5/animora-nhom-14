import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SHOP_VOUCHERS,
  canUseVoucherRole,
  getEffectiveVoucherStatus,
  hasCustomerUsedVoucher,
  issueEmergencyCompensationVoucher,
  readVoucherAuditLogs,
  readVouchersFromStorage,
  recordVoucherUsageInStorage,
  revertVoucherUsageInStorage,
  updateVoucherWithSafetyLock,
  validateVoucherFormInput,
  appendVoucherAuditLog,
} from './voucherSync';
import { validateCouponCode } from './cartLogic';
import type { UserAccount } from '@/types/animora.type';

function installMockWindowStorage() {
  const store = new Map<string, string>();
  const mockWindow = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
    dispatchEvent: () => true,
  };
  (globalThis as unknown as { window: unknown }).window = mockWindow;
  (globalThis as unknown as { Event: unknown }).Event = class MockEvent {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };
}

describe('voucherSync constraints, 3-scope validation, PA2 & lifecycle (Animora v1.5)', () => {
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

  beforeEach(() => {
    installMockWindowStorage();
  });

  it('BR-VCH-02 & EC-VCH-08: enforces role permissions (KH self-use, LT on-behalf only, internal roles blocked)', () => {
    assert.equal(canUseVoucherRole(makeUser('owner')), true);
    assert.equal(canUseVoucherRole(null), true);
    assert.equal(canUseVoucherRole(makeUser('vet')), false);
    assert.equal(canUseVoucherRole(makeUser('care_staff')), false);
    assert.equal(canUseVoucherRole(makeUser('manager')), false);
    assert.equal(canUseVoucherRole(makeUser('admin')), false);
    assert.equal(canUseVoucherRole(makeUser('supplier')), false);
    // LT tự dùng bị chặn, nhưng áp hộ khách tại quầy được phép
    assert.equal(canUseVoucherRole(makeUser('receptionist'), false), false);
    assert.equal(canUseVoucherRole(makeUser('receptionist'), true), true);
    // Các role khác dù truyền onBehalfOfCustomer=true vẫn bị chặn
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
      INITIAL_SHOP_VOUCHERS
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
      INITIAL_SHOP_VOUCHERS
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
      INITIAL_SHOP_VOUCHERS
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
      INITIAL_SHOP_VOUCHERS
    );
    assert.equal(ok.valid, true);
  });

  it('BR-VCH-03, BR-VCH-04 & EC-VCH-01: issues PA2 15% voucher locked to target phone and blocks other customers', () => {
    const fixedNow = new Date(2026, 10, 26, 10, 0, 0); // 2026-11-26 local
    const issued = issueEmergencyCompensationVoucher({
      voucherCode: 'ANIMORA15-9901',
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '+84 901 234 567',
      sourceBookingCode: 'DL-2026-9901',
      now: fixedNow,
    });

    assert.equal(issued.isEmergencyComp, true);
    assert.equal(issued.discountValue, 15);
    assert.equal(issued.maxUsage, 1);
    assert.equal(issued.applicableScope, 'all');
    assert.equal(issued.targetCustomerPhone, '0901234567');
    assert.equal(issued.startDate, '2026-11-26');
    assert.equal(issued.endDate, '2026-12-26');

    const ownerA = makeUser('owner', 'kh-a', '0901234567');
    const ownerB = makeUser('owner', 'kh-b', '0988888888');

    // Khách B cố nhập mã PA2 của Khách A -> bị chặn!
    const checkB = validateCouponCode('ANIMORA15-9901', 400000, 'vi', {
      currentUser: ownerB,
      scope: 'service',
      todayIso: '2026-11-26',
    });
    assert.equal(checkB.valid, false);

    // Khách A áp cho Dịch vụ & Shop đều hợp lệ và giảm đúng 15%
    const checkASvc = validateCouponCode('ANIMORA15-9901', 400000, 'vi', {
      currentUser: ownerA,
      scope: 'service',
      todayIso: '2026-11-26',
    });
    assert.equal(checkASvc.valid, true);
    assert.equal(checkASvc.discountAmount, 60000);

    // Lễ tân áp hộ cho khách vãng lai theo đúng SĐT -> hợp lệ (EC-VCH-08)
    const checkPos = validateCouponCode('ANIMORA15-9901', 400000, 'vi', {
      currentUser: makeUser('receptionist', 'rec-1'),
      customerPhone: '0901234567',
      onBehalfOfCustomer: true,
      scope: 'service',
      todayIso: '2026-11-26',
    });
    assert.equal(checkPos.valid, true);
    assert.equal(checkPos.discountAmount, 60000);

    // Ghi nhận Audit Log ISSUE_PA2
    const logs = readVoucherAuditLogs();
    assert.equal(logs[0].action, 'ISSUE_PA2');
    assert.equal(logs[0].voucherCode, 'ANIMORA15-9901');
  });

  it('EC-VCH-02: enforces 3-scope boundaries (shop-only rejected on service, service-only rejected on shop, all works on both)', () => {
    const owner = makeUser('owner', 'kh-scope', '0902222222');
    readVouchersFromStorage();

    const shopOnService = validateCouponCode('ANIMORA10', 500000, 'vi', {
      currentUser: owner,
      scope: 'service',
      todayIso: '2026-11-26',
    });
    assert.equal(shopOnService.valid, false);

    const serviceOnShop = validateCouponCode('SPA_CARE15', 500000, 'vi', {
      currentUser: owner,
      scope: 'shop',
      todayIso: '2026-11-26',
    });
    assert.equal(serviceOnShop.valid, false);

    const serviceOnService = validateCouponCode('SPA_CARE15', 500000, 'vi', {
      currentUser: owner,
      scope: 'service',
      todayIso: '2026-11-26',
    });
    assert.equal(serviceOnService.valid, true);
    assert.equal(serviceOnService.discountAmount, 75000);

    const allOnBoth1 = validateCouponCode('ANIMORA_ALL20', 500000, 'vi', {
      currentUser: owner,
      scope: 'shop',
      todayIso: '2026-11-26',
    });
    const allOnBoth2 = validateCouponCode('ANIMORA_ALL20', 500000, 'vi', {
      currentUser: owner,
      scope: 'service',
      todayIso: '2026-11-26',
    });
    assert.equal(allOnBoth1.valid, true);
    assert.equal(allOnBoth2.valid, true);
  });

  it('BR-VCH-05 & EC-VCH-06: safety-locks financial fields on used vouchers while allowing extension & maxUsage increase', () => {
    const list = readVouchersFromStorage();
    const usedVoucher = list.find((v) => v.code === 'ANIMORA10')!;
    assert.ok(usedVoucher.usedCount > 0);

    // Chặn hạ maxUsage thấp hơn usedCount
    const badLower = updateVoucherWithSafetyLock({
      voucherId: usedVoucher.id,
      patch: { maxUsage: usedVoucher.usedCount - 1 },
      todayIso: '2026-11-26',
    });
    assert.equal(badLower.ok, false);

    // Cho gia hạn endDate & tăng maxUsage, đồng thời bỏ qua cố gắng sửa discountValue/code
    const okExtend = updateVoucherWithSafetyLock({
      voucherId: usedVoucher.id,
      patch: {
        code: 'HACKED_CODE',
        discountValue: 99,
        applicableScope: 'service',
        endDate: '2027-03-31',
        maxUsage: 600,
        applicableTo: 'Gia hạn khuyến mãi Shop 2027',
      },
      todayIso: '2026-11-26',
    });
    assert.equal(okExtend.ok, true);
    assert.equal(okExtend.updatedVoucher?.code, 'ANIMORA10');
    assert.equal(okExtend.updatedVoucher?.discountValue, 10);
    assert.equal(okExtend.updatedVoucher?.applicableScope, 'shop');
    assert.equal(okExtend.updatedVoucher?.endDate, '2027-03-31');
    assert.equal(okExtend.updatedVoucher?.maxUsage, 600);
  });

  it('BR-VCH-07 & EC-VCH-05: tracks usage, idempotent revert & automatic REVERT audit log', () => {
    const customer = makeUser('owner', 'kh-1', '0905555555');
    const initialList = readVouchersFromStorage();
    const before = initialList.find((v) => v.code === 'ANIMORA10')!;
    assert.equal(getEffectiveVoucherStatus(before, '2026-11-17'), 'active');
    assert.equal(hasCustomerUsedVoucher('ANIMORA10', customer), false);

    recordVoucherUsageInStorage({
      voucherCode: 'ANIMORA10',
      currentUser: customer,
      orderCode: 'DH-2026-9999',
      referenceType: 'shop_order',
      discountAmount: 30000,
    });

    const afterUse = readVouchersFromStorage().find((v) => v.code === 'ANIMORA10')!;
    assert.equal(afterUse.usedCount, before.usedCount + 1);
    assert.equal(hasCustomerUsedVoucher('ANIMORA10', customer), true);

    const firstRevert = revertVoucherUsageInStorage('DH-2026-9999', 'Khách hủy đơn');
    const secondRevert = revertVoucherUsageInStorage('DH-2026-9999', 'Hoàn lặp');
    assert.equal(firstRevert, true);
    assert.equal(secondRevert, false);

    const afterRevert = readVouchersFromStorage().find((v) => v.code === 'ANIMORA10')!;
    assert.equal(afterRevert.usedCount, before.usedCount);
    assert.equal(hasCustomerUsedVoucher('ANIMORA10', customer), false);

    const logsAfterRevert = readVoucherAuditLogs();
    assert.equal(logsAfterRevert[0].action, 'REVERT');

    appendVoucherAuditLog({
      action: 'PAUSE',
      voucherCode: 'ANIMORA10',
      detail: 'Tạm dừng test',
    });
    const logs = readVoucherAuditLogs();
    assert.equal(logs[0].actorLabel, 'Đã xử lý bởi Quản lý');
  });
});
