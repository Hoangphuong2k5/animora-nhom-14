import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildUserAuditLogsCsv,
  buildUsersListCsv,
  evaluateAccountActionGuard,
  validateNewAccountInput,
  type SystemUserAccount,
} from "@/policies/userAccountPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { PurchaseOrder } from "@/data/managerOpsData";

const SAMPLE_SYSTEM_USERS: SystemUserAccount[] = [
  { id: "admin-root", fullName: "Animora Administrator", email: "admin@animora.vn", phone: "0900000001", role: "admin", status: "active", createdAt: "2026-01-01" },
  { id: "mgr-1", fullName: "Animora Manager", email: "manager@animora.vn", phone: "0900000002", role: "manager", status: "active", createdAt: "2026-01-01" },
  { id: "exp-vet-01", fullName: "BS. Nguyễn Văn Tuấn Anh", email: "vet@animora.vn", phone: "0912345678", role: "vet", status: "active", createdAt: "2026-01-01", licenseNumber: "CCHN-001", licenseVerifiedExternally: true },
  { id: "sup-1", fullName: "Công ty TNHH Royal Canin Việt Nam", email: "royal@sup.vn", phone: "02838221111", role: "supplier", status: "active", createdAt: "2026-01-01", supplierCode: "SUP-RC" },
  { id: "cus-1", fullName: "Phan Thị Đinh Thùy", email: "thuy@gmail.com", phone: "0337203332", role: "user", status: "active", createdAt: "2026-01-01" },
];

describe("User Account & RBAC Policy (Animora v1.5 — /admin/users)", () => {
  it("EC-USR-01 & EC-USR-02: blocks self-lock, last active admin lock, and KH/SUP escalation to Admin or Vet", () => {
    const admin = SAMPLE_SYSTEM_USERS.find((u) => u.role === "admin")!;
    const customer = SAMPLE_SYSTEM_USERS.find((u) => u.role === "user")!;

    const selfCheck = evaluateAccountActionGuard({
      action: "lock_toggle",
      target: admin,
      allUsers: SAMPLE_SYSTEM_USERS,
      actorId: admin.id,
    });
    assert.equal(selfCheck.allowed, false);

    const lastAdminCheck = evaluateAccountActionGuard({
      action: "lock_toggle",
      target: admin,
      allUsers: SAMPLE_SYSTEM_USERS,
      actorId: "other-admin",
    });
    assert.equal(lastAdminCheck.allowed, false);

    const escAdmin = evaluateAccountActionGuard({
      action: "role_change",
      target: customer,
      newRole: "admin",
      allUsers: SAMPLE_SYSTEM_USERS,
      actorId: admin.id,
    });
    assert.equal(escAdmin.allowed, false);

    const escVet = evaluateAccountActionGuard({
      action: "role_change",
      target: customer,
      newRole: "vet",
      allUsers: SAMPLE_SYSTEM_USERS,
      actorId: admin.id,
    });
    assert.equal(escVet.allowed, false);
  });

  it("EC-USR-03 & EC-USR-04: blocks locking/role-changing Vet with active bookings and Supplier with open POs", () => {
    const admin = SAMPLE_SYSTEM_USERS.find((u) => u.role === "admin")!;
    const vet = SAMPLE_SYSTEM_USERS.find((u) => u.id === "exp-vet-01")!;
    const sup = SAMPLE_SYSTEM_USERS.find((u) => u.id === "sup-1")!;

    const activeBookings: ExtendedBooking[] = [
      {
        id: "bk-1",
        code: "DL-7788",
        date: "2026-11-27",
        timeSlot: "10:00",
        service: "Khám tổng quát",
        petName: "Mochi",
        petType: "Mèo",
        fullName: "Nguyễn Minh Anh",
        phone: "0901234567",
        staffId: "exp-vet-01",
        staffName: "BS. Nguyễn Văn Tuấn Anh",
        status: "Đã xác nhận",
        createdAt: "2026-11-26 10:00",
      } as unknown as ExtendedBooking,
    ];

    const vetGuard = evaluateAccountActionGuard({
      action: "lock_toggle",
      target: vet,
      allUsers: SAMPLE_SYSTEM_USERS,
      actorId: admin.id,
      bookings: activeBookings,
    });
    assert.equal(vetGuard.allowed, false);
    assert.deepEqual(vetGuard.blockingRefs, ["DL-7788"]);

    const openPos: PurchaseOrder[] = [
      {
        id: "po-open",
        code: "PO-2026-999",
        supplierName: sup.fullName,
        createdAt: "2026-11-26",
        expectedDate: "2026-11-30",
        status: "received_partial",
        lines: [{ productId: "p-1", productName: "Hạt", quantity: 10, unitCost: 100000 }],
      },
    ];

    const supGuard = evaluateAccountActionGuard({
      action: "role_change",
      target: sup,
      newRole: "user",
      allUsers: SAMPLE_SYSTEM_USERS,
      actorId: admin.id,
      purchaseOrders: openPos,
    });
    assert.equal(supGuard.allowed, false);
    assert.deepEqual(supGuard.blockingRefs, ["PO-2026-999"]);
  });

  it("EC-USR-05 & EC-USR-06: validates duplicate email/+84 phone and requires CCHN + manual check for Vet", () => {
    const dupPhone = validateNewAccountInput(
      {
        fullName: "NV Mới",
        email: "newstaff@animora.vn",
        phone: "+84 912 345 678",
        role: "care_staff",
        password: "password123",
      },
      SAMPLE_SYSTEM_USERS
    );
    assert.equal(dupPhone.valid, false);
    assert.equal(dupPhone.field, "phone");

    const missingLicenseCheck = validateNewAccountInput(
      {
        fullName: "BS. Mới",
        email: "vet.new@animora.vn",
        phone: "0945678910",
        role: "vet",
        password: "password123",
        licenseNumber: "CCHN-TY-79-999999",
        licenseVerifiedExternally: false,
      },
      SAMPLE_SYSTEM_USERS
    );
    assert.equal(missingLicenseCheck.valid, false);
    assert.equal(missingLicenseCheck.field, "licenseVerifiedExternally");
  });

  it("EC-USR-08: CSV export neutralizes spreadsheet formulas", () => {
    const customer = SAMPLE_SYSTEM_USERS.find((u) => u.role === "user")!;

    const usersCsv = buildUsersListCsv([
      {
        ...customer,
        fullName: "=CMD('calc')",
        lockedReason: "+SUM(A1:A2)",
        status: "locked",
      },
    ]);
    assert.ok(usersCsv.startsWith("\uFEFF"));
    assert.ok(usersCsv.includes("'=CMD('calc')"));
    assert.ok(usersCsv.includes("'+SUM(A1:A2)"));

    const auditCsv = buildUserAuditLogsCsv([
      {
        id: "a-1",
        category: "reset_password",
        actionLabel: "Đặt lại mật khẩu tài khoản",
        actorId: "admin-root",
        actorName: "Animora Administrator",
        targetUserId: customer.id,
        targetUserName: customer.fullName,
        targetEmail: customer.email,
        beforeState: "Mật khẩu cũ",
        afterState: "Đã cấp mật khẩu tạm mới (ẩn giá trị)",
        reason: "@formula, hỗ trợ KH",
        createdAt: "2026-11-27 10:00",
      },
    ]);
    assert.ok(auditCsv.startsWith("\uFEFF"));
    assert.ok(auditCsv.includes("'@formula"));
  });
});
