import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkShiftConflict,
  INITIAL_SHIFTS,
  validateCustomShiftRange,
} from "./scheduleData";

describe("checkShiftConflict", () => {
  it("detects conflict when staff already has a shift at the same day and overlapping time", () => {
    const conflict = checkShiftConflict(
      INITIAL_SHIFTS,
      0,
      "08:30 - 10:00",
      "st-1"
    );
    assert.ok(conflict && conflict.includes("Có khách"));
  });

  it("returns null when staff is free at the requested day and slot", () => {
    const ok = checkShiftConflict(INITIAL_SHIFTS, 0, "15:00 - 17:00", "st-1");
    assert.equal(ok, null);
  });
});

describe("validateCustomShiftRange", () => {
  const refDate = new Date("2026-11-24T09:00:00");

  it("blocks lunch break overlap (12:00-13:00)", () => {
    const err = validateCustomShiftRange({
      date: "2026-11-25",
      startTime: "11:30",
      endTime: "13:30",
      staffId: "st-1",
      kind: "supplemental",
      existingItems: [],
      refDate,
    });
    assert.ok(err && err.includes("12:00–13:00"));
  });

  it("blocks Sunday and past dates", () => {
    const sundayErr = validateCustomShiftRange({
      date: "2026-11-29",
      startTime: "09:00",
      endTime: "11:00",
      staffId: "st-1",
      kind: "supplemental",
      existingItems: [],
      refDate,
    });
    assert.ok(sundayErr && sundayErr.includes("Chủ Nhật"));

    const pastErr = validateCustomShiftRange({
      date: "2026-11-23",
      startTime: "09:00",
      endTime: "11:00",
      staffId: "st-1",
      kind: "supplemental",
      existingItems: [],
      refDate,
    });
    assert.ok(pastErr && pastErr.includes("đã qua"));
  });

  it("blocks receptionist supplemental shifts", () => {
    const err = validateCustomShiftRange({
      date: "2026-11-25",
      startTime: "09:00",
      endTime: "11:00",
      staffId: "st-6",
      kind: "supplemental",
      existingItems: [],
      refDate,
    });
    assert.ok(err && err.includes("Lễ tân"));
  });
});
