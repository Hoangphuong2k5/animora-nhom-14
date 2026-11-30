"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Download,
  Eye,
  FileText,
  Package,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { usePagination } from "@/components/ui/table-pagination";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { safeGetStorage } from "@/utils/cartLogic";
import { ORDERS_SYNC_EVENT, readOrdersFromStorage } from "@/utils/orderSync";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
} from "@/utils/clinicalSync";
import {
  RECEPTIONIST_STORAGE_KEYS,
  RECEPTIONIST_SYNC_EVENT,
  loadReceptionistBookings,
  type ManualRefundCompensationEntry,
  type ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";
import {
  MANAGER_STORAGE_KEYS,
  MANAGER_SYNC_EVENT,
  SEED_PURCHASE_ORDERS,
  migrateLegacySeedPurchaseOrders,
  type PurchaseOrder,
} from "@/data/managerOpsData";
import {
  SHOP_PRODUCTS_STORAGE_KEY,
  SUPPLIER_SYNC_EVENT,
  loadSupplierCatalogMeta,
} from "@/data/supplierPortalData";
import { initialProducts } from "@/data/mockData";
import { stripUnsupportedCatalogProducts } from "@/data/shopData";
import {
  STOCK_LEDGER_SYNC_EVENT,
  readStockMovements,
  type StockMovementRecord,
} from "@/utils/stockLedger";
import type { Booking } from "@/types/animora.type";
import type { CustomerOrder } from "@/types/order.type";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import {
  buildUnifiedFinanceSnapshot,
  filterFinanceTransactions,
  type FinanceFilterState,
  type FinancePeriodKey,
  type FinanceWorkspaceMode,
} from "@/utils/financePolicy";
import {
  downloadFinanceTransactionsCsv,
  exportFinanceReportPrintPdf,
} from "@/utils/financeReportExport";
import { FinanceSummaryAndChart } from "./FinanceSummaryAndChart";
import { FinanceLedgerTable } from "./FinanceLedgerTable";
import { FinanceCounterBillingTab } from "./FinanceCounterBillingTab";
import { FinanceDoctorPerformanceTab } from "./FinanceDoctorPerformanceTab";
import { FinanceTopProductsTab } from "./FinanceTopProductsTab";

export interface FinanceWorkspaceProps {
  mode?: FinanceWorkspaceMode;
}

type FinanceTabId = "overview" | "counter" | "performance" | "products";

const INITIAL_FILTER: FinanceFilterState = {
  searchQuery: "",
  typeFilter: "all",
  channelFilter: "all",
  paymentMethodFilter: "all",
};

const PERIOD_OPTIONS: ReadonlyArray<{ id: FinancePeriodKey; label: string }> = [
  { id: "7d", label: "7 ngày" },
  { id: "30d", label: "30 ngày" },
  { id: "month", label: "Tháng này" },
  { id: "all", label: "Toàn bộ" },
];

/**
 * Shared Revenue, Cashflow & Operational Analytics workspace for Manager (`/manager/finance`)
 * and Admin read-only (`/admin/finance`), aligned with Animora v1.5 Section IV.2.
 */
export function FinanceWorkspace({ mode = "manager" }: FinanceWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const [activeTab, setActiveTab] = useState<FinanceTabId>("overview");
  const [period, setPeriod] = useState<FinancePeriodKey>("30d");
  const [filter, setFilter] = useState<FinanceFilterState>(INITIAL_FILTER);

  const [liveBookings, setLiveBookings] = useState<Booking[]>([]);
  const [liveOrders, setLiveOrders] = useState<CustomerOrder[]>([]);
  const [liveInvoices, setLiveInvoices] = useState<ServiceInvoiceRecord[]>([]);
  const [liveManualLedgers, setLiveManualLedgers] = useState<
    ManualRefundCompensationEntry[]
  >([]);
  const [livePurchaseOrders, setLivePurchaseOrders] =
    useState<PurchaseOrder[]>(SEED_PURCHASE_ORDERS);
  const [liveProducts, setLiveProducts] = useState<ExtendedProduct[]>([]);
  const [supplierByProductId, setSupplierByProductId] = useState<
    Record<string, string>
  >({});
  const [liveStockMovements, setLiveStockMovements] = useState<
    StockMovementRecord[]
  >([]);

  useEffect(() => {
    let cancelled = false;

    const syncLiveFinance = () => {
      if (cancelled) return;

      setLiveBookings(loadReceptionistBookings() as unknown as Booking[]);
      setLiveOrders(readOrdersFromStorage());
      setLiveInvoices(
        safeGetStorage<ServiceInvoiceRecord[]>(
          RECEPTIONIST_STORAGE_KEYS.invoices,
          []
        )
      );
      setLiveManualLedgers(
        safeGetStorage<ManualRefundCompensationEntry[]>(
          RECEPTIONIST_STORAGE_KEYS.manualLedgers,
          []
        )
      );

      const rawPos = safeGetStorage<PurchaseOrder[]>(
        MANAGER_STORAGE_KEYS.purchaseOrders,
        SEED_PURCHASE_ORDERS
      );
      const migratedPos = migrateLegacySeedPurchaseOrders(
        Array.isArray(rawPos) && rawPos.length > 0 ? rawPos : SEED_PURCHASE_ORDERS
      );
      setLivePurchaseOrders(migratedPos.migrated);

      const savedProducts = safeGetStorage<ExtendedProduct[]>(
        SHOP_PRODUCTS_STORAGE_KEY,
        []
      );
      const rawProducts =
        Array.isArray(savedProducts) && savedProducts.length > 0
          ? savedProducts
          : (initialProducts as ExtendedProduct[]);
      const cleanedProducts = stripUnsupportedCatalogProducts(rawProducts);
      setLiveProducts(cleanedProducts);

      const meta = loadSupplierCatalogMeta(cleanedProducts);
      const supMap: Record<string, string> = {};
      for (const [pid, info] of Object.entries(meta)) {
        if (info?.supplierName) supMap[pid] = info.supplierName;
      }
      setSupplierByProductId(supMap);

      setLiveStockMovements(readStockMovements());
    };

    queueMicrotask(syncLiveFinance);

    const events = [
      ORDERS_SYNC_EVENT,
      ADMIN_BOOKINGS_SYNC_EVENT,
      RECEPTIONIST_SYNC_EVENT,
      EXPERT_SYNC_EVENT,
      STOCK_LEDGER_SYNC_EVENT,
      MANAGER_SYNC_EVENT,
      SUPPLIER_SYNC_EVENT,
      "storage",
    ] as const;

    for (const ev of events) {
      window.addEventListener(ev, syncLiveFinance);
    }
    return () => {
      cancelled = true;
      for (const ev of events) {
        window.removeEventListener(ev, syncLiveFinance);
      }
    };
  }, []);

  const snapshot = useMemo(
    () =>
      buildUnifiedFinanceSnapshot({
        bookings: liveBookings,
        shopOrders: liveOrders,
        serviceInvoices: liveInvoices,
        manualLedgers: liveManualLedgers,
        purchaseOrders: livePurchaseOrders,
        products: liveProducts,
        stockMovements: liveStockMovements,
        supplierByProductId,
        period,
        include30DaySeed: true,
      }),
    [
      liveBookings,
      liveOrders,
      liveInvoices,
      liveManualLedgers,
      livePurchaseOrders,
      liveProducts,
      liveStockMovements,
      supplierByProductId,
      period,
    ]
  );

  const filteredTransactions = useMemo(
    () => filterFinanceTransactions(snapshot.allPeriodTransactions, filter),
    [snapshot.allPeriodTransactions, filter]
  );

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedTransactions,
  } = usePagination(filteredTransactions, 5);

  const updateFilter = (patch: Partial<FinanceFilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }));
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setFilter(INITIAL_FILTER);
    setCurrentPage(1);
  };

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      toast.warning("Không có giao dịch nào để xuất CSV trong kỳ lọc hiện tại.");
      return;
    }
    const ok = downloadFinanceTransactionsCsv(filteredTransactions, period);
    if (ok) {
      toast.success(
        `Đã tải xuống file CSV (${filteredTransactions.length} giao dịch · ${snapshot.periodLabel}).`
      );
    }
  };

  const handleExportPdf = () => {
    const ok = exportFinanceReportPrintPdf({
      periodLabel: snapshot.periodLabel,
      kpis: snapshot.kpis,
      transactions: filteredTransactions,
    });
    if (!ok) {
      toast.error(
        "Trình duyệt đang chặn cửa sổ in PDF. Vui lòng bật cho phép pop-up rồi thử lại."
      );
      return;
    }
    toast.success(`Đã mở bản in PDF báo cáo tài chính (${snapshot.periodLabel}).`);
  };

  const counterDocsCount =
    snapshot.invoicesInPeriod.length + snapshot.manualLedgersInPeriod.length;

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header + Role Badge + Period Switcher + Real Exports */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
              <TrendingUp className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              {isReadOnly
                ? "Tra Cứu Doanh Thu & Thống Kê"
                : "Doanh Thu & Kế Toán Dòng Tiền"}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                isReadOnly
                  ? "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25"
                  : "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30"
              }`}
            >
              {isReadOnly ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Admin · Chỉ xem
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Quản lý · Thống kê &amp; Đối chiếu
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground">
            Tổng hợp thực thu Dịch vụ (Online &amp; Quầy LT), Cửa hàng, Chi nhập
            kho đạt chuẩn, Hiệu suất BS &amp; Gợi ý nhập kho chuẩn Animora
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 bg-white dark:bg-card border border-zinc-200/80 dark:border-border p-1 rounded-2xl shadow-xs">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPeriod(opt.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  period === opt.id
                    ? "bg-[#6B1F2E] text-white dark:bg-primary dark:text-primary-foreground shadow-xs"
                    : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Xuất PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Tab gọn 1 hàng phủ đủ 3 màn Dashboard cốt lõi v1.5 + đối soát quầy */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val) setActiveTab(val as FinanceTabId);
        }}
        className="space-y-5"
      >
        <TabsList className="h-auto! flex-wrap gap-1.5 bg-white dark:bg-card border border-zinc-200/80 dark:border-border p-1.5 rounded-2xl shadow-xs w-fit">
          <TabsTrigger
            value="overview"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Doanh thu &amp; Dòng tiền</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {snapshot.allPeriodTransactions.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="counter"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>Hóa đơn &amp; Hoàn/Bù LT</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {counterDocsCount}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="performance"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Hiệu suất BS &amp; Lịch</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {snapshot.doctorPerformance.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="products"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <Package className="w-3.5 h-3.5" />
            <span>Bán chạy &amp; Gợi ý nhập</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                snapshot.reorderProducts.length > 0
                  ? "bg-amber-500/25 text-amber-800 dark:text-amber-200"
                  : "bg-black/10 dark:bg-white/15"
              }`}
            >
              {snapshot.reorderProducts.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5 mt-0">
          <FinanceSummaryAndChart
            kpis={snapshot.kpis}
            chartBuckets={snapshot.chartBuckets}
            periodLabel={snapshot.periodLabel}
            activeTypeFilter={filter.typeFilter}
            onSelectTypeFilter={(next) => updateFilter({ typeFilter: next })}
          />

          <FinanceLedgerTable
            mode={mode}
            filter={filter}
            onChangeFilter={updateFilter}
            onResetFilters={resetFilters}
            transactions={paginatedTransactions}
            totalMatchedCount={filteredTransactions.length}
            totalPeriodCount={snapshot.allPeriodTransactions.length}
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </TabsContent>

        <TabsContent value="counter" className="mt-0">
          <FinanceCounterBillingTab
            invoices={snapshot.invoicesInPeriod}
            manualLedgers={snapshot.manualLedgersInPeriod}
            mode={mode}
            periodLabel={snapshot.periodLabel}
          />
        </TabsContent>

        <TabsContent value="performance" className="mt-0">
          <FinanceDoctorPerformanceTab
            rows={snapshot.doctorPerformance}
            periodLabel={snapshot.periodLabel}
          />
        </TabsContent>

        <TabsContent value="products" className="mt-0">
          <FinanceTopProductsTab
            topProducts={snapshot.topProducts}
            reorderProducts={snapshot.reorderProducts}
            mode={mode}
            periodLabel={snapshot.periodLabel}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
