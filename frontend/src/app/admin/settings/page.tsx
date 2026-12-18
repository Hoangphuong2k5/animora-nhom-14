"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building,
  CreditCard,
  Download,
  FileSearch,
  Loader2,
  Percent,
  Plus,
  RefreshCw,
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
  fetchAdminAuditLogsApi,
  fetchAdminSettingsApi,
  type AdminAuditLogRow,
  type AdminSettingRow,
} from "@/services/animora/adminApi";
import { fetchPublicSettings } from "@/services/animora/settingsApi";
import {
  fetchAllServicesRawApi,
  type BackendServiceDTO,
} from "@/services/animora/serviceApi";
import { SERVICE_PRICING_SYNC_EVENT } from "@/sync/servicePricingSync";
import {
  formatAuditActionLabel,
  formatAuditDiffPair,
  formatAuditEntityLabel,
} from "@/utils/auditLogFormatter";
import {
  DEFAULT_CLINIC_CONTACT_SETTINGS,
  DEFAULT_PAYMENT_GATEWAY_SETTINGS,
  DEFAULT_SYSTEM_SETTINGS,
  POLICY_PARAMETER_SPECS,
  SYSTEM_SETTINGS_SYNC_EVENT,
  buildSystemSettingsCsv,
  countCustomizedPolicyKeys,
  type ClinicContactSettings,
  type PaymentGatewaySettings,
  type SystemPolicySettings,
  type SystemSettingsAuditEntry,
  type SystemSettingsSnapshot,
} from "@/policies/systemSettingsPolicy";
import { triggerTextDownload } from "@/utils/downloadFile";
import { getTodayLocalIso } from "@/utils/dateFormat";

function parseBoolSetting(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  const s = raw.trim().toLowerCase();
  if (s === "true" || s === "1") return true;
  if (s === "false" || s === "0") return false;
  return fallback;
}

function mapAdminSettingsToSnapshot(
  rows: AdminSettingRow[],
  publicSnapshot: SystemSettingsSnapshot | null
): SystemSettingsSnapshot {
  const byKey = new Map<string, AdminSettingRow>();
  for (const r of rows) {
    byKey.set(r.setting_key, r);
  }

  const nextPolicies: SystemPolicySettings = { ...DEFAULT_SYSTEM_SETTINGS.policies };
  let latestUpdatedAt = DEFAULT_SYSTEM_SETTINGS.updatedAt;
  let latestUpdatedBy = DEFAULT_SYSTEM_SETTINGS.updatedBy;

  for (const r of rows) {
    if (r.updated_at && r.updated_at > latestUpdatedAt) {
      latestUpdatedAt = r.updated_at;
      latestUpdatedBy = r.updated_by_name || "Quản trị viên (Admin)";
    }
  }

  for (const spec of POLICY_PARAMETER_SPECS) {
    const row = byKey.get(spec.sqlKey);
    if (!row) continue;
    if (spec.inputType === "time") {
      (nextPolicies as unknown as Record<string, string | number>)[spec.field] =
        String(row.setting_value || spec.defaultValue);
    } else {
      const parsed = Number(row.setting_value);
      if (Number.isFinite(parsed)) {
        (nextPolicies as unknown as Record<string, string | number>)[spec.field] = parsed;
      }
    }
  }

  const clinic: ClinicContactSettings = {
    clinicName:
      byKey.get("clinic.name")?.setting_value ||
      publicSnapshot?.clinic.clinicName ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.clinicName,
    contactPersonName:
      byKey.get("clinic.contact_person")?.setting_value ||
      publicSnapshot?.clinic.contactPersonName ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.contactPersonName,
    hotline:
      byKey.get("clinic.hotline")?.setting_value ||
      publicSnapshot?.clinic.hotline ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.hotline,
    supportEmail:
      byKey.get("clinic.support_email")?.setting_value ||
      byKey.get("clinic.email")?.setting_value ||
      publicSnapshot?.clinic.supportEmail ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.supportEmail,
    clinicAddress:
      byKey.get("clinic.address")?.setting_value ||
      publicSnapshot?.clinic.clinicAddress ||
      DEFAULT_CLINIC_CONTACT_SETTINGS.clinicAddress,
  };

  const payosQrEnabled = parseBoolSetting(
    byKey.get("payment.payos_qr_enabled")?.setting_value,
    publicSnapshot?.payment.payosQrEnabled ?? DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosQrEnabled
  );
  const bankTransferEnabled = parseBoolSetting(
    byKey.get("payment.bank_transfer_enabled")?.setting_value,
    publicSnapshot?.payment.bankTransferEnabled ?? DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankTransferEnabled
  );
  const counterCashCodEnabled = parseBoolSetting(
    byKey.get("payment.counter_cash_cod_enabled")?.setting_value,
    publicSnapshot?.payment.counterCashCodEnabled ?? DEFAULT_PAYMENT_GATEWAY_SETTINGS.counterCashCodEnabled
  );
  const payosEnvRaw =
    byKey.get("payment.payos_environment")?.setting_value ||
    publicSnapshot?.payment.payosEnvironment;

  const payment: PaymentGatewaySettings = {
    ...DEFAULT_PAYMENT_GATEWAY_SETTINGS,
    ...(publicSnapshot?.payment || {}),
    payosQrEnabled: payosQrEnabled || !bankTransferEnabled,
    bankTransferEnabled,
    counterCashCodEnabled,
    allowOnlineCashPrepay: false,
    bankCode:
      byKey.get("payment.bank_code")?.setting_value ||
      publicSnapshot?.payment.bankCode ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankCode,
    bankName:
      byKey.get("payment.bank_name")?.setting_value ||
      publicSnapshot?.payment.bankName ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.bankName,
    accountNumber:
      byKey.get("payment.account_number")?.setting_value ||
      publicSnapshot?.payment.accountNumber ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.accountNumber,
    accountHolder:
      byKey.get("payment.account_holder")?.setting_value ||
      publicSnapshot?.payment.accountHolder ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.accountHolder,
    transferSyntax:
      byKey.get("payment.transfer_syntax")?.setting_value ||
      publicSnapshot?.payment.transferSyntax ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.transferSyntax,
    payosEnvironment: payosEnvRaw === "live" ? "live" : "sandbox",
    payosClientIdMasked:
      publicSnapshot?.payment.payosClientIdMasked ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosClientIdMasked,
    payosConnectionStatus:
      publicSnapshot?.payment.payosConnectionStatus ||
      DEFAULT_PAYMENT_GATEWAY_SETTINGS.payosConnectionStatus,
  };

  return {
    version: 1,
    policies: nextPolicies,
    clinic,
    payment,
    updatedAt: latestUpdatedAt,
    updatedBy: latestUpdatedBy,
  };
}

