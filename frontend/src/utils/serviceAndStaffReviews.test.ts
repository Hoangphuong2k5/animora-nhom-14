import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, UserAccount } from '@/types';
import { resolveExpertStoreKey } from '@/utils/clinicalSync/expertStorage';
import {
  getDoctorsWithLiveRatings,
  getStaffPublicReviews,
  resolveBookingStaffInfo,
} from '@/data/doctorsDirectory';
import {
  doesBookingMatchServiceSlug,
  findPendingReviewBookingsForService,
  getServicePublicReviews,
  getServiceRatingSummary,
} from '@/utils/serviceReviewHelpers';

const DEMO_USER: UserAccount = {
  id: 'u-demo-1',
  fullName: 'Nguyễn Minh Anh',
  email: 'minhanh@animora.vn',
  phone: '0901 234 567',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-01-01',
  addresses: [],
};

test('resolveExpertStoreKey maps all 5 vets & care staff aliases accurately', () => {
  assert.equal(resolveExpertStoreKey('exp-vet-01').expertId, 'exp-vet-01');
  assert.equal(resolveExpertStoreKey('st-1').expertId, 'exp-vet-01');
  assert.equal(resolveExpertStoreKey('st-4').expertId, 'exp-vet-02');
  assert.equal(resolveExpertStoreKey('exp-vet-02').expertId, 'exp-vet-02');
  assert.equal(resolveExpertStoreKey('st-5').expertId, 'exp-vet-03');
  assert.equal(resolveExpertStoreKey('exp-vet-03').expertId, 'exp-vet-03');
  assert.equal(resolveExpertStoreKey('st-2').expertId, 'exp-spa-01');
  assert.equal(resolveExpertStoreKey('exp-spa-01').expertId, 'exp-spa-01');
  assert.equal(resolveExpertStoreKey('st-3').expertId, 'exp-spa-02');
  assert.equal(resolveExpertStoreKey('exp-spa-02').expertId, 'exp-spa-02');
});

test('resolveBookingStaffInfo distinguishes vet vs care_staff for single and combo bookings', () => {
  const spaBooking: Booking = {
    id: 'bk-spa-1',
    code: 'DL-2026-0201',
    serviceSlug: 'spa-tam',
    service: 'Spa & tắm thảo mộc',
    doctorId: 'exp-spa-01',
    doctorName: 'Phan Thị Đình Thùy',
    petType: 'Chó',
    petName: 'Bơ',
    date: '2026-11-15',
    fullName: DEMO_USER.fullName,
    phone: DEMO_USER.phone,
    status: 'Hoàn thành',
    createdAt: '2026-11-10T00:00:00Z',
  };
  const spaInfo = resolveBookingStaffInfo(spaBooking);
  assert.equal(spaInfo.primary.staffRole, 'care_staff');
  assert.equal(spaInfo.primary.canonicalExpertId, 'exp-spa-01');
  assert.equal(spaInfo.targets.length, 1);

  const comboBooking: Booking = {
    ...spaBooking,
    id: 'bk-combo-1',
    code: 'DL-2026-0202',
    items: [
      {
        id: 'item-1',
        serviceSlug: 'kham-tong-quat',
        serviceName: 'Khám tổng quát',
        category: 'vet',
        durationMinutes: 45,
        startTime: '09:00',
        endTime: '09:45',
        doctorId: 'st-5',
        staffName: 'BS. Nguyễn Thúc Hoàng Phương',
        basePrice: 300000,
        preferredStaffSurcharge: 0,
        finalPrice: 300000,
        status: 'done',
      },
      {
        id: 'item-2',
        serviceSlug: 'spa-tam',
        serviceName: 'Spa & tắm thảo mộc',
        category: 'spa',
        durationMinutes: 60,
        startTime: '09:45',
        endTime: '10:45',
        doctorId: 'exp-spa-02',
        staffName: 'Nguyễn Văn Tuấn Anh',
        basePrice: 350000,
        preferredStaffSurcharge: 0,
        finalPrice: 350000,
        status: 'done',
      },
    ],
  };
  const comboInfo = resolveBookingStaffInfo(comboBooking);
  assert.equal(comboInfo.targets.length, 2);
  assert.equal(comboInfo.targets[0].staffRole, 'vet');
  assert.equal(comboInfo.targets[0].canonicalExpertId, 'exp-vet-03');
  assert.equal(comboInfo.targets[1].staffRole, 'care_staff');
  assert.equal(comboInfo.targets[1].canonicalExpertId, 'exp-spa-02');
});

