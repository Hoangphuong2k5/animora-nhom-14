/**
 * Chuẩn hóa mốc thời gian thông báo (ISO UTC / timestamp) thành nhãn tương đối dễ đọc.
 */
export function formatNotificationRelativeTime(
  rawTime?: string | null,
  nowMs: number = Date.now()
): string {
  const trimmed = String(rawTime ?? "").trim();
  if (!trimmed) return "";

  const looksLikeTimestamp =
    /^\d{4}-\d{2}-\d{2}/.test(trimmed) || trimmed.includes("T") || trimmed.endsWith("Z");
  if (!looksLikeTimestamp) {
    return trimmed;
  }

  const parsed = new Date(trimmed);
  const ts = parsed.getTime();
  if (Number.isNaN(ts)) {
    return trimmed;
  }

  const diffMs = nowMs - ts;
  if (diffMs >= -60_000) {
    const diffMin = Math.max(0, Math.floor(diffMs / 60_000));
    if (diffMin < 1) return "Vừa xong";
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} giờ trước`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay === 1) return "Hôm qua";
    if (diffDay < 7) return `${diffDay} ngày trước`;
  }

  const dd = String(parsed.getDate()).padStart(2, "0");
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const hh = String(parsed.getHours()).padStart(2, "0");
  const min = String(parsed.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}`;
}

function shortenDateDdMmYyyy(text: string): string {
  return text.replace(/(\d{2}\/\d{2})\/\d{4}/g, "$1");
}

/**
 * Rút gọn tiêu đề & nội dung thông báo dài / lặp chữ (kể cả dữ liệu cũ từ DB) thành 2 dòng dễ quét mắt.
 */
export function compactNotificationCopy(
  rawTitle?: string | null,
  rawDescription?: string | null
): { title: string; subtitle: string } {
  const title = String(rawTitle ?? "").trim();
  const description = String(rawDescription ?? "").trim();

  // Mẫu cũ/mới: "Lịch hẹn mới BKG-..." + "Bạn có lịch hẹn mới cho thú cưng Mây Mây vào lúc 14:00 16/12/2026."
  const newBookingMatch = description.match(
    /cho thú cưng\s+(.+?)\s+vào lúc\s+([^.]+)\.?$/i
  );
  if (newBookingMatch) {
    const petName = newBookingMatch[1].trim();
    const slotTime = shortenDateDdMmYyyy(newBookingMatch[2].trim());
    const codeMatch =
      title.match(/\b((?:BKG|APT|DL)-[A-Z0-9-]+)\b/i) ||
      description.match(/\b((?:BKG|APT|DL)-[A-Z0-9-]+)\b/i);
    const code = codeMatch ? codeMatch[1] : "";

    return {
      title: `Lịch hẹn mới · ${petName}`,
      subtitle: [slotTime, code].filter(Boolean).join(" · "),
    };
  }

  // Mẫu mới đã rút gọn ở BE ("Lịch hẹn mới · Mây Mây" + "14:00 16/12/2026 · BKG-...")
  const compactSlot = shortenDateDdMmYyyy(
    description
      .replace(/^Bạn có\s+/i, "")
      .replace(/^Thời gian hẹn mới:\s*/i, "Giờ mới: ")
      .replace(/\.$/, "")
      .trim()
  );

  return {
    title,
    subtitle: compactSlot,
  };
}

/**
 * Chuẩn hóa nội dung thông báo hiển thị cho Khách hàng: chuyển ngày YYYY-MM-DD sang DD/MM/YYYY
 * và Việt hóa mã kênh thanh toán kỹ thuật (CASH, TRANSFER, PAYOS, CARD).
 */
export function formatCustomerNotificationContent(
  rawContent?: string | null,
  isVi: boolean = true
): string {
  let text = String(rawContent ?? "").trim();
  if (!text) return "";

  text = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");

  if (isVi) {
    text = text
      .replace(/\(CASH\)/gi, "(Tiền mặt)")
      .replace(/\(TRANSFER\)/gi, "(Chuyển khoản)")
      .replace(/\(BANK_TRANSFER\)/gi, "(Chuyển khoản)")
      .replace(/\(PAYOS\)/gi, "(PayOS)")
      .replace(/\(CARD\)/gi, "(Thẻ)");
  }

  return text;
}
