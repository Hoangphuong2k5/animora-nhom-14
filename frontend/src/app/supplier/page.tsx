"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  Search,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  PO_STATUS_LABEL,
  type PurchaseOrder,
  type PurchaseOrderLogEntry,
  type PurchaseOrderLogEventType,
  type PurchaseOrderStatus,
  formatVnd,
  poTotal,
} from "@/data/managerOpsData";
import {
  fetchSupplierProductsApi,
  fetchSupplierProfileApi,
  fetchSupplierPurchaseOrdersApi,
  respondSupplierPurchaseOrderApi,
  shipSupplierPurchaseOrderApi,
  type SupplierPoHistoryRow,
  type SupplierPoRow,
  type SupplierProductRow,
  type SupplierProfileRow,
} from "@/services/animora/supplierApi";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import { canSupplierStartDelivery } from "@/policies/shopInventoryPolicy";
import { PurchaseOrderDetailDrawer } from "@/components/manager/shop/tabs/PurchaseOrderDetailDrawer";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Textarea } from "@/components/ui/textarea";
import { TablePagination } from "@/components/ui/table-pagination";

const PAGE_SIZE = 5;

const SUPPLIER_REJECT_PRESETS = [
  "Kho tổng tạm hết hàng / không đủ số lượng",
  "Mặt hàng tạm ngưng sản xuất hoặc ngừng phân phối",
  "Không thể đáp ứng thời gian giao hàng mong muốn",
  "Đơn giá nhập đã thay đổi, cần cập nhật báo giá",
] as const;

function mapSqlPoStatus(
  sqlStatus: string,
  qlAcceptedAdjustmentAt?: string | null
): PurchaseOrderStatus {
  const s = String(sqlStatus || "").toUpperCase();
  switch (s) {
    case "DRAFT":
      return "draft";
    case "SENT":
      return "sent";
    case "SUPPLIER_CONFIRMED":
      return "supplier_confirmed";
    case "SUPPLIER_ADJUSTED":
      return qlAcceptedAdjustmentAt ? "supplier_confirmed" : "supplier_adjusted";
    case "SUPPLIER_REJECTED":
    case "CANCELLED":
      return "supplier_rejected";
    case "SHIPPING":
    case "DELIVERING":
      return "delivering";
    case "RECEIVED":
      return "received_at_dock";
    case "PARTIALLY_STOCKED":
      return "received_partial";
    case "STOCKED":
      return "received";
    case "CLOSED_SHORT":
      return "closed_short";
    default:
      return "sent";
  }
}

function mapSqlHistoryEntryToUi(
  h: SupplierPoHistoryRow,
  supplierName: string
): PurchaseOrderLogEntry {
  const newStatus = String(h.new_status || "").toUpperCase();
  const oldStatus = String(h.old_status || "").toUpperCase();
  const roleCode = String(h.changed_by_role || "").toUpperCase();

  let type: PurchaseOrderLogEventType = "sent";
  let title = `${oldStatus || "MỚI"} → ${newStatus}`;
  let actorRole: "manager" | "supplier" | "system" =
    roleCode === "SUP" || roleCode === "SUPPLIER" ? "supplier" : "manager";

  switch (newStatus) {
    case "DRAFT":
      type = "created_draft";
      title = "Tạo đơn nháp nội bộ";
      actorRole = "manager";
      break;
    case "SENT":
      type = "sent";
      title = "Quản lý gửi đơn đặt hàng tới NCC";
      actorRole = "manager";
      break;
    case "SUPPLIER_CONFIRMED":
      type = "supplier_confirmed";
      title = "NCC xác nhận đủ số lượng đơn hàng";
      actorRole = "supplier";
      break;
    case "SUPPLIER_ADJUSTED":
      type = "supplier_confirmed";
      if (oldStatus === "SUPPLIER_ADJUSTED") {
        title = "Quản lý chấp nhận điều chỉnh của NCC";
        actorRole = "manager";
      } else {
        title = "NCC đề xuất điều chỉnh số lượng / ngày giao";
        actorRole = "supplier";
      }
      break;
    case "SUPPLIER_REJECTED":
      type = "supplier_rejected";
      title = "NCC từ chối đơn đặt hàng";
      actorRole = "supplier";
      break;
    case "CANCELLED":
      type = "manager_cancelled";
      title = "Quản lý hủy đơn đặt hàng";
      actorRole = "manager";
      break;
    case "SHIPPING":
    case "DELIVERING":
      type =
        oldStatus === "PARTIALLY_STOCKED" ? "backorder_delivering" : "delivering";
      title =
        oldStatus === "PARTIALLY_STOCKED"
          ? "NCC xuất kho giao bù đợt tiếp theo"
          : "NCC xuất kho giao hàng";
      actorRole = "supplier";
      break;
    case "RECEIVED":
      type = "received_at_dock";
      title = "Kho Animora đã tiếp nhận kiện hàng";
      actorRole = "manager";
      break;
    case "PARTIALLY_STOCKED":
      type = "counted_short";
      title = "Kiểm đếm thiếu — Chờ NCC giao bù";
      actorRole = "manager";
      break;
    case "STOCKED":
      type =
        oldStatus === "PARTIALLY_STOCKED" ? "counted_backorder" : "counted_full";
      title =
        oldStatus === "PARTIALLY_STOCKED"
          ? "Kiểm đếm & Nhập bù hoàn tất"
          : "Kiểm đếm & Nhập kho hoàn tất";
      actorRole = "manager";
      break;
    case "CLOSED_SHORT":
      type = "closed_short";
      title = "Kiểm đếm & Đóng đơn chốt theo thực nhận";
      actorRole = "manager";
      break;
    default:
      break;
  }

  return {
    id: `po-hist-${h.po_history_id}`,
    at: h.changed_at,
    type,
    actor:
      h.changed_by_name ||
      (actorRole === "supplier" ? supplierName : `User #${h.changed_by_user_id}`),
    actorRole,
    title,
    summary: h.change_note || undefined,
  };
}

