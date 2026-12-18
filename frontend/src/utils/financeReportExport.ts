import type {
  FinanceKpiSummary,
  FinanceTxStatus,
  FinanceTxType,
  UnifiedFinanceTransaction,
} from "@/policies/financePolicy";
import { formatDateTimeDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";

const TX_TYPE_LABEL_VI: Record<FinanceTxType, string> = {
  in_service: "Thu Dịch vụ",
  in_shop: "Thu Cửa hàng",
  in_surcharge: "Thu bù quầy LT",
  out_stock: "Chi nhập kho",
  out_refund: "Hoàn tiền khách",
};

const TX_STATUS_LABEL_VI: Record<FinanceTxStatus, string> = {
  completed: "Thành công",
  pending_cod: "Chờ thu COD",
  pending_counter: "Chờ thu quầy",
  refunded: "Đã hoàn tiền",
};

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * BR-FIN-10:
 * Xuất file CSV UTF-8 BOM thật (mở trực tiếp bằng Excel chuẩn tiếng Việt).
 */
export function downloadFinanceTransactionsCsv(
  transactions: UnifiedFinanceTransaction[],
  periodSuffix: string
): boolean {
  if (typeof window === "undefined" || transactions.length === 0) return false;

  const headers = [
    "Mã giao dịch",
    "Loại giao dịch",
    "Kênh",
    "Diễn giải",
    "Số tiền (VNĐ)",
    "Phương thức",
    "Thời điểm",
    "Trạng thái",
    "Người thực hiện / Nguồn",
  ];

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...transactions.map((tx) => {
      const signedAmount = tx.type.startsWith("in_") ? tx.amount : -tx.amount;
      return [
        tx.code,
        TX_TYPE_LABEL_VI[tx.type],
        tx.channel === "counter" ? "Tại quầy (LT)" : "Online",
        tx.description,
        signedAmount,
        tx.paymentMethod,
        formatDateTimeDdMmYyyy(tx.date),
        TX_STATUS_LABEL_VI[tx.status],
        tx.actorName || "Hệ thống",
      ]
        .map(escapeCsvCell)
        .join(",");
    }),
  ];

  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `animora_dong_tien_${periodSuffix}_${getTodayLocalIso()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

const PRINT_STYLES = [
  'body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1f2937; margin: 24px; line-height: 1.5; }',
  "header { border-bottom: 2px solid #6B1F2E; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: baseline; }",
  "h1 { font-size: 19px; color: #6B1F2E; margin: 0; }",
  "h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: #6B1F2E; margin: 20px 0 8px; }",
  ".kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }",
  ".kpi { border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px 12px; background: #faf7f5; }",
  ".kpi-label { font-size: 10px; text-transform: uppercase; color: #6b7280; font-weight: 700; }",
  ".kpi-val { font-size: 15px; font-weight: 800; margin-top: 4px; color: #111827; }",
  ".kpi-sub { font-size: 10px; color: #6b7280; margin-top: 2px; }",
  "table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-top: 6px; }",
  "th, td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; }",
  "th { background: #f9fafb; font-weight: 700; }",
  ".right { text-align: right; font-weight: 700; }",
  ".in { color: #059669; } .out { color: #e11d48; }",
  "footer { margin-top: 22px; font-size: 10.5px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 8px; }",
  "@media print { body { margin: 10mm; } }",
].join("\n");

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  text?: string,
  className?: string
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function fmtVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}₫`;
}

/**
 * BR-FIN-10 / EC-FIN-10:
 * Mở bản in Báo cáo Doanh thu & Dòng tiền A4 bằng DOM API thuần (`createElement` + `textContent`), an toàn tuyệt đối XSS.
 */
