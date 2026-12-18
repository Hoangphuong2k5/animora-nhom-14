import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDashboardSnapshot,
  buildSystemAuditLogsCsv,
  buildUnifiedSystemAuditLogs,
  remapPortalHrefForAdmin,
  searchPortalEntities,
  type DashboardAccountRecord,
} from "@/policies/dashboardPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { PurchaseOrder } from "@/data/managerOpsData";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";

const SAMPLE_7_ROLES_ACCOUNTS: DashboardAccountRecord[] = [
  { id: "ad-1", fullName: "Admin", email: "admin@animora.vn", role: "admin", status: "active", createdAt: "2026-01-01" },
  { id: "ql-1", fullName: "Manager", email: "manager@animora.vn", role: "manager", status: "active", createdAt: "2026-01-01" },
  { id: "vet-1", fullName: "BS. Tuấn Anh", email: "vet@animora.vn", role: "vet", status: "active", createdAt: "2026-01-01" },
  { id: "care-1", fullName: "NVCS Thùy", email: "care@animora.vn", role: "care_staff", status: "active", createdAt: "2026-01-01" },
  { id: "rec-1", fullName: "LT Thùy", email: "rec@animora.vn", role: "receptionist", status: "active", createdAt: "2026-01-01" },
  { id: "sup-1", fullName: "Royal Canin", email: "sup@animora.vn", role: "supplier", status: "active", createdAt: "2026-01-01" },
  { id: "usr-1", fullName: "Khách", email: "user@animora.vn", role: "user", status: "active", createdAt: "2026-01-01" },
];

