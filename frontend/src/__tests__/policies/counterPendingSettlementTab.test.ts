import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { CounterBookingPrescriptionSummary } from "@/data/receptionistOpsData";
import {
  filterBookingsByDateScope,
  formatWeekRangeLabel,
  getCurrentWeekDateBounds,
  isBookingEligibleForPendingSettlementTab,
} from "@/policies/receptionist/counterTabPolicy";

function makeBooking(overrides: Partial<ExtendedBooking> = {}): ExtendedBooking {
  return {
    id: "100",
    code: "DL-2026-1013",
    service: "Khám tổng quát + Tắm vệ sinh",
    petType: "Chó",
    date: "2026-11-28",
    fullName: "Nguyễn Phương Linh",
    phone: "0904331882",
    bookingChannel: "counter",
    paymentTiming: "postpaid",
    paymentState: "unpaid",
    paymentStatus: "unpaid",
    estimatedPrice: 345000,
    price: 345000,
    status: "Đã đến",
    createdAt: "2026-11-28T07:00:00.000Z",
    ...overrides,
  };
}

function makeRxSummary(isPaidAtCounter: boolean): CounterBookingPrescriptionSummary {
  return {
    prescription: {
      id: "rx-1",
      code: "RX-001",
      expertId: "exp-1",
      doctorName: "BS. Tuấn Anh",
      petId: "pet-1",
      ownerId: "cus-1",
      appointmentId: "100",
      appointmentCode: "DL-2026-1013",
      issuedAt: "2026-11-28T08:00:00.000Z",
      diagnosis: "Viêm da",
      severity: "mild",
      lines: [],
      refillsAllowed: 0,
      refillsUsed: 0,
      refillLog: [],
      counterPaymentStatus: isPaidAtCounter ? "PAID_AT_COUNTER" : "NONE",
    },
    vetName: "BS. Tuấn Anh",
    lines: [],
    totalAmount: 120000,
    allInStock: true,
    isPaidAtCounter,
  };
}

