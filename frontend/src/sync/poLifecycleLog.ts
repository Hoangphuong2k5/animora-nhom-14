import type {
  PurchaseOrder,
  PurchaseOrderLogEntry,
  PurchaseOrderLogEventType,
  PurchaseOrderLogItemDetail,
} from "@/data/managerOpsData";
import type {
  PoLineReceiveInput,
  PoMultiLineReceiveResult,
} from "@/policies/shopInventoryPolicy";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";

const RECEIVE_LOG_TYPES = new Set<PurchaseOrderLogEventType>([
  "counted_short",
  "counted_backorder",
  "counted_full",
  "closed_short",
]);

/** Trả về timestamp ISO theo giờ địa phương (YYYY-MM-DDTHH:mm:ss) để hiển thị giờ chính xác trong nhật ký. */
export function nowIsoDateTime(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/** Định dạng mốc thời gian log thành `HH:mm · dd-MM-yyyy` (nếu có giờ) hoặc `dd-MM-yyyy`. */
export function formatPoLogTimestamp(iso?: string): string {
  if (!iso) return "";
  const timeMatch = iso.match(/T(\d{2}:\d{2})/);
  const datePart = formatDateDdMmYyyy(iso.slice(0, 10));
  if (timeMatch) {
    return `${timeMatch[1]} · ${datePart}`;
  }
  return datePart;
}

export function createPoLogEntry(
  params: Omit<PurchaseOrderLogEntry, "id" | "at"> & {
    id?: string;
    at?: string;
  }
): PurchaseOrderLogEntry {
  return {
    id:
      params.id ||
      `polog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: params.at || nowIsoDateTime(),
    type: params.type,
    actor: params.actor,
    actorRole: params.actorRole,
    batchNo: params.batchNo,
    title: params.title,
    summary: params.summary,
    note: params.note,
    items: params.items,
  };
}

/** Tính số thứ tự đợt giao/nhận tiếp theo (1 cho lần đầu, 2+ cho các đợt giao bù/nhập bù). */
export function getNextPoBatchNumber(po: PurchaseOrder): number {
  const existingLogs = po.lifecycleLogs || [];
  const countedCount = existingLogs.filter((entry) =>
    RECEIVE_LOG_TYPES.has(entry.type)
  ).length;
  if (countedCount > 0) return countedCount + 1;

  // Fallback cho đơn cũ chưa có lifecycleLogs nhưng đã từng kiểm đếm đợt trước
  const hasPriorReceived = po.lines.some(
    (l) =>
      (l.receivedQuantity ?? 0) > 0 || (l.receivedDefectiveQuantity ?? 0) > 0
  );
  return hasPriorReceived ? 2 : 1;
}

/**
 * Dựng nhật ký fallback tương thích ngược cho các đơn cũ trong localStorage chưa có `lifecycleLogs`.
 */
export function getEffectivePoLogs(po: PurchaseOrder): PurchaseOrderLogEntry[] {
  if (po.lifecycleLogs && po.lifecycleLogs.length > 0) {
    return po.lifecycleLogs;
  }

  const logs: PurchaseOrderLogEntry[] = [];
  const isDraft = po.status === "draft";
  const isRejected = po.status === "supplier_rejected";
  const isSentOnly = po.status === "sent";
  const isDeliveringOrPast =
    po.status === "delivering" ||
    po.status === "received_at_dock" ||
    po.status === "received" ||
    po.status === "received_partial" ||
    po.status === "closed_short";
  const isAtDockOrPast =
    po.status === "received_at_dock" ||
    po.status === "received" ||
    po.status === "received_partial" ||
    po.status === "closed_short";

  // 1. Tạo nháp / Gửi NCC
  if (isDraft) {
    logs.push({
      id: `${po.id}-legacy-draft`,
      type: "created_draft",
      at: po.createdAt,
      actor: "Quản lý kho",
      actorRole: "manager",
      title: "Tạo đơn nháp nội bộ",
      summary: `Lưu nháp ${po.lines.length} mặt hàng cho ${po.supplierName} (chưa gửi NCC)`,
      note: po.note,
    });
    return logs;
  }

  logs.push({
    id: `${po.id}-legacy-sent`,
    type: "sent",
    at: po.sentAt || po.createdAt,
    actor: "Quản lý kho",
    actorRole: "manager",
    title: "Gửi đơn đặt hàng tới NCC",
    summary: `Gửi ${po.lines.length} mặt hàng tới ${po.supplierName} · Dự kiến giao ${formatDateDdMmYyyy(
      po.expectedDate
    )}`,
  });

  if (isSentOnly) {
    return logs;
  }

  // 2. Phản hồi NCC / Hủy đơn
  if (isRejected) {
    const isManagerCancel = Boolean(po.note?.startsWith("QL hủy đơn"));
    logs.push({
      id: `${po.id}-legacy-rejected`,
      type: isManagerCancel ? "manager_cancelled" : "supplier_rejected",
      at: po.supplierRespondedAt || po.createdAt,
      actor: isManagerCancel ? "Quản lý kho" : po.supplierName,
      actorRole: isManagerCancel ? "manager" : "supplier",
      title: isManagerCancel ? "Quản lý hủy đơn hàng" : "NCC từ chối đơn hàng",
      summary: "Đơn hàng đã dừng xử lý",
      note: po.note,
    });
    return logs;
  }

  logs.push({
    id: `${po.id}-legacy-confirmed`,
    type: "supplier_confirmed",
    at: po.supplierRespondedAt || po.expectedDate,
    actor: po.supplierName,
    actorRole: "supplier",
    title: "NCC xác nhận đơn đặt hàng",
    summary: `Chốt lịch giao dự kiến ${formatDateDdMmYyyy(po.expectedDate)}`,
  });

  // 3. Giao hàng
  if (isDeliveringOrPast) {
    logs.push({
      id: `${po.id}-legacy-delivering`,
      type: "delivering",
      at: po.deliveringAt || po.expectedDate,
      actor: po.supplierName,
      actorRole: "supplier",
      batchNo: 1,
      title: "NCC xuất giao hàng",
      summary:
        po.status === "delivering"
          ? "Kiện hàng đang vận chuyển tới kho Animora"
          : "Nhà cung cấp đã giao kiện hàng tới kho Animora",
    });
  }

  // 4. Đã nhận hàng tại kho
  if (isAtDockOrPast) {
    logs.push({
      id: `${po.id}-legacy-dock`,
      type: "received_at_dock",
      at: po.receivedAtDockAt || po.receivedAt || po.expectedDate,
      actor: "Quản lý kho",
      actorRole: "manager",
      batchNo: 1,
      title: "Đã nhận hàng tại kho",
      summary:
        po.status === "received_at_dock"
          ? "Kiện hàng đã tập kết tại kho — đang chờ kiểm đếm Đạt chuẩn / Hàng lỗi"
          : "Đã tiếp nhận kiện hàng tại kho để tiến hành kiểm đếm",
    });
  }

  // 5. Kết quả kiểm đếm & nhập kho
  if (
    po.status === "received" ||
    po.status === "received_partial" ||
    po.status === "closed_short"
  ) {
    const items: PurchaseOrderLogItemDetail[] = po.lines.map((l) => {
      const expected = l.confirmedQuantity ?? l.quantity;
      const good = l.receivedQuantity ?? expected;
      const def = l.receivedDefectiveQuantity ?? 0;
      return {
        productId: l.productId,
        productName: l.productName,
        goodQty: good,
        defectiveQty: def,
        remainingQty: Math.max(0, expected - good - def),
      };
    });
    const totalGood = items.reduce((s, i) => s + (i.goodQty ?? 0), 0);
    const totalDef = items.reduce((s, i) => s + (i.defectiveQty ?? 0), 0);
    const totalRem = items.reduce((s, i) => s + (i.remainingQty ?? 0), 0);

    if (po.status === "received_partial") {
      logs.push({
        id: `${po.id}-legacy-partial`,
        type: "counted_short",
        at: po.receivedAt || po.expectedDate,
        actor: "Quản lý kho",
        actorRole: "manager",
        batchNo: 1,
        title: "Kiểm đếm thiếu — Chuyển chờ NCC giao bù",
        summary: `Nhập kho +${totalGood} đạt${
          totalDef > 0 ? ` · ${totalDef} hàng lỗi` : ""
        } · Còn thiếu ${totalRem} đơn vị`,
        note: po.discrepancyNote,
        items,
      });
    } else if (po.status === "closed_short") {
      logs.push({
        id: `${po.id}-legacy-closed-short`,
        type: "closed_short",
        at: po.closedAt || po.receivedAt || po.expectedDate,
        actor: "Quản lý kho",
        actorRole: "manager",
        batchNo: 1,
        title: "Kiểm đếm & Đóng đơn chốt theo thực nhận",
        summary: `Chốt thực nhận +${totalGood} đạt${
          totalDef > 0 ? ` · ${totalDef} hàng lỗi` : ""
        } · Bỏ qua ${totalRem} đơn vị thiếu`,
        note: po.discrepancyNote,
        items,
      });
    } else {
      logs.push({
        id: `${po.id}-legacy-received`,
        type: "counted_full",
        at: po.receivedAt || po.expectedDate,
        actor: "Quản lý kho",
        actorRole: "manager",
        title:
          totalDef > 0
            ? "Kiểm đếm & Nhập kho hoàn tất (có hàng lỗi)"
            : "Kiểm đếm & Nhập kho hoàn tất",
        summary: `Đã cộng +${totalGood} đạt chuẩn vào kho bán${
          totalDef > 0 ? ` · Ghi sổ ${totalDef} hàng lỗi` : ""
        }`,
        note: po.discrepancyNote,
        items,
      });
    }
  }

  return logs;
}

/**
 * Append 1 log mới vào PO. Nếu PO cũ chưa có `lifecycleLogs`, tự động hydrate lịch sử trước đó
 * để giữ mạch thời gian liên tục không bị đứt đoạn.
 */
export function appendPoLog(
  po: PurchaseOrder,
  entry: PurchaseOrderLogEntry
): PurchaseOrderLogEntry[] {
  const base =
    po.lifecycleLogs && po.lifecycleLogs.length > 0
      ? po.lifecycleLogs
      : getEffectivePoLogs(po);
  return [...base, entry];
}

/**
 * Dựng log kiểm đếm chi tiết cho 1 đợt nhập hàng (đợt 1 hoặc đợt nhập bù 2..N),
 * tách rõ biến động của riêng đợt này (Đạt +, Lỗi, Còn thiếu) và ghi chú kèm theo.
 */
export function buildReceiveBatchLogEntry(
  po: PurchaseOrder,
  inputs: PoLineReceiveInput[],
  outcome: PoMultiLineReceiveResult,
  actor: string,
  note?: string
): PurchaseOrderLogEntry {
  const batchNo = getNextPoBatchNumber(po);
  const isBackorder = batchNo > 1;

  const items: PurchaseOrderLogItemDetail[] = po.lines.map((line) => {
    const inp = inputs.find((i) => i.productId === line.productId);
    const updated = outcome.updatedLines.find(
      (u) => u.productId === line.productId
    );
    const expected = line.confirmedQuantity ?? line.quantity;
    const prevGood = line.receivedQuantity ?? 0;
    const prevDef = line.receivedDefectiveQuantity ?? 0;
    const remainingBefore = Math.max(0, expected - prevGood - prevDef);

    const batchGood = Math.max(
      0,
      Math.trunc(inp?.batchGoodQty ?? remainingBefore)
    );
    const batchDef = Math.max(0, Math.trunc(inp?.batchDefectiveQty ?? 0));
    const nextGood = updated?.receivedQuantity ?? prevGood + batchGood;
    const nextDef = updated?.receivedDefectiveQuantity ?? prevDef + batchDef;
    const remainingAfter = Math.max(0, expected - nextGood - nextDef);

    return {
      productId: line.productId,
      productName: line.productName,
      goodQty: batchGood,
      defectiveQty: batchDef,
      remainingQty: remainingAfter,
    };
  });

  const cleanNote = note?.trim() || undefined;
  const parts: string[] = [`Đạt +${outcome.totalBatchGood}`];
  if (outcome.totalBatchDefective > 0) {
    parts.push(`Lỗi ${outcome.totalBatchDefective}`);
  }
  if (outcome.totalRemainingAfter > 0) {
    parts.push(`Còn thiếu ${outcome.totalRemainingAfter}`);
  }

  let type: PurchaseOrderLogEventType;
  let title: string;
  let summary: string;

  if (outcome.nextStatus === "closed_short") {
    type = "closed_short";
    title = isBackorder
      ? `Nhập bù Đợt ${batchNo} & Đóng đơn chốt thực nhận`
      : `Kiểm đếm thiếu & Đóng đơn chốt thực nhận`;
    summary = `${parts.join(" · ")} — không chờ giao bù phần thiếu`;
  } else if (outcome.nextStatus === "received_partial") {
    type = isBackorder ? "counted_backorder" : "counted_short";
    title = isBackorder
      ? `Nhập bù Đợt ${batchNo} — Vẫn còn thiếu, chờ giao tiếp`
      : `Kiểm đếm thiếu — Chuyển chờ NCC giao bù`;
    summary = `${parts.join(" · ")} — mở chờ NCC xuất giao bù đợt tiếp theo`;
  } else if (isBackorder) {
    type = "counted_backorder";
    title = `Kiểm đếm & Nhập bù hoàn tất (Đợt ${batchNo})`;
    summary = `${parts.join(" · ")} — đã bù đủ số lượng đơn hàng và lưu Lịch sử kho`;
  } else {
    type = "counted_full";
    title =
      outcome.totalBatchDefective > 0
        ? `Kiểm đếm & Nhập kho hoàn tất (có ${outcome.totalBatchDefective} hàng lỗi)`
        : `Kiểm đếm & Nhập kho đủ (Đợt 1)`;
    summary = `${parts.join(" · ")} — đã cộng vào kho bán và lưu Lịch sử kho`;
  }

  return createPoLogEntry({
    type,
    actor,
    actorRole: "manager",
    batchNo,
    title,
    summary,
    note: cleanNote,
    items,
  });
}
