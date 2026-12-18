import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatAuditActionLabel,
  formatAuditActorName,
  formatAuditDiffPair,
  formatAuditEntityLabel,
  formatAuditState,
  isBookingAuditRow,
  isPetAuditRow,
  isStaffAuditRow,
} from "@/utils/auditLogFormatter";

describe("Audit Log Vietnamese SSOT Formatter", () => {
  it("formats DELETE_SERVICE and CREATE_SERVICE without leaking dbo.*, raw keys, booleans, or unformatted VND", () => {
    const deleteEntity = formatAuditEntityLabel(
      "dbo.services",
      9,
      JSON.stringify({ service_id: 9, name: "Khám tổng quát (Bản sao)", service_kind: "MEDICAL" }),
      JSON.stringify({ deleted: true })
    );
    assert.equal(deleteEntity, "Dịch vụ: Khám tổng quát (Bản sao)");
    assert.ok(!deleteEntity.includes("dbo."));

    const deleteDiff = formatAuditDiffPair(
      JSON.stringify({ service_id: 9, name: "Khám tổng quát (Bản sao)", service_kind: "MEDICAL" }),
      JSON.stringify({ deleted: true }),
      { entityName: "dbo.services", entityId: 9 }
    );
    assert.ok(deleteDiff.before.includes("Tên: Khám tổng quát (Bản sao)"));
    assert.ok(deleteDiff.before.includes("Nhóm dịch vụ: Thú y & Lâm sàng"));
    assert.ok(!deleteDiff.before.includes("service_id"));
    assert.ok(!deleteDiff.before.includes("service_kind"));
    assert.ok(!deleteDiff.before.includes("MEDICAL"));
    assert.equal(deleteDiff.after, "Đã xóa khỏi hệ thống");

    const createDiff = formatAuditDiffPair(
      null,
      JSON.stringify({
        name: "Khám tổng quát (Bản sao)",
        service_kind: "MEDICAL",
        is_weight_based: false,
        duration_minutes: 30,
        price_count: 4,
        min_price: 140000,
      }),
      { entityName: "dbo.services", entityId: 9 }
    );
    assert.equal(createDiff.before, "—");
    assert.ok(createDiff.after.includes("Nhóm dịch vụ: Thú y & Lâm sàng"));
    assert.ok(createDiff.after.includes("Cách tính giá: Cố định theo loài"));
    assert.ok(createDiff.after.includes("Thời lượng: 30 phút"));
    assert.ok(createDiff.after.includes("Số mức giá: 4"));
    assert.ok(createDiff.after.includes("140.000₫"));
    assert.ok(!createDiff.after.includes("is_weight_based"));
    assert.ok(!createDiff.after.includes("duration_minutes"));
    assert.ok(!createDiff.after.includes("min_price"));
  });

  it("formats BULK_ADJUST_SERVICE_PRICE and dbo.system_settings with Vietnamese labels and units", () => {
    assert.equal(
      formatAuditActionLabel("BULK_ADJUST_SERVICE_PRICE"),
      "Điều chỉnh giá dịch vụ hàng loạt"
    );
    assert.equal(
      formatAuditEntityLabel("dbo.services", "BULK:ALL"),
      "Bảng giá hàng loạt: Tất cả dịch vụ"
    );

    const settingEntity = formatAuditEntityLabel(
      "dbo.system_settings",
      "booking.late_cancel_fee_pct"
    );
    assert.ok(!settingEntity.includes("dbo."));
    assert.ok(!settingEntity.includes("booking."));

    const settingDiff = formatAuditDiffPair(
      JSON.stringify({ setting_value: "20" }),
      JSON.stringify({ setting_value: "30" }),
      { entityName: "dbo.system_settings", entityId: "booking.late_cancel_fee_pct" }
    );
    assert.equal(settingDiff.before, "20%");
    assert.equal(settingDiff.after, "30%");
  });

  it("formats USER_STATUS_CHANGE and RESET_PASSWORD contextually in Vietnamese", () => {
    assert.equal(
      formatAuditActionLabel("USER_STATUS_CHANGE", null, { account_status: "LOCKED" }),
      "Khóa tài khoản"
    );
    assert.equal(
      formatAuditActionLabel("USER_STATUS_CHANGE", null, { account_status: "ACTIVE" }),
      "Mở khóa tài khoản"
    );

    const resetDiff = formatAuditDiffPair(
      JSON.stringify({ password_status: "MASKED" }),
      JSON.stringify({ password_status: "RESET_BY_ADMIN", sessions_revoked: true }),
      { entityName: "dbo.users", entityId: 50 }
    );
    assert.ok(resetDiff.before.includes("Đã mã hóa (ẩn)"));
    assert.ok(resetDiff.after.includes("Đã đặt lại bởi Admin"));
    assert.ok(resetDiff.after.includes("Đã thu hồi phiên đăng nhập cũ"));
    assert.ok(!resetDiff.after.includes("sessions_revoked"));
  });

  it("formats receptionist counter, staff leave, shop orders, and purchase orders cleanly", () => {
    assert.equal(formatAuditActionLabel("CHECK_IN_COUNTER"), "Check-in khách tại quầy");
    assert.equal(formatAuditActionLabel("LEAVE_APPROVE"), "Duyệt đơn nghỉ phép");
    assert.equal(formatAuditActionLabel("SHOP_ORDER_PACK"), "Đóng gói & trừ tồn kho đơn hàng");
    assert.equal(formatAuditActionLabel("PO_STOCK_COUNT"), "Kiểm đếm & ghi sổ nhập kho PO");

    const weightState = formatAuditState(
      JSON.stringify({ weight_kg: 12.5, total_amount: 350000, delta: 50000 })
    );
    assert.ok(weightState.includes("Cân nặng: 12.5 kg"));
    assert.ok(weightState.includes("Tổng tiền: 350.000₫"));
    assert.ok(weightState.includes("Chênh lệch: +50.000₫"));
  });

  it("correctly separates Staff, Booking, and Pet audit rows from unrelated HR_ADMIN logs", () => {
    const createServiceRow = {
      audit_group: "HR_ADMIN",
      action_type: "CREATE_SERVICE",
      entity_name: "dbo.services",
    };
    const leaveApproveRow = {
      audit_group: "HR_ADMIN",
      action_type: "LEAVE_APPROVE",
      entity_name: "dbo.leave_requests",
    };
    const lockUserRow = {
      audit_group: "HR_ADMIN",
      action_type: "USER_STATUS_CHANGE",
      entity_name: "dbo.users",
    };
    const restorePetRow = {
      audit_group: "PROFILE",
      action_type: "RESTORE_HIDDEN_PET",
      entity_name: "dbo.pets",
    };

    assert.equal(isStaffAuditRow(leaveApproveRow), true);
    assert.equal(isStaffAuditRow(createServiceRow), false);
    assert.equal(isStaffAuditRow(lockUserRow), false);

    assert.equal(isBookingAuditRow(createServiceRow), true);
    assert.equal(isBookingAuditRow(lockUserRow), false);

    assert.equal(isPetAuditRow(restorePetRow), true);
    assert.equal(isPetAuditRow(lockUserRow), false);
  });

  it("formats EMERGENCY_REASSIGNMENT_RESOLVE, cron auto-jobs, and SYSTEM actor in Vietnamese", () => {
    const emergencyDiff = formatAuditDiffPair(
      JSON.stringify({ option: "PENDING_DECISION" }),
      JSON.stringify({
        option: "CANCELLED_FULL_REFUND",
        waivedSurcharge: 0,
        extraDiscount: 0,
        refundPending: 165000,
      }),
      { entityName: "emergency_leave_reassignments", entityId: 1 }
    );
    assert.equal(emergencyDiff.before, "Phương án: Chờ phương án xử lý");
    assert.equal(
      emergencyDiff.after,
      "Phương án: Hủy lịch & hoàn tiền 100% · Tiền hoàn chờ xử lý: 165.000₫"
    );
    assert.ok(!emergencyDiff.after.includes("CANCELLED_FULL_REFUND"));
    assert.ok(!emergencyDiff.after.includes("Waived Surcharge"));
    assert.ok(!emergencyDiff.after.includes("Refund Pending"));

    assert.equal(formatAuditActorName(null, "SYSTEM"), "Hệ thống tự động");
    assert.equal(formatAuditActorName("SYSTEM", "SYSTEM"), "Hệ thống tự động");
    assert.equal(formatAuditActorName("Animora Administrator", "AD"), "Animora Administrator");

    assert.equal(
      formatAuditActionLabel("AUTO_HOLD_EXPIRED"),
      "Tự động hết hạn giữ chỗ Online"
    );
    assert.equal(
      formatAuditActionLabel("AUTO_NO_SHOW"),
      "Tự động chuyển Không đến (quá ân hạn)"
    );
    assert.equal(
      formatAuditActionLabel("CONFIRM_EMERGENCY_REFUND"),
      "Xác nhận hoàn tiền nghỉ đột xuất"
    );
    assert.equal(
      formatAuditEntityLabel("appointment_payments", 12),
      "Giao dịch hoàn tiền #12"
    );
  });
});
