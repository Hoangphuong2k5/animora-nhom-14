"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  Copy,
  CopyPlus,
  Download,
  Eye,
  History,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  createVoucherApi,
  deleteVoucherApi,
  fetchVoucherAuditLogsApi,
  fetchVouchersApi,
  fetchVoucherUsageHistoryApi,
  toggleVoucherStatusApi,
  updateVoucherApi,
  type ManagerAuditLogRow,
  type ManagerVoucherRow,
  type ManagerVoucherUsageRow,
} from "@/services/animora/managerApi";
import {
  type ShopVoucher,
  type VoucherAuditAction,
  type VoucherAuditLogEntry,
  type VoucherScope,
  type VoucherUsageRecord,
  VOUCHER_SCOPE_LABELS,
  getEffectiveVoucherStatus,
  getLocalDateIso,
  validateVoucherFormInput,
} from "@/sync/voucherSync";
import { downloadVouchersCsv } from "@/utils/voucherReportExport";
import {
  formatAuditActionLabel,
  formatAuditDiffPair,
} from "@/utils/auditLogFormatter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import { VoucherFormDialog, type VoucherFormState } from "./VoucherFormDialog";
import { VoucherKpiStrip, type VoucherKpiMetrics } from "./VoucherKpiStrip";
import { VoucherDetailDrawer } from "./VoucherDetailDrawer";
import { VoucherUsageHistoryTab } from "./VoucherUsageHistoryTab";
import { VoucherAuditLogDrawer } from "./VoucherAuditLogDrawer";

const VOUCHERS_PER_PAGE = 5;

export type { ShopVoucher as AdminVoucher };

export interface VouchersWorkspaceProps {
  mode?: "manager" | "readonly";
}

const SCOPE_FILTER_LABELS: Record<"all" | VoucherScope, string> = {
  all: "Mọi phạm vi",
  shop: "Chỉ Cửa hàng",
  service: "Chỉ Dịch vụ",
  all_sys: "Toàn hệ thống",
} as unknown as Record<"all" | VoucherScope, string>;

const SCOPE_SELECT_OPTIONS: Array<{ value: "any" | VoucherScope; label: string }> = [
  { value: "any", label: "Mọi phạm vi" },
  { value: "shop", label: "Chỉ Cửa hàng (Shop)" },
  { value: "service", label: "Chỉ Dịch vụ" },
  { value: "all", label: "Toàn hệ thống (Shop & DV)" },
];

const SOURCE_SELECT_OPTIONS: Array<{
  value: "all" | "promo" | "pa2";
  label: string;
}> = [
  { value: "all", label: "Mọi nguồn phát hành" },
  { value: "promo", label: "Khuyến mãi thường" },
  { value: "pa2", label: "Đền bù PA2 (15%)" },
];

const STATUS_SELECT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "all", label: "Mọi trạng thái" },
  { value: "active", label: "Đang chạy" },
  { value: "paused", label: "Tạm dừng" },
  { value: "upcoming", label: "Sắp diễn ra" },
  { value: "exhausted", label: "Đã hết lượt" },
  { value: "expired", label: "Hết hạn" },
];

function mapSqlVoucherRow(row: ManagerVoucherRow): ShopVoucher {
  const scopeRaw = String(row.scope ?? row.voucher_scope ?? "ALL").toUpperCase();
  const applicableScope: VoucherScope =
    scopeRaw === "SHOP" ? "shop" : scopeRaw === "SERVICE" ? "service" : "all";
  const isPercent =
    String(row.discountType || "").toLowerCase().includes("percent");
  const isEmergencyComp = Boolean(row.isEmergencyComp ?? row.is_emergency_comp);
  const targetCustomerPhone =
    (row.targetCustomerPhone ?? row.target_customer_phone) || undefined;
  const sourceBookingCode =
    (row.sourceBookingCode ?? row.source_booking_code) || undefined;

  return {
    id: String(row.id ?? row.voucher_id ?? ""),
    code: row.code,
    discountType: isPercent ? "percent" : "fixed",
    discountValue: Number(row.discountValue ?? 0),
    minOrderValue: Number(row.minOrderValue ?? 0),
    maxDiscount:
      row.maxDiscount !== null && row.maxDiscount !== undefined
        ? Number(row.maxDiscount)
        : undefined,
    applicableTo: row.name || VOUCHER_SCOPE_LABELS[applicableScope],
    applicableScope,
    startDate: String(row.startAt || "").slice(0, 10),
    endDate: String(row.endAt || "").slice(0, 10),
    usedCount: Number(row.usedCount ?? 0),
    maxUsage: Number(row.usageLimit ?? 100),
    status: row.isActive ? "active" : "paused",
    isEmergencyComp,
    targetCustomerPhone,
    sourceBookingCode,
  };
}