function mapAuditRowToSettingsAudit(
  row: AdminAuditLogRow,
  serviceNameById: Map<string, string>
): SystemSettingsAuditEntry {
  const ent = String(row.entity_name || "").toLowerCase();
  const eid = String(row.entity_id || "").toLowerCase();
  const group: SystemSettingsAuditEntry["group"] = ent.includes("service")
    ? "service_price"
    : ent.includes("payment") || eid.startsWith("payment.")
      ? "payment_payos"
      : ent.includes("clinic") ||
          eid.startsWith("clinic.name") ||
          eid.startsWith("clinic.contact") ||
          eid.startsWith("clinic.hotline") ||
          eid.startsWith("clinic.support") ||
          eid.startsWith("clinic.email") ||
          eid.startsWith("clinic.address")
        ? "clinic_contact"
        : "operational_policy";

  const { before, after } = formatAuditDiffPair(row.old_values, row.new_values, {
    entityName: row.entity_name,
    entityId: row.entity_id,
    actionType: row.action_type,
  });

  return {
    id: String(row.audit_log_id),
    group,
    actionLabel: formatAuditActionLabel(row.action_type, row.old_values, row.new_values),
    actorName: row.actor_name || row.actor_role || "Admin",
    targetKey: formatAuditEntityLabel(
      row.entity_name,
      row.entity_id,
      row.old_values,
      row.new_values,
      { serviceNameById }
    ),
    beforeState: before,
    afterState: after,
    reason: row.reason || "Cập nhật từ Cài đặt hệ thống",
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTabId>("services");
  const [addServiceSignal, setAddServiceSignal] = useState(0);
  const [bulkAdjustSignal, setBulkAdjustSignal] = useState(0);
  const [isAuditOpen, setIsAuditOpen] = useState(false);

  const [services, setServices] = useState<BackendServiceDTO[]>([]);
  const [settings, setSettings] = useState<SystemSettingsSnapshot>(
    DEFAULT_SYSTEM_SETTINGS
  );
  const [auditLogs, setAuditLogs] = useState<SystemSettingsAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hydrate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settingRows, publicSnap, serviceRows, auditRes] = await Promise.all([
        fetchAdminSettingsApi(),
        fetchPublicSettings().catch(() => null),
        fetchAllServicesRawApi({ includeInactive: true }),
        fetchAdminAuditLogsApi({ auditGroup: "HR_ADMIN", limit: 100 }),
      ]);
      setSettings(mapAdminSettingsToSnapshot(settingRows, publicSnap));
      setServices(serviceRows);
      const serviceNameById = new Map<string, string>(
        serviceRows
          .filter((s) => Boolean(s.name))
          .map((s) => [String(s.id), String(s.name)])
      );
      const settingsRelatedLogs = (auditRes.logs || []).filter((log) => {
        const ent = String(log.entity_name || "").toLowerCase();
        return ent.includes("system_settings") || ent.includes("service");
      });
      setAuditLogs(
        settingsRelatedLogs.map((log) =>
          mapAuditRowToSettingsAudit(log, serviceNameById)
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải cấu hình hệ thống từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void hydrate();
    });
    const onSync = () => {
      void hydrate();
    };
    window.addEventListener(SERVICE_PRICING_SYNC_EVENT, onSync);
    window.addEventListener(SYSTEM_SETTINGS_SYNC_EVENT, onSync);
    return () => {
      cancelled = true;
      window.removeEventListener(SERVICE_PRICING_SYNC_EVENT, onSync);
      window.removeEventListener(SYSTEM_SETTINGS_SYNC_EVENT, onSync);
    };
  }, [hydrate]);

  const kpiStats = useMemo(() => {
    const totalServicesCount = services.length;
    const activeServicesCount = services.filter((s) => s.is_active !== false).length;
    const vetServicesCount = services.filter(
      (s) => String(s.service_kind || "").toUpperCase() === "MEDICAL"
    ).length;
    const spaServicesCount = totalServicesCount - vetServicesCount;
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
      {/* 1. Header */}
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
            Đồng bộ trực tiếp với SQL Server: bảng giá dịch vụ 4 loài × 13 hạng cân sinh học, 23 tham số chính sách vận hành (dbo.system_settings), cấu hình Thanh toán/Phòng khám và kiểm toán Audit Log.
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-2 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => void hydrate()}
            disabled={loading}
            className="p-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground cursor-pointer transition-colors"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsAuditOpen(true)}
            className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FileSearch className="w-4 h-4 shrink-0 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Nhật ký ({auditLogs.length})</span>
          </button>

          <button
            type="button"
            onClick={handleExportSettingsCsv}
            className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void hydrate()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && services.length === 0 ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
          <span>Đang đồng bộ cấu hình hệ thống từ SQL Server...</span>
        </div>
      ) : (
        <>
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
            totalAuditCount={auditLogs.length}
            onSelectTab={setActiveTab}
            onOpenAuditDrawer={() => setIsAuditOpen(true)}
          />

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                  <span>Chính sách Vận hành ({POLICY_PARAMETER_SPECS.length})</span>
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

            {activeTab === "services" && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setBulkAdjustSignal((n) => n + 1)}
                  className="h-10 px-3.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Percent className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>Chỉnh giá %</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAddServiceSignal((n) => n + 1)}
                  className="h-10 px-4 rounded-2xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Thêm dịch vụ</span>
                </button>
              </div>
            )}
          </div>

          <TabsContent value="services" className="mt-0">
            <ServiceConfigTab
              addSignal={addServiceSignal}
              bulkAdjustSignal={bulkAdjustSignal}
              portalMode="admin"
              hideInternalAddButton={true}
              actorName="Quản trị viên (Admin)"
            />
          </TabsContent>

          <TabsContent value="policies" className="mt-0">
            <OperationalPoliciesTab
              key={settings.updatedAt}
              settings={settings}
              actorName="Quản trị viên (Admin)"
              onSaved={(next) => {
                setSettings(next);
                void hydrate();
              }}
            />
          </TabsContent>

          <TabsContent value="payment" className="mt-0">
            <PaymentPayosTab
              key={settings.updatedAt}
              settings={settings}
              actorName="Quản trị viên (Admin)"
              onSaved={(next) => {
                setSettings(next);
                void hydrate();
              }}
            />
          </TabsContent>

          <TabsContent value="clinic" className="mt-0">
            <ClinicContactTab
              key={settings.updatedAt}
              settings={settings}
              actorName="Quản trị viên (Admin)"
              onSaved={(next) => {
                setSettings(next);
                void hydrate();
              }}
              onGoToPoliciesTab={() => setActiveTab("policies")}
            />
          </TabsContent>
        </>
      )}

      <SettingsAuditDrawer
        open={isAuditOpen}
        onOpenChange={setIsAuditOpen}
        logs={auditLogs}
      />
    </Tabs>
  );
}
