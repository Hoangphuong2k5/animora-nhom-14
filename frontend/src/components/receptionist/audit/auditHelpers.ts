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
  return inv.invoiceCode.toUpperCase().startsWith("INV-RX");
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Mở cửa sổ in hóa đơn sạch (A5/nhiệt) cho Lễ tân in biên lai thực tế.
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
  const weightRow =
    inv.weightDifferenceAmount !== 0
      ? `<tr>
          <td>Điều chỉnh cân (${inv.declaredWeightKg ?? "?"}kg → ${inv.actualWeightKg ?? "?"}kg)</td>
          <td style="text-align:right">${diffSign}${Math.abs(inv.weightDifferenceAmount).toLocaleString("vi-VN")}đ</td>
        </tr>`
      : "";

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Hóa đơn ${escapeHtml(inv.invoiceCode)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 20px; color: #18181b; max-width: 380px; margin: 0 auto; font-size: 13px; }
    .brand { text-align: center; border-bottom: 1px dashed #a1a1aa; padding-bottom: 12px; margin-bottom: 12px; }
    .brand h1 { margin: 0; font-size: 18px; color: #6B1F2E; letter-spacing: 0.5px; }
    .brand p { margin: 4px 0 0; font-size: 11px; color: #52525b; }
    .meta { font-size: 12px; line-height: 1.65; margin-bottom: 12px; }
    .meta strong { color: #18181b; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0; }
    th, td { padding: 6px 0; border-bottom: 1px solid #e4e4e7; font-size: 12px; vertical-align: top; }
    th { text-align: left; color: #71717a; font-weight: 600; }
    .total { display: flex; justify-content: space-between; font-size: 15px; font-weight: 800; padding-top: 10px; border-top: 2px solid #18181b; margin-top: 8px; }
    .note { margin-top: 10px; padding: 8px; background: #fafafa; border: 1px solid #e4e4e7; border-radius: 6px; font-size: 11px; color: #52525b; }
    .footer { text-align: center; margin-top: 18px; font-size: 11px; color: #71717a; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="brand">
    <h1>ANIMORA PET CARE</h1>
    <p>${isRx ? "BIÊN LAI THU TIỀN ĐƠN THUỐC BÁC SĨ" : "HÓA ĐƠN DỊCH VỤ THÚ CƯNG"}</p>
  </div>
  <div class="meta">
    <div>Mã hóa đơn: <strong>${escapeHtml(inv.invoiceCode)}</strong></div>
    <div>Mã lịch hẹn: <strong>${escapeHtml(inv.bookingCode)}</strong> (${inv.bookingChannel === "counter" ? "Tại quầy" : "Đặt Online"})</div>
    <div>Thời gian: ${escapeHtml(formatDateTimeDdMmYyyy(inv.issuedAt))}</div>
    <div>Khách hàng: <strong>${escapeHtml(inv.customerName)}</strong> • ${escapeHtml(inv.customerPhone)}</div>
    <div>Thú cưng: <strong>${escapeHtml(inv.petName)}</strong> (${escapeHtml(inv.petSpecies)})</div>
    <div>Thanh toán: ${escapeHtml(formatPaymentMethodVi(inv.paymentMethod))} (${inv.paymentTiming === "prepaid" ? "Trả trước" : "Trả sau"})</div>
    <div>Thu ngân: ${escapeHtml(inv.issuedBy)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Nội dung</th>
        <th style="text-align:right">Thành tiền</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${escapeHtml(inv.serviceName)}</td>
        <td style="text-align:right">${inv.originalPrice.toLocaleString("vi-VN")}đ</td>
      </tr>
      ${weightRow}
    </tbody>
  </table>
  <div class="total">
    <span>TỔNG THANH TOÁN</span>
    <span>${inv.finalAmount.toLocaleString("vi-VN")}đ</span>
  </div>
  ${inv.note ? `<div class="note"><strong>Ghi chú:</strong> ${escapeHtml(inv.note)}</div>` : ""}
  <div class="footer">Cảm ơn quý khách đã tin tưởng Animora Pet Care!</div>
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}