describe("Dashboard SSOT Policy & Cross-Portal Sync (Animora v1.5)", () => {
  it("EC-DSH-01: Sunday does not trigger false 0-vet or absent-receptionist alerts", () => {
    // 2026-11-29 is a Sunday
    const sundayNow = new Date(2026, 10, 29, 10, 0, 0);
    const snap = buildDashboardSnapshot({
      period: "7d",
      now: sundayNow,
      bookings: [],
      shopOrders: [],
      returnRequests: [],
      invoices: [],
      manualLedgers: [],
      purchaseOrders: [],
      products: [],
      stockMovements: [],
      expertShiftRequests: [],
      receptionistLeaveRequests: [],
      medicineBoxRequests: [],
      accounts: SAMPLE_7_ROLES_ACCOUNTS,
      lockedPostpaidCustomerCount: 0,
      overdueVaccinePetCount: 0,
    });

    assert.equal(snap.isSunday, true);
    assert.equal(snap.managerSummary.zeroVetsToday, false);
    assert.equal(snap.managerSummary.receptionistAbsentToday, false);
    assert.equal(
      snap.managerActionAlerts.some((a) => a.id === "mgr-coverage"),
      false
    );
    assert.equal(
      snap.staffTodayRoster.every((s) => s.dutyStatusToday === "sunday_off"),
      true
    );
  });

  it("BR-DSH-04 & EC-DSH-04: counts open POs (sent..received_partial), ignores draft/closed_short & hidden products", () => {
    // 2026-11-27 is a Friday
    const fridayNow = new Date(2026, 10, 27, 10, 0, 0);
    const pos: PurchaseOrder[] = [
      {
        id: "po-draft",
        code: "PO-DRAFT",
        supplierName: "NCC A",
        createdAt: "2026-11-26",
        expectedDate: "2026-11-30",
        status: "draft",
        lines: [{ productId: "p-1", productName: "Hạt A", quantity: 10, unitCost: 10000 }],
      },
      {
        id: "po-partial",
        code: "PO-PARTIAL",
        supplierName: "NCC A",
        createdAt: "2026-11-26",
        expectedDate: "2026-11-30",
        status: "received_partial",
        lines: [
          {
            productId: "p-1",
            productName: "Hạt A",
            quantity: 20,
            receivedQuantity: 5,
            unitCost: 10000,
          },
        ],
      },
      {
        id: "po-closed",
        code: "PO-CLOSED",
        supplierName: "NCC A",
        createdAt: "2026-11-25",
        expectedDate: "2026-11-28",
        status: "closed_short",
        lines: [
          {
            productId: "p-1",
            productName: "Hạt A",
            quantity: 10,
            receivedQuantity: 8,
            unitCost: 10000,
          },
        ],
      },
    ];
    const prods: ExtendedProduct[] = [
      {
        id: "p-1",
        name: "Hạt A",
        category: "food",
        price: 150000,
        stock: 2,
        isHidden: false,
      } as ExtendedProduct,
      {
        id: "p-hidden",
        name: "Hạt Ngừng KD",
        category: "food",
        price: 150000,
        stock: 0,
        isHidden: true,
      } as ExtendedProduct,
    ];

    const snap = buildDashboardSnapshot({
      period: "30d",
      now: fridayNow,
      bookings: [],
      shopOrders: [],
      returnRequests: [],
      invoices: [],
      manualLedgers: [],
      purchaseOrders: pos,
      products: prods,
      stockMovements: [],
      expertShiftRequests: [],
      receptionistLeaveRequests: [],
      medicineBoxRequests: [],
      accounts: SAMPLE_7_ROLES_ACCOUNTS,
      lockedPostpaidCustomerCount: 1,
      overdueVaccinePetCount: 2,
    });

    assert.equal(snap.managerSummary.openPoCount, 1); // only PO-PARTIAL
    assert.equal(
      snap.reorderItems.some((r) => r.productId === "p-hidden"),
      false
    );
    assert.equal(snap.roleAccountSummary.length, 7);
    assert.equal(snap.donutBreakdown.length, 3);
    assert.equal(
      snap.donutBreakdown.some((d) => d.name.toLowerCase().includes("khách sạn")),
      false
    );
  });

  it("BR-DSH-02 & EC-DSH-07: remaps /manager/* links to /admin/* and strips createPO params", () => {
    assert.equal(
      remapPortalHrefForAdmin("/manager/staff?tab=requests"),
      "/admin/staff?tab=requests"
    );
    assert.equal(
      remapPortalHrefForAdmin("/manager/shop?tab=suppliers&createPO=1&productId=p-1"),
      "/admin/shop?tab=suppliers"
    );
    assert.equal(remapPortalHrefForAdmin("/admin/users"), "/admin/users");
  });

  it("BR-DSH-10 & EC-DSH-08: Ctrl+K search normalizes +84/spaced phones and excludes unsupported species", () => {
    const bookings: ExtendedBooking[] = [
      {
        id: "bk-1",
        code: "DL-9988",
        date: "2026-11-27",
        timeSlot: "09:00",
        service: "Khám tổng quát",
        petName: "Mochi",
        petType: "Mèo",
        fullName: "Nguyễn Minh Anh",
        phone: "0901234567",
        status: "Đã xác nhận",
        createdAt: "2026-11-26 09:00",
      } as unknown as ExtendedBooking,
    ];

    const phoneHits = searchPortalEntities({
      query: "+84 901 234 567",
      portal: "admin",
      staticPages: [],
      bookings,
      customers: [
        {
          id: "c-1",
          fullName: "Nguyễn Minh Anh",
          phone: "0901234567",
          accountType: "web",
        },
      ],
    });
    assert.ok(phoneHits.some((h) => h.href === "/admin/bookings?code=DL-9988"));
    assert.ok(phoneHits.some((h) => h.href === "/admin/customers?q=0901234567"));

    const speciesHits = searchPortalEntities({
      query: "vẹt",
      portal: "manager",
      staticPages: [],
      pets: [
        { id: "pet-bad", name: "Vẹt Xanh", species: "Chim", ownerName: "A" },
        { id: "pet-ok", name: "Bé Vẹt", species: "Mèo", ownerName: "B" },
      ],
    });
    assert.equal(speciesHits.length, 1);
    assert.equal(speciesHits[0].id, "ent-pet-pet-ok");
  });

  it("BR-DSH-08 & EC-DSH-09: merges audit logs across modules and exports UTF-8 BOM CSV with formula neutralization", () => {
    const logs = buildUnifiedSystemAuditLogs({
      voucherAuditLogs: [
        {
          id: "v-1",
          voucherCode: "ANIMORA15-TEST",
          action: "ISSUE_PA2",
          actorLabel: "Quản lý",
          detail: '=HYPERLINK("http://evil"), cấp bù PA2',
          timestamp: "27-11-2026 09:30",
        },
      ],
    });

    assert.equal(logs.length, 1);
    const csv = buildSystemAuditLogsCsv(logs);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes("'=HYPERLINK("));
    assert.ok(csv.includes("cấp bù PA2"));
  });
});