export function exportFinanceReportPrintPdf(params: {
  periodLabel: string;
  kpis: FinanceKpiSummary;
  transactions: UnifiedFinanceTransaction[];
}): boolean {
  if (typeof window === "undefined") return false;
  const printWin = window.open("", "_blank", "width=920,height=960");
  if (!printWin) return false;

  const doc = printWin.document;
  doc.title = `Báo cáo Doanh thu & Dòng tiền (${params.periodLabel}) | Animora`;

  const styleEl = doc.createElement("style");
  styleEl.textContent = PRINT_STYLES;
  doc.head.replaceChildren(styleEl);

  const body = doc.body;
  body.replaceChildren();

  const header = doc.createElement("header");
  header.appendChild(
    el(doc, "h1", `ANIMORA — BÁO CÁO DOANH THU & DÒNG TIỀN (${params.periodLabel})`)
  );
  header.appendChild(
    el(doc, "span", `Ngày xuất: ${formatDateTimeDdMmYyyy(new Date().toISOString())}`)
  );
  body.appendChild(header);

  const kpiGrid = el(doc, "section", undefined, "kpi-grid");
  const kpiCards = [
    {
      label: "Doanh thu Dịch vụ (Thực thu)",
      val: fmtVnd(params.kpis.serviceRevenue),
      sub: `Online: ${fmtVnd(params.kpis.serviceOnlineRevenue)} · Quầy: ${fmtVnd(
        params.kpis.serviceCounterRevenue
      )}`,
    },
    {
      label: "Doanh thu Cửa hàng (Thực thu)",
      val: fmtVnd(params.kpis.shopRevenue),
      sub: `${params.kpis.shopCompletedCount} đơn đã thu · ${params.kpis.shopPendingCodCount} chờ COD`,
    },
    {
      label: "Chi nhập kho & Hoàn tiền",
      val: `-${fmtVnd(params.kpis.totalOutflow)}`,
      sub: `Nhập kho: ${fmtVnd(params.kpis.stockImportExpense)} · Hoàn: ${fmtVnd(
        params.kpis.refundTotal
      )}`,
    },
    {
      label: "Dòng tiền ròng ước tính",
      val: fmtVnd(params.kpis.netCashflow),
      sub: `Tổng thu: ${fmtVnd(params.kpis.totalInflow)}`,
    },
  ];
  for (const card of kpiCards) {
    const box = el(doc, "div", undefined, "kpi");
    box.appendChild(el(doc, "div", card.label, "kpi-label"));
    box.appendChild(el(doc, "div", card.val, "kpi-val"));
    box.appendChild(el(doc, "div", card.sub, "kpi-sub"));
    kpiGrid.appendChild(box);
  }
  body.appendChild(kpiGrid);

  body.appendChild(
    el(
      doc,
      "h2",
      `Chi tiết Lịch sử Giao dịch Dòng tiền (${params.transactions.length} giao dịch)`
    )
  );

  const table = doc.createElement("table");
  const thead = doc.createElement("thead");
  const headTr = doc.createElement("tr");
  for (const h of [
    "Mã GD",
    "Loại",
    "Kênh",
    "Diễn giải",
    "Phương thức",
    "Thời điểm",
    "Trạng thái",
    "Số tiền",
  ]) {
    headTr.appendChild(el(doc, "th", h));
  }
  thead.appendChild(headTr);
  table.appendChild(thead);

  const tbody = doc.createElement("tbody");
  const rows = params.transactions.slice(0, 40);
  if (rows.length === 0) {
    const emptyTr = doc.createElement("tr");
    const td = el(doc, "td", "Không có giao dịch nào trong kỳ báo cáo.");
    td.colSpan = 8;
    emptyTr.appendChild(td);
    tbody.appendChild(emptyTr);
  } else {
    for (const tx of rows) {
      const tr = doc.createElement("tr");
      const isIn = tx.type.startsWith("in_");
      tr.appendChild(el(doc, "td", tx.code));
      tr.appendChild(el(doc, "td", TX_TYPE_LABEL_VI[tx.type]));
      tr.appendChild(el(doc, "td", tx.channel === "counter" ? "Tại quầy" : "Online"));
      tr.appendChild(el(doc, "td", tx.description));
      tr.appendChild(el(doc, "td", tx.paymentMethod));
      tr.appendChild(el(doc, "td", formatDateTimeDdMmYyyy(tx.date)));
      tr.appendChild(el(doc, "td", TX_STATUS_LABEL_VI[tx.status]));
      tr.appendChild(
        el(
          doc,
          "td",
          `${isIn ? "+" : "-"}${fmtVnd(tx.amount)}`,
          `right ${isIn ? "in" : "out"}`
        )
      );
      tbody.appendChild(tr);
    }
  }
  table.appendChild(tbody);
  body.appendChild(table);

  body.appendChild(
    el(
      doc,
      "footer",
      "Ghi chú Animora: Báo cáo tổng hợp từ dữ liệu giao dịch thực tế (PayOS QR, Chuyển khoản, Tiền mặt/COD). Chưa bao gồm lương nhân sự & chi phí vận hành ngoài hệ thống; không bao gồm công nợ NCC."
    )
  );

  printWin.focus();
  setTimeout(() => {
    printWin.print();
  }, 250);
  return true;
}
