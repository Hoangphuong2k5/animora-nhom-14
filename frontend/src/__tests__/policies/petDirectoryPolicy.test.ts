import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canRestorePetInDirectory,
  computePetDirectoryKpiStats,
  filterUnifiedPets,
  normalizePetSpeciesV15,
  parsePetWeightKg,
  type UnifiedPetRecord,
} from "@/policies/petDirectoryPolicy";
import { evaluatePetHideGuard } from "@/policies/petHideGuard";
import type { Booking } from "@/types/animora.type";

function makeUnifiedPet(overrides: Partial<UnifiedPetRecord> = {}): UnifiedPetRecord {
  return {
    id: "pet-1",
    name: "Mochi",
    photo: "/pet.jpg",
    species: "Chó",
    breed: "Poodle",
    age: "2 tuổi",
    birthDate: "2024-01-10",
    gender: "Cái",
    neutered: true,
    ownerName: "Nguyễn Minh Anh",
    ownerPhone: "0901234567",
    sourceChannel: "web",
    allergies: "Không có",
    behaviorNotes: "Hiền",
    medicalLocked: false,
    isHidden: false,
    customerNotes: [],
    unconfirmedCustomerNotesCount: 0,
    weight: 4.2,
    weightComparison: {
      declaredWeightKg: 4.2,
      vetLockedWeightKg: null,
      counterActualWeightKg: null,
      displayWeightKg: 4.2,
      history: [],
    },
    vaccines: [],
    deworms: [],
    upcomingReminders: [],
    overdueCareCount: 0,
    dueSoonCareCount: 0,
    medicalHistory: [],
    prescriptions: [],
    bookings: [],
    medicalAuditLogs: [],
    lastVisit: "",
    pdfPayload: {
      profile: {
        id: "pet-1",
        name: "Mochi",
        species: "Chó",
        breed: "Poodle",
        gender: "Cái",
        birthDate: "2024-01-10",
        age: "2 tuổi",
        weight: "4.2 kg",
        coatColor: "Trắng",
        coatColorEn: "White",
        allergies: "Không có",
        allergiesEn: "None",
        neutered: true,
        photo: "/pet.jpg",
        nextCheckupDate: "",
        owner: "Nguyễn Minh Anh",
      },
      weightLogs: [],
      careRecords: [],
      medicalRecords: [],
      prescriptions: [],
    },
    ...overrides,
  };
}

describe("Pet Directory & Health Record Policy (Animora v1.5 Module 1)", () => {
  const fixedNow = new Date(2026, 10, 25, 10, 0, 0);

  it("BR-PET-01: enforces 4 species v1.5, normalizes Hamster -> Chuột, drops unsupported species & parses weights", () => {
    assert.equal(normalizePetSpeciesV15("Chó"), "Chó");
    assert.equal(normalizePetSpeciesV15("Hamster Syrian"), "Chuột");
    assert.equal(normalizePetSpeciesV15("Thỏ tai cụp"), "Thỏ");
    assert.equal(normalizePetSpeciesV15("Chim vẹt"), null);
    assert.equal(normalizePetSpeciesV15("Bò sát"), null);
    assert.equal(parsePetWeightKg("4,2 kg"), 4.2);
    assert.equal(parsePetWeightKg(5.25), 5.25);
  });

  it("computes directory KPIs and filters pets by species, medicalSource, statusAlert & phone", () => {
    const records: UnifiedPetRecord[] = [
      makeUnifiedPet({
        id: "p1",
        name: "Mochi",
        species: "Chó",
        medicalLocked: true,
        overdueCareCount: 1,
        unconfirmedCustomerNotesCount: 1,
      }),
      makeUnifiedPet({
        id: "p2",
        name: "Mướp",
        species: "Mèo",
        ownerPhone: "0988888888",
        sourceChannel: "walk_in",
        isHidden: true,
      }),
    ];

    const kpis = computePetDirectoryKpiStats(records);
    assert.equal(kpis.totalPets, 2);
    assert.equal(kpis.activePets, 1);
    assert.equal(kpis.hiddenPets, 1);
    assert.equal(kpis.vetLockedPets, 1);
    assert.equal(kpis.walkInPets, 1);
    assert.equal(kpis.overdueCarePets, 1);

    const overdueFiltered = filterUnifiedPets(records, {
      searchQuery: "",
      species: "all",
      medicalSource: "vet_locked",
      statusAlert: "overdue_care",
    });
    assert.equal(overdueFiltered.length, 1);
    assert.equal(overdueFiltered[0].id, "p1");

    const phoneFiltered = filterUnifiedPets(records, {
      searchQuery: "+84 988 888 888",
      species: "all",
      medicalSource: "all",
      statusAlert: "all",
    });
    assert.equal(phoneFiltered.length, 1);
    assert.equal(phoneFiltered[0].id, "p2");
  });

  it("BR-PET-04 & EC-PET-06: allows Manager to restore hidden pets only, blocks Admin readonly", () => {
    assert.equal(canRestorePetInDirectory("manager", { isHidden: true }).allowed, true);
    assert.equal(canRestorePetInDirectory("manager", { isHidden: false }).allowed, false);
    assert.equal(canRestorePetInDirectory("readonly", { isHidden: true }).allowed, false);
  });

  it("EC-PET-03: petHideGuard distinguishes two owners with identical pet names (Mochi)", () => {
    const bookings: Booking[] = [
      {
        id: "bk-owner-a",
        code: "DL-2026-5001",
        service: "Khám tổng quát",
        petType: "Chó",
        petName: "Mochi",
        date: "2026-11-25",
        startTime: "10:00",
        fullName: "Chủ A",
        phone: "0901111111",
        status: "Đang làm",
        paymentState: "unpaid",
        createdAt: "2026-11-25T08:00:00.000Z",
      },
    ];

    const guardOwnerB = evaluatePetHideGuard(
      { id: "pet-b", name: "Mochi", ownerPhone: "0902222222" },
      bookings,
      fixedNow
    );
    assert.equal(guardOwnerB.canHide, true);

    const guardOwnerA = evaluatePetHideGuard(
      { id: "pet-a", name: "Mochi", ownerPhone: "0901111111" },
      bookings,
      fixedNow
    );
    assert.equal(guardOwnerA.canHide, false);
  });
});
