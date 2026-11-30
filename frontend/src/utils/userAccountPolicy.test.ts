import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SYSTEM_USERS_V15,
  buildUnifiedSystemUsers,
  buildUserAuditLogsCsv,
  buildUsersListCsv,
  evaluateAccountActionGuard,
  migrateLegacyAdminUsersV15,
  provisionNewSystemAccount,
  resetSystemAccountPasswordWithAudit,
  validateNewAccountInput,
} from "./userAccountPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { PurchaseOrder } from "@/data/managerOpsData";

describe("User Account & RBAC Policy (Animora v1.5 — /admin/users)", () => {
  it("EC-USR-10 & BR-USR-01: migrates legacy receptionist/suppliers, drops non-v1.5 roles, and merges web users + lock meta", () => {
    const legacy = [
      {
        id: "receptionist-01",
        fullName: "Lễ Tân Quầy Animora",
        email: "receptionist@animora.vn",
        phone: "0987654321",
        role: "receptionist",
        status: "active" as const,
        createdAt: "2026-01-25",
      },
      {
        id: "tch-old",
        fullName: "Trạm Cứu Hộ Cũ",
        email: "shelter@animora.vn",
        role: "shelter",
        status: "active" as const,
      },
      {
        id: "trn-old",
        fullName: "Huấn Luyện Viên Cũ",
        email: "trainer@animora.vn",
        role: "trainer",
        status: "active" as const,
      },
    ];

    const migrated = migrateLegacyAdminUsersV15(legacy);
    assert.equal(
      migrated.some((u) => u.email === "shelter@animora.vn"),
      false
    );
    assert.equal(
      migrated.some((u) => u.email === "trainer@animora.vn"),
      false
    );
    assert.equal(
      migrated.find((u) => u.role === "receptionist")?.fullName,
      "LT. Trần Ngọc Bảo Trâm"
    );
    assert.equal(
      migrated.filter((u) => u.role === "supplier").length,
      3
    );

    const unified = buildUnifiedSystemUsers({
      storedAdminUsers: migrated,
      webUsers: [
        {
          id: "u-new-web",
          fullName: "Trần Bảo Long",
          email: "long.tran@gmail.com",
          phone: "0911223344",
          passwordHash: "123456",
          role: "owner",
          createdAt: "2026-11-26",
          addresses: [],
        },
      ],
      customerLockMetaMap: {
        "0911223344": {
          status: "locked",
          reason: "Khách yêu cầu khóa tạm",
          updatedBy: "Animora Administrator",
          updatedAt: "2026-11-27T09:00:00Z",
        },
      },
    });

    const syncedCustomer = unified.find((u) => u.email === "long.tran@gmail.com");
    assert.ok(syncedCustomer);
    assert.equal(syncedCustomer.status, "locked");
    assert.equal(syncedCustomer.lockedReason, "Khách yêu cầu khóa tạm");
  });

  it("EC-USR-01 & EC-USR-02: blocks self-lock, last active admin lock, and KH/SUP escalation to Admin or Vet", () => {
    const admin = DEFAULT_SYSTEM_USERS_V15.find((u) => u.role === "admin")!;
    const customer = DEFAULT_SYSTEM_USERS_V15.find((u) => u.role === "user")!;

    // Self-lock blocked
    const selfCheck = evaluateAccountActionGuard({
      action: "lock_toggle",
      target: admin,
      allUsers: DEFAULT_SYSTEM_USERS_V15,
      actorId: admin.id,
    });
    assert.equal(selfCheck.allowed, false);

    // Last active admin blocked even by another actor
    const lastAdminCheck = evaluateAccountActionGuard({
      action: "lock_toggle",
      target: admin,
      allUsers: DEFAULT_SYSTEM_USERS_V15,
      actorId: "other-admin",
    });
    assert.equal(lastAdminCheck.allowed, false);

    // KH -> Admin blocked
    const escAdmin = evaluateAccountActionGuard({
      action: "role_change",
      target: customer,
      newRole: "admin",
      allUsers: DEFAULT_SYSTEM_USERS_V15,
      actorId: admin.id,
    });
    assert.equal(escAdmin.allowed, false);

    // KH -> Vet blocked (must verify CCHN manually & provision)
    const escVet = evaluateAccountActionGuard({
      action: "role_change",
      target: customer,
      newRole: "vet",
      allUsers: DEFAULT_SYSTEM_USERS_V15,
      actorId: admin.id,
    });
    assert.equal(escVet.allowed, false);
  });

  it("EC-USR-03 & EC-USR-04: blocks locking/role-changing Vet with active bookings and Supplier with open POs", () => {
    const admin = DEFAULT_SYSTEM_USERS_V15.find((u) => u.role === "admin")!;
    const vet = DEFAULT_SYSTEM_USERS_V15.find((u) => u.id === "exp-vet-01")!;
    const sup = DEFAULT_SYSTEM_USERS_V15.find((u) => u.id === "sup-1")!;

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
        staffName: "BS. Lê Huy Hoàng",
        status: "Đã xác nhận",
        createdAt: "2026-11-26 10:00",
      } as unknown as ExtendedBooking,
    ];

    const vetGuard = evaluateAccountActionGuard({
      action: "lock_toggle",
      target: vet,
      allUsers: DEFAULT_SYSTEM_USERS_V15,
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
      allUsers: DEFAULT_SYSTEM_USERS_V15,
      actorId: admin.id,
      purchaseOrders: openPos,
    });
    assert.equal(supGuard.allowed, false);
    assert.deepEqual(supGuard.blockingRefs, ["PO-2026-999"]);
  });

  it("EC-USR-05 & EC-USR-06: validates duplicate email/+84 phone/supplierCode and requires CCHN + manual check for Vet", () => {
    const dupPhone = validateNewAccountInput(
      {
        fullName: "NV Mới",
        email: "newstaff@animora.vn",
        phone: "+84 912 345 678", // trùng BS Hoàng (0912345678)
        role: "care_staff",
        password: "password123",
      },
      DEFAULT_SYSTEM_USERS_V15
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
      DEFAULT_SYSTEM_USERS_V15
    );
    assert.equal(missingLicenseCheck.valid, false);
    assert.equal(missingLicenseCheck.field, "licenseVerifiedExternally");

    const validVet = provisionNewSystemAccount({
      input: {
        fullName: "BS. Trần Minh Quang",
        email: "vet.quang@animora.vn",
        phone: "0945678910",
        role: "vet",
        password: "password123",
        licenseNumber: "CCHN-TY-79-999999",
        licenseVerifiedExternally: true,
        baseSalary: 17000000,
      },
      existingUsers: DEFAULT_SYSTEM_USERS_V15,
      now: new Date(2026, 10, 27, 1, 30, 0), // 01:30 UTC+7 (EC-USR-09)
    });
    assert.equal(validVet.ok, true);
    assert.equal(validVet.account?.createdAt, "2026-11-27");
    assert.equal(validVet.account?.licenseNumber, "CCHN-TY-79-999999");
  });

  it("EC-USR-08: reset password never exposes plaintext password in audit/CSV and neutralizes CSV formulas", () => {
    const customer = DEFAULT_SYSTEM_USERS_V15.find((u) => u.role === "user")!;
    const res = resetSystemAccountPasswordWithAudit({
      target: customer,
      newPassword: "SuperSecret999",
      reason: "Khách quên mật khẩu và gọi xác minh",
    });
    assert.equal(res.ok, true);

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
    assert.equal(usersCsv.includes("SuperSecret999"), false);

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
    assert.equal(auditCsv.includes("SuperSecret999"), false);
  });
});
