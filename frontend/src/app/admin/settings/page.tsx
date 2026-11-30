"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building,
  CreditCard,
  Download,
  FileSearch,
  Percent,
  Plus,
  Scale,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { ServiceConfigTab } from "@/components/manager/bookings/ServiceConfigTab";
import {
  SettingsKpiStrip,
  type SettingsTabId,
} from "@/components/admin/settings/SettingsKpiStrip";
import { OperationalPoliciesTab } from "@/components/admin/settings/OperationalPoliciesTab";
import { PaymentPayosTab } from "@/components/admin/settings/PaymentPayosTab";
import { ClinicContactTab } from "@/components/admin/settings/ClinicContactTab";
import { SettingsAuditDrawer } from "@/components/admin/settings/SettingsAuditDrawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  SERVICE_PRICING_SYNC_EVENT,
  readLiveServiceCatalog,
  readManagerBookingAuditLogs,
  type ServiceCatalogConfigItem,
} from "@/utils/servicePricingSync";
import {
  DEFAULT_SYSTEM_SETTINGS,
  SYSTEM_SETTINGS_SYNC_EVENT,
  buildSystemSettingsCsv,
  countCustomizedPolicyKeys,
  readLiveSystemSettings,
  readSystemSettingsAuditLogs,
  type SystemSettingsAuditEntry,
  type SystemSettingsSnapshot,
} from "@/utils/systemSettingsPolicy";
import { triggerTextDownload } from "@/utils/downloadFile";
import { getTodayLocalIso } from "@/utils/dateFormat";

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTabId>("services");
  const [addServiceSignal, setAddServiceSignal] = useState(0);
  const [bulkAdjustSignal, setBulkAdjustSignal] = useState(0);
  const [isAuditOpen, setIsAuditOpen] = useState(false);

  const [services, setServices] = useState<ServiceCatalogConfigItem[]>([]);
  const [settings, setSettings] = useState<SystemSettingsSnapshot>(
    DEFAULT_SYSTEM_SETTINGS
  );
  const [settingsAuditLogs, setSettingsAuditLogs] = useState<
    SystemSettingsAuditEntry[]
  >([]);
  const [serviceAuditLogs, setServiceAuditLogs] = useState<
    SystemSettingsAuditEntry[]
  >([]);

  useEffect(() => {
    const hydrate = () => {
      setServices(readLiveServiceCatalog());
      setSettings(readLiveSystemSettings());
      setSettingsAuditLogs(readSystemSettingsAuditLogs());
      const svcLogs: SystemSettingsAuditEntry[] = readManagerBookingAuditLogs()
        .filter((l) => l.category === "service_price")
        .map((l) => ({
          id: l.id,
          group: "service_price",
          actionLabel: l.actionLabel,
          actorName: l.actorName,
          targetKey: l.targetCode,
          beforeState: l.beforeState,
          afterState: l.afterState,
          reason: l.reason || "Admin điều chỉnh bảng giá dịch vụ",
          createdAt: l.createdAt,
        }));
      setServiceAuditLogs(svcLogs);
    };

    queueMicrotask(hydrate);
    window.addEventListener(SERVICE_PRICING_SYNC_EVENT, hydrate);
    window.addEventListener(SYSTEM_SETTINGS_SYNC_EVENT, hydrate);
    window.addEventListener("storage", hydrate);
    return () => {
      window.removeEventListener(SERVICE_PRICING_SYNC_EVENT, hydrate);
      window.removeEventListener(SYSTEM_SETTINGS_SYNC_EVENT, hydrate);
      window.removeEventListener("storage", hydrate);
    };
  }, []);

  const mergedAuditLogs = useMemo(() => {
    const combined = [...settingsAuditLogs, ...serviceAuditLogs];
    return combined.sort((a, b) =>
      (b.createdAt || "").localeCompare(a.createdAt || "")
    );
  }, [settingsAuditLogs, serviceAuditLogs]);

  const kpiStats = useMemo(() => {
    const totalServicesCount = services.length;
    const activeServicesCount = services.filter((s) => s.active).length;
    const vetServicesCount = services.filter((s) => s.category === "vet").length;
    const spaServicesCount = services.filter((s) => s.category === "spa").length;
    const customizedPolicyCount = countCustomizedPolicyKeys(settings.policies);
    const enabledPaymentMethodsCount = [
      settings.payment.payosQrEnabled,
      settings.payment.bankTransferEnabled,
      settings.payment.counterCashCodEnabled,
    ].filter(Boolean).length;

    return {
      totalServicesCount,
      activeServicesCount,
      vetServicesCount,
      spaServicesCount,
      customizedPolicyCount,
      enabledPaymentMethodsCount,
    };
  }, [services, settings]);

  const handleExportSettingsCsv = () => {
    const csv = buildSystemSettingsCsv(settings);
    const filename = `animora_cau_hinh_he_thong_${getTodayLocalIso()}.csv`;
    triggerTextDownload(filename, csv, "text/csv;charset=utf-8");
    toast.success(`Đã xuất toàn bộ tham số cấu hình hệ thống ra file ${filename}`);
  };

  return (
    <Tabs
      value={activeTab}
      onValueChange={(val) => {
        if (
          val === "services" ||
          val === "policies" ||
          val === "payment" ||
          val === "clinic"
        ) {
          setActiveTab(val);
        }
      }}
      className="space-y-6 animate-fade-in pb-12"
    >
      {/* 1. Header chuẩn Portal 1 hàng không rớt dòng */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
              <Settings className="w-6 h-6 shrink-0 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Cài Đặt Hệ Thống, Dịch Vụ &amp; Chính Sách</span>
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Admin · Độc quyền Cấu hình</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Quản trị bảng giá dịch vụ 4 loài × hạng cân, 19 tham số chính sách vận hành, cổng thanh toán PayOS/Chuyển khoản và thông tin hiển thị toàn trang.
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-2 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setIsAuditOpen(true)}
            className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FileSearch className="w-4 h-4 shrink-0 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Nhật ký ({mergedAuditLogs.length})</span>
          </button>

          <button
            type="button"
            onClick={handleExportSettingsCsv}
            className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Xuất CSV</span>
          </button>

          {activeTab === "services" && (
            <>
              <button
                type="button"
                onClick={() => setBulkAdjustSignal((n) => n + 1)}
                className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Percent className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Chỉnh giá %</span>
              </button>

              <button
                type="button"
                onClick={() => setAddServiceSignal((n) => n + 1)}
                className="px-4 py-2.5 rounded-2xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-md cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Thêm dịch vụ</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2. 4 Thẻ KPI bấm điều hướng 1 hàng ngang (lg:grid-cols-4) */}
      <SettingsKpiStrip
        activeTab={activeTab}
        totalServicesCount={kpiStats.totalServicesCount}
        activeServicesCount={kpiStats.activeServicesCount}
        vetServicesCount={kpiStats.vetServicesCount}
        spaServicesCount={kpiStats.spaServicesCount}
        customizedPolicyCount={kpiStats.customizedPolicyCount}
        enabledPaymentMethodsCount={kpiStats.enabledPaymentMethodsCount}
        payosEnvironment={settings.payment.payosEnvironment}
        payosStatus={settings.payment.payosConnectionStatus}
        totalAuditCount={mergedAuditLogs.length}
        onSelectTab={setActiveTab}
        onOpenAuditDrawer={() => setIsAuditOpen(true)}
      />

      {/* 3. Thanh 4 Tab gọn 1 hàng */}
      <div className="overflow-x-auto">
        <TabsList className="h-auto! inline-flex flex-nowrap gap-1.5 bg-[#FBF6F7] dark:bg-muted/80 p-1.5 rounded-2xl border border-zinc-200/70 dark:border-border">
          <TabsTrigger
            value="services"
            className="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Bảng giá &amp; Dịch vụ</span>
          </TabsTrigger>
          <TabsTrigger
            value="policies"
            className="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Chính sách Vận hành (19)</span>
          </TabsTrigger>
          <TabsTrigger
            value="payment"
            className="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Thanh toán &amp; PayOS</span>
          </TabsTrigger>
          <TabsTrigger
            value="clinic"
            className="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-all cursor-pointer text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-sm"
          >
            <Building className="w-3.5 h-3.5" />
            <span>Phòng khám &amp; Liên hệ</span>
          </TabsTrigger>
        </TabsList>
      </div>

      {/* TAB 1: BẢNG GIÁ & DỊCH VỤ */}
      <TabsContent value="services" className="mt-0">
        <ServiceConfigTab
          addSignal={addServiceSignal}
          bulkAdjustSignal={bulkAdjustSignal}
          portalMode="admin"
          hideInternalAddButton={true}
          actorName="Quản trị viên (Admin)"
        />
      </TabsContent>

      {/* TAB 2: CHÍNH SÁCH VẬN HÀNH (19 THAM SỐ CHUẨN) */}
      <TabsContent value="policies" className="mt-0">
        <OperationalPoliciesTab
          settings={settings}
          actorName="Quản trị viên (Admin)"
          onSaved={setSettings}
        />
      </TabsContent>

      {/* TAB 3: THANH TOÁN & CỔNG PAYOS */}
      <TabsContent value="payment" className="mt-0">
        <PaymentPayosTab
          settings={settings}
          actorName="Quản trị viên (Admin)"
          onSaved={setSettings}
        />
      </TabsContent>

      {/* TAB 4: PHÒNG KHÁM & LIÊN HỆ */}
      <TabsContent value="clinic" className="mt-0">
        <ClinicContactTab
          settings={settings}
          actorName="Quản trị viên (Admin)"
          onSaved={setSettings}
          onGoToPoliciesTab={() => setActiveTab("policies")}
        />
      </TabsContent>

      {/* Drawer Nhật ký Cấu hình bất biến (4 phân nhóm + Xuất CSV) */}
      <SettingsAuditDrawer
        open={isAuditOpen}
        onOpenChange={setIsAuditOpen}
        logs={mergedAuditLogs}
      />
    </Tabs>
  );
}
