import { formatDateTimeDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import type {
  ManualRefundCompensationEntry,
  ReceptionistAuditActionType,
  ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";

export type AuditActionCategory = "finance" | "counter" | "customer" | "leave";

export interface AuditCategoryMeta {
  id: AuditActionCategory;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const AUDIT_CATEGORY_META: Record<AuditActionCategory, AuditCategoryMeta> = {
  finance: {
    id: "finance",
    label: "Thu ngân & Giá",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border-emerald-500/20",
    dotClass: "bg-emerald-500",
  },
  counter: {
    id: "counter",
    label: "Lịch hẹn & Quầy",
    badgeClass:
      "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] border-[#6B1F2E]/20 dark:border-[#FF7F6B]/25",
    dotClass: "bg-[#6B1F2E] dark:bg-[#FF7F6B]",
  },
  customer: {
    id: "customer",
    label: "Khách & Thú cưng",
    badgeClass:
      "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border-sky-500/20",
    dotClass: "bg-sky-500",
  },
  leave: {
    id: "leave",
    label: "Nghỉ phép",
    badgeClass:
      "bg-violet-500/10 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 border-violet-500/20",
    dotClass: "bg-violet-500",
  },
};

export function getAuditActionCategory(
  action: ReceptionistAuditActionType
): AuditActionCategory {
  switch (action) {
    case "payment_collect":
    case "prescription_collect":
    case "manual_refund_compensation":
    case "invoice_issue":
    case "weight_price_adjust":
    case "weight_price_decline":
      return "finance";
    case "customer_create":
    case "web_account_activate":
    case "pet_create":
      return "customer";
    case "leave_request_submit":
    case "leave_request_cancel":
    case "leave_request_review":
      return "leave";
    default:
      return "counter";
  }
}

export function formatPaymentMethodVi(
  method:
    | ServiceInvoiceRecord["paymentMethod"]
    | ManualRefundCompensationEntry["method"]
): string {
  switch (method) {
    case "cash":
      return "Tiền mặt";
    case "bank_transfer":
      return "Chuyển khoản";
    case "vnpay":
      return "VNPay QR";
    case "payos":
      return "PayOS";
    default:
      return method;
  }
}

export function isPrescriptionInvoice(inv: ServiceInvoiceRecord): boolean {
  return (
    inv.invoiceCode.toUpperCase().startsWith("INV-RX") ||
    Number(inv.prescriptionTotal ?? 0) > 0
  );
}

export function isIsoOnLocalDate(
  isoString: string | undefined,
  targetDateIso: string
): boolean {
  if (!isoString) return false;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString.startsWith(targetDateIso);
  }
  return getTodayLocalIso(parsed) === targetDateIso;
}

/**
 * Rút gọn các mã nội bộ quá dài (VD: rec-leave-1795690056532-1-zu4i)
 * trong khi giữ nguyên mã nghiệp vụ chuẩn (DL-..., INV-..., SUR-..., REF-...).
 */
export function formatCompactTargetCode(code?: string): string {
  if (!code) return "";
  if (code.length <= 18) return code;
  if (/^(DL|INV|SUR|REF)-/i.test(code)) return code;
  const head = code.slice(0, 10);
  const tail = code.slice(-4);
  return `${head}…${tail}`;
}

const RECEIPT_PRINT_STYLES = `
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 20px; color: #18181b; max-width: 380px; margin: 0 auto; font-size: 13px; }
  .brand { text-align: center; border-bottom: 1px dashed #a1a1aa; padding-bottom: 12px; margin-bottom: 12px; }
  .brand h1 { margin: 0; font-size: 18px; color: #6B1F2E; letter-spacing: 0.5px; }
  .brand p { margin: 4px 0 0; font-size: 11px; color: #52525b; }
  .meta { font-size: 12px; line-height: 1.65; margin-bottom: 12px; }
  .meta strong { color: #18181b; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0; }
  th, td { padding: 6px 0; border-bottom: 1px solid #e4e4e7; font-size: 12px; vertical-align: top; }
  th { text-align: left; color: #71717a; font-weight: 600; }
  .num { text-align: right; white-space: nowrap; }
  .total { display: flex; justify-content: space-between; font-size: 15px; font-weight: 800; padding-top: 10px; border-top: 2px solid #18181b; margin-top: 8px; }
  .collected-now { display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; color: #047857; margin-top: 4px; }
  .note { margin-top: 10px; padding: 8px; background: #fafafa; border: 1px solid #e4e4e7; border-radius: 6px; font-size: 11px; color: #52525b; }
  .footer { text-align: center; margin-top: 18px; font-size: 11px; color: #71717a; }
  @media print { body { padding: 0; } }
`;

function createReceiptEl<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  text?: string,
  className?: string
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function appendMetaLine(
  doc: Document,
  container: HTMLElement,
  prefix: string,
  boldText?: string,
  suffix?: string
) {
  const row = doc.createElement("div");
  row.appendChild(doc.createTextNode(prefix));
  if (boldText !== undefined) {
    row.appendChild(createReceiptEl(doc, "strong", boldText));
  }
  if (suffix) {
    row.appendChild(doc.createTextNode(suffix));
  }
  container.appendChild(row);
}

function appendReceiptRow(
  doc: Document,
  tbody: HTMLElement,
  label: string,
  amountText: string
) {
  const tr = doc.createElement("tr");
  tr.appendChild(createReceiptEl(doc, "td", label));
  tr.appendChild(createReceiptEl(doc, "td", amountText, "num"));
  tbody.appendChild(tr);
}

/**
 * Mở cửa sổ in hóa đơn sạch (A5/nhiệt) bằng DOM API thuần (`createElement` + `textContent`)
 * để Lễ tân in biên lai an toàn XSS.
 */
export function printServiceInvoiceReceipt(inv: ServiceInvoiceRecord): boolean {
  if (typeof window === "undefined") return false;
  const popup = window.open("", "_blank", "width=460,height=680");
  if (!popup) return false;

  const isRx = isPrescriptionInvoice(inv);
  const diffSign =
    inv.weightDifferenceAmount > 0
      ? "+"
      : inv.weightDifferenceAmount < 0
      ? "-"
      : "";

  const doc = popup.document;
  doc.documentElement.lang = "vi";
  doc.title = `Hóa đơn ${inv.invoiceCode}`;

  const styleEl = doc.createElement("style");
  styleEl.textContent = RECEIPT_PRINT_STYLES;
  doc.head.replaceChildren(styleEl);

  const body = doc.body;
  body.replaceChildren();

  const brand = createReceiptEl(doc, "div", undefined, "brand");
  brand.appendChild(createReceiptEl(doc, "h1", "ANIMORA PET CARE"));
  brand.appendChild(
    createReceiptEl(
      doc,
      "p",
      isRx
        ? "BIÊN LAI THU TIỀN ĐƠN THUỐC BÁC SĨ"
        : "HÓA ĐƠN DỊCH VỤ & ĐƠN THUỐC THÚ CƯNG"
    )
  );
  body.appendChild(brand);

  const meta = createReceiptEl(doc, "div", undefined, "meta");
  appendMetaLine(doc, meta, "Mã hóa đơn: ", inv.invoiceCode);
  appendMetaLine(
    doc,
    meta,
    "Mã lịch hẹn: ",
    inv.bookingCode,
    ` (${inv.bookingChannel === "counter" ? "Tại quầy" : "Đặt Online"})`
  );
  appendMetaLine(doc, meta, `Thời gian: ${formatDateTimeDdMmYyyy(inv.issuedAt)}`);
  appendMetaLine(
    doc,
    meta,
    "Khách hàng: ",
    inv.customerName,
    inv.customerPhone ? ` • ${inv.customerPhone}` : ""
  );
  appendMetaLine(
    doc,
    meta,
    "Thú cưng: ",
    inv.petName,
    ` (${inv.petSpecies})`
  );
  appendMetaLine(
    doc,
    meta,
    `Thanh toán: ${formatPaymentMethodVi(inv.paymentMethod)} (${
      inv.paymentTiming === "prepaid" ? "Trả trước" : "Trả sau"
    })`
  );
  appendMetaLine(doc, meta, `Thu ngân: ${inv.issuedBy}`);
  body.appendChild(meta);

  const table = doc.createElement("table");
  const thead = doc.createElement("thead");
  const headRow = doc.createElement("tr");
  headRow.appendChild(createReceiptEl(doc, "th", "Nội dung"));
  headRow.appendChild(createReceiptEl(doc, "th", "Thành tiền", "num"));
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = doc.createElement("tbody");
  appendReceiptRow(
    doc,
    tbody,
    inv.serviceName,
    `${inv.originalPrice.toLocaleString("vi-VN")}đ`
  );
  if (inv.weightDifferenceAmount !== 0) {
    appendReceiptRow(
      doc,
      tbody,
      `Điều chỉnh cân (${inv.declaredWeightKg ?? "?"}kg → ${inv.actualWeightKg ?? "?"}kg)`,
      `${diffSign}${Math.abs(inv.weightDifferenceAmount).toLocaleString("vi-VN")}đ`
    );
  }
  if (typeof inv.prescriptionTotal === "number" && inv.prescriptionTotal > 0) {
    appendReceiptRow(
      doc,
      tbody,
      "Đơn thuốc Bác sĩ kê kèm",
      `${inv.prescriptionTotal.toLocaleString("vi-VN")}đ`
    );
  }
  if (typeof inv.alreadyPaidService === "number" && inv.alreadyPaidService > 0) {
    appendReceiptRow(
      doc,
      tbody,
      "Đã thanh toán trước (dịch vụ)",
      `-${inv.alreadyPaidService.toLocaleString("vi-VN")}đ`
    );
  }
  table.appendChild(tbody);
  body.appendChild(table);

  const totalEl = createReceiptEl(doc, "div", undefined, "total");
  totalEl.appendChild(createReceiptEl(doc, "span", "TỔNG HÓA ĐƠN"));
  totalEl.appendChild(
    createReceiptEl(doc, "span", `${inv.finalAmount.toLocaleString("vi-VN")}đ`)
  );
  body.appendChild(totalEl);

  if (
    typeof inv.collectedNow === "number" &&
    inv.collectedNow > 0 &&
    inv.collectedNow !== inv.finalAmount
  ) {
    const collectedEl = createReceiptEl(doc, "div", undefined, "collected-now");
    collectedEl.appendChild(createReceiptEl(doc, "span", "THỰC THU ĐỢT NÀY"));
    collectedEl.appendChild(
      createReceiptEl(doc, "span", `${inv.collectedNow.toLocaleString("vi-VN")}đ`)
    );
    body.appendChild(collectedEl);
  }

  const trimmedNote = String(inv.note || "").trim();
  if (trimmedNote && !/^Thu sau\b/i.test(trimmedNote)) {
    const noteEl = createReceiptEl(doc, "div", undefined, "note");
    noteEl.appendChild(createReceiptEl(doc, "strong", "Ghi chú: "));
    noteEl.appendChild(doc.createTextNode(trimmedNote));
    body.appendChild(noteEl);
  }

  body.appendChild(
    createReceiptEl(
      doc,
      "div",
      "Cảm ơn quý khách đã tin tưởng Animora Pet Care!",
      "footer"
    )
  );

  popup.focus();
  popup.setTimeout(() => {
    popup.focus();
    popup.print();
  }, 150);
  return true;
}

