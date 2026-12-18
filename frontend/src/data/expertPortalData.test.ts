import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeCancellationFee,
  getScopedPets,
  getScopedOwners,
} from "./expertPortalData";
import type { ExpertAppointment, ExpertPet, ExpertPetOwner } from "@/types/expert.type";

const SAMPLE_APPOINTMENTS: ExpertAppointment[] = [
  {
    id: "apt-1",
    code: "ANM-2026-001",
    expertId: "exp-vet-01",
    petId: "pet-1",
    ownerId: "own-1",
    serviceId: "srv-1",
    startAt: "2026-11-04T14:00:00",
    status: "upcoming",
    paymentTiming: "prepaid",
    paymentState: "paid",
    isPreferredStaff: false,
    createdAt: "2026-11-01T08:00:00Z",
    history: [],
  },
  {
    id: "apt-2",
    code: "ANM-2026-002",
    expertId: "exp-spa-01",
    petId: "pet-2",
    ownerId: "own-2",
    serviceId: "srv-2",
    startAt: "2026-11-05T10:00:00",
    status: "upcoming",
    paymentTiming: "postpaid",
    paymentState: "unpaid",
    isPreferredStaff: true,
    createdAt: "2026-11-01T09:00:00Z",
    history: [],
  },
];

const SAMPLE_PETS: ExpertPet[] = [
  { id: "pet-1", ownerId: "own-1", name: "Milo", species: "dog", breed: "Corgi", gender: "male", birthDate: "2024-01-01", weightKg: 10, photo: "/a.jpg" },
  { id: "pet-2", ownerId: "own-2", name: "Mây Mây", species: "cat", breed: "Scottish Fold", gender: "female", birthDate: "2024-05-01", weightKg: 3.5, photo: "/b.jpg" },
];

const SAMPLE_OWNERS: ExpertPetOwner[] = [
  { id: "own-1", fullName: "Nguyễn A", phone: "0901111111", email: "a@animora.vn" },
  { id: "own-2", fullName: "Trần B", phone: "0902222222", email: "b@animora.vn" },
];

describe("Expert Portal Business Logic Tests", () => {
  it("computes 30% cancellation fee for prepaid bookings cancelled under 3 hours (v1.4)", () => {
    const dummyAppt: ExpertAppointment = {
      ...SAMPLE_APPOINTMENTS[0],
      paymentTiming: "prepaid",
      startAt: "2026-11-04T14:00:00",
    };
    const result = computeCancellationFee(dummyAppt, 300000, "2026-11-04T12:30:00");
    assert.strictEqual(result.isUnder3Hours, true);
    assert.strictEqual(result.feePercentage, 30);
    assert.strictEqual(result.feeVnd, 90000);

    const postpaidResult = computeCancellationFee(
      { ...dummyAppt, paymentTiming: "postpaid" },
      300000,
      "2026-11-04T12:30:00"
    );
    assert.strictEqual(postpaidResult.isUnder3Hours, true);
    assert.strictEqual(postpaidResult.feePercentage, 0);
    assert.strictEqual(postpaidResult.feeVnd, 0);
  });

  it("computes 0% cancellation fee when cancelled at or over 3 hours in advance", () => {
    const farResult = computeCancellationFee(
      { ...SAMPLE_APPOINTMENTS[0], startAt: "2026-11-06T14:00:00" },
      500000,
      "2026-11-04T14:00:00"
    );
    assert.strictEqual(farResult.isUnder3Hours, false);
    assert.strictEqual(farResult.feePercentage, 0);

    const midResult = computeCancellationFee(
      { ...SAMPLE_APPOINTMENTS[0], startAt: "2026-11-04T20:00:00" },
      400000,
      "2026-11-04T14:00:00"
    );
    assert.strictEqual(midResult.isUnder3Hours, false);
    assert.strictEqual(midResult.feePercentage, 0);
  });

  it("scopes pets and owners strictly to bookings with the current expert", () => {
    const vetPets = getScopedPets("exp-vet-01", SAMPLE_APPOINTMENTS, SAMPLE_PETS);
    assert.deepStrictEqual(vetPets.map((p) => p.id), ["pet-1"]);

    const spaOwners = getScopedOwners("exp-spa-01", SAMPLE_APPOINTMENTS, SAMPLE_OWNERS);
    assert.deepStrictEqual(spaOwners.map((o) => o.id), ["own-2"]);
  });
});
