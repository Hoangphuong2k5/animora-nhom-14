import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ExpertAppointment } from "@/types/expert.type";
import { mergeConsecutiveSameStaffAppointments } from "@/policies/expertPolicy";

function makeAppt(overrides: Partial<ExpertAppointment> = {}): ExpertAppointment {
  return {
    id: "101",
    appointmentId: 500,
    appointmentItemId: 101,
    code: "BKG-20261216-F60290",
    expertId: "staff-1",
    petId: "pet-1",
    ownerId: "cus-1",
    serviceId: "srv-1",
    serviceName: "Tắm vệ sinh",
    startAt: "2026-12-16T14:00",
    endTime: "15:00",
    status: "upcoming",
    paymentTiming: "prepaid",
    paymentState: "paid",
    lineFinalAmount: 206000,
    finalTotalAmount: 272000,
    createdAt: "2026-12-16T02:00:00.000Z",
    history: [],
    ...overrides,
  };
}

describe("mergeConsecutiveSameStaffAppointments policy", () => {
  it("merges consecutive items of the same booking and same staff into one appointment row", () => {
    const bookingItems = [
      {
        appointmentItemId: 101,
        sequenceOrder: 1,
        serviceId: "srv-1",
        serviceName: "Tắm vệ sinh",
        basePrice: 187273,
        preferredStaffSurcharge: 18727,
        lineFinalAmount: 206000,
        itemStatus: "WAITING",
      },
      {
        appointmentItemId: 102,
        sequenceOrder: 2,
        serviceId: "srv-2",
        serviceName: "Vệ sinh tai – cắt móng",
        basePrice: 60000,
        preferredStaffSurcharge: 6000,
        lineFinalAmount: 66000,
        itemStatus: "WAITING",
      },
    ];

    const merged = mergeConsecutiveSameStaffAppointments([
      makeAppt({
        id: "101",
        appointmentItemId: 101,
        serviceId: "srv-1",
        serviceName: "Tắm vệ sinh",
        startAt: "2026-12-16T14:00",
        endTime: "15:00",
        lineFinalAmount: 206000,
        bookingItems,
      }),
      makeAppt({
        id: "102",
        appointmentItemId: 102,
        serviceId: "srv-2",
        serviceName: "Vệ sinh tai – cắt móng",
        startAt: "2026-12-16T15:00",
        endTime: "15:30",
        lineFinalAmount: 66000,
        bookingItems,
      }),
    ]);

    assert.equal(merged.length, 1);
    assert.equal(merged[0].serviceName, "Tắm vệ sinh + Vệ sinh tai – cắt móng");
    assert.equal(merged[0].startAt, "2026-12-16T14:00");
    assert.equal(merged[0].endTime, "15:30");
    assert.equal(merged[0].lineFinalAmount, 272000);
    assert.deepEqual(merged[0].mergedAppointmentItemIds, [101, 102]);
  });

  it("keeps clusters split when another staff member sits in between them", () => {
    const bookingItems = [
      {
        appointmentItemId: 201,
        sequenceOrder: 1,
        serviceId: "srv-1",
        serviceName: "Vệ sinh tai – cắt móng",
        basePrice: 60000,
        preferredStaffSurcharge: 0,
        lineFinalAmount: 60000,
        itemStatus: "WAITING",
      },
      {
        appointmentItemId: 202,
        sequenceOrder: 2,
        serviceId: "srv-vet",
        serviceName: "Khám tổng quát",
        basePrice: 140000,
        preferredStaffSurcharge: 0,
        lineFinalAmount: 140000,
        itemStatus: "WAITING",
      },
      {
        appointmentItemId: 203,
        sequenceOrder: 3,
        serviceId: "srv-2",
        serviceName: "Tắm vệ sinh",
        basePrice: 180000,
        preferredStaffSurcharge: 0,
        lineFinalAmount: 180000,
        itemStatus: "WAITING",
      },
    ];

    // Staff is assigned #1 and #3 while Doctor sits at #2
    const rows = mergeConsecutiveSameStaffAppointments([
      makeAppt({
        id: "501",
        appointmentId: 501,
        appointmentItemId: 201,
        serviceName: "Vệ sinh tai – cắt móng",
        startAt: "2026-12-16T10:00",
        endTime: "10:30",
        lineFinalAmount: 60000,
        bookingItems,
      }),
      makeAppt({
        id: "501",
        appointmentId: 501,
        appointmentItemId: 203,
        serviceName: "Tắm vệ sinh",
        startAt: "2026-12-16T11:15",
        endTime: "12:15",
        lineFinalAmount: 180000,
        bookingItems,
      }),
    ]);

    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0].mergedAppointmentItemIds, [201]);
    assert.deepEqual(rows[1].mergedAppointmentItemIds, [203]);
    assert.notEqual(rows[0].id, rows[1].id);
  });

  it("marks merged cluster as in_progress if one item is completed and another is still waiting", () => {
    const bookingItems = [
      {
        appointmentItemId: 301,
        sequenceOrder: 1,
        serviceId: "srv-1",
        serviceName: "Tắm vệ sinh",
        basePrice: 180000,
        preferredStaffSurcharge: 0,
        lineFinalAmount: 180000,
        itemStatus: "COMPLETED",
      },
      {
        appointmentItemId: 302,
        sequenceOrder: 2,
        serviceId: "srv-2",
        serviceName: "Cắt tỉa lông",
        basePrice: 120000,
        preferredStaffSurcharge: 0,
        lineFinalAmount: 120000,
        itemStatus: "WAITING",
      },
    ];

    const merged = mergeConsecutiveSameStaffAppointments([
      makeAppt({
        id: "301",
        appointmentId: 502,
        appointmentItemId: 301,
        serviceName: "Tắm vệ sinh",
        status: "completed",
        bookingItems,
      }),
      makeAppt({
        id: "302",
        appointmentId: 502,
        appointmentItemId: 302,
        serviceName: "Cắt tỉa lông",
        status: "upcoming",
        bookingItems,
      }),
    ]);

    assert.equal(merged.length, 1);
    assert.equal(merged[0].status, "in_progress");
    assert.deepEqual(merged[0].mergedAppointmentItemIds, [301, 302]);
  });
});
