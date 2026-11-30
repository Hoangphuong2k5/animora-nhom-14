"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Calendar,
  FileSpreadsheet,
  FileText,
  History,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { safeGetStorage } from "@/utils/cartLogic";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  INITIAL_RECEPTIONIST_AUDIT_LOGS,
  type ManualRefundCompensationEntry,
  RECEPTIONIST_STORAGE_KEYS,
  RECEPTIONIST_SYNC_EVENT,
  type ReceptionistAuditLogEntry,
  type ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";
import {
  isIsoOnLocalDate,
  isPrescriptionInvoice,
} from "@/components/receptionist/audit/auditHelpers";
import { InvoiceListPanel } from "@/components/receptionist/audit/InvoiceListPanel";
import { ManualLedgerPanel } from "@/components/receptionist/audit/ManualLedgerPanel";
import { AuditLogPanel } from "@/components/receptionist/audit/AuditLogPanel";

type ActiveTab = "invoices" | "ledgers" | "audit";
type DateScope = "all" | "today";

export default function ReceptionistAuditAndInvoicesPage() {
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const [tab, setTab] = useState<ActiveTab>("invoices");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateScope, setDateScope] = useState<DateScope>("all");

  const [auditLogs, setAuditLogs] = useState<ReceptionistAuditLogEntry[]>(
    INITIAL_RECEPTIONIST_AUDIT_LOGS
  );
  const [invoices, setInvoices] = useState<ServiceInvoiceRecord[]>([]);
  const [ledgers, setLedgers] = useState<ManualRefundCompensationEntry[]>([]);

  const loadData = useCallback(() => {
    setAuditLogs(
      safeGetStorage<ReceptionistAuditLogEntry[]>(
        RECEPTIONIST_STORAGE_KEYS.auditLogs,
        INITIAL_RECEPTIONIST_AUDIT_LOGS
      )
    );
    setInvoices(
      safeGetStorage<ServiceInvoiceRecord[]>(
        RECEPTIONIST_STORAGE_KEYS.invoices,
        []
      )
    );
    setLedgers(
      safeGetStorage<ManualRefundCompensationEntry[]>(
        RECEPTIONIST_STORAGE_KEYS.manualLedgers,
        []
      )
    );
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, loadData);
    window.addEventListener("storage", loadData);
    return () => {
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, loadData);
      window.removeEventListener("storage", loadData);
    };
  }, [loadData]);

  // KPI metrics
  const kpi = useMemo(() => {
    let totalInvoiceRevenue = 0;
    let serviceInvoiceCount = 0;
    let rxInvoiceCount = 0;
    let invoicesToday = 0;
    for (const inv of invoices) {
      totalInvoiceRevenue += inv.finalAmount || 0;
      if (isPrescriptionInvoice(inv)) rxInvoiceCount += 1;
      else serviceInvoiceCount += 1;
      if (isIsoOnLocalDate(inv.issuedAt, todayIso)) invoicesToday += 1;
    }

    let totalSurcharge = 0;
    let totalRefund = 0;
    for (const l of ledgers) {
      if (l.kind === "surcharge") totalSurcharge += l.amount || 0;
      else totalRefund += l.amount || 0;
    }

    const auditsToday = auditLogs.filter((log) =>
      isIsoOnLocalDate(log.createdAt, todayIso)
    ).length;

    return {
      totalInvoiceRevenue,
      serviceInvoiceCount,
      rxInvoiceCount,
      invoicesToday,
      totalSurcharge,
      totalRefund,
      auditsToday,
    };
  }, [invoices, ledgers, auditLogs, todayIso]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasGlobalFilter = Boolean(normalizedQuery || dateScope === "today");

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (dateScope === "today" && !isIsoOnLocalDate(inv.issuedAt, todayIso)) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        inv.invoiceCode,
        inv.bookingCode,
        inv.customerName,
        inv.customerPhone,
        inv.petName,
        inv.serviceName,
        inv.issuedBy,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [invoices, dateScope, todayIso, normalizedQuery]);

  const filteredLedgers = useMemo(() => {
    return ledgers.filter((l) => {
      if (dateScope === "today" && !isIsoOnLocalDate(l.createdAt, todayIso)) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        l.code,
        l.bookingCode,
        l.customerName,
        l.customerPhone,
        l.reason,
        l.processedBy,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [ledgers, dateScope, todayIso, normalizedQuery]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (dateScope === "today" && !isIsoOnLocalDate(log.createdAt, todayIso)) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        log.actionLabel,
        log.targetCode,
        log.actorName,
        log.customerName,
        log.customerPhone,
        log.beforeState,
        log.afterState,
        log.reason,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [auditLogs, dateScope, todayIso, normalizedQuery]);

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <FileSpreadsheet className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Hóa Đơn, Thu Chi Quầy &amp; Nhật Ký</span>
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-muted-foreground mt-0.5">
            Tra cứu &amp; in lại hóa đơn, đối chiếu hoàn/thu bù tiền mặt và theo
            dõi nhật ký thao tác tại quầy.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            <Calendar className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            Hôm nay: {formatDateDdMmYyyy(todayIso)}
          </span>
          <button
            type="button"
            onClick={loadData}
            title="Làm mới dữ liệu"
            className="p-2 rounded-xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted text-zinc-600 dark:text-zinc-300 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4 Interactive KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setTab("invoices")}
          className={`text-left p-4 rounded-2xl bg-white dark:bg-card border transition-all cursor-pointer shadow-xs ${
            tab === "invoices"
              ? "border-[#6B1F2E] dark:border-[#FF7F6B] ring-2 ring-[#6B1F2E]/10 dark:ring-[#FF7F6B]/15"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold">Doanh thu đã xuất HĐ</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono mt-1.5">
            {kpi.totalInvoiceRevenue.toLocaleString("vi-VN")}đ
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            {kpi.serviceInvoiceCount} HĐ dịch vụ • {kpi.rxInvoiceCount} đơn
            thuốc BS
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab("invoices")}
          className={`text-left p-4 rounded-2xl bg-white dark:bg-card border transition-all cursor-pointer shadow-xs ${
            tab === "invoices"
              ? "border-zinc-300 dark:border-border"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold">Hóa đơn đã xuất</span>
            <FileText className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
          </div>
          <div className="text-xl font-extrabold text-zinc-900 dark:text-foreground mt-1.5">
            {invoices.length}{" "}
            <span className="text-xs font-semibold text-zinc-500">phiếu</span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            Phát sinh hôm nay: <strong>{kpi.invoicesToday}</strong> hóa đơn
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab("ledgers")}
          className={`text-left p-4 rounded-2xl bg-white dark:bg-card border transition-all cursor-pointer shadow-xs ${
            tab === "ledgers"
              ? "border-[#6B1F2E] dark:border-[#FF7F6B] ring-2 ring-[#6B1F2E]/10 dark:ring-[#FF7F6B]/15"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold">Phiếu Hoàn / Thu bù</span>
            <ArrowRightLeft className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-xl font-extrabold text-zinc-900 dark:text-foreground mt-1.5">
            {ledgers.length}{" "}
            <span className="text-xs font-semibold text-zinc-500">phiếu</span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-1 truncate">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              +{kpi.totalSurcharge.toLocaleString("vi-VN")}đ
            </span>{" "}
            •{" "}
            <span className="text-rose-600 dark:text-rose-400 font-semibold">
              -{kpi.totalRefund.toLocaleString("vi-VN")}đ
            </span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab("audit")}
          className={`text-left p-4 rounded-2xl bg-white dark:bg-card border transition-all cursor-pointer shadow-xs ${
            tab === "audit"
              ? "border-[#6B1F2E] dark:border-[#FF7F6B] ring-2 ring-[#6B1F2E]/10 dark:ring-[#FF7F6B]/15"
              : "border-zinc-200/80 dark:border-border hover:border-zinc-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold">Nhật ký thao tác</span>
            <History className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="text-xl font-extrabold text-zinc-900 dark:text-foreground mt-1.5">
            {auditLogs.length}{" "}
            <span className="text-xs font-semibold text-zinc-500">lượt</span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            Hôm nay: <strong>{kpi.auditsToday}</strong> thao tác được ghi nhận
          </p>
        </button>
      </div>

      {/* Main Unified Workspace Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs space-y-4">
        {/* Top Navigation Tabs + Unified Search & Date Scope */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-zinc-100 dark:border-border">
          <div className="inline-flex flex-wrap items-center gap-1 bg-zinc-100/80 dark:bg-muted/60 p-1 rounded-2xl w-fit">
            {[
              {
                id: "invoices" as const,
                label: "Hóa đơn đã xuất",
                count: filteredInvoices.length,
                icon: FileText,
              },
              {
                id: "ledgers" as const,
                label: "Hoàn / Bù tiền",
                count: filteredLedgers.length,
                icon: ArrowRightLeft,
              },
              {
                id: "audit" as const,
                label: "Nhật ký thao tác",
                count: filteredAuditLogs.length,
                icon: History,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 shadow-sm"
                      : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isActive
                        ? "bg-white/20 text-white dark:bg-zinc-950/15 dark:text-zinc-950"
                        : "bg-zinc-200/80 dark:bg-background text-zinc-600 dark:text-zinc-300"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã DL/INV, tên khách, SĐT, lý do..."
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50/70 dark:bg-background text-xs font-medium placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/20 focus:border-[#6B1F2E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Date Scope Toggle */}
            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100/80 dark:bg-muted/60 text-xs font-bold shrink-0">
              <button
                type="button"
                onClick={() => setDateScope("all")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  dateScope === "all"
                    ? "bg-white dark:bg-card text-zinc-900 dark:text-foreground shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                Tất cả ngày
              </button>
              <button
                type="button"
                onClick={() => setDateScope("today")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  dateScope === "today"
                    ? "bg-white dark:bg-card text-zinc-900 dark:text-foreground shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                Hôm nay
              </button>
            </div>
          </div>
        </div>

        {/* Active Tab Content */}
        {tab === "invoices" && (
          <InvoiceListPanel
            invoices={filteredInvoices}
            hasGlobalFilter={hasGlobalFilter}
          />
        )}
        {tab === "ledgers" && (
          <ManualLedgerPanel
            ledgers={filteredLedgers}
            hasGlobalFilter={hasGlobalFilter}
          />
        )}
        {tab === "audit" && (
          <AuditLogPanel
            logs={filteredAuditLogs}
            hasGlobalFilter={hasGlobalFilter}
          />
        )}
      </div>
    </div>
  );
}
