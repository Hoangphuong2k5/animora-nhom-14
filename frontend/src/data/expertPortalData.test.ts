import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeCancellationFee,
  getInitialExpertStore,
  getScopedPets,
  getScopedOwners,
  SEED_APPOINTMENTS,
  SEED_PETS,
  SEED_OWNERS,
} from "./expertPortalData";
import { ExpertAppointment } from "@/types/expert.type";

describe("Expert Portal Business Logic Tests", () => {
  it("computes 30% cancellation fee for prepaid bookings cancelled under 3 hours (v1.4)", () => {
    const dummyAppt: ExpertAppointment = {
      ...SEED_APPOINTMENTS[0],
      paymentTiming: "prepaid",
      startAt: "2026-11-04T14:00:00",
    };
    // Hủy lúc 12:30 (còn 1.5 giờ)
    const result = computeCancellationFee(dummyAppt, 300000, "2026-11-04T12:30:00");
    assert.strictEqual(result.isUnder3Hours, true);
    assert.strictEqual(result.feePercentage, 30);
    assert.strictEqual(result.feeVnd, 90000);

    // Đơn trả sau hủy dưới 3 giờ: không thu phí (0đ), xử lý qua violation
    const postpaidResult = computeCancellationFee(
      { ...dummyAppt, paymentTiming: "postpaid" },
      300000,
      "2026-11-04T12:30:00"
    );
    assert.strictEqual(postpaidResult.isUnder3Hours, true);
    assert.strictEqual(postpaidResult.feePercentage, 0);
    assert.strictEqual(postpaidResult.feeVnd, 0);
  });

  it("computes 0% cancellation fee when cancelled at or over 24 hours in advance", () => {
    const dummyAppt: ExpertAppointment = {
      ...SEED_APPOINTMENTS[0],
      startAt: "2026-11-06T14:00:00",
    };
    // Hủy trước 48 giờ
    const result = computeCancellationFee(dummyAppt, 500000, "2026-11-04T14:00:00");
    assert.strictEqual(result.isUnder3Hours, false);
    assert.strictEqual(result.feePercentage, 0);
    assert.strictEqual(result.feeVnd, 0);
  });

  it("computes 0% cancellation fee when cancelled between 3 and 24 hours", () => {
    const dummyAppt: ExpertAppointment = {
      ...SEED_APPOINTMENTS[0],
      startAt: "2026-11-04T20:00:00",
    };
    // Hủy trước 6 giờ
    const result = computeCancellationFee(dummyAppt, 400000, "2026-11-04T14:00:00");
    assert.strictEqual(result.isUnder3Hours, false);
    assert.strictEqual(result.feePercentage, 0);
    assert.strictEqual(result.feeVnd, 0);
  });

  it("scopes pets strictly to those who have bookings with the current expert", () => {
    const vetId = "exp-vet-01";
    const scopedPets = getScopedPets(vetId, SEED_APPOINTMENTS, SEED_PETS);
    assert.ok(scopedPets.length > 0);

    // Mọi pet trong scopedPets phải có ít nhất 1 appointment với exp-vet-01
    const vetPetIds = new Set(
      SEED_APPOINTMENTS.filter((a) => a.expertId === vetId).map((a) => a.petId)
    );
    scopedPets.forEach((pet) => {
      assert.ok(vetPetIds.has(pet.id));
    });
  });

  it("scopes owners strictly to those whose pets have bookings with the expert", () => {
    const spaId = "exp-spa-01";
    const scopedOwners = getScopedOwners(spaId, SEED_APPOINTMENTS, SEED_OWNERS);
    const spaOwnerIds = new Set(
      SEED_APPOINTMENTS.filter((a) => a.expertId === spaId).map((a) => a.ownerId)
    );
    scopedOwners.forEach((owner) => {
      assert.ok(spaOwnerIds.has(owner.id));
    });
  });

  it("isolates all 3 veterinarians completely with distinct schedules, records, prescriptions, and pet-owner pairs", () => {
    const vetIds = ["exp-vet-01", "exp-vet-02", "exp-vet-03"] as const;
    const seenPetIds = new Set<string>();
    const seenOwnerIds = new Set<string>();

    for (const vetId of vetIds) {
      const store = getInitialExpertStore(vetId);
      assert.strictEqual(store.profile.id, vetId);
      assert.ok(store.appointments.length >= 5, `${vetId} must have own appointments`);
      assert.ok(store.medicalRecords.length >= 1, `${vetId} must have own medical records`);
      assert.ok(store.prescriptions.length >= 1, `${vetId} must have own prescriptions`);
      assert.ok(store.reviews.length >= 2, `${vetId} must have own reviews`);
      assert.ok(store.notifications.length >= 2, `${vetId} must have own notifications`);

      // Mọi bản ghi trong store của BS phải thuộc chính BS đó
      store.appointments.forEach((a) => assert.strictEqual(a.expertId, vetId));
      store.medicalRecords.forEach((m) => assert.strictEqual(m.expertId, vetId));
      store.prescriptions.forEach((p) => assert.strictEqual(p.expertId, vetId));

      const scopedPets = getScopedPets(
        vetId,
        store.appointments,
        SEED_PETS,
        store.medicalRecords,
        store.prescriptions
      );
      const scopedOwners = getScopedOwners(
        vetId,
        store.appointments,
        SEED_OWNERS,
        scopedPets
      );

      assert.ok(scopedPets.length >= 3, `${vetId} must have dedicated pets`);
      assert.ok(scopedOwners.length >= 2, `${vetId} must have dedicated owners`);

      const scopedPetIdSet = new Set(scopedPets.map((p) => p.id));
      const scopedOwnerIdSet = new Set(scopedOwners.map((o) => o.id));

      // Mọi healthEntries & weightLogs của BS chỉ thuộc các thú cưng của chính BS đó (không rò rỉ từ BS khác)
      store.healthEntries.forEach((h) => assert.ok(scopedPetIdSet.has(h.petId)));
      store.weightLogs.forEach((w) => assert.ok(scopedPetIdSet.has(w.petId)));

      // Mọi thú cưng đều gắn chặt với 1 chủ nuôi tồn tại trong scopedOwners và không trùng chéo giữa 3 BS seed
      scopedPets.forEach((pet) => {
        assert.ok(scopedOwnerIdSet.has(pet.ownerId), `Pet ${pet.id} missing owner ${pet.ownerId}`);
        assert.strictEqual(seenPetIds.has(pet.id), false, `Pet ${pet.id} leaked across doctors`);
        seenPetIds.add(pet.id);
      });
      scopedOwners.forEach((owner) => {
        assert.strictEqual(seenOwnerIds.has(owner.id), false, `Owner ${owner.id} leaked across doctors`);
        seenOwnerIds.add(owner.id);
      });
    }

    // Tài khoản Bác sĩ tùy chỉnh mới phải khởi tạo store riêng biệt, không dùng chung dữ liệu của exp-vet-01
    const customVetStore = getInitialExpertStore("exp-vet-custom-dr-minh");
    assert.strictEqual(customVetStore.profile.id, "exp-vet-custom-dr-minh");
    assert.strictEqual(customVetStore.appointments.length, 0);
    assert.strictEqual(customVetStore.medicalRecords.length, 0);
    assert.strictEqual(customVetStore.healthEntries.length, 0);
    assert.strictEqual(customVetStore.weightLogs.length, 0);
  });
});
