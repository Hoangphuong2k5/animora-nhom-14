import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, UserAccount } from '@/types';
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

test('serviceReviewHelpers computes live summary, public reviews, and pending CTA bookings per service', () => {
  const baseSummary = getServiceRatingSummary('spa-tam', []);
  assert.equal(baseSummary.totalCount, 0);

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
