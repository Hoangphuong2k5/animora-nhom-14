import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Booking } from "@/types";
import {
  ALLOWED_PET_SPECIES,
  MIN_SERVICE_PRICE_VND,
  buildClonedServiceDraft,
  buildDefaultServiceCatalog,
  canManageServicePricing,
  clampWeightTierForSpecies,
  evaluateServiceDeactivateGuard,
  evaluateServiceDeleteGuard,
  getSpeciesPriceDisplayRange,
  isWeightTierAllowedForSpecies,
  previewBulkPriceAdjustment,
  resolveServiceCounterPaymentMode,
  resolveServiceOnlinePaymentMode,
  validateServiceCatalogInput,
} from "@/sync/servicePricingSync";

describe("servicePricingSync (RBAC, biological weight tiers, integrity guards & bulk adjustment)", () => {
  it("RBAC BR-BKG-02 / EC-BKG-07: blocks Manager and read-only views from mutating service pricing", () => {
    const managerCheck = canManageServicePricing("manager");
    assert.equal(managerCheck.allowed, false);
    assert.ok(managerCheck.reason?.includes("/admin/settings"));

    const readonlyCheck = canManageServicePricing("readonly");
    assert.equal(readonlyCheck.allowed, false);
    assert.ok(readonlyCheck.reason?.includes("Read-Only"));

    const adminCheck = canManageServicePricing("admin");
    assert.equal(adminCheck.allowed, true);
    assert.equal(adminCheck.reason, undefined);
  });

  it("keeps only vet & spa categories and enforces biological weight tiers for 4 species", () => {
    const catalog = buildDefaultServiceCatalog();
    assert.ok(catalog.length > 0);
    for (const item of catalog) {
      assert.ok(item.category === "vet" || item.category === "spa");
      for (const sp of ALLOWED_PET_SPECIES) {
        const range = getSpeciesPriceDisplayRange(item, sp);
        assert.ok(range.minPrice > 0);
        assert.ok(range.maxPrice >= range.minPrice);
      }
    }

    assert.equal(isWeightTierAllowedForSpecies("Chó", "over_20"), true);
    assert.equal(isWeightTierAllowedForSpecies("Mèo", "over_20"), false);
    assert.equal(isWeightTierAllowedForSpecies("Thỏ", "over_20"), false);
    assert.equal(isWeightTierAllowedForSpecies("Thỏ", "10_to_20"), true);
    assert.equal(isWeightTierAllowedForSpecies("Chuột", "10_to_20"), true);
    assert.equal(clampWeightTierForSpecies("Mèo", "over_20"), "10_to_20");
    assert.equal(clampWeightTierForSpecies("Chuột", "over_20"), "10_to_20");
  });

  it("BR-SET-03 / EC-SET-01 / EC-SET-02: blocks hard-delete when bookings exist and blocks disabling last active service", () => {
    const catalog = buildDefaultServiceCatalog();
    const first = catalog[0];
    const bookings: Booking[] = [
      {
        id: "bk-svc-1",
        code: "DL-2026-0801",
        service: first.name,
        serviceSlug: first.slug,
        petType: "Chó",
        petName: "Milo",
        date: "2026-12-03",
        timeSlot: "09:00",
        fullName: "Nguyễn Minh Anh",
        phone: "0901234567",
        status: "Đã xác nhận",
        createdAt: "2026-11-27T08:00:00Z",
      },
    ];

    const blockedDelete = evaluateServiceDeleteGuard(first, catalog, bookings);
    assert.equal(blockedDelete.allowed, false);
    assert.equal(blockedDelete.suggestPauseInstead, true);
    assert.equal(blockedDelete.activeBookingCount, 1);

    const unusedDelete = evaluateServiceDeleteGuard(catalog[1], catalog, bookings);
    assert.equal(unusedDelete.allowed, true);

    const singleActiveCatalog = [{ ...first, active: true }];
    const blockedDeactivate = evaluateServiceDeactivateGuard(
      singleActiveCatalog[0],
      singleActiveCatalog,
      bookings
    );
    assert.equal(blockedDeactivate.allowed, false);
  });

  it("EC-SET-03: validates duplicate name/slug, minimum price floor, and monotonic weight tiers", () => {
    const catalog = buildDefaultServiceCatalog();
    const sample = catalog[0];

    const dupName = validateServiceCatalogInput(
      {
        name: sample.name,
        durationMinutes: 45,
        weightBased: false,
        active: true,
        speciesFixedPrices: sample.speciesFixedPrices,
        speciesWeightMatrix: sample.speciesWeightMatrix,
      },
      catalog,
      null
    );
    assert.equal(dupName.valid, false);
    assert.ok(dupName.errors.name);

    const invertedTiers = validateServiceCatalogInput(
      {
        name: "Spa thử nghiệm mới",
        durationMinutes: 60,
        weightBased: true,
        active: true,
        speciesFixedPrices: sample.speciesFixedPrices,
        speciesWeightMatrix: {
          ...sample.speciesWeightMatrix,
          Chó: {
            under_5: 300000,
            "5_to_10": 250000, // thấp hơn under_5 -> phải chặn
            "10_to_20": 400000,
            over_20: 500000,
          },
        },
      },
      catalog,
      null
    );
    assert.equal(invertedTiers.valid, false);
    assert.ok(invertedTiers.errors["matrix_Chó_5_to_10"]);
  });

  it("BR-SET-04: previews bulk % adjustment with 10k rounding & 50k floor, clones uniquely, and resolves channel payment modes", () => {
    const catalog = buildDefaultServiceCatalog();
    const bulkUp = previewBulkPriceAdjustment(catalog, "vet", 10);
    assert.equal(bulkUp.valid, true);
    assert.ok(bulkUp.rows.length > 0);
    for (const row of bulkUp.rows) {
      assert.equal(row.category, "vet");
      assert.equal(row.dogAfter % 10000, 0);
      assert.ok(row.dogAfter >= MIN_SERVICE_PRICE_VND);
    }

    const bulkFloor = previewBulkPriceAdjustment(
      [
        {
          ...catalog[0],
          weightBased: false,
          speciesFixedPrices: { Chó: 60000, Mèo: 50000, Thỏ: 50000, Chuột: 50000 },
        },
      ],
      "all",
      -50
    );
    assert.equal(bulkFloor.valid, true);
    assert.equal(bulkFloor.updatedServices[0].speciesFixedPrices.Mèo, MIN_SERVICE_PRICE_VND);

    const cloned = buildClonedServiceDraft(catalog[0], catalog);
    assert.equal(cloned.name, `${catalog[0].name} (Bản sao)`);
    assert.equal(resolveServiceOnlinePaymentMode(cloned), "allow_both");
    assert.equal(resolveServiceCounterPaymentMode(cloned), "flexible");
  });
});
