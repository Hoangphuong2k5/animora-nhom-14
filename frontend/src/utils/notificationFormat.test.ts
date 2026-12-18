import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  compactNotificationCopy,
  formatCustomerNotificationContent,
  formatNotificationRelativeTime,
} from "./notificationFormat";

describe("notificationFormat", () => {
  it("formats ISO UTC timestamps into readable relative Vietnamese labels without T...Z", () => {
    const now = new Date("2026-12-16T07:00:00.000Z").getTime();

    assert.strictEqual(
      formatNotificationRelativeTime("2026-12-16T06:59:30.000Z", now),
      "Vừa xong"
    );
    assert.strictEqual(
      formatNotificationRelativeTime("2026-12-16T06:45:00.000Z", now),
      "15 phút trước"
    );
    assert.strictEqual(
      formatNotificationRelativeTime("2026-12-16T02:25:17.000Z", now),
      "4 giờ trước"
    );
    assert.strictEqual(
      formatNotificationRelativeTime("2026-12-15T06:00:00.000Z", now),
      "Hôm qua"
    );
    assert.strictEqual(
      formatNotificationRelativeTime("2026-12-14T06:00:00.000Z", now),
      "2 ngày trước"
    );

    const older = formatNotificationRelativeTime("2026-11-28T02:25:17.000Z", now);
    assert.ok(!older.includes("T") && !older.includes("Z"), `Unexpected ISO string: ${older}`);

    // Nhãn đã format sẵn giữ nguyên
    assert.strictEqual(formatNotificationRelativeTime("5 phút trước", now), "5 phút trước");
  });

  it("compacts verbose new booking notifications into 2 crisp lines preserving full booking code", () => {
    const res = compactNotificationCopy(
      "Lịch hẹn mới BKG-20261216-471867",
      "Bạn có lịch hẹn mới cho thú cưng Mây Mây vào lúc 14:00 16/12/2026."
    );

    assert.strictEqual(res.title, "Lịch hẹn mới · Mây Mây");
    assert.strictEqual(res.subtitle, "14:00 16/12 · BKG-20261216-471867");
  });

  it("shortens redundant prefixes and years in general notifications", () => {
    const res = compactNotificationCopy(
      "Lịch hẹn BKG-20261216-471867 đã được đổi giờ",
      "Thời gian hẹn mới: 15:30 17/12/2026."
    );

    assert.strictEqual(res.title, "Lịch hẹn BKG-20261216-471867 đã được đổi giờ");
    assert.strictEqual(res.subtitle, "Giờ mới: 15:30 17/12");
  });

  it("localizes payment method codes and ISO dates in customer notification content", () => {
    assert.strictEqual(
      formatCustomerNotificationContent(
        "Lễ tân đã xác nhận hoàn 60.000đ (CASH). Đến lịch chăm sóc cho Gấu ngày 2026-12-19.",
        true
      ),
      "Lễ tân đã xác nhận hoàn 60.000đ (Tiền mặt). Đến lịch chăm sóc cho Gấu ngày 19/12/2026."
    );
  });
});