function mapSupplierPoRowToUi(row: SupplierPoRow): PurchaseOrder {
  const sqlStatus = String(row.po_status || "").toUpperCase();
  const uiStatus = mapSqlPoStatus(sqlStatus, row.ql_accepted_adjustment_at);
  const supplierName = row.supplier_name || "Nhà cung cấp";
  const hasCountedStatus =
    sqlStatus === "PARTIALLY_STOCKED" ||
    sqlStatus === "STOCKED" ||
    sqlStatus === "CLOSED_SHORT";

  const combinedNote = [row.supplier_note?.trim(), row.notes?.trim()]
    .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
    .join(" · ");

  return {
    id: String(row.po_id),
    code: row.po_code,
    supplierName,
    createdAt: (row.created_at || "").slice(0, 10),
    sentAt: row.sent_at?.slice(0, 10),
    expectedDate: (row.expected_delivery_date || row.created_at || "").slice(0, 10),
    receivedAtDockAt: row.received_at?.slice(0, 10),
    receivedAt: (row.stocked_at || row.received_at || undefined)?.slice(0, 10),
    closedAt: sqlStatus === "CLOSED_SHORT" ? row.stocked_at?.slice(0, 10) : undefined,
    supplierRespondedAt: row.supplier_responded_at?.slice(0, 10),
    deliveringAt: row.shipped_at?.slice(0, 10),
    status: uiStatus,
    note: combinedNote || undefined,
    lines: (row.items || []).map((item) => {
      const goodQty = Number(item.received_good_quantity ?? 0);
      const defQty = Number(item.received_defective_quantity ?? 0);
      const isCounted = hasCountedStatus || goodQty > 0 || defQty > 0;
      return {
        productId: String(item.product_id),
        productName: item.product_name,
        quantity: Number(item.ordered_quantity ?? 0),
        unitCost: Number(item.unit_cost ?? 0),
        confirmedQuantity:
          item.supplier_confirmed_quantity !== null &&
          item.supplier_confirmed_quantity !== undefined
            ? Number(item.supplier_confirmed_quantity)
            : undefined,
        receivedQuantity: isCounted ? goodQty : undefined,
        receivedDefectiveQuantity: isCounted ? defQty : undefined,
      };
    }),
    lifecycleLogs: (row.history || []).map((h) =>
      mapSqlHistoryEntryToUi(h, supplierName)
    ),
  };
}