function safeJsonRecord(raw?: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function mapSqlUsageRow(row: ManagerVoucherUsageRow): VoucherUsageRecord {
  return {
    id: String(row.id),
    voucherId: String(row.voucher_id),
    voucherCode: row.voucher_code,
    customerKey: row.customer_phone || row.customer_name || "Khách hàng",
    customerName: row.customer_name || undefined,
    customerPhone: row.customer_phone || undefined,
    orderCode: row.reference_code,
    referenceType: row.scope === "service" ? "booking" : "shop_order",
    discountAmount: Number(row.discount_amount ?? 0),
    usageStatus: row.status === "reverted" ? "Reverted" : "Used",
    usedAt: row.used_at || new Date().toISOString(),
    revertedAt: row.reverted_at || undefined,
    revertReason: row.note || undefined,
  };
}

function mapSqlVoucherAuditAction(actionType: string): VoucherAuditAction {
  const act = String(actionType || "").toUpperCase();
  if (act.includes("PA2") || act.includes("COMP")) return "ISSUE_PA2";
  if (act.includes("CREATE")) return "CREATE";
  if (act.includes("DELETE")) return "DELETE";
  if (act.includes("PAUSE") || act.includes("DEACTIVATE")) return "PAUSE";
  if (act.includes("ACTIVATE")) return "ACTIVATE";
  if (act.includes("REVERT")) return "REVERT";
  return "UPDATE";
}

function mapSqlVoucherAuditRow(
  row: ManagerAuditLogRow,
  voucherCodeById: Map<string, string>
): VoucherAuditLogEntry {
  const oldValues = safeJsonRecord(row.old_values);
  const newValues = safeJsonRecord(row.new_values);
  const eid = String(row.entity_id ?? "").trim();
  const code =
    String(
      newValues?.code ??
        newValues?.voucher_code ??
        oldValues?.code ??
        oldValues?.voucher_code ??
        voucherCodeById.get(eid) ??
        (eid ? `Voucher #${eid}` : "Voucher")
    ) || "Voucher";
  const { before, after } = formatAuditDiffPair(oldValues, newValues, {
    entityName: row.entity_name,
    entityId: row.entity_id,
    actionType: row.action_type,
  });
  const fallbackDetail =
    before !== "—" && after !== "—"
      ? `${before} → ${after}`
      : after !== "—"
        ? after
        : formatAuditActionLabel(row.action_type, oldValues, newValues);

  return {
    id: String(row.audit_log_id),
    actorLabel: row.actor_name || row.actor_role || "Quản lý",
    action: mapSqlVoucherAuditAction(row.action_type),
    voucherCode: code,
    detail: row.reason || fallbackDetail,
    oldValues,
    newValues,
    timestamp: row.created_at || new Date().toISOString(),
  };
}

function buildEmptyForm(today: string): VoucherFormState {
  return {
    code: "",
    discountType: "percent",
    discountValue: 15,
    minOrderValue: 300000,
    maxDiscountInput: "100000",
    applicableTo: "Toàn bộ sản phẩm Shop Animora",
    applicableScope: "shop",
    startDate: today,
    endDate: getLocalDateIso(30),
    maxUsage: 100,
  };
}

function VouchersWorkspaceContent({
  mode = "manager",
}: VouchersWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<"vouchers" | "usage">("vouchers");
  const [vouchers, setVouchers] = useState<ShopVoucher[]>([]);
  const [usageHistory, setUsageHistory] = useState<VoucherUsageRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<VoucherAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"any" | VoucherScope>("any");
  const [sourceFilter, setSourceFilter] = useState<"all" | "promo" | "pa2">(
    "all"
  );
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<ShopVoucher | null>(null);
  const [selectedDetailVoucher, setSelectedDetailVoucher] =
    useState<ShopVoucher | null>(null);
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);
  const [voucherToDelete, setVoucherToDelete] = useState<ShopVoucher | null>(
    null
  );
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [todayIso, setTodayIso] = useState("");
  const [form, setForm] = useState<VoucherFormState>(() => buildEmptyForm(""));

  const loadVouchers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, usageRows, auditRows] = await Promise.all([
        fetchVouchersApi({ limit: 100 }),
        fetchVoucherUsageHistoryApi().catch(() => []),
        fetchVoucherAuditLogsApi().catch(() => []),
      ]);
      const voucherCodeById = new Map<string, string>(
        rows.map((v) => [String(v.id ?? v.voucher_id ?? ""), v.code])
      );
      setVouchers(rows.map(mapSqlVoucherRow));
      setUsageHistory(usageRows.map(mapSqlUsageRow));
      setAuditLogs(
        auditRows.map((r) => mapSqlVoucherAuditRow(r, voucherCodeById))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách voucher từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const today = getLocalDateIso(0);
      setTodayIso(today);
      setForm(buildEmptyForm(today));
      void loadVouchers();
    });
    return () => {
      cancelled = true;
    };
  }, [loadVouchers]);

  // Deep-link URL `?code=ANIMORA15-...` tự mở Drawer Chi tiết mã (BR-VCH-10)
  const urlCodeParam = searchParams?.get("code") || "";
  useEffect(() => {
    if (!urlCodeParam || vouchers.length === 0) return;
    const matched = vouchers.find(
      (v) => v.code.toUpperCase() === urlCodeParam.trim().toUpperCase()
    );
    if (matched) {
      queueMicrotask(() => {
        setActiveTab("vouchers");
        setSelectedDetailVoucher(matched);
      });
    }
  }, [urlCodeParam, vouchers]);

  // Giữ selectedDetailVoucher luôn đồng bộ với state vouchers mới nhất
  const activeDetailVoucher = useMemo(() => {
    if (!selectedDetailVoucher) return null;
    return vouchers.find((v) => v.id === selectedDetailVoucher.id) || null;
  }, [selectedDetailVoucher, vouchers]);

  const kpiMetrics: VoucherKpiMetrics = useMemo(() => {
    let activeCount = 0;
    let pausedCount = 0;
    let upcomingCount = 0;
    let exhaustedCount = 0;
    let totalUsedCount = 0;
    let totalMaxUsage = 0;
    let pa2TotalCount = 0;
    let pa2UnusedCount = 0;
    let pa2UsedCount = 0;

    for (const v of vouchers) {
      const st = getEffectiveVoucherStatus(v, todayIso);
      if (st === "active") activeCount += 1;
      else if (st === "paused") pausedCount += 1;
      else if (st === "upcoming") upcomingCount += 1;
      else if (st === "exhausted") exhaustedCount += 1;

      totalUsedCount += v.usedCount;
      totalMaxUsage += v.maxUsage;

      if (v.isEmergencyComp) {
        pa2TotalCount += 1;
        if (v.usedCount > 0) pa2UsedCount += 1;
        else pa2UnusedCount += 1;
      }
    }

    let realizedDiscountBudget = 0;
    let usedRecordsCount = 0;
    let revertedRecordsCount = 0;
    for (const row of usageHistory) {
      if (row.usageStatus === "Used") {
        realizedDiscountBudget += row.discountAmount || 0;
        usedRecordsCount += 1;
      } else {
        revertedRecordsCount += 1;
      }
    }

    const redemptionRatePct =
      totalMaxUsage > 0
        ? Math.min(100, Math.round((totalUsedCount / totalMaxUsage) * 100))
        : 0;

    return {
      totalCount: vouchers.length,
      activeCount,
      pausedCount,
      upcomingCount,
      exhaustedCount,
      totalUsedCount,
      totalMaxUsage,
      redemptionRatePct,
      realizedDiscountBudget,
      usedRecordsCount,
      revertedRecordsCount,
      pa2TotalCount,
      pa2UnusedCount,
      pa2UsedCount,
    };
  }, [vouchers, usageHistory, todayIso]);

  const handleCopyCode = async (code: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      toast.success(`Đã sao chép mã ${code}`);
    } catch {
      toast.success(`Mã voucher: ${code}`);
    }
  };

  const handleOpenCreateModal = () => {
    if (isReadOnly) return;
    setEditingVoucher(null);
    setForm(buildEmptyForm(todayIso || getLocalDateIso(0)));
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (v: ShopVoucher) => {
    if (isReadOnly) return;
    setEditingVoucher(v);
    setForm({
      code: v.code,
      discountType: v.discountType,
      discountValue: v.discountValue,
      minOrderValue: v.minOrderValue,
      maxDiscountInput:
        v.maxDiscount !== undefined && v.maxDiscount > 0
          ? String(v.maxDiscount)
          : "",
      applicableTo: v.applicableTo,
      applicableScope: v.applicableScope,
      startDate: v.startDate,
      endDate: v.endDate,
      maxUsage: v.maxUsage,
    });
    setIsFormModalOpen(true);
  };

  const handleDuplicateVoucher = (v: ShopVoucher) => {
    if (isReadOnly) return;
    const today = todayIso || getLocalDateIso(0);
    setEditingVoucher(null);
    setForm({
      code: `${v.code}_COPY`,
      discountType: v.discountType,
      discountValue: v.discountValue,
      minOrderValue: v.minOrderValue,
      maxDiscountInput:
        v.maxDiscount !== undefined && v.maxDiscount > 0
          ? String(v.maxDiscount)
          : "",
      applicableTo: v.applicableTo,
      applicableScope: v.applicableScope,
      startDate: today,
      endDate: getLocalDateIso(30),
      maxUsage: Math.max(10, v.maxUsage),
    });
    setIsFormModalOpen(true);
  };

  const handleToggleStatus = (voucherId: string) => {
    if (isReadOnly) return;
    const target = vouchers.find((v) => v.id === voucherId);
    if (!target) return;
    const nextIsActive = target.status !== "active";
    void (async () => {
      try {
        await toggleVoucherStatusApi(
          voucherId,
          nextIsActive,
          nextIsActive ? "Kích hoạt lại voucher" : "Tạm dừng voucher"
        );
        toast.success(
          nextIsActive
            ? `Đã kích hoạt lại voucher ${target.code}!`
            : `Đã tạm dừng voucher ${target.code}!`
        );
        await loadVouchers();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể đổi trạng thái voucher."
        );
      }
    })();
  };

  const handleDeleteVoucher = (voucherId: string) => {
    if (isReadOnly) return;
    const target = vouchers.find((v) => v.id === voucherId);
    if (!target) return;
    void (async () => {
      try {
        await deleteVoucherApi(voucherId);
        toast.warning(`Đã xóa voucher ${target.code}!`);
        await loadVouchers();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể xóa voucher."
        );
      }
    })();
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;

    const trimmedMax = form.maxDiscountInput.trim();
    const parsedMaxDiscount =
      form.discountType === "percent" && trimmedMax !== ""
        ? Number(trimmedMax)
        : null;

    if (editingVoucher) {
      if (editingVoucher.usedCount > 0) {
        if (!form.endDate || form.endDate < editingVoucher.startDate) {
          toast.error("Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.");
          return;
        }
        if (!Number.isFinite(form.maxUsage) || form.maxUsage < editingVoucher.usedCount) {
          toast.error(
            `Tổng lượt sử dụng tối đa phải >= số lượt đã dùng (${editingVoucher.usedCount}).`
          );
          return;
        }
        void (async () => {
          try {
            await updateVoucherApi(editingVoucher.id, {
              name: form.applicableTo.trim() || editingVoucher.applicableTo,
              endAt: `${form.endDate}T23:59:59.000Z`,
              usageLimit: form.maxUsage,
            });
            setIsFormModalOpen(false);
            setEditingVoucher(null);
            toast.success(
              `Đã gia hạn/cập nhật giới hạn lượt cho mã ${editingVoucher.code}!`
            );
            await loadVouchers();
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "Không thể cập nhật voucher."
            );
          }
        })();
        return;
      }

      const editValidation = validateVoucherFormInput(
        {
          code: form.code,
          discountType: form.discountType,
          discountValue: form.discountValue,
          minOrderValue: form.minOrderValue,
          maxDiscount: parsedMaxDiscount ?? undefined,
          applicableTo: form.applicableTo,
          applicableScope: form.applicableScope,
          startDate: form.startDate,
          endDate: form.endDate,
          maxUsage: form.maxUsage,
        },
        vouchers.filter((v) => v.id !== editingVoucher.id)
      );
      if (!editValidation.valid) {
        toast.error(editValidation.errorMessage || "Dữ liệu voucher không hợp lệ!");
        return;
      }

      void (async () => {
        try {
          await updateVoucherApi(editingVoucher.id, {
            code: form.code.trim().toUpperCase(),
            name:
              form.applicableTo.trim() ||
              `Voucher ${form.code.trim().toUpperCase()}`,
            discountType:
              form.discountType === "percent" ? "Percentage" : "FixedAmount",
            discountValue: form.discountValue,
            maxDiscount: parsedMaxDiscount,
            minOrderValue: form.minOrderValue,
            startAt: `${form.startDate}T00:00:00.000Z`,
            endAt: `${form.endDate}T23:59:59.000Z`,
            usageLimit: form.maxUsage,
            applicableScope: form.applicableScope,
          });
          setIsFormModalOpen(false);
          setEditingVoucher(null);
          toast.success(
            `Đã cập nhật voucher ${form.code.trim().toUpperCase()}!`
          );
          await loadVouchers();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể cập nhật voucher."
          );
        }
      })();
      return;
    }

    const validation = validateVoucherFormInput(
      {
        code: form.code,
        discountType: form.discountType,
        discountValue: form.discountValue,
        minOrderValue: form.minOrderValue,
        maxDiscount: parsedMaxDiscount ?? undefined,
        applicableTo: form.applicableTo,
        applicableScope: form.applicableScope,
        startDate: form.startDate,
        endDate: form.endDate,
        maxUsage: form.maxUsage,
      },
      vouchers
    );

    if (!validation.valid) {
      toast.error(validation.errorMessage || "Dữ liệu voucher không hợp lệ!");
      return;
    }

    void (async () => {
      try {
        await createVoucherApi({
          code: form.code.trim().toUpperCase(),
          name: form.applicableTo.trim() || `Voucher ${form.code.trim().toUpperCase()}`,
          discountType:
            form.discountType === "percent" ? "Percentage" : "FixedAmount",
          discountValue: form.discountValue,
          maxDiscount: parsedMaxDiscount,
          minOrderValue: form.minOrderValue,
          startAt: `${form.startDate}T00:00:00.000Z`,
          endAt: `${form.endDate}T23:59:59.000Z`,
          usageLimit: form.maxUsage,
          isActive: true,
          applicableScope: form.applicableScope,
        });
        setCurrentPage(1);
        setIsFormModalOpen(false);
        setForm(buildEmptyForm(todayIso || getLocalDateIso(0)));
        toast.success(
          `Đã phát hành mã ưu đãi ${form.code.trim().toUpperCase()}!`
        );
        await loadVouchers();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể tạo voucher mới."
        );
      }
    })();
  };

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return vouchers.filter((v) => {
      const effectiveStatus = getEffectiveVoucherStatus(v, todayIso);
      if (filterStatus !== "all" && effectiveStatus !== filterStatus) {
        return false;
      }
      if (scopeFilter !== "any" && v.applicableScope !== scopeFilter) {
        return false;
      }
      if (sourceFilter === "pa2" && !v.isEmergencyComp) return false;
      if (sourceFilter === "promo" && v.isEmergencyComp) return false;
      if (q) {
        const hay = [
          v.code,
          v.applicableTo,
          v.targetCustomerPhone,
          v.targetCustomerName,
          v.sourceBookingCode,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vouchers, todayIso, filterStatus, scopeFilter, sourceFilter, searchQuery]);

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedVouchers,
  } = usePagination(filtered, VOUCHERS_PER_PAGE);

  const hasActiveFilter =
    searchQuery.trim() !== "" ||
    scopeFilter !== "any" ||
    sourceFilter !== "all" ||
    filterStatus !== "all";

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.warning("Không có mã voucher nào phù hợp để xuất CSV.");
      return;
    }
    const ok = downloadVouchersCsv(
      filtered,
      usageHistory,
      todayIso || getLocalDateIso(0)
    );
    if (ok) {
      toast.success(`Đã tải xuống file CSV (${filtered.length} mã voucher).`);
    }
  };

  const currentScopeLabel =
    SCOPE_SELECT_OPTIONS.find((o) => o.value === scopeFilter)?.label ||
    SCOPE_FILTER_LABELS.all;
  const currentSourceLabel =
    SOURCE_SELECT_OPTIONS.find((o) => o.value === sourceFilter)?.label ||
    "Mọi nguồn phát hành";
  const currentStatusLabel =
    STATUS_SELECT_OPTIONS.find((o) => o.value === filterStatus)?.label ||
    "Mọi trạng thái";

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header + Role Badge + Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
              <Ticket className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              {isReadOnly
                ? "Tra Cứu Mã Giảm Giá & Voucher"
                : "Quản Lý Mã Giảm Giá & Voucher"}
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
                  Quản lý · Tạo, sửa &amp; điều phối mã
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground">
            Quản lý mã khuyến mãi 3 phạm vi (Cửa hàng · Dịch vụ · Toàn hệ thống),
            đồng bộ tự động Voucher đền bù Nghỉ đột xuất 15% (PA2) &amp; đối soát
            hoàn lượt
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadVouchers()}
            disabled={loading}
            className="p-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-zinc-200 cursor-pointer shadow-xs"
            title="Làm mới"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsAuditDrawerOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-zinc-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <History className="w-3.5 h-3.5 text-[#FF7F6B]" />
            <span>Nhật ký Voucher ({auditLogs.length})</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo voucher mới</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 thẻ KPI bấm lọc 1 hàng ngang chuẩn lg:grid-cols-4 */}
      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadVouchers()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && vouchers.length === 0 ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
          <span>Đang tải danh sách Voucher từ SQL Server...</span>
        </div>
      ) : null}

      <VoucherKpiStrip
        metrics={kpiMetrics}
        activeTab={activeTab}
        statusFilter={filterStatus}
        sourceFilter={sourceFilter}
        onClickTotalActive={() => {
          setActiveTab("vouchers");
          setFilterStatus("all");
          setSourceFilter("all");
          setScopeFilter("any");
          setCurrentPage(1);
        }}
        onClickUsageRate={() => {
          setActiveTab("vouchers");
          setFilterStatus((prev) => (prev === "exhausted" ? "all" : "exhausted"));
          setCurrentPage(1);
        }}
        onClickBudgetUsageTab={() => {
          setActiveTab("usage");
        }}
        onClickPa2Comp={() => {
          setActiveTab("vouchers");
          setSourceFilter((prev) => (prev === "pa2" ? "all" : "pa2"));
          setFilterStatus("all");
          setCurrentPage(1);
        }}
      />

      {/* 2 Tab gọn 1 hàng */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          if (val === "vouchers" || val === "usage") setActiveTab(val);
        }}
        className="space-y-4"
      >
        <TabsList className="h-auto! flex-wrap gap-1.5 bg-white dark:bg-card border border-zinc-200/80 dark:border-border p-1.5 rounded-2xl shadow-xs w-fit">
          <TabsTrigger
            value="vouchers"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Danh sách Voucher</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {vouchers.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="usage"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-zinc-50/80 dark:bg-muted/40 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground hover:bg-zinc-100 dark:hover:bg-muted data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground! data-active:shadow-xs"
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>Lịch sử sử dụng &amp; Hoàn lượt</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/10 dark:bg-white/15">
              {usageHistory.length}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Danh sách Voucher */}
        <TabsContent value="vouchers" className="mt-0 space-y-4">
          <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4 overflow-hidden">
            {/* Thanh bộ lọc gọn 1 hàng */}
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Tìm mã coupon, mô tả, SĐT khách hoặc mã lịch PA2..."
                  className="w-full h-9 pl-9 pr-8 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-muted/40 text-zinc-900 dark:text-foreground placeholder:text-zinc-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setCurrentPage(1);
                    }}
                    aria-label="Xóa từ khóa"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={scopeFilter}
                  onValueChange={(val) => {
                    if (val) {
                      setScopeFilter(val as "any" | VoucherScope);
                      setCurrentPage(1);
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label="Lọc theo phạm vi áp dụng voucher"
                    className="w-44 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3"
                  >
                    <SelectValue>{currentScopeLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent align="start" className="rounded-xl">
                    {SCOPE_SELECT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={sourceFilter}
                  onValueChange={(val) => {
                    if (val) {
                      setSourceFilter(val as "all" | "promo" | "pa2");
                      setCurrentPage(1);
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label="Lọc theo nguồn phát hành voucher"
                    className="w-44 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3"
                  >
                    <SelectValue>{currentSourceLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent align="start" className="rounded-xl">
                    {SOURCE_SELECT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={filterStatus}
                  onValueChange={(val) => {
                    if (val) {
                      setFilterStatus(val);
                      setCurrentPage(1);
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label="Lọc theo trạng thái voucher"
                    className="w-36 h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/40 border-zinc-200 dark:border-border text-xs font-semibold px-3"
                  >
                    <SelectValue>{currentStatusLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent align="start" className="rounded-xl">
                    {STATUS_SELECT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setScopeFilter("any");
                      setSourceFilter("all");
                      setFilterStatus("all");
                      setCurrentPage(1);
                    }}
                    className="h-9 px-3 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Đặt lại
                  </button>
                )}

                <span className="text-xs text-zinc-500 ml-auto">
                  <strong>{filtered.length}</strong> / {vouchers.length} mã
                </span>
              </div>
            </div>

            <Table className="w-full text-left text-xs">
              <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
                <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                  <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Mã Voucher
                  </TableHead>
                  <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Mức giảm
                  </TableHead>
                  <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Phạm vi &amp; Điều kiện
                  </TableHead>
                  <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Thời hạn
                  </TableHead>
                  <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Đã dùng / Tối đa
                  </TableHead>
                  <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Trạng thái
                  </TableHead>
                  <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    {isReadOnly ? "Chi tiết" : "Thao tác"}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/85">
                {paginatedVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-10 text-center text-xs text-zinc-500 dark:text-muted-foreground"
                    >
                      Không tìm thấy mã voucher nào phù hợp với bộ lọc hiện tại.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedVouchers.map((v) => {
                    const effectiveStatus = getEffectiveVoucherStatus(
                      v,
                      todayIso
                    );
                    const disableResume =
                      effectiveStatus === "exhausted" ||
                      effectiveStatus === "expired";
                    const cannotDeleteUsed = v.usedCount > 0;
                    const scopeBadgeClass =
                      v.applicableScope === "service"
                        ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                        : v.applicableScope === "all"
                        ? "bg-violet-500/12 text-violet-700 dark:text-violet-300"
                        : "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300";

                    return (
                      <TableRow
                        key={v.id}
                        onClick={() => setSelectedDetailVoucher(v)}
                        className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors cursor-pointer"
                      >
                        <TableCell className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#6B1F2E]/10 dark:bg-[#6B1F2E]/25 text-[#6B1F2E] dark:text-[#FF7F6B] font-mono font-extrabold text-xs border border-[#6B1F2E]/20">
                              <Ticket className="w-3.5 h-3.5 shrink-0" />
                              <span>{v.code}</span>
                            </div>
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                handleCopyCode(v.code);
                              }}
                              title="Sao chép mã"
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {v.isEmergencyComp && (
                            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              <ShieldAlert className="w-3 h-3" />
                              PA2 · {v.targetCustomerPhone || "Đích danh"}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="py-3.5 px-3 whitespace-nowrap">
                          <div className="font-extrabold text-zinc-900 dark:text-foreground text-sm">
                            {v.discountType === "percent"
                              ? `Giảm ${v.discountValue}%`
                              : `Giảm ${v.discountValue.toLocaleString("vi-VN")}₫`}
                          </div>
                          {v.discountType === "percent" && (
                            <div className="text-[11px] text-zinc-500">
                              {v.maxDiscount
                                ? `Tối đa: ${v.maxDiscount.toLocaleString("vi-VN")}₫`
                                : "Không giới hạn trần"}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="py-3.5 px-3 max-w-[260px] whitespace-normal">
                          <div className="flex flex-wrap items-center gap-1 mb-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${scopeBadgeClass}`}
                            >
                              {v.applicableScope === "service"
                                ? "Dịch vụ"
                                : v.applicableScope === "all"
                                ? "Toàn hệ thống"
                                : "Cửa hàng"}
                            </span>
                            <span className="text-[10.5px] text-zinc-500">
                              Đơn từ {v.minOrderValue.toLocaleString("vi-VN")}₫
                            </span>
                          </div>
                          <div className="font-medium text-zinc-800 dark:text-foreground/90 line-clamp-2">
                            {v.applicableTo}
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5 px-3 text-zinc-600 dark:text-muted-foreground font-medium whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-[#FF7F6B] shrink-0" />
                            <span className="font-mono text-[11px]">
                              {formatDateDdMmYyyy(v.startDate)} →{" "}
                              {formatDateDdMmYyyy(v.endDate)}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                          <div className="font-bold text-zinc-900 dark:text-foreground">
                            {v.usedCount} / {v.maxUsage}
                          </div>
                          <div className="w-20 h-1.5 bg-zinc-100 dark:bg-muted rounded-full mx-auto mt-1 overflow-hidden">
                            <div
                              className="h-full bg-[#FF7F6B] rounded-full"
                              style={{
                                width: `${Math.min(
                                  100,
                                  (v.usedCount / Math.max(1, v.maxUsage)) * 100
                                )}%`,
                              }}
                            />
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              effectiveStatus === "active"
                                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                                : effectiveStatus === "paused"
                                ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                                : effectiveStatus === "upcoming"
                                ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                                : effectiveStatus === "exhausted"
                                ? "bg-rose-500/12 text-rose-700 dark:text-rose-400"
                                : "bg-zinc-100 dark:bg-muted text-zinc-500"
                            }`}
                          >
                            {effectiveStatus === "active"
                              ? "Đang chạy"
                              : effectiveStatus === "paused"
                              ? "Tạm dừng"
                              : effectiveStatus === "upcoming"
                              ? "Sắp diễn ra"
                              : effectiveStatus === "exhausted"
                              ? "Đã hết"
                              : "Hết hạn"}
                          </span>
                        </TableCell>

                        <TableCell
                          className="py-3.5 px-3 text-right whitespace-nowrap"
                          onClick={(ev) => ev.stopPropagation()}
                        >
                          {isReadOnly ? (
                            <button
                              type="button"
                              onClick={() => setSelectedDetailVoucher(v)}
                              className="px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-border text-[11px] font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                            >
                              Xem
                            </button>
                          ) : (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(v)}
                                className="p-2 rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 cursor-pointer"
                                title={
                                  v.usedCount > 0
                                    ? "Gia hạn / Nâng lượt dùng"
                                    : "Chỉnh sửa voucher"
                                }
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDuplicateVoucher(v)}
                                className="p-2 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted/80 cursor-pointer"
                                title="Nhân bản thành mã mới"
                              >
                                <CopyPlus className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={disableResume}
                                onClick={() => handleToggleStatus(v.id)}
                                className={`p-2 rounded-xl border transition-colors ${
                                  disableResume
                                    ? "border-zinc-500/20 bg-zinc-500/10 text-zinc-400 opacity-40 cursor-not-allowed"
                                    : effectiveStatus === "active"
                                    ? "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 cursor-pointer"
                                    : "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                                }`}
                                title={
                                  effectiveStatus === "exhausted"
                                    ? "Đã hết lượt — hãy Sửa để tăng lượt"
                                    : effectiveStatus === "expired"
                                    ? "Đã hết hạn — hãy Sửa để gia hạn"
                                    : effectiveStatus === "active"
                                    ? "Tạm dừng áp dụng"
                                    : "Tiếp tục chạy voucher"
                                }
                              >
                                {effectiveStatus === "active" ? (
                                  <Pause className="w-3.5 h-3.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (cannotDeleteUsed) {
                                    toast.error(
                                      `Voucher ${v.code} đã phát sinh ${v.usedCount} lượt sử dụng, không thể xóa cứng. Vui lòng tạm dừng thay thế.`
                                    );
                                    return;
                                  }
                                  setVoucherToDelete(v);
                                  setIsDeleteModalOpen(true);
                                }}
                                className={`p-2 rounded-xl border transition-colors ${
                                  cannotDeleteUsed
                                    ? "border-zinc-500/20 bg-zinc-500/10 text-zinc-400 opacity-50 cursor-not-allowed"
                                    : "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                                }`}
                                title={
                                  cannotDeleteUsed
                                    ? "Không thể xóa voucher đã có lượt sử dụng"
                                    : "Xóa voucher"
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>

            <TablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              tone="manager"
            />
          </div>
        </TabsContent>

        {/* Tab 2: Lịch sử sử dụng & Hoàn lượt */}
        <TabsContent value="usage" className="mt-0">
          <VoucherUsageHistoryTab
            usageHistory={usageHistory}
            isReadOnly={isReadOnly}
            onSelectVoucherCode={(code) => {
              const matched = vouchers.find(
                (v) => v.code.toUpperCase() === code.toUpperCase()
              );
              if (matched) {
                setSelectedDetailVoucher(matched);
              } else {
                toast.info(`Mã ${code} đã bị xóa khỏi danh sách hiện tại.`);
              }
            }}
          />
        </TabsContent>
      </Tabs>

      {/* Drawer Chi tiết Voucher 360° */}
      <VoucherDetailDrawer
        voucher={activeDetailVoucher}
        onClose={() => setSelectedDetailVoucher(null)}
        usageHistory={usageHistory}
        todayIso={todayIso}
        isReadOnly={isReadOnly}
        onCopyCode={handleCopyCode}
        onEdit={handleOpenEditModal}
        onDuplicate={handleDuplicateVoucher}
      />

      {/* Drawer Audit Log bất biến (mở cho cả Quản lý & Admin) */}
      <VoucherAuditLogDrawer
        open={isAuditDrawerOpen}
        onOpenChange={setIsAuditDrawerOpen}
        logs={auditLogs}
      />

      {/* Modal Tạo / Sửa & Xóa (Manager only) */}
      {!isReadOnly && (
        <>
          <VoucherFormDialog
            open={isFormModalOpen}
            onOpenChange={(open) => {
              setIsFormModalOpen(open);
              if (!open) setEditingVoucher(null);
            }}
            todayIso={todayIso}
            editingVoucher={editingVoucher}
            form={form}
            setForm={setForm}
            onSubmit={handleSubmitForm}
          />

          <Dialog
            open={isDeleteModalOpen}
            onOpenChange={(open) => setIsDeleteModalOpen(open)}
          >
            <DialogContent
              showCloseButton={true}
              className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl"
            >
              <DialogHeader className="pr-8">
                <DialogTitle className="text-base font-bold text-rose-500 flex items-center gap-2">
                  <Trash2 className="w-4 h-4" />
                  <span>Xóa Mã Voucher Khuyến Mãi</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground pt-1">
                  Bạn có chắc chắn muốn xóa mã voucher{" "}
                  <strong className="font-mono text-foreground">
                    {voucherToDelete?.code}
                  </strong>{" "}
                  khỏi hệ thống không? Thao tác này không thể hoàn tác.
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-3 text-xs">
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (voucherToDelete) {
                      handleDeleteVoucher(voucherToDelete.id);
                    }
                    setIsDeleteModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  Xác nhận xóa
                </button>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

/** Shared Vouchers & Coupons workspace for Manager (interactive) and Admin (read-only). */
export function VouchersWorkspace(props: VouchersWorkspaceProps) {
  return (
    <Suspense fallback={null}>
      <VouchersWorkspaceContent {...props} />
    </Suspense>
  );
}