describe("counterPendingSettlementTab policy", () => {
  it("excludes unfinished appointments even when unpaid, refund-due, or with unpaid Rx", () => {
    const nonCompletedStatuses: ExtendedBooking["status"][] = [
      "Mới",
      "Đã xác nhận",
      "Giữ chỗ",
      "Đã đến",
      "Đang làm",
      "Đã hủy",
      "Không đến",
      "Hết hạn giữ chỗ",
    ];

    for (const status of nonCompletedStatuses) {
      assert.equal(
        isBookingEligibleForPendingSettlementTab(
          makeBooking({ status, paymentState: "unpaid", paymentStatus: "unpaid" })
        ),
        false,
        `Postpaid unpaid booking with status "${status}" must not enter Chờ thu / hoàn`
      );

      assert.equal(
        isBookingEligibleForPendingSettlementTab(
          makeBooking({
            status,
            paymentTiming: "prepaid",
            paymentState: "paid",
            paymentStatus: "paid",
            paidAmount: 286000,
            price: 226000,
            serviceRefundDue: 60000,
          })
        ),
        false,
        `Refund-due booking with status "${status}" must not enter Chờ thu / hoàn before completion`
      );

      assert.equal(
        isBookingEligibleForPendingSettlementTab(
          makeBooking({
            status,
            paymentTiming: "prepaid",
            paymentState: "paid",
            paymentStatus: "paid",
          }),
          [makeRxSummary(false)]
        ),
        false,
        `Unpaid-Rx booking with status "${status}" must not enter Chờ thu / hoàn before completion`
      );
    }
  });

  it("includes completed appointments that still require payment, prescription settlement, or refund", () => {
    // 1. Completed postpaid unpaid service (e.g. DL-2026-1014)
    assert.equal(
      isBookingEligibleForPendingSettlementTab(
        makeBooking({
          code: "DL-2026-1014",
          status: "Hoàn thành",
          paymentTiming: "postpaid",
          paymentState: "unpaid",
          paymentStatus: "unpaid",
        })
      ),
      true
    );

    // 2. Completed prepaid service with overpaid weight-decrease refund due
    assert.equal(
      isBookingEligibleForPendingSettlementTab(
        makeBooking({
          code: "BKG-20261217-A13ECC",
          status: "Hoàn thành",
          paymentTiming: "prepaid",
          paymentState: "paid",
          paymentStatus: "paid",
          paidAmount: 286000,
          price: 226000,
          serviceRefundDue: 60000,
        })
      ),
      true
    );

    // 3. Completed paid service with unpaid counter prescription
    assert.equal(
      isBookingEligibleForPendingSettlementTab(
        makeBooking({
          status: "Hoàn thành",
          paymentTiming: "prepaid",
          paymentState: "paid",
          paymentStatus: "paid",
          serviceBalanceDue: 0,
          serviceRefundDue: 0,
        }),
        [makeRxSummary(false)]
      ),
      true
    );
  });

  it("excludes completed appointments once service, prescription, and refund are fully settled", () => {
    assert.equal(
      isBookingEligibleForPendingSettlementTab(
        makeBooking({
          status: "Hoàn thành",
          paymentTiming: "prepaid",
          paymentState: "paid",
          paymentStatus: "paid",
          serviceBalanceDue: 0,
          serviceRefundDue: 0,
        }),
        [makeRxSummary(true)]
      ),
      false
    );
  });

  it("filters bookings cleanly across Tất cả ngày, Tuần này, and Hôm nay", () => {
    const today = "2026-12-16"; // Thứ Tư
    const bounds = getCurrentWeekDateBounds(today);
    assert.deepEqual(bounds, { startIso: "2026-12-14", endIso: "2026-12-20" });

    const sample = [
      makeBooking({ id: "prev-sun", date: "2026-12-13" }),
      makeBooking({ id: "mon", date: "2026-12-14" }),
      makeBooking({ id: "wed", date: "2026-12-16" }),
      makeBooking({ id: "thu", date: "2026-12-17" }),
      makeBooking({ id: "sun", date: "2026-12-20" }),
      makeBooking({ id: "next-mon", date: "2026-12-21" }),
    ];

    assert.deepEqual(
      filterBookingsByDateScope(sample, "all", today).map((b) => b.id),
      ["prev-sun", "mon", "wed", "thu", "sun", "next-mon"]
    );
    assert.deepEqual(
      filterBookingsByDateScope(sample, "week", today).map((b) => b.id),
      ["mon", "wed", "thu", "sun"]
    );
    assert.deepEqual(
      filterBookingsByDateScope(sample, "today", today).map((b) => b.id),
      ["wed"]
    );

    // Lùi 7 ngày (Tuần trước: 07/12 – 13/12) và tiến 7 ngày (Tuần sau: 21/12 – 27/12)
    const prevWeekBounds = getCurrentWeekDateBounds(today, -1);
    assert.deepEqual(prevWeekBounds, { startIso: "2026-12-07", endIso: "2026-12-13" });
    assert.equal(formatWeekRangeLabel(prevWeekBounds.startIso, prevWeekBounds.endIso), "07/12 – 13/12");
    assert.deepEqual(
      filterBookingsByDateScope(sample, "week", today, -1).map((b) => b.id),
      ["prev-sun"]
    );

    const nextWeekBounds = getCurrentWeekDateBounds(today, 1);
    assert.deepEqual(nextWeekBounds, { startIso: "2026-12-21", endIso: "2026-12-27" });
    assert.equal(formatWeekRangeLabel(nextWeekBounds.startIso, nextWeekBounds.endIso), "21/12 – 27/12");
    assert.deepEqual(
      filterBookingsByDateScope(sample, "week", today, 1).map((b) => b.id),
      ["next-mon"]
    );
  });
});