export default function SupplierOrdersPage() {
  const [profile, setProfile] = useState<SupplierProfileRow | null>(null);
  const [rawPos, setRawPos] = useState<SupplierPoRow[]>([]);
  const [supplierProducts, setSupplierProducts] = useState<SupplierProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutatingPoId, setMutatingPoId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"all" | PurchaseOrderStatus>("all");
  const [timeFilter, setTimeFilter] = useState<
    "all" | "today" | "7d" | "30d" | "month"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [rejectTarget, setRejectTarget] = useState<PurchaseOrder | null>(null);
  const [rejectPreset, setRejectPreset] = useState<string>(SUPPLIER_REJECT_PRESETS[0]);
  const [rejectReason, setRejectReason] = useState<string>("");
  const [rejectReasonError, setRejectReasonError] = useState(false);
  const rejectTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [selectedPOId, setSelectedPOId] = useState<string | null>(null);

  const loadSupplierData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prof, poList, products] = await Promise.all([
        fetchSupplierProfileApi(),
        fetchSupplierPurchaseOrdersApi({ limit: 100 }),
        fetchSupplierProductsApi({ limit: 200 }),
      ]);
      // GET /supplier/purchase-orders đã gộp sẵn items[] & history[] từ SQL — không gọi N+1 detail tránh 429
      setProfile(prof);
      setRawPos(poList);
      setSupplierProducts(products);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách đơn đặt hàng từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadSupplierData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadSupplierData]);

  const purchaseOrders = useMemo(
    () => rawPos.map(mapSupplierPoRowToUi),
    [rawPos]
  );

  const productStockMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of supplierProducts) {
      map.set(String(p.product_id), Number(p.stock_quantity ?? 0));
    }
    return map;
  }, [supplierProducts]);

  const selectedPO = useMemo(
    () =>
      selectedPOId
        ? purchaseOrders.find((p) => p.id === selectedPOId) ?? null
        : null,
    [purchaseOrders, selectedPOId]
  );

  // Backend already enforces tenant isolation & excludes DRAFT POs
  const scopedOrders = useMemo(
    () => purchaseOrders.filter((po) => po.status !== "draft"),
    [purchaseOrders]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayStr = getTodayLocalIso();
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
    const monthPrefix = todayStr.slice(0, 7);

    return scopedOrders.filter((po) => {
      if (statusFilter !== "all") {
        if (statusFilter === "received") {
          if (po.status !== "received" && po.status !== "closed_short") {
            return false;
          }
        } else if (po.status !== statusFilter) {
          return false;
        }
      }

      if (timeFilter !== "all") {
        const refDateStr = (po.expectedDate || po.createdAt || "").slice(0, 10);
        if (!refDateStr) return false;
        if (timeFilter === "today" && refDateStr !== todayStr) return false;
        if (timeFilter === "month" && !refDateStr.startsWith(monthPrefix)) {
          return false;
        }
        if (timeFilter === "7d" || timeFilter === "30d") {
          const refMs = new Date(`${refDateStr}T00:00:00`).getTime();
          if (Number.isNaN(refMs)) return false;
          const diffDays = Math.abs((todayMs - refMs) / 86_400_000);
          const limit = timeFilter === "7d" ? 7 : 30;
          if (diffDays > limit) return false;
        }
      }

      if (q) {
        const hay = [
          po.code,
          po.supplierName,
          ...po.lines.map((l) => l.productName),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedOrders, statusFilter, timeFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, safePage]);

  const handleConfirmPO = async (po: PurchaseOrder) => {
    if (po.status !== "sent") {
      toast.error("Chỉ có thể xác nhận đơn hàng đang ở trạng thái Đã gửi NCC!");
      return;
    }
    if (po.lines.length === 0) {
      toast.error("Đơn hàng chưa có chi tiết sản phẩm.");
      return;
    }
    setMutatingPoId(po.id);
    try {
      await respondSupplierPurchaseOrderApi(po.id, {
        items: po.lines.map((l) => ({
          productId: Number(l.productId),
          confirmedQuantity: l.quantity,
        })),
        supplierNote: "NCC xác nhận đủ số lượng và lịch giao dự kiến",
      });
      toast.success(
        `Đã xác nhận đơn đặt hàng ${po.code} — bạn có thể xuất giao hàng!`
      );
      await loadSupplierData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xác nhận đơn hàng."
      );
    } finally {
      setMutatingPoId(null);
    }
  };

  const handleStartDelivery = async (po: PurchaseOrder) => {
    const check = canSupplierStartDelivery(po);
    if (!check.allowed) {
      toast.error(
        check.reason || "Đơn hàng chưa đủ điều kiện để xuất giao hàng."
      );
      return;
    }
    setMutatingPoId(po.id);
    try {
      await shipSupplierPurchaseOrderApi(po.id, {
        shippingNote:
          po.status === "received_partial"
            ? "NCC xuất kho giao bù phần còn thiếu tới Animora"
            : "NCC xuất kho giao hàng tới phòng khám Animora",
      });
      toast.success(`Đã chuyển đơn ${po.code} sang trạng thái Đang giao hàng!`);
      await loadSupplierData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái giao hàng."
      );
    } finally {
      setMutatingPoId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectTarget.status !== "sent") {
      toast.error("Chỉ có thể từ chối đơn đang chờ xác nhận!");
      setRejectTarget(null);
      return;
    }
    const extra = rejectReason.trim();
    if (rejectPreset === "other" && extra.length < 4) {
      setRejectReasonError(true);
      rejectTextareaRef.current?.focus();
      toast.error("Vui lòng nhập rõ lý do từ chối đơn hàng (tối thiểu 4 ký tự).");
      return;
    }
    setRejectReasonError(false);
    const reason =
      rejectPreset === "other"
        ? extra
        : extra
          ? `${rejectPreset} — ${extra}`
          : rejectPreset;

    setMutatingPoId(rejectTarget.id);
    try {
      await respondSupplierPurchaseOrderApi(rejectTarget.id, {
        items: rejectTarget.lines.map((l) => ({
          productId: Number(l.productId),
          confirmedQuantity: 0,
        })),
        supplierNote: reason,
      });
      toast.success(`Đã gửi phản hồi từ chối đơn ${rejectTarget.code}.`);
      setRejectTarget(null);
      setRejectReason("");
      await loadSupplierData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể từ chối đơn hàng."
      );
    } finally {
      setMutatingPoId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <ClipboardCheck className="w-6 h-6 text-teal-600 dark:text-teal-400" />
            Tiếp Nhận &amp; Xử Lý Đơn Đặt Hàng
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Đang hiển thị đơn đặt hàng đồng bộ từ SQL Server dành riêng cho đối tác{" "}
            <strong className="text-zinc-800 dark:text-foreground">
              {profile?.supplier_name || "Nhà cung cấp"}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSupplierData()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSupplierData()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Filter & Search */}
      {(() => {
        const statusOptions: Array<{
          id: "all" | PurchaseOrderStatus;
          label: string;
        }> = [
          { id: "all", label: `Tất cả trạng thái (${scopedOrders.length})` },
          {
            id: "sent",
            label: `Chờ xác nhận (${scopedOrders.filter((p) => p.status === "sent").length})`,
          },
          {
            id: "supplier_adjusted",
            label: `Chờ QL duyệt ĐC (${scopedOrders.filter((p) => p.status === "supplier_adjusted").length})`,
          },
          {
            id: "supplier_confirmed",
            label: `Sẵn sàng giao (${scopedOrders.filter((p) => p.status === "supplier_confirmed").length})`,
          },
          {
            id: "delivering",
            label: `Đang giao (${scopedOrders.filter((p) => p.status === "delivering").length})`,
          },
          {
            id: "received_at_dock",
            label: `Đã tới kho (${scopedOrders.filter((p) => p.status === "received_at_dock").length})`,
          },
          {
            id: "received_partial",
            label: `Giao bù (${scopedOrders.filter((p) => p.status === "received_partial").length})`,
          },
          {
            id: "received",
            label: `Hoàn tất (${scopedOrders.filter((p) => p.status === "received" || p.status === "closed_short").length})`,
          },
          {
            id: "supplier_rejected",
            label: `Đã hủy / Từ chối (${scopedOrders.filter((p) => p.status === "supplier_rejected").length})`,
          },
        ];

        const timeOptions: Array<{
          id: "all" | "today" | "7d" | "30d" | "month";
          label: string;
        }> = [
          { id: "all", label: "Tất cả thời gian" },
          { id: "today", label: "Hôm nay" },
          { id: "7d", label: "Trong 7 ngày" },
          { id: "30d", label: "Trong 30 ngày" },
          { id: "month", label: "Tháng này" },
        ];

        const activeStatusLabel =
          statusOptions.find((o) => o.id === statusFilter)?.label ||
          statusOptions[0].label;
        const activeTimeLabel =
          timeOptions.find((o) => o.id === timeFilter)?.label ||
          timeOptions[0].label;

        return (
          <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] lg:max-w-sm">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm mã đơn, tên mặt hàng..."
                className="w-full h-10 pl-9 pr-9 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                if (val) {
                  setStatusFilter(val as "all" | PurchaseOrderStatus);
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger className="w-full lg:w-52 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                <SelectValue className="min-w-0 flex-1 overflow-hidden">
                  <span className="block truncate">{activeStatusLabel}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="w-auto min-w-[220px] rounded-2xl">
                {statusOptions.map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={timeFilter}
              onValueChange={(val) => {
                if (val) {
                  setTimeFilter(val as "all" | "today" | "7d" | "30d" | "month");
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger className="w-full lg:w-44 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                <SelectValue className="min-w-0 flex-1 overflow-hidden">
                  <span className="block truncate">{activeTimeLabel}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="w-auto min-w-[180px] rounded-2xl">
                {timeOptions.map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-[11px] text-zinc-500 lg:ml-auto whitespace-nowrap">
              Hiển thị{" "}
              <strong className="text-zinc-800 dark:text-foreground">
                {filteredOrders.length}
              </strong>{" "}
              đơn hàng
            </span>
          </div>
        );
      })()}

      {/* PO Table */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
              <TableHead className="py-3 px-3 text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Mã đơn
              </TableHead>
              <TableHead className="py-3 px-3 text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Mặt hàng
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Số lượng
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Tồn kho Animora
              </TableHead>
              <TableHead className="py-3 px-3 text-right text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Tổng giá trị
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Lịch giao
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Trạng thái
              </TableHead>
              <TableHead className="py-3 px-3 text-center text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                Thao tác
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-12 text-center text-zinc-400">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                    Đang tải đơn đặt hàng từ hệ thống...
                  </span>
                </TableCell>
              </TableRow>
            ) : paginatedOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-12 text-center text-zinc-400">
                  Không có đơn nhập hàng nào phù hợp.
                </TableCell>
              </TableRow>
            ) : (
              paginatedOrders.map((po) => {
                const statusLabel = PO_STATUS_LABEL[po.status] || po.status;
                const canReview = po.status === "sent";
                const deliveryCheck = canSupplierStartDelivery(po);
                const isBusy = mutatingPoId === po.id;

                return (
                  <TableRow
                    key={po.id}
                    onClick={() => setSelectedPOId(po.id)}
                    className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors cursor-pointer"
                  >
                    <TableCell className="py-3.5 px-3 font-mono font-bold text-zinc-900 dark:text-foreground whitespace-nowrap">
                      {po.code}
                    </TableCell>
                    <TableCell className="py-3.5 px-3 max-w-[260px] whitespace-normal">
                      <div className="space-y-1">
                        {po.lines.map((l, idx) => (
                          <div key={idx} className="leading-snug font-semibold">
                            {l.productName}
                          </div>
                        ))}
                      </div>
                      {po.note && (
                        <div className="text-[11px] text-amber-600 dark:text-amber-400 italic mt-0.5">
                          {po.note}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <div className="space-y-1">
                        {po.lines.map((l, idx) => (
                          <div
                            key={idx}
                            className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 leading-snug"
                          >
                            Đặt <strong className="text-foreground">x{l.quantity}</strong>
                            {l.confirmedQuantity !== undefined &&
                            l.confirmedQuantity !== l.quantity
                              ? ` → Chốt x${l.confirmedQuantity}`
                              : ""}
                            {l.receivedQuantity !== undefined
                              ? ` → Đạt x${l.receivedQuantity}`
                              : ""}
                            {(l.receivedDefectiveQuantity ?? 0) > 0
                              ? `, Lỗi x${l.receivedDefectiveQuantity}`
                              : ""}
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <div className="space-y-1">
                        {po.lines.map((l, idx) => {
                          const stock = productStockMap.get(l.productId);
                          return (
                            <div key={idx} className="leading-snug">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  (stock ?? 0) <= 5
                                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                                    : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                }`}
                              >
                                {stock !== undefined ? `${stock} món` : "—"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-right font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                      {formatVnd(poTotal(po))}
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-center text-zinc-500 font-mono whitespace-nowrap">
                      <div>{formatDateDdMmYyyy(po.expectedDate)}</div>
                      <div className="text-[10px] font-sans text-zinc-400">
                        {po.status === "sent" ? "(Animora đề xuất)" : "(Đã chốt)"}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          po.status === "received"
                            ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                            : po.status === "received_at_dock"
                              ? "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25"
                              : po.status === "received_partial" ||
                                  po.status === "supplier_adjusted"
                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                                : po.status === "delivering" ||
                                    po.status === "supplier_confirmed"
                                  ? "bg-sky-500/10 text-sky-600 border-sky-500/25"
                                  : po.status === "supplier_rejected" ||
                                      po.status === "closed_short"
                                    ? "bg-rose-500/10 text-rose-600 border-rose-500/25"
                                    : "bg-zinc-100 text-zinc-600 dark:bg-muted border-border"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </TableCell>
                    <TableCell
                      className="py-3.5 px-3 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-center gap-1.5">
                        {canReview && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleConfirmPO(po)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Xác nhận đơn
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setRejectTarget(po)}
                              className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 text-rose-600 dark:text-rose-400 font-bold text-[11px] inline-flex items-center cursor-pointer"
                              title="Từ chối đơn"
                            >
                              <XCircle className="w-3 h-3" />
                            </button>
                          </>
                        )}

                        {deliveryCheck.allowed && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStartDelivery(po)}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Truck className="w-3 h-3" />
                            <span>
                              {po.status === "received_partial"
                                ? "Giao bù đợt tiếp"
                                : "Giao hàng"}
                            </span>
                          </button>
                        )}

                        {po.status === "supplier_adjusted" && (
                          <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                            Chờ QL duyệt điều chỉnh
                          </span>
                        )}

                        {po.status === "delivering" && (
                          <span className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold">
                            Đang vận chuyển tới Animora
                          </span>
                        )}

                        {po.status === "received_at_dock" && (
                          <span className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                            Kho Animora đang kiểm đếm
                          </span>
                        )}

                        {(po.status === "received" ||
                          po.status === "closed_short") && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {formatDateDdMmYyyy(po.receivedAt || po.expectedDate)}
                          </span>
                        )}

                        {po.status === "supplier_rejected" && (
                          <span className="text-[11px] text-rose-500 font-semibold">
                            Đã hủy / Từ chối
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <TablePagination
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          tone="supplier"
        />
      </div>

      {/* Modal Từ Chối Đơn */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectPreset(SUPPLIER_REJECT_PRESETS[0]);
            setRejectReason("");
            setRejectReasonError(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-500">
              Từ Chối Đơn Nhập Hàng {rejectTarget?.code}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Chọn lý do từ chối để bộ phận Quản lý Animora kịp thời điều phối nguồn hàng khác.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmReject(e)} className="space-y-3 text-xs pt-2">
            <div className="space-y-1.5">
              <label className="font-bold text-foreground block">
                Lý do từ chối <span className="text-rose-500">*</span>
              </label>
              <div className="space-y-1.5">
                {[...SUPPLIER_REJECT_PRESETS, "other"].map((opt) => {
                  const isOther = opt === "other";
                  const selected = rejectPreset === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setRejectPreset(opt);
                        setRejectReasonError(false);
                        if (isOther) {
                          setTimeout(() => rejectTextareaRef.current?.focus(), 0);
                        }
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-2 ${
                        selected
                          ? "border-rose-500 bg-rose-500/10 text-foreground font-semibold"
                          : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          selected ? "border-rose-500 bg-rose-500" : "border-zinc-400"
                        }`}
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <span>
                        {isOther ? "Lý do khác (nhập chi tiết bên dưới)" : opt}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">
                {rejectPreset === "other"
                  ? "Chi tiết lý do từ chối *"
                  : "Ghi chú thêm (tùy chọn)"}
              </label>
              <Textarea
                ref={rejectTextareaRef}
                rows={2}
                required={rejectPreset === "other"}
                placeholder={
                  rejectPreset === "other"
                    ? "Nhập lý do cụ thể..."
                    : "VD: Dự kiến có hàng lại sau ngày 05-12..."
                }
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  if (rejectReasonError) setRejectReasonError(false);
                }}
                className={`rounded-xl text-xs resize-none ${
                  rejectReasonError
                    ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/30"
                    : ""
                }`}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectPreset(SUPPLIER_REJECT_PRESETS[0]);
                  setRejectReason("");
                  setRejectReasonError(false);
                }}
                className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={Boolean(mutatingPoId)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                Xác nhận từ chối
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <PurchaseOrderDetailDrawer
        readOnly
        readOnlyLabel="Nhật ký đối soát đồng bộ từ SQL Server"
        po={selectedPO}
        onClose={() => setSelectedPOId(null)}
      />
    </div>
  );
}
