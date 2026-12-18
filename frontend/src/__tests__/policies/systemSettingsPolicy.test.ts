import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Booking } from "@/types";
import {
  DEFAULT_CLINIC_CONTACT_SETTINGS,
  DEFAULT_PAYMENT_GATEWAY_SETTINGS,
  DEFAULT_POLICY_SETTINGS,
  DEFAULT_SYSTEM_SETTINGS,
  POLICY_PARAMETER_SPECS,
  buildSystemSettingsAuditCsv,
  buildSystemSettingsCsv,
  canManageSystemSettings,
  countCustomizedPolicyKeys,
  detectScheduleConflictWithSettings,
  formatDerivedOpeningHoursVi,
  formatTransferContentPreview,
  formatVietnamHotlineDisplay,
  simulatePayosHealthCheck,
  validateClinicContactSettings,
  validatePaymentGatewaySettings,
  validatePolicySettings,
} from "@/policies/systemSettingsPolicy";

describe("System Settings, 23 Golden Policies & PayOS SSOT (/admin/settings)", () => {
  it("BR-SET-01 & BR-SET-02: defines exact 23 SQL dbo.system_settings keys and restricts write to Admin only", () => {
    assert.equal(POLICY_PARAMETER_SPECS.length, 23);
    const uniqueSqlKeys = new Set(POLICY_PARAMETER_SPECS.map((s) => s.sqlKey));
    assert.equal(uniqueSqlKeys.size, 23);
    assert.ok(uniqueSqlKeys.has("inventory.reorder_default_period_days"));
    assert.ok(uniqueSqlKeys.has("inventory.reorder_default_reserve_days"));
    assert.ok(uniqueSqlKeys.has("inventory.default_min_stock_rx"));
    assert.ok(uniqueSqlKeys.has("inventory.default_min_stock_retail"));
    assert.equal(canManageSystemSettings("admin").allowed, true);
    assert.equal(canManageSystemSettings("manager").allowed, false);
    assert.equal(canManageSystemSettings("receptionist").allowed, false);
    assert.equal(countCustomizedPolicyKeys(DEFAULT_POLICY_SETTINGS), 0);
    assert.equal(
      countCustomizedPolicyKeys({
        ...DEFAULT_POLICY_SETTINGS,
        lateCancelFeePct: 25,
        leaveMonthlyQuotaDays: 5,
      }),
      2
    );
  });

  it("EC-SET-05: validates operating hours & lunch break bounds and blocks 24/7 or invalid lunch windows", () => {
    assert.equal(validatePolicySettings(DEFAULT_POLICY_SETTINGS).valid, true);

    const lunchOutside = validatePolicySettings({
      ...DEFAULT_POLICY_SETTINGS,
      clinicWorkEndTime: "16:00",
      clinicLunchStartTime: "15:30",
      clinicLunchEndTime: "16:30",
    });
    assert.equal(lunchOutside.valid, false);
    assert.ok(lunchOutside.errors.clinicLunchEndTime);

    const open247 = validatePolicySettings({
      ...DEFAULT_POLICY_SETTINGS,
      clinicWorkStartTime: "00:00",
      clinicWorkEndTime: "23:59",
    });
    assert.equal(open247.valid, false);
    assert.ok(open247.errors.clinicWorkStartTime);
    assert.ok(open247.errors.clinicWorkEndTime);

    const derived = formatDerivedOpeningHoursVi(DEFAULT_POLICY_SETTINGS);
    assert.ok(derived.includes("08:00 – 17:00"));
    assert.ok(derived.includes("12:00 – 13:00"));
    assert.ok(derived.includes("Nghỉ Chủ Nhật"));
  });

  it("BR-SET-07 & EC-SET-06: detects future active bookings conflicting with narrowed operating hours or shifted lunch", () => {
    const bookings: Booking[] = [
      {
        id: "bk-1",
        code: "DL-2026-0901",
        service: "Khám tổng quát",
        petType: "Chó",
        petName: "Milo",
        date: "2026-12-02",
        timeSlot: "16:00",
        fullName: "Nguyễn Minh Anh",
        phone: "0901234567",
        status: "Đã xác nhận",
        createdAt: "2026-11-27T08:00:00Z",
      },
      {
        id: "bk-2",
        code: "DL-2026-0902",
        service: "Spa & Tắm",
        petType: "Mèo",
        petName: "Mochi",
        date: "2026-12-02",
        timeSlot: "11:30",
        fullName: "Trần Bảo Ngọc",
        phone: "0902234567",
        status: "Giữ chỗ",
        createdAt: "2026-11-27T08:10:00Z",
      },
      {
        id: "bk-cancelled",
        code: "DL-2026-0903",
        service: "Khám tổng quát",
        petType: "Chó",
        petName: "Bơ",
        date: "2026-12-02",
        timeSlot: "16:30",
        fullName: "Lê Quốc Bảo",
        phone: "0903234567",
        status: "Đã hủy",
        createdAt: "2026-11-27T08:20:00Z",
      },
    ];

    const conflicts = detectScheduleConflictWithSettings(
      {
        ...DEFAULT_POLICY_SETTINGS,
        clinicWorkEndTime: "16:00",
        clinicLunchStartTime: "11:30",
        clinicLunchEndTime: "12:30",
      },
      bookings,
      "2026-11-27"
    );

    assert.equal(conflicts.length, 2);
    assert.ok(conflicts.some((c) => c.bookingCode === "DL-2026-0901"));
    assert.ok(conflicts.some((c) => c.bookingCode === "DL-2026-0902"));
    assert.ok(!conflicts.some((c) => c.bookingCode === "DL-2026-0903"));
  });

  it("BR-SET-05 & EC-SET-07: blocks disabling both online prepaid methods and validates clinic contact without 24/7", () => {
    const bothOff = validatePaymentGatewaySettings({
      ...DEFAULT_PAYMENT_GATEWAY_SETTINGS,
      payosQrEnabled: false,
      bankTransferEnabled: false,
    });
    assert.equal(bothOff.valid, false);
    assert.ok(bothOff.errors.payosQrEnabled);

    const onlyBankOn = validatePaymentGatewaySettings({
      ...DEFAULT_PAYMENT_GATEWAY_SETTINGS,
      payosQrEnabled: false,
      bankTransferEnabled: true,
    });
    assert.equal(onlyBankOn.valid, true);

    const badClinic = validateClinicContactSettings({
      ...DEFAULT_CLINIC_CONTACT_SETTINGS,
      clinicName: "Animora Cấp cứu 24/7",
      hotline: "12345",
      supportEmail: "not-an-email",
    });
    assert.equal(badClinic.valid, false);
    assert.ok(badClinic.errors.clinicName);
    assert.ok(badClinic.errors.hotline);
    assert.ok(badClinic.errors.supportEmail);
    assert.equal(formatVietnamHotlineDisplay("+84337203332"), "0337 203 332");
    assert.equal(
      formatTransferContentPreview("ANIMORA {CODE}", "DL-2026-0102"),
      "ANIMORA DL-2026-0102"
    );
  });

  it("EC-SET-10: masks PayOS secrets, neutralizes CSV Formula Injection, and emits UTF-8 BOM", () => {
    const health = simulatePayosHealthCheck(DEFAULT_PAYMENT_GATEWAY_SETTINGS);
    assert.equal(health.status, "connected");
    assert.ok(health.message.includes("PAYOS-••••-392A"));

    const settingsCsv = buildSystemSettingsCsv(DEFAULT_SYSTEM_SETTINGS);
    assert.ok(settingsCsv.startsWith("\uFEFF"));
    assert.ok(settingsCsv.includes("clinic.work_start_time"));
    assert.ok(settingsCsv.includes("booking.late_cancel_fee_pct"));
    assert.ok(!settingsCsv.toLowerCase().includes("checksum"));

    const auditCsv = buildSystemSettingsAuditCsv([
      {
        id: "a1",
        group: "operational_policy",
        actionLabel: "=CMD('calc')",
        actorName: "+Admin",
        targetKey: "booking.late_cancel_fee_pct",
        beforeState: "30",
        afterState: "-25",
        reason: "@formula test",
        createdAt: "2026-11-27T09:00:00+07:00",
      },
    ]);
    assert.ok(auditCsv.startsWith("\uFEFF"));
    assert.ok(auditCsv.includes(`"'=CMD('calc')"`));
    assert.ok(auditCsv.includes(`"'+Admin"`));
    assert.ok(auditCsv.includes(`"'-25"`));
    assert.ok(auditCsv.includes(`"'@formula test"`));
  });
});
