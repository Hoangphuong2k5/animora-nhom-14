import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getBookingPaymentMeta,
  getCanonicalPaymentStatus,
  isBookingPaid,
  type ExtendedBooking,
} from '@/components/shared/operations/bookings/bookingsTypesAndData';
import { getUnpaidWeightTopupRequirement } from '@/policies/expertPolicy';
import { evaluateWeightPriceAdjustment } from '@/data/receptionist/billingOps';
import type { ServiceEntity } from '@/data/servicesData';
import type { WeightTierDTO } from '@/services/animora/serviceApi';

describe('weight topup completion guard & payment meta', () => {
  const unpaidTopupBooking: ExtendedBooking = {
    id: '67',
    code: 'BKG-20261216-F60290',
    service: 'Tắm vệ sinh + Vệ sinh tai – cắt móng',
    petType: 'Mèo',
    date: '2026-12-16',
    fullName: 'Phan Thị Đình Thùy',
    phone: '0901000001',
    bookingChannel: 'online',
    paymentTiming: 'prepaid',
    paymentState: 'paid',
    paymentStatus: 'paid',
    estimatedPrice: 272000,
    price: 272000,
    paidAmount: 242000,
    serviceBalanceDue: 30000,
    differenceAmount: 30000,
    status: 'Đang làm',
    createdAt: '2026-12-16T02:00:00.000Z',
  };

  it('treats prepaid booking with serviceBalanceDue > 0 as unpaid with clear topup badge', () => {
    assert.equal(getCanonicalPaymentStatus(unpaidTopupBooking), 'unpaid');
    assert.equal(isBookingPaid(unpaidTopupBooking), false);
    const meta = getBookingPaymentMeta(unpaidTopupBooking);
    assert.equal(meta.hasWeightTopupDue, true);
    assert.equal(meta.balanceDue, 30000);
    assert.match(meta.badgeLabel, /Thiếu phụ thu \(\+30\.000đ\)/);
  });

  it('blocks Care/Doctor stage 4 completion for prepaid unpaid topup, but allows once paid in full', () => {
    const blocked = getUnpaidWeightTopupRequirement({
      paymentTiming: 'prepaid',
      serviceBalanceDue: 30000,
      weightAdjustmentDelta: 30000,
      bookedWeightKg: 3.8,
      actualWeightKg: 5.1,
    });
    assert.equal(blocked.blocked, true);
    assert.equal(blocked.balanceDue, 30000);
    assert.match(blocked.reasonText, /3\.8kg → 5\.1kg/);
    assert.match(blocked.reasonText, /30\.000đ/);

    const allowedAfterPay = getUnpaidWeightTopupRequirement({
      paymentTiming: 'prepaid',
      serviceBalanceDue: 0,
      weightAdjustmentDelta: 30000,
      bookedWeightKg: 3.8,
      actualWeightKg: 5.1,
    });
    assert.equal(allowedAfterPay.blocked, false);

    const allowedPostpaid = getUnpaidWeightTopupRequirement({
      paymentTiming: 'postpaid',
      serviceBalanceDue: 272000,
      weightAdjustmentDelta: 30000,
    });
    assert.equal(allowedPostpaid.blocked, false);
  });

  it('keeps booked price unchanged when actualWeightKg equals declaredWeightKg and uses live SQL tiers when changed', () => {
    const liveDewormService = {
      id: '3',
      slug: 'tay-giun-noi-ngoai-ky-sinh',
      serviceCode: 'SV-TAY-GIUN',
      name: { vi: 'Tẩy giun nội/ngoại ký sinh', en: 'Deworming' },
      shortDesc: { vi: '', en: '' },
      longDesc: { vi: '', en: '' },
      category: 'vet',
      durationMin: 30,
      priceFrom: 60000,
      priceTable: [],
      dependsOnWeight: true,
      icon: 'vaccine',
      speciesPrices: [
        { species_code: 'CAT', weight_tier_id: 5, min_weight_kg: 0, max_weight_kg: 3, sort_order: 1, price: 60000 },
        { species_code: 'CAT', weight_tier_id: 6, min_weight_kg: 3, max_weight_kg: 5, sort_order: 2, price: 80000 },
        { species_code: 'CAT', weight_tier_id: 7, min_weight_kg: 5, max_weight_kg: null, sort_order: 3, price: 100000 },
      ],
    } as unknown as ServiceEntity;

    const catTiers: WeightTierDTO[] = [
      { weight_tier_id: 5, species_id: 2, species_code: 'CAT', species_name: 'Mèo', tier_name: 'Nhỏ (< 3kg)', min_weight_kg: 0, max_weight_kg: 3, sort_order: 1 },
      { weight_tier_id: 6, species_id: 2, species_code: 'CAT', species_name: 'Mèo', tier_name: 'Trung bình (3–5kg)', min_weight_kg: 3, max_weight_kg: 5, sort_order: 2 },
      { weight_tier_id: 7, species_id: 2, species_code: 'CAT', species_name: 'Mèo', tier_name: 'Lớn (≥ 5kg)', min_weight_kg: 5, max_weight_kg: null, sort_order: 3 },
    ];

    const catBooking: ExtendedBooking = {
      id: '68',
      code: 'BKG-20261216-DA2E12',
      service: 'Tẩy giun nội/ngoại ký sinh',
      petType: 'Mèo',
      declaredWeightKg: 3.8,
      weightRange: 'under_5',
      date: '2026-12-16',
      fullName: 'Phan Thị Đình Thùy',
      phone: '0901000001',
      paymentTiming: 'prepaid',
      paymentState: 'paid',
      estimatedPrice: 88000,
      price: 88000,
      items: [
        {
          id: '74',
          serviceSlug: 'SV-TAY-GIUN',
          serviceName: 'Tẩy giun nội/ngoại ký sinh',
          category: 'vet',
          durationMinutes: 30,
          startTime: '16:00',
          endTime: '16:30',
          isPreferredStaff: true,
          basePrice: 80000,
          preferredStaffSurcharge: 8000,
          finalPrice: 88000,
          status: 'pending',
          weightBased: true,
        },
      ],
      createdAt: '2026-12-16T03:00:00.000Z',
    };

    const sameWeightQuote = evaluateWeightPriceAdjustment(catBooking, 3.8, {
      services: [liveDewormService],
      weightTiers: catTiers,
    });
    assert.equal(sameWeightQuote.oldPrice, 88000);
    assert.equal(sameWeightQuote.newPrice, 88000);
    assert.equal(sameWeightQuote.differenceAmount, 0);
    assert.equal(sameWeightQuote.isPriceChanged, false);
    assert.equal(sameWeightQuote.oldTierLabel, 'Trung bình (3–5kg)');
    assert.equal(sameWeightQuote.newTierLabel, 'Trung bình (3–5kg)');

    const heavyQuote = evaluateWeightPriceAdjustment(catBooking, 5.1, {
      services: [liveDewormService],
      weightTiers: catTiers,
    });
    assert.equal(heavyQuote.oldPrice, 88000);
    assert.equal(heavyQuote.newPrice, 108000);
    assert.equal(heavyQuote.differenceAmount, 20000);
    assert.equal(heavyQuote.isPriceChanged, true);
    assert.equal(heavyQuote.newTierLabel, 'Lớn (≥ 5kg)');
  });

  it('shows refund due badge for PREPAID weight decrease before refund and cleared badge after refund', () => {
    const refundDueBooking: ExtendedBooking = {
      ...unpaidTopupBooking,
      id: '70',
      code: 'BKG-20261216-471867',
      estimatedPrice: 212000,
      price: 212000,
      paidAmount: 272000,
      serviceBalanceDue: 0,
      serviceRefundDue: 60000,
      refundAmount: 0,
      differenceAmount: -60000,
      status: 'Đã đến',
    };
    const pendingMeta = getBookingPaymentMeta(refundDueBooking);
    assert.equal(pendingMeta.hasWeightRefundDue, true);
    assert.equal(pendingMeta.refundDue, 60000);
    assert.match(pendingMeta.badgeLabel, /Cân giảm|Cần hoàn \(-60\.000đ\)/);

    const completedMeta = getBookingPaymentMeta({
      ...refundDueBooking,
      serviceRefundDue: 0,
      refundAmount: 60000,
    });
    assert.equal(completedMeta.hasWeightRefundDue, false);
    assert.equal(completedMeta.refundDue, 0);
    assert.match(completedMeta.badgeLabel, /Đã hoàn 60\.000đ/);
  });
});
