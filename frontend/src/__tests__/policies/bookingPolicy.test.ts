import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  assessBookingCancellationPolicy,
  assignAvailableStaff,
  autoExpireAndMarkNoShowBookings,
  buildSequentialMultiServiceItems,
  computePa1PriceBreakdown,
  evaluateCheckinGraceState,
  evaluateOnlineHoldCountdown,
  normalizePa1BookingPricing,
} from "@/policies/bookingPolicy";
import type { Booking, BookingServiceLineItem } from "@/types";

const baseBooking: Booking = {
  id: "b-test-1",
  code: "DL-2026-9999",
  service: "Khám tổng quát",
  petType: "Chó",
  date: "2026-11-25",
  timeSlot: "09:00 - 10:00",
  startTime: "09:00",
  endTime: "10:00",
  fullName: "Nguyễn Văn A",
  phone: "0909123456",
  status: "Đã xác nhận",
  createdAt: "2026-11-24T08:00:00.000Z",
};

describe("bookingPolicy (v1.5 shared rules)", () => {
  it("applies 30% retention (partial_fee) for prepaid cancel < 3h and 0 violation", () => {
    const start = new Date("2026-11-25T10:00:00");
    const now = new Date("2026-11-25T08:30:00");
    const res = assessBookingCancellationPolicy({
      startDateTime: start,
      paymentTiming: "prepaid",
      isPaid: true,
      price: 300000,
      now,
    });
    assert.equal(res.feePercent, 30);
    assert.equal(res.feeAmount, 90000);
    assert.equal(res.refundAmount, 210000);
    assert.equal(res.nextPaymentState, "partial_fee");
    assert.equal(res.addsViolation, false);
  });

  it("applies 0đ + 1 violation for postpaid cancel < 3h", () => {
    const start = new Date("2026-11-25T10:00:00");
    const now = new Date("2026-11-25T08:30:00");
    const res = assessBookingCancellationPolicy({
      startDateTime: start,
      paymentTiming: "postpaid",
      isPaid: false,
      price: 300000,
      now,
    });
    assert.equal(res.feeAmount, 0);
    assert.equal(res.addsViolation, true);
  });

  it("evaluates 10m hold countdown and expiration", () => {
    const now = new Date("2026-11-25T08:05:00.000Z");
    const activeHold: Booking = {
      ...baseBooking,
      status: "Giữ chỗ",
      holdExpiresAt: "2026-11-25T08:10:00.000Z",
    };
    const res = evaluateOnlineHoldCountdown(activeHold, now);
    assert.equal(res.isHold, true);
    assert.equal(res.isExpired, false);
    assert.equal(res.formattedMmSs, "05:00");

    const expired = evaluateOnlineHoldCountdown(
      activeHold,
      new Date("2026-11-25T08:11:00.000Z")
    );
    assert.equal(expired.isExpired, true);
  });

  it("detects 15m grace vs overdue_15m and exempts walk_in_now", () => {
    const grace = evaluateCheckinGraceState(
      baseBooking,
      new Date("2026-11-25T09:10:00")
    );
    assert.equal(grace.state, "grace");
    assert.equal(grace.graceRemainingMinutes, 5);

    const overdue = evaluateCheckinGraceState(
      baseBooking,
      new Date("2026-11-25T09:20:00")
    );
    assert.equal(overdue.state, "overdue_15m");

    const walkIn = evaluateCheckinGraceState(
      { ...baseBooking, bookingMode: "walk_in_now" },
      new Date("2026-11-25T09:20:00")
    );
    assert.equal(walkIn.state, "none");
  });

  it("auto-marks overdue (>15m) bookings as Không đến while exempting walk_in_now", () => {
    const now = new Date("2026-11-25T09:20:00");
    const prepaidOverdue = {
      ...baseBooking,
      id: "b-pre",
      paymentTiming: "prepaid" as const,
      paymentState: "paid" as const,
      price: 350000,
    };
    const walkIn = {
      ...baseBooking,
      id: "b-walkin",
      bookingMode: "walk_in_now" as const,
    };
    const res = autoExpireAndMarkNoShowBookings([prepaidOverdue, walkIn], now);
    assert.equal(res.changed, true);
    assert.equal(res.autoNoShows.length, 1);
    assert.equal(res.updatedBookings[0].status, "Không đến");
    assert.equal(res.updatedBookings[0].paymentState, "partial_fee");
    assert.equal(res.updatedBookings[0].cancellationFee, 350000);
    assert.equal(res.updatedBookings[1].status, "Đã xác nhận");
  });

  it("assigns least-busy staff of matching specialty and blocks lunch break", () => {
    const liveStaffPool = [
      { userId: 101, name: "BS. Minh", role: "vet" as const },
      { userId: 102, name: "BS. Thùy", role: "vet" as const },
      { userId: 103, name: "BS. Long", role: "vet" as const },
      { userId: 201, name: "NV. Trang", role: "care" as const },
    ];
    const busyBookings: Booking[] = [
      { ...baseBooking, id: "b1", doctorId: "101", startTime: "08:00", endTime: "09:00" },
      { ...baseBooking, id: "b2", doctorId: "101", startTime: "10:00", endTime: "11:00" },
      { ...baseBooking, id: "b3", doctorId: "102", startTime: "08:00", endTime: "09:00" },
    ];
    const alloc = assignAvailableStaff({
      category: "vet",
      dateIso: "2026-11-25",
      startTime: "13:00",
      endTime: "14:00",
      allBookings: busyBookings,
      liveStaffPool,
    });
    assert.equal(alloc.ok, true);
    assert.equal(alloc.assignedStaff?.expertId, "103");

    const lunchBlock = assignAvailableStaff({
      category: "vet",
      dateIso: "2026-11-25",
      startTime: "11:30",
      endTime: "12:30",
      allBookings: [],
      liveStaffPool,
    });
    assert.equal(lunchBlock.ok, false);
  });

  it("builds sequential multi-service items with +10% preferred surcharge and rejects lunch overlap", () => {
    const liveStaffPool = [
      { userId: 101, name: "BS. Minh", role: "vet" as const },
      { userId: 201, name: "NV. Trang", role: "care" as const },
    ];
    const res = buildSequentialMultiServiceItems({
      dateIso: "2026-11-25",
      firstStartTime: "09:00",
      allBookings: [],
      liveStaffPool,
      services: [
        {
          serviceSlug: "kham-tong-quat",
          serviceName: "Khám tổng quát",
          category: "vet",
          durationMinutes: 45,
          basePrice: 300000,
          isPreferredStaff: true,
          preferredStaffId: "101",
        },
        {
          serviceSlug: "spa-tam",
          serviceName: "Spa & Tắm",
          category: "spa",
          durationMinutes: 60,
          basePrice: 350000,
          isPreferredStaff: false,
        },
      ],
    });
    assert.equal(res.ok, true);
    assert.equal(res.items.length, 2);
    assert.equal(res.items[0].preferredStaffSurcharge, 30000);
    assert.equal(res.grandTotal, 680000);
  });

  it("computes PA1 price breakdown separating +10% preferred refund and 15% compensation", () => {
    const res = computePa1PriceBreakdown({
      totalPrice: 385000,
      isPreferredStaff: true,
      preferredStaffSurcharge: 35000,
    });
    assert.equal(res.basePrice, 350000);
    assert.equal(res.refundedPreferredSurcharge, 35000);
    assert.equal(res.compensationDiscount15, 52500);
    assert.equal(res.finalPrice, 297500);
  });

  it("normalizes legacy PA1 bookings by clearing isPreferredStaff, restoring base price and setting prepaid refund", () => {
    const legacyPrepaidPa1 = normalizePa1BookingPricing({
      ...baseBooking,
      price: 297500,
      estimatedPrice: 297500,
      isPreferredStaff: true,
      preferredStaffSurcharge: 0,
      paymentTiming: "prepaid",
      paymentState: "paid",
      paymentStatus: "paid",
      emergencyResolution: "pa1_reassigned",
      items: [
        {
          id: "li-1",
          serviceSlug: "kham-tong-quat",
          serviceName: "Khám tổng quát lâm sàng",
          category: "vet",
          durationMinutes: 60,
          startTime: "09:00",
          endTime: "10:00",
          doctorId: "exp-vet-02",
          staffName: "BS. Phan Thị Đình Thùy",
          isPreferredStaff: true,
          basePrice: 350000,
          preferredStaffSurcharge: 0,
          finalPrice: 297500,
          status: "pending",
        },
      ] as BookingServiceLineItem[],
      serviceChanges: [
        {
          priceDiff: -87500,
          note: "PA1 Nghỉ đột xuất: đổi sang BS. Phan Thị Đình Thùy",
        },
      ],
    });

    assert.equal(legacyPrepaidPa1.isPreferredStaff, false);
    assert.equal(legacyPrepaidPa1.preferredStaffSurcharge, 0);
    assert.equal(legacyPrepaidPa1.pa1OriginalBasePrice, 350000);
    assert.equal(legacyPrepaidPa1.pa1OriginalTotalPrice, 385000);
    assert.equal(legacyPrepaidPa1.pa1RefundedPreferredSurcharge, 35000);
    assert.equal(legacyPrepaidPa1.pa1CompensationDiscount15, 52500);
    assert.equal(legacyPrepaidPa1.refundAmount, 87500);
    assert.equal(legacyPrepaidPa1.items?.[0].isPreferredStaff, false);
    assert.equal(legacyPrepaidPa1.items?.[0].pa1DiscountAmount, 52500);
    assert.equal(legacyPrepaidPa1.items?.[0].finalPrice, 297500);

    const legacyPostpaidPa1 = normalizePa1BookingPricing({
      ...baseBooking,
      price: 297500,
      estimatedPrice: 297500,
      isPreferredStaff: true,
      preferredStaffSurcharge: 0,
      paymentTiming: "postpaid",
      paymentState: "unpaid",
      paymentStatus: "unpaid",
      emergencyResolution: "pa1_reassigned",
      serviceChanges: [{ priceDiff: -87500, note: "PA1" }],
    });
    assert.equal(legacyPostpaidPa1.refundAmount, undefined);
    assert.equal(legacyPostpaidPa1.pa1OriginalBasePrice, 350000);
  });
});
