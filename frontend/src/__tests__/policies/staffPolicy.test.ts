import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MIN_REGULAR_LEAVE_ADVANCE_DAYS,
  canRequestRegularLeaveOnDate,
  evaluateMonthlyLeaveQuota,
  getCalendarDaysDiffIso,
  getMinRegularLeaveDateIso,
} from "@/policies/expertPolicy/leaveAndCancelPolicy";
import type { ExpertAppointment, ExpertShift, ShiftRequest } from "@/types/expert.type";

const baseAppt: ExpertAppointment = {
  id: "appt-1",
  code: "DL-2026-1001",
  expertId: "exp-vet-01",
  petId: "pet-1",
  ownerId: "own-1",
  serviceId: "srv-1",
  startAt: "2026-11-27T09:00",
  status: "upcoming",
  paymentTiming: "postpaid",
  paymentState: "unpaid",
  createdAt: "2026-11-24T08:00:00.000Z",
  history: [],
};

describe("Staff & Leave Policy (Animora v1.5 Module 5.1 / 5.4)", () => {
  it("enforces >= 2 days advance notice for BS/NVCS regular leave (BR-STF-01 / EC-STF-01)", () => {
    assert.equal(MIN_REGULAR_LEAVE_ADVANCE_DAYS, 2);
    assert.equal(getCalendarDaysDiffIso("2026-11-25", "2026-11-24"), 1);
    assert.equal(getMinRegularLeaveDateIso("2026-11-24"), "2026-11-26");

    const tooSoon = canRequestRegularLeaveOnDate(
      "2026-11-25",
      [],
      "exp-vet-01",
      "2026-11-24"
    );
    assert.equal(tooSoon.allowed, false);
    assert.equal(tooSoon.isUnderAdvanceNotice, true);

    const tooSoonWithAuto = canRequestRegularLeaveOnDate(
      "2026-11-25",
      [{ ...baseAppt, startAt: "2026-11-25T16:00", isPreferredStaff: false }],
      "exp-vet-01",
      "2026-11-24"
    );
    assert.equal(tooSoonWithAuto.allowed, false);
    assert.equal(tooSoonWithAuto.isUnderAdvanceNotice, true);
    assert.equal(tooSoonWithAuto.daysDiff, 1);
    assert.equal(tooSoonWithAuto.reassignableAppointments.length, 1);

    const validTwoDays = canRequestRegularLeaveOnDate(
      "2026-11-26",
      [],
      "exp-vet-01",
      "2026-11-24"
    );
    assert.equal(validTwoDays.allowed, true);
  });

  it("blocks regular leave on preferred-staff booking (+10%) but allows auto-assigned booking", () => {
    const preferredBlocked = canRequestRegularLeaveOnDate(
      "2026-11-27",
      [{ ...baseAppt, isPreferredStaff: true }],
      "exp-vet-01",
      "2026-11-24"
    );
    assert.equal(preferredBlocked.allowed, false);
    assert.equal(preferredBlocked.conflictingAppointments.length, 1);

    const autoAllowed = canRequestRegularLeaveOnDate(
      "2026-11-27",
      [{ ...baseAppt, isPreferredStaff: false }],
      "exp-vet-01",
      "2026-11-24"
    );
    assert.equal(autoAllowed.allowed, true);
    assert.equal(autoAllowed.reassignableAppointments.length, 1);
  });

  it("blocks Sunday fixed rest day and past weeks", () => {
    const sunday = canRequestRegularLeaveOnDate(
      "2026-11-29", // Chủ Nhật
      [],
      "exp-vet-01",
      "2026-11-24"
    );
    assert.equal(sunday.allowed, false);

    const pastWeek = canRequestRegularLeaveOnDate(
      "2026-11-20",
      [],
      "exp-vet-01",
      "2026-11-24"
    );
    assert.equal(pastWeek.allowed, false);
  });

  it("splits monthly quota into 4 exact groups matching 100% total and tracks approved vs pending (BR-STF-06)", () => {
    const shifts: ExpertShift[] = [
      {
        id: "sh-rot-1",
        expertId: "exp-vet-01",
        date: "2026-11-05",
        shift: "morning",
        shiftType: "rotational_off",
      },
    ];
    const reqs: ShiftRequest[] = [
      {
        id: "req-1",
        expertId: "exp-vet-01",
        kind: "leave",
        leaveType: "sick",
        date: "2026-11-10",
        reason: "Nghỉ ốm",
        status: "approved",
        createdAt: "2026-11-07T08:00:00.000Z",
      },
      {
        id: "req-2",
        expertId: "exp-vet-01",
        kind: "leave",
        leaveType: "emergency",
        date: "2026-11-14",
        reason: "Đột xuất",
        status: "approved",
        createdAt: "2026-11-14T07:00:00.000Z",
      },
      {
        id: "req-3",
        expertId: "exp-vet-01",
        kind: "leave",
        leaveType: "unpaid",
        date: "2026-11-28",
        reason: "Việc gia đình",
        status: "pending",
        createdAt: "2026-11-24T08:00:00.000Z",
      },
      {
        id: "req-4",
        expertId: "exp-vet-01",
        kind: "leave",
        leaveType: "emergency",
        date: "2026-11-26",
        reason: "Đột xuất vượt quỹ",
        status: "approved",
        createdAt: "2026-11-24T09:00:00.000Z",
        exceedsMonthlyLeaveLimit: true,
      },
      {
        id: "req-rej",
        expertId: "exp-vet-01",
        kind: "leave",
        leaveType: "sick",
        date: "2026-11-18",
        reason: "Bị từ chối không tính",
        status: "rejected",
        createdAt: "2026-11-15T08:00:00.000Z",
      },
    ];

    const summary = evaluateMonthlyLeaveQuota(
      reqs,
      shifts,
      "exp-vet-01",
      "2026-11-24"
    );

    assert.equal(summary.rotationalDays, 1);
    assert.equal(summary.sickDays, 1);
    assert.equal(summary.unpaidDays, 1);
    assert.equal(summary.emergencyDays, 2);
    assert.equal(summary.quotaUsedDays, 3);
    assert.equal(summary.uncappedDays, 2);
    assert.equal(
      summary.rotationalDays +
        summary.sickDays +
        summary.unpaidDays +
        summary.emergencyDays,
      summary.usedDays
    );
    assert.equal(summary.usedDays, 5);
    assert.equal(summary.approvedDays, 4);
    assert.equal(summary.pendingDays, 1);
    assert.equal(summary.approvedDays + summary.pendingDays, summary.usedDays);
    assert.equal(summary.remainingDays, 1);
    assert.equal(summary.isAtOrOverLimit, false);
    assert.equal(summary.exceedsOnNewRequest, false);
  });

  it("allows short-notice sick leave from today while keeping 2-day rule for rotational/unpaid", () => {
    const sickToday = canRequestRegularLeaveOnDate(
      "2026-11-24",
      [],
      "exp-vet-01",
      "2026-11-24",
      { leaveType: "sick" }
    );
    assert.equal(sickToday.allowed, true);

    const unpaidToday = canRequestRegularLeaveOnDate(
      "2026-11-24",
      [],
      "exp-vet-01",
      "2026-11-24",
      { leaveType: "unpaid" }
    );
    assert.equal(unpaidToday.allowed, false);
    assert.equal(unpaidToday.isUnderAdvanceNotice, true);
  });
});
