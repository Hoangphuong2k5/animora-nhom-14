import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildUnifiedPetAuditLogs,
  buildUnifiedPetDirectory,
  canRestorePetInDirectory,
  computePetDirectoryKpiStats,
  filterUnifiedPets,
  normalizePetSpeciesV15,
} from "./petDirectoryPolicy";
import { evaluatePetHideGuard } from "./petHideGuard";
import type { PetProfileEntity } from "@/data/petProfilesData";
import type { WalkInPetRecord } from "@/data/receptionist/types";
import type { ExpertPet, MedicalRecord, Prescription } from "@/types/expert.type";
import type { Booking } from "@/types/animora.type";

describe("Pet Directory & Health Record Policy (Animora v1.5 Module 1)", () => {
  const fixedNow = new Date(2026, 10, 25, 10, 0, 0); // 2026-11-25 local

  it("BR-PET-01 & EC-PET-08: enforces 4 species v1.5, normalizes Hamster -> Chuột, drops unsupported species, and contains zero microchip", () => {
    assert.equal(normalizePetSpeciesV15("Chó"), "Chó");
    assert.equal(normalizePetSpeciesV15("Hamster Syrian"), "Chuột");
    assert.equal(normalizePetSpeciesV15("Thỏ tai cụp"), "Thỏ");
    assert.equal(normalizePetSpeciesV15("Chim vẹt"), null);
    assert.equal(normalizePetSpeciesV15("Bò sát"), null);

    const webProfiles: PetProfileEntity[] = [
      {
        id: "p-ok",
        name: "Mochi",
        species: "Chó",
        breed: "Poodle",
        gender: "Cái",
        birthDate: "2024-01-10",
        age: "2 tuổi",
        weight: "4,2 kg",
        coatColor: "Trắng",
        coatColorEn: "White",
        allergies: "Không có",
        allergiesEn: "None",
        neutered: true,
        photo: "",
        nextCheckupDate: "",
        owner: "Nguyễn Minh Anh",
        ownerPhone: "0901234567",
      },
      {
        id: "p-bird",
        name: "Kiki",
        species: "Chim" as unknown as "Chó",
        breed: "Vẹt Nam Mỹ",
        gender: "Đực",
        birthDate: "2024-01-10",
        age: "1 tuổi",
        weight: "0,5 kg",
        coatColor: "Xanh",
        coatColorEn: "Green",
        allergies: "Không có",
        allergiesEn: "None",
        neutered: false,
        photo: "",
        nextCheckupDate: "",
        owner: "Nguyễn Minh Anh",
        ownerPhone: "0901234567",
      },
    ];

    const unified = buildUnifiedPetDirectory({
      webProfiles,
      walkInPets: [],
      expertPets: [],
      expertOwners: [],
      customerSeeds: [],
      webUsers: [],
      weightLogs: [],
      expertWeightLogs: [],
      careRecords: [],
      healthEntries: [],
      medicalRecords: [],
      prescriptions: [],
      bookings: [],
      now: fixedNow,
    });

    assert.equal(unified.length, 1);
    assert.equal(unified[0].name, "Mochi");
    assert.equal("microchip" in unified[0], false);
  });

  it("EC-PET-02: merges walk-in pet and upgraded web pet without duplication by phone + name", () => {
    const webProfiles: PetProfileEntity[] = [
      {
        id: "web-pet-lu",
        name: "Lu",
        species: "Chó",
        breed: "Poodle",
        gender: "Đực",
        birthDate: "2024-05-01",
        age: "2 tuổi",
        weight: "5,2 kg",
        coatColor: "Nâu",
        coatColorEn: "Brown",
        allergies: "Không có",
        allergiesEn: "None",
        neutered: true,
        photo: "",
        nextCheckupDate: "",
        owner: "Cô Tuyết",
        ownerPhone: "0915 888 999",
      },
    ];

    const walkInPets: WalkInPetRecord[] = [
      {
        id: "walkin-pet-lu",
        customerId: "cus-w-1",
        ownerName: "Cô Tuyết",
        ownerPhone: "0915888999",
        name: "Lu",
        species: "Chó",
        breed: "Poodle",
        gender: "Đực",
        age: "2 tuổi",
        weightKg: 5.2,
        allergies: "Chưa ghi nhận (Do khách khai)",
        declarationSource: "customer_declared",
        lockedByVet: false,
        createdBy: "LT. Trâm",
        createdAt: "2026-11-20T08:30:00.000Z",
      },
      {
        id: "walkin-pet-muop",
        customerId: "cus-w-2",
        ownerName: "Chú Hòa",
        ownerPhone: "0984111222",
        name: "Mướp",
        species: "Mèo",
        breed: "Mèo Ta",
        gender: "Cái",
        age: "1 tuổi",
        weightKg: 3.1,
        allergies: "Chưa ghi nhận (Do khách khai)",
        declarationSource: "customer_declared",
        lockedByVet: false,
        createdBy: "LT. Trâm",
        createdAt: "2026-11-21T09:00:00.000Z",
      },
    ];

    const unified = buildUnifiedPetDirectory({
      webProfiles,
      walkInPets,
      expertPets: [],
      expertOwners: [],
      customerSeeds: [],
      webUsers: [],
      weightLogs: [],
      expertWeightLogs: [],
      careRecords: [],
      healthEntries: [],
      medicalRecords: [],
      prescriptions: [],
      bookings: [],
      now: fixedNow,
    });

    assert.equal(unified.length, 2);
    const lu = unified.find((p) => p.name === "Lu");
    const muop = unified.find((p) => p.name === "Mướp");
    assert.ok(lu && muop);
    assert.equal(lu.sourceChannel, "web");
    assert.equal(muop.sourceChannel, "walk_in");
    assert.equal(muop.ownerPhone, "0984111222");
  });

  it("BR-PET-02, BR-PET-03, EC-PET-04, EC-PET-05 & EC-PET-09: reconciles 3 weight sources without counter overriding BS lock, tracks unconfirmed customerNotes, and computes live overdue vaccines", () => {
    const webProfiles: PetProfileEntity[] = [
      {
        id: "pet-1",
        name: "Mây Mây",
        species: "Mèo",
        breed: "Scottish Fold",
        gender: "Cái",
        birthDate: "2024-03-14",
        age: "2 tuổi",
        weight: "3,5 kg",
        coatColor: "Trắng",
        coatColorEn: "White",
        allergies: "Không có",
        allergiesEn: "None",
        neutered: true,
        photo: "",
        nextCheckupDate: "",
        owner: "Nguyễn Thảo Nhi",
        ownerPhone: "0909111222",
      },
    ];

    const expertPets: ExpertPet[] = [
      {
        id: "pet-002",
        name: "Mây Mây",
        species: "cat",
        breed: "Scottish Fold",
        gender: "female",
        birthDate: "2024-03-14",
        weightKg: 3.8,
        photo: "",
        ownerId: "own-1",
        allergies: "Dị ứng tôm",
        behaviors: "Sợ máy sấy",
        isNeutered: true,
        medicalLocked: true,
        customerNotes: [
          {
            id: "cn-1",
            content: "Hôm qua bé ăn gà bị ngứa tai",
            createdAt: "2026-11-24 10:00",
            confirmedByExpert: false,
          },
          {
            id: "cn-2",
            content: "Dị ứng tôm",
            createdAt: "2026-11-10 09:00",
            confirmedByExpert: true,
            confirmedTarget: "allergies",
            confirmedByName: "BS. Lê Huy Hoàng",
          },
        ],
        medicalUpdateLogs: [
          {
            id: "med-log-1",
            petId: "pet-002",
            updatedAt: "2026-11-20T09:00:00.000Z",
            updatedByExpertId: "exp-vet-01",
            updatedByExpertName: "BS. Lê Huy Hoàng",
            source: "clinical_exam",
            changes: [
              {
                field: "weightKg",
                label: "Cân nặng thực tế",
                oldValue: "3.5 kg",
                newValue: "3.8 kg",
              },
            ],
          },
        ],
      },
    ];

    const medicalRecords: MedicalRecord[] = [
      {
        id: "mr-1",
        petId: "pet-002",
        expertId: "exp-vet-01",
        date: "2026-11-20",
        symptoms: "Ngứa tai",
        diagnosis: "Viêm tai ngoài nhẹ",
        severity: "mild",
        weightKg: 3.8,
        temperatureC: 38.5,
      },
    ];

    const prescriptions: Prescription[] = [
      {
        id: "rx-1",
        code: "RX-2026-01",
        expertId: "exp-vet-01",
        petId: "pet-002",
        ownerId: "own-1",
        issuedAt: "2026-11-20",
        diagnosis: "Viêm tai ngoài nhẹ",
        severity: "severe",
        refillsAllowed: 0,
        refillsUsed: 0,
        refillLog: [],
        lines: [
          {
            medicineId: "med-001",
            dosage: "1 viên/lần",
            days: 5,
            instruction: "Sau ăn",
          },
        ],
      },
    ];

    const bookings: Booking[] = [
      {
        id: "bk-1",
        code: "DL-2026-9901",
        service: "Spa Thảo dược",
        petType: "Mèo",
        petName: "Mây Mây",
        date: "2026-11-23",
        startTime: "10:00",
        fullName: "Nguyễn Thảo Nhi",
        phone: "0909111222",
        status: "Hoàn thành",
        paymentState: "paid",
        bookingChannel: "counter",
        actualWeightKg: 4.1,
        estimatedPrice: 250000,
        adjustedPrice: 280000,
        createdAt: "2026-11-23T08:00:00.000Z",
      },
    ];

    const unified = buildUnifiedPetDirectory({
      webProfiles,
      walkInPets: [],
      expertPets,
      expertOwners: [
        {
          id: "own-1",
          fullName: "Nguyễn Thảo Nhi",
          phone: "0909111222",
          email: "nhi@example.com",
        },
      ],
      customerSeeds: [],
      webUsers: [],
      weightLogs: [],
      expertWeightLogs: [],
      careRecords: [
        {
          id: "c-overdue",
          pet: "pet-1",
          type: "vaccine",
          name: "Vaccine 4 bệnh",
          date: "2025-11-10",
          nextDueDate: "2026-11-20", // 5 days overdue vs fixedNow (2026-11-25)
          status: "upcoming", // stale stored status
        },
      ],
      healthEntries: [],
      medicalRecords,
      prescriptions,
      bookings,
      now: fixedNow,
    });

    assert.equal(unified.length, 1);
    const pet = unified[0];
    assert.equal(pet.medicalLocked, true);
    assert.equal(pet.weightComparison.declaredWeightKg, 3.5);
    assert.equal(pet.weightComparison.vetLockedWeightKg, 3.8);
    assert.equal(pet.weightComparison.counterActualWeightKg, 4.1);
    // Display weight prioritizes BS locked weight (counter weight does not overwrite BS lock)
    assert.equal(pet.weight, 3.8);
    assert.equal(pet.unconfirmedCustomerNotesCount, 1);
    assert.equal(pet.overdueCareCount, 1);
    assert.equal(pet.vaccines[0].computedStatus, "overdue");
    assert.equal(pet.prescriptions[0].severity, "severe");
    assert.equal(pet.bookings.length, 1);
    assert.equal(pet.bookings[0].actualWeightKg, 4.1);

    const kpis = computePetDirectoryKpiStats(unified);
    assert.equal(kpis.vetLockedPets, 1);
    assert.equal(kpis.overdueCarePets, 1);
    assert.equal(kpis.totalUnconfirmedNotes, 1);

    const filteredOverdue = filterUnifiedPets(unified, {
      searchQuery: "",
      species: "all",
      medicalSource: "vet_locked",
      statusAlert: "overdue_care",
    });
    assert.equal(filteredOverdue.length, 1);

    const auditLogs = buildUnifiedPetAuditLogs({
      pets: unified,
      customerAuditLogs: [],
      receptionistAuditLogs: [],
    });
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].category, "medical_update");
  });

  it("BR-PET-04 & EC-PET-06: allows Manager to restore hidden pets only, blocks Admin readonly", () => {
    assert.equal(
      canRestorePetInDirectory("manager", { isHidden: true }).allowed,
      true
    );
    assert.equal(
      canRestorePetInDirectory("manager", { isHidden: false }).allowed,
      false
    );
    assert.equal(
      canRestorePetInDirectory("readonly", { isHidden: true }).allowed,
      false
    );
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

    // Owner B hiding their own "Mochi" must NOT be blocked by Owner A's in-progress booking
    const guardOwnerB = evaluatePetHideGuard(
      { id: "pet-b", name: "Mochi", ownerPhone: "0902222222" },
      bookings,
      fixedNow
    );
    assert.equal(guardOwnerB.canHide, true);
    assert.equal(guardOwnerB.hardBlockReasons.length, 0);

    // Owner A hiding their "Mochi" MUST be hard-blocked
    const guardOwnerA = evaluatePetHideGuard(
      { id: "pet-a", name: "Mochi", ownerPhone: "0901111111" },
      bookings,
      fixedNow
    );
    assert.equal(guardOwnerA.canHide, false);
    assert.equal(guardOwnerA.hardBlockReasons.length, 1);
  });
});