test('getDoctorsWithLiveRatings & getStaffPublicReviews reflect care staff and vet reviews accurately', () => {
  const baseList = getDoctorsWithLiveRatings([]);
  const baseSpa01 = baseList.find((d) => d.id === 'exp-spa-01')!;
  assert.equal(baseSpa01.staffRole, 'care_staff');

  const reviewedSpaBooking: Booking = {
    id: 'bk-spa-rev',
    code: 'DL-2026-0210',
    serviceSlug: 'spa-tam',
    service: 'Spa & tắm thảo mộc',
    doctorId: 'exp-spa-01',
    doctorName: 'Phan Thị Đình Thùy',
    petType: 'Chó',
    petName: 'Bơ',
    date: '2026-11-18',
    fullName: DEMO_USER.fullName,
    phone: DEMO_USER.phone,
    status: 'Hoàn thành',
    review: {
      rating: 5,
      serviceRating: 5,
      staffId: 'exp-spa-01',
      staffName: 'Phan Thị Đình Thùy',
      staffRole: 'care_staff',
      tags: ['Tắm sạch & thơm'],
      serviceTags: ['Không gian sạch sẽ'],
      comment: 'Chị Thùy tắm rất thơm và nhẹ nhàng!',
      createdAt: new Date().toISOString(),
    },
    createdAt: '2026-11-10T00:00:00Z',
  };

  const updatedList = getDoctorsWithLiveRatings([reviewedSpaBooking]);
  const updatedSpa01 = updatedList.find((d) => d.id === 'exp-spa-01')!;
  assert.equal(updatedSpa01.reviewCount, baseSpa01.reviewCount + 1);

  const publicReviews = getStaffPublicReviews('exp-spa-01', [reviewedSpaBooking]);
  assert.equal(publicReviews[0].comment, 'Chị Thùy tắm rất thơm và nhẹ nhàng!');
  assert.deepEqual(publicReviews[0].tags, ['Tắm sạch & thơm']);
});

test('serviceReviewHelpers computes live summary, public reviews, and pending CTA bookings per service', () => {
  const baseSummary = getServiceRatingSummary('spa-tam', []);
  assert.ok(baseSummary.totalCount >= 2);

  const pendingSpa: Booking = {
    id: 'bk-pending-spa',
    code: 'DL-2026-0301',
    userId: DEMO_USER.id,
    serviceSlug: 'spa-tam',
    service: 'Spa & tắm thảo mộc',
    doctorId: 'exp-spa-02',
    petType: 'Mèo',
    petName: 'Mochi',
    date: '2026-11-19',
    fullName: DEMO_USER.fullName,
    phone: DEMO_USER.phone,
    status: 'Hoàn thành',
    createdAt: '2026-11-10T00:00:00Z',
  };

  const reviewedSpa: Booking = {
    ...pendingSpa,
    id: 'bk-done-spa',
    code: 'DL-2026-0302',
    review: {
      rating: 5,
      serviceRating: 4,
      staffId: 'exp-spa-02',
      staffName: 'Nguyễn Văn Tuấn Anh',
      staffRole: 'care_staff',
      serviceTags: ['Đúng giờ hẹn'],
      comment: 'Dịch vụ rất tốt và đúng giờ.',
      createdAt: '2026-11-19T14:00:00Z',
    },
  };

  assert.equal(doesBookingMatchServiceSlug(pendingSpa, 'spa-tam'), true);
  assert.equal(doesBookingMatchServiceSlug(pendingSpa, 'kham-tong-quat'), false);

  const pendingForCta = findPendingReviewBookingsForService(
    'spa-tam',
    [pendingSpa, reviewedSpa],
    DEMO_USER
  );
  assert.equal(pendingForCta.length, 1);
  assert.equal(pendingForCta[0].code, 'DL-2026-0301');

  const updatedSummary = getServiceRatingSummary('spa-tam', [
    pendingSpa,
    reviewedSpa,
  ]);
  assert.equal(updatedSummary.totalCount, baseSummary.totalCount + 1);
  assert.equal(updatedSummary.distribution[4], baseSummary.distribution[4] + 1);

  const publicReviews = getServicePublicReviews('spa-tam', [
    pendingSpa,
    reviewedSpa,
  ]);
  assert.equal(publicReviews[0].isCustomerSubmission, true);
  assert.equal(publicReviews[0].serviceRating, 4);
  assert.equal(publicReviews[0].commentVi, 'Dịch vụ rất tốt và đúng giờ.');
});
