"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  Package,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import { Textarea } from "@/components/ui/textarea";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  PO_STATUS_LABEL,
  type PurchaseOrder,
  type PurchaseOrderLine,
  type PurchaseOrderStatus,
  formatVnd,
  poTotal,
  todayIso,
} from "@/data/managerOpsData";
import {
  type SupplierCatalogMeta,
  type SupplierOfferingItem,
  type SupplierProfile,
} from "@/data/supplierPortalData";
import type { ManagerSupplierOfferingRow } from "@/services/animora/managerApi";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import {
  type PoLineReceiveInput,
  validatePoLineAgainstSupplierStock,
} from "@/policies/shopInventoryPolicy";
import { appendPoLog, createPoLogEntry } from "@/sync/poLifecycleLog";
import { PurchaseOrderDetailDrawer } from "./PurchaseOrderDetailDrawer";

interface DraftLineItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  newProductMeta?: PurchaseOrderLine["newProductMeta"];
}

interface SuppliersTabProps {
  readOnly?: boolean;
  products: ExtendedProduct[];
  suppliers: SupplierProfile[];
  purchaseOrders: PurchaseOrder[];
  catalogMeta: Record<string, SupplierCatalogMeta>;
  liveSupplierOfferings?: ManagerSupplierOfferingRow[];
  externalStatusFilter?: string | null;
  onClearExternalStatusFilter?: () => void;
  initialPoCode?: string | null;
  onClearInitialPoCode?: () => void;
  isCreatePOModalOpen: boolean;
  setIsCreatePOModalOpen: (open: boolean) => void;
  preselectedProductId?: string;
  preselectedQuantity?: number;
  onClearPreselectedProduct?: () => void;
  onSavePO: (po: PurchaseOrder, isEdit: boolean) => void;
  onSendDraftPO: (po: PurchaseOrder) => void;
  onDeleteDraftPO: (po: PurchaseOrder) => void;
  onCancelPO: (po: PurchaseOrder, reason: string) => void;
  onAcceptSupplierAdjustment?: (po: PurchaseOrder) => void;
  onMarkReceivedAtDock: (po: PurchaseOrder) => void;
  onReceivePOMultiLine: (
    po: PurchaseOrder,
    inputs: PoLineReceiveInput[],
    shortageResolution: "wait_backorder" | "close_short",
    note: string
  ) => void;
}

const OPEN_PO_STATUSES = new Set<PurchaseOrderStatus>([
  "draft",
  "sent",
  "supplier_adjusted",
  "supplier_confirmed",
  "delivering",
  "received_at_dock",
  "received_partial",
]);

function defaultDesiredDeliveryDate(leadTimeDays = 3): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, leadTimeDays));
  return d.toISOString().slice(0, 10);
}

export function SuppliersTab({
  readOnly = false,
  products,
  suppliers,
  purchaseOrders,
  catalogMeta,
  liveSupplierOfferings = [],
  externalStatusFilter,
  onClearExternalStatusFilter,
  initialPoCode,
  onClearInitialPoCode,
  isCreatePOModalOpen,
  setIsCreatePOModalOpen,
  preselectedProductId,
  preselectedQuantity,
  onClearPreselectedProduct,
  onSavePO,
  onSendDraftPO,
  onDeleteDraftPO,
  onCancelPO,
  onAcceptSupplierAdjustment,
  onMarkReceivedAtDock,
  onReceivePOMultiLine,
}: SuppliersTabProps) {
  // Filters & Pagination
  const [poSearchQuery, setPoSearchQuery] = useState("");
  const [poStatusFilter, setPoStatusFilter] = useState<string>("all");
  const [poSupplierFilter, setPoSupplierFilter] = useState<string>("all");
  const [poPage, setPoPage] = useState(1);
  const PO_PAGE_SIZE = 5;

  // Detail Drawer
  const [selectedPOId, setSelectedPOId] = useState<string | null>(null);

  // Create / Edit Multi-line PO Modal
  const [editingDraftPO, setEditingDraftPO] = useState<PurchaseOrder | null>(null);
  const [poSupplier, setPoSupplier] = useState<string>(
    () => suppliers[0]?.name || ""
  );
  const [poLines, setPoLines] = useState<DraftLineItem[]>([]);
  const [pickerMode, setPickerMode] = useState<"existing" | "new">("existing");
  const [pickerProductId, setPickerProductId] = useState<string>("");
  const [pickerOfferingId, setPickerOfferingId] = useState<string>("");
  const [pickerQty, setPickerQty] = useState<number>(10);
  const [poExpectedDate, setPoExpectedDate] = useState<string>("");
  const [poNote, setPoNote] = useState<string>("");

  // Multi-line Inspection & Receiving Modal
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [receiveInputs, setReceiveInputs] = useState<
    Record<string, { good: number; defective: number }>
  >({});
  const [shortageResolution, setShortageResolution] = useState<
    "wait_backorder" | "close_short"
  >("wait_backorder");
  const [receiveNote, setReceiveNote] = useState<string>("");

  // Cancel PO Modal (for supplier_adjusted or sent)
  const [cancelTarget, setCancelTarget] = useState<PurchaseOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [receiveNoteError, setReceiveNoteError] = useState(false);
  const [cancelReasonError, setCancelReasonError] = useState(false);
  const receiveNoteRef = useRef<HTMLTextAreaElement>(null);
  const cancelReasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!externalStatusFilter) return;
    queueMicrotask(() => {
      setPoStatusFilter(externalStatusFilter);
      setPoPage(1);
      onClearExternalStatusFilter?.();
    });
  }, [externalStatusFilter, onClearExternalStatusFilter]);

  useEffect(() => {
    if (!initialPoCode || purchaseOrders.length === 0) return;
    const match = purchaseOrders.find(
      (p) =>
        p.code.toLowerCase() === initialPoCode.toLowerCase() ||
        p.id === initialPoCode
    );
    if (match) {
      queueMicrotask(() => {
        setSelectedPOId(match.id);
        onClearInitialPoCode?.();
      });
    }
  }, [initialPoCode, purchaseOrders, onClearInitialPoCode]);

  const supplierOptions = useMemo(() => {
    return suppliers.map((s) => s.name).filter(Boolean);
  }, [suppliers]);

  useEffect(() => {
    if (!poSupplier && supplierOptions.length > 0) {
      queueMicrotask(() => setPoSupplier(supplierOptions[0]));
    }
  }, [poSupplier, supplierOptions]);

  // Live supplier stats computed directly from purchaseOrders (no hardcoded numbers)
  const supplierCards = useMemo(() => {
    return suppliers.map((sup) => {
      const related = purchaseOrders.filter(
        (po) => po.supplierName.toLowerCase() === sup.name.toLowerCase()
      );
      const openCount = related.filter((po) =>
        OPEN_PO_STATUSES.has(po.status)
      ).length;
      const completed = related.filter(
        (po) => po.status === "received" || po.status === "closed_short"
      );
      const totalImportedValue = completed.reduce((sum, po) => {
        const goodVal = po.lines.reduce((lineSum, line) => {
          const goodQty =
            typeof line.receivedQuantity === "number"
              ? Math.max(0, line.receivedQuantity)
              : po.status === "received"
                ? Math.max(0, line.confirmedQuantity ?? line.quantity)
                : 0;
          return lineSum + goodQty * Math.max(0, line.unitCost || 0);
        }, 0);
        return sum + (goodVal > 0 || po.status === "closed_short" ? goodVal : poTotal(po));
      }, 0);
      return {
        ...sup,
        openCount,
        completedCount: completed.length,
        totalImportedValue,
      };
    });
  }, [suppliers, purchaseOrders]);

  const selectedPO = useMemo(
    () =>
      selectedPOId
        ? purchaseOrders.find((p) => p.id === selectedPOId) ?? null
        : null,
    [purchaseOrders, selectedPOId]
  );

  const selectedPOSupplier = useMemo(
    () =>
      selectedPO
        ? suppliers.find(
            (s) =>
              s.name.trim().toLowerCase() ===
              selectedPO.supplierName.trim().toLowerCase()
          ) ?? null
        : null,
    [selectedPO, suppliers]
  );

  const supplierProducts = useMemo(() => {
    return products
      .filter((p) => {
        const assigned =
          p.supplierName || catalogMeta[p.id]?.supplierName || "";
        return Boolean(assigned) && assigned === poSupplier;
      })
      .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
  }, [products, catalogMeta, poSupplier]);

  const supplierOfferings: SupplierOfferingItem[] = useMemo(() => {
    const mapCatKey = (row: ManagerSupplierOfferingRow): SupplierOfferingItem["category"] => {
      const ptype = String(row.product_type || "").toUpperCase();
      const cat = String(row.category_name || "").toLowerCase();
      if (ptype === "MEDICINE" || ptype === "VACCINE" || cat.includes("thuốc") || cat.includes("vắc-xin")) {
        return "medicine";
      }
      if (cat.includes("chăm sóc") || cat.includes("vệ sinh")) return "care";
      if (cat.includes("đồ chơi")) return "toys";
      if (cat.includes("phụ kiện")) return "accessories";
      return "food";
    };
    return liveSupplierOfferings
      .filter((row) => {
        const st = String(row.supply_status || "AVAILABLE").toUpperCase();
        if (st === "DISCONTINUED") return false;
        return (
          String(row.supplier_name || "").trim().toLowerCase() ===
          poSupplier.trim().toLowerCase()
        );
      })
      .map((row) => {
        const rawSt = String(row.supply_status || "AVAILABLE").toUpperCase();
        return {
          id: String(row.product_id),
          name: row.product_name,
          category: mapCatKey(row),
          costPrice: Number(row.supplier_unit_cost ?? row.cost_price ?? 0),
          suggestedRetailPrice: Number(row.unit_price ?? 0),
          requiresPrescription: Boolean(row.requires_prescription),
          supplierName: row.supplier_name,
          supplierStock: Number(row.supplier_available_stock ?? 0),
          supplyStatus:
            rawSt === "LOW_STOCK" ? "low_stock" : "available",
        };
      });
  }, [liveSupplierOfferings, poSupplier]);

  // Initialize modal when preselectedProductId arrives (from Tab 1 or Tab 5)
  useEffect(() => {
    if (!isCreatePOModalOpen || !preselectedProductId) return;
    const prod = products.find((p) => p.id === preselectedProductId);
    if (!prod) return;
    const assignedSupplier =
      prod.supplierName ||
      catalogMeta[prod.id]?.supplierName ||
      suppliers[0]?.name ||
      "";
    const supProfile = suppliers.find((s) => s.name === assignedSupplier);
    const qty = Math.max(1, Math.trunc(preselectedQuantity || 10));

    queueMicrotask(() => {
      setEditingDraftPO(null);
      setPoSupplier(assignedSupplier);
      setPoLines([
        {
          productId: prod.id,
          productName: prod.name,
          quantity: qty,
          unitCost: prod.costPrice ?? Math.round((prod.price || 100000) * 0.65),
        },
      ]);
      setPoExpectedDate(
        defaultDesiredDeliveryDate(supProfile?.leadTimeDays || 3)
      );
      setPoNote("");
      onClearPreselectedProduct?.();
    });
  }, [
    isCreatePOModalOpen,
    preselectedProductId,
    preselectedQuantity,
    products,
    catalogMeta,
    suppliers,
    onClearPreselectedProduct,
  ]);

  const openBlankCreateModal = () => {
    const defaultSup = supplierOptions[0];
    const supProfile = suppliers.find((s) => s.name === defaultSup);
    setEditingDraftPO(null);
    setPoSupplier(defaultSup);
    setPoLines([]);
    setPickerMode("existing");
    setPickerProductId("");
    setPickerOfferingId("");
    setPickerQty(10);
    setPoExpectedDate(defaultDesiredDeliveryDate(supProfile?.leadTimeDays || 3));
    setPoNote("");
    setIsCreatePOModalOpen(true);
  };

  const openEditDraftModal = (po: PurchaseOrder) => {
    setEditingDraftPO(po);
    setPoSupplier(po.supplierName);
    setPoLines(
      po.lines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        quantity: l.quantity,
        unitCost: l.unitCost,
        newProductMeta: l.newProductMeta,
      }))
    );
    setPickerMode("existing");
    setPickerProductId("");
    setPickerOfferingId("");
    setPickerQty(10);
    setPoExpectedDate(po.expectedDate || defaultDesiredDeliveryDate(3));
    setPoNote(po.note || "");
    setSelectedPOId(null);
    setIsCreatePOModalOpen(true);
  };

  const getSupplierSupplyForProduct = (
    productId: string
  ): { supplierStock: number; supplyStatus?: "available" | "low_stock" | "discontinued" } => {
    const offering = supplierOfferings.find((o) => o.id === productId);
    if (offering) {
      return {
        supplierStock: offering.supplierStock,
        supplyStatus: offering.supplyStatus,
      };
    }
    const meta = catalogMeta[productId];
    return {
      supplierStock: meta?.supplierStock ?? 250,
      supplyStatus: meta?.supplyStatus,
    };
  };

  const handleAddLineToDraft = () => {
    const qty = Math.max(1, Math.trunc(pickerQty || 1));

    if (pickerMode === "existing") {
      const target =
        supplierProducts.find((p) => p.id === pickerProductId) ||
        supplierProducts.find(
          (p) => !poLines.some((l) => l.productId === p.id)
        ) ||
        supplierProducts[0];
      if (!target) {
        toast.error("Nhà cung cấp này chưa có sản phẩm nào trong danh mục kho.");
        return;
      }
      const meta = catalogMeta[target.id];
      const existingQty =
        poLines.find((l) => l.productId === target.id)?.quantity ?? 0;
      const check = validatePoLineAgainstSupplierStock(
        existingQty + qty,
        meta?.supplierStock ?? 250,
        meta?.supplyStatus
      );
      if (!check.ok) {
        toast.error(`"${target.name}": ${check.reason}`);
        return;
      }
      setPoLines((prev) => {
        const exists = prev.find((l) => l.productId === target.id);
        if (exists) {
          return prev.map((l) =>
            l.productId === target.id ? { ...l, quantity: l.quantity + qty } : l
          );
        }
        return [
          ...prev,
          {
            productId: target.id,
            productName: target.name,
            quantity: qty,
            unitCost:
              target.costPrice ?? Math.round((target.price || 100000) * 0.65),
          },
        ];
      });
      return;
    }

    const offering =
      supplierOfferings.find((o) => o.id === pickerOfferingId) ||
      supplierOfferings[0];
    if (!offering) {
      toast.error("Nhà cung cấp này không có sản phẩm mới nào chưa có trong kho.");
      return;
    }
    const existingQty =
      poLines.find((l) => l.productId === offering.id)?.quantity ?? 0;
    const offeringCheck = validatePoLineAgainstSupplierStock(
      existingQty + qty,
      offering.supplierStock,
      offering.supplyStatus
    );
    if (!offeringCheck.ok) {
      toast.error(`"${offering.name}": ${offeringCheck.reason}`);
      return;
    }
    setPoLines((prev) => {
      const exists = prev.find((l) => l.productId === offering.id);
      if (exists) {
        return prev.map((l) =>
          l.productId === offering.id ? { ...l, quantity: l.quantity + qty } : l
        );
      }
      return [
        ...prev,
        {
          productId: offering.id,
          productName: offering.name,
          quantity: qty,
          unitCost: offering.costPrice,
          newProductMeta: {
            name: offering.name,
            category: offering.category,
            retailPrice: offering.suggestedRetailPrice,
            requiresPrescription: offering.requiresPrescription,
          },
        },
      ];
    });
  };

  const handleSubmitPO = (submitMode: "draft" | "sent") => {
    if (poLines.length === 0) {
      toast.error("Vui lòng thêm ít nhất 1 mặt hàng vào đơn hàng.");
      return;
    }
    for (const line of poLines) {
      const supply = getSupplierSupplyForProduct(line.productId);
      const check = validatePoLineAgainstSupplierStock(
        line.quantity,
        supply.supplierStock,
        supply.supplyStatus
      );
      if (!check.ok) {
        toast.error(`"${line.productName}": ${check.reason}`);
        return;
      }
    }

    const nowDate = todayIso();
    const expectedDateValue = poExpectedDate || defaultDesiredDeliveryDate(3);
    const cleanNote = poNote.trim() || undefined;
    const mappedLines = poLines.map((l) => ({
      productId: l.productId,
      productName: l.productName,
      quantity: l.quantity,
      unitCost: l.unitCost,
      newProductMeta: l.newProductMeta,
    }));

    const po: PurchaseOrder = editingDraftPO
      ? {
          ...editingDraftPO,
          supplierName: poSupplier,
          lines: mappedLines,
          status: submitMode,
          sentAt: submitMode === "sent" ? nowDate : undefined,
          expectedDate: expectedDateValue,
          note: cleanNote,
          lifecycleLogs: appendPoLog(
            editingDraftPO,
            createPoLogEntry({
              type: submitMode === "sent" ? "sent" : "updated_draft",
              actor: "Quản lý kho",
              actorRole: "manager",
              title:
                submitMode === "sent"
                  ? "Gửi đơn đặt hàng tới NCC"
                  : "Cập nhật đơn nháp",
              summary:
                submitMode === "sent"
                  ? `Gửi ${mappedLines.length} mặt hàng tới ${poSupplier} · Dự kiến giao ${formatDateDdMmYyyy(
                      expectedDateValue
                    )}`
                  : `Cập nhật ${mappedLines.length} mặt hàng · Dự kiến giao ${formatDateDdMmYyyy(
                      expectedDateValue
                    )}`,
              note: cleanNote,
            })
          ),
        }
      : {
          id: `po-${Date.now()}`,
          code: `PO-${new Date().getFullYear()}${String(
            new Date().getMonth() + 1
          ).padStart(2, "0")}-${String(purchaseOrders.length + 1).padStart(
            3,
            "0"
          )}`,
          supplierName: poSupplier,
          lines: mappedLines,
          status: submitMode,
          createdAt: nowDate,
          sentAt: submitMode === "sent" ? nowDate : undefined,
          expectedDate: expectedDateValue,
          note: cleanNote,
          lifecycleLogs: [
            createPoLogEntry({
              type: submitMode === "sent" ? "sent" : "created_draft",
              actor: "Quản lý kho",
              actorRole: "manager",
              title:
                submitMode === "sent"
                  ? "Gửi đơn đặt hàng tới NCC"
                  : "Tạo đơn nháp nội bộ",
              summary:
                submitMode === "sent"
                  ? `Gửi ${mappedLines.length} mặt hàng tới ${poSupplier} · Dự kiến giao ${formatDateDdMmYyyy(
                      expectedDateValue
                    )}`
                  : `Lưu nháp ${mappedLines.length} mặt hàng cho ${poSupplier} (chưa gửi NCC)`,
              note: cleanNote,
            }),
          ],
        };

    onSavePO(po, Boolean(editingDraftPO));
    setIsCreatePOModalOpen(false);
    setEditingDraftPO(null);
    setPoPage(1);
  };

  const openReceiveModalForPO = (po: PurchaseOrder) => {
    const initial: Record<string, { good: number; defective: number }> = {};
    for (const line of po.lines) {
      const expected = line.confirmedQuantity ?? line.quantity;
      const handled =
        (line.receivedQuantity ?? 0) + (line.receivedDefectiveQuantity ?? 0);
      const remaining = Math.max(0, expected - handled);
      initial[line.productId] = { good: remaining, defective: 0 };
    }
    setReceiveTarget(po);
    setReceiveInputs(initial);
    setShortageResolution("wait_backorder");
    setReceiveNote("");
  };

  const receivePreview = useMemo(() => {
    if (!receiveTarget) return null;
    let totalRemainingAfter = 0;
    let totalBatchDefective = 0;
    let hasValidationError = false;

    const rows = receiveTarget.lines.map((line) => {
      const expected = line.confirmedQuantity ?? line.quantity;
      const prevGood = line.receivedQuantity ?? 0;
      const prevDef = line.receivedDefectiveQuantity ?? 0;
      const remainingBefore = Math.max(0, expected - prevGood - prevDef);
      const inp = receiveInputs[line.productId] || {
        good: remainingBefore,
        defective: 0,
      };
      const good = Math.max(0, Math.trunc(inp.good || 0));
      const defective = Math.max(0, Math.trunc(inp.defective || 0));
      const overLimit = good + defective > remainingBefore;
      if (overLimit) hasValidationError = true;
      const remainingAfter = Math.max(0, remainingBefore - good - defective);
      totalRemainingAfter += remainingAfter;
      totalBatchDefective += defective;
      return {
        line,
        expected,
        prevGood,
        prevDef,
        remainingBefore,
        good,
        defective,
        remainingAfter,
        overLimit,
      };
    });

    return { rows, totalRemainingAfter, totalBatchDefective, hasValidationError };
  }, [receiveTarget, receiveInputs]);

  const handleConfirmReceive = () => {
    if (!receiveTarget || !receivePreview) return;
    if (receivePreview.hasValidationError) {
      toast.error(
        "Tổng SL Đạt chuẩn + SL Hàng lỗi không được vượt quá phần còn lại phải nhận."
      );
      return;
    }
    if (
      (receivePreview.totalRemainingAfter > 0 ||
        receivePreview.totalBatchDefective > 0) &&
      receiveNote.trim().length < 4
    ) {
      setReceiveNoteError(true);
      receiveNoteRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      receiveNoteRef.current?.focus();
      toast.error(
        "Có hàng thiếu hoặc hàng lỗi — vui lòng nhập ghi chú kiểm đếm để lưu chứng từ."
      );
      return;
    }
    setReceiveNoteError(false);

    const inputs: PoLineReceiveInput[] = receivePreview.rows.map((r) => ({
      productId: r.line.productId,
      batchGoodQty: r.good,
      batchDefectiveQty: r.defective,
    }));

    onReceivePOMultiLine(
      receiveTarget,
      inputs,
      shortageResolution,
      receiveNote.trim()
    );
    setReceiveTarget(null);
  };

  const filteredPurchaseOrders = useMemo(() => {
    const q = poSearchQuery.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (poSupplierFilter !== "all" && po.supplierName !== poSupplierFilter) {
        return false;
      }
      if (poStatusFilter !== "all" && po.status !== poStatusFilter) {
        return false;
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
  }, [purchaseOrders, poSearchQuery, poStatusFilter, poSupplierFilter]);

  const poTotalPages = Math.max(
    1,
    Math.ceil(filteredPurchaseOrders.length / PO_PAGE_SIZE)
  );
  const safePoPage = Math.min(poPage, poTotalPages);
  const paginatedPurchaseOrders = useMemo(() => {
    const start = (safePoPage - 1) * PO_PAGE_SIZE;
    return filteredPurchaseOrders.slice(start, start + PO_PAGE_SIZE);
  }, [filteredPurchaseOrders, safePoPage]);

  const draftOrderTotal = useMemo(
    () => poLines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0),
    [poLines]
  );

  return (
    <>
      <TabsContent value="suppliers" className="space-y-5">
        {/* Live Supplier Directory Cards */}
        <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#FF7F6B]" />
              Danh Sách Nhà Cung Cấp ({supplierCards.length})
            </h3>
            {poSupplierFilter !== "all" && (
              <button
                type="button"
                onClick={() => {
                  setPoSupplierFilter("all");
                  setPoPage(1);
                }}
                className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline cursor-pointer"
              >
                Hiện tất cả NCC
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {supplierCards.map((sup) => {
              const selected = poSupplierFilter === sup.name;
              return (
                <button
                  key={sup.id}
                  type="button"
                  onClick={() => {
                    setPoSupplierFilter(selected ? "all" : sup.name);
                    setPoPage(1);
                  }}
                  className={`text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2 text-xs ${
                    selected
                      ? "bg-[#6B1F2E]/5 dark:bg-[#FF7F6B]/10 border-[#6B1F2E] dark:border-[#FF7F6B]"
                      : "bg-zinc-50 dark:bg-muted/50 border-zinc-100 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-600"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-zinc-900 dark:text-foreground text-sm leading-snug">
                      {sup.name}
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/12 text-sky-700 dark:text-sky-300 shrink-0">
                      Giao {sup.leadTimeDays}N
                    </span>
                  </div>
                  <div className="text-zinc-500">
                    Liên hệ: {sup.contactPerson} · {sup.phone}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {sup.specialty}
                  </div>
                  <div className="pt-2 border-t border-zinc-200/60 dark:border-border/60 flex items-center justify-between font-bold">
                    <span className="text-zinc-600 dark:text-zinc-300">
                      {sup.openCount} đơn mở · {sup.completedCount} đã nhập
                    </span>
                    <span className="text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {formatVnd(sup.totalImportedValue)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Purchase Orders 5-Step Management */}
        <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                <Package className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                Đơn Đặt Hàng Nhà Cung Cấp
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Hỗ trợ đơn Nháp, đặt nhiều mặt hàng cùng 1 NCC theo tồn sẵn có, nhận hàng tại kho và kiểm đếm Đạt chuẩn / Hàng lỗi.
              </p>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={openBlankCreateModal}
                className="self-start sm:self-center px-4 py-2 rounded-2xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo đơn nhập mới</span>
              </button>
            )}
          </div>

          {/* Single-Row Compact Filter Bar */}
          {(() => {
            const statusOptions = [
              { id: "all", label: `Tất cả trạng thái (${purchaseOrders.length})` },
              {
                id: "draft",
                label: `Nháp (${
                  purchaseOrders.filter((p) => p.status === "draft").length
                })`,
              },
              {
                id: "sent",
                label: `Đã gửi NCC (${
                  purchaseOrders.filter((p) => p.status === "sent").length
                })`,
              },
              {
                id: "supplier_adjusted",
                label: `NCC đề xuất điều chỉnh (${
                  purchaseOrders.filter((p) => p.status === "supplier_adjusted")
                    .length
                })`,
              },
              {
                id: "supplier_confirmed",
                label: `NCC đã xác nhận (${
                  purchaseOrders.filter((p) => p.status === "supplier_confirmed")
                    .length
                })`,
              },
              {
                id: "delivering",
                label: `Đang giao (${
                  purchaseOrders.filter((p) => p.status === "delivering").length
                })`,
              },
              {
                id: "received_at_dock",
                label: `Chờ kiểm đếm (${
                  purchaseOrders.filter((p) => p.status === "received_at_dock")
                    .length
                })`,
              },
              {
                id: "received_partial",
                label: `Nhập thiếu (${
                  purchaseOrders.filter((p) => p.status === "received_partial")
                    .length
                })`,
              },
              {
                id: "received",
                label: `Hoàn tất (${
                  purchaseOrders.filter(
                    (p) =>
                      p.status === "received" || p.status === "closed_short"
                  ).length
                })`,
              },
              {
                id: "supplier_rejected",
                label: `Đã hủy / Từ chối (${
                  purchaseOrders.filter((p) => p.status === "supplier_rejected")
                    .length
                })`,
              },
            ];
            const activeStatusLabel =
              statusOptions.find((o) => o.id === poStatusFilter)?.label ||
              statusOptions[0].label;

            return (
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 pt-1">
                <div className="relative flex-1 min-w-[200px] lg:max-w-sm">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={poSearchQuery}
                    onChange={(e) => {
                      setPoSearchQuery(e.target.value);
                      setPoPage(1);
                    }}
                    placeholder="Tìm mã đơn, mặt hàng, nhà cung cấp..."
                    className="w-full h-10 pl-9 pr-9 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
                  />
                  {poSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setPoSearchQuery("");
                        setPoPage(1);
                      }}
                      aria-label="Xóa tìm kiếm đơn hàng"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <Select
                  value={poSupplierFilter}
                  onValueChange={(val) => {
                    if (val) {
                      setPoSupplierFilter(val);
                      setPoPage(1);
                    }
                  }}
                >
                  <SelectTrigger className="w-full lg:w-56 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                    <SelectValue className="min-w-0 flex-1 overflow-hidden">
                      <span className="block truncate">
                        {poSupplierFilter === "all"
                          ? "Tất cả nhà cung cấp"
                          : poSupplierFilter}
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    className="w-auto min-w-[270px] rounded-2xl"
                  >
                    <SelectItem value="all">Tất cả nhà cung cấp</SelectItem>
                    {supplierOptions.map((sup) => (
                      <SelectItem key={sup} value={sup}>
                        {sup}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={poStatusFilter}
                  onValueChange={(val) => {
                    if (val) {
                      setPoStatusFilter(val);
                      setPoPage(1);
                    }
                  }}
                >
                  <SelectTrigger className="w-full lg:w-52 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                    <SelectValue className="min-w-0 flex-1 overflow-hidden">
                      <span className="block truncate">{activeStatusLabel}</span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    className="w-auto min-w-[220px] rounded-2xl"
                  >
                    {statusOptions.map((opt) => (
                      <SelectItem key={opt.id} value={opt.id}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <span className="text-[11px] text-zinc-500 lg:ml-auto whitespace-nowrap">
                  Hiển thị{" "}
                  <strong className="text-zinc-800 dark:text-foreground">
                    {filteredPurchaseOrders.length}
                  </strong>{" "}
                  đơn hàng
                </span>
              </div>
            );
          })()}

          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Mã đơn
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Nhà cung cấp
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Mặt hàng
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Số lượng
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Tổng giá trị
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Dự kiến
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Trạng thái
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
              {paginatedPurchaseOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-zinc-400">
                    Không có đơn đặt hàng nào phù hợp với bộ lọc hiện tại.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedPurchaseOrders.map((po) => {
                  const statusLabel = PO_STATUS_LABEL[po.status] || po.status;
                  return (
                    <TableRow
                      key={po.id}
                      onClick={() => setSelectedPOId(po.id)}
                      className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors cursor-pointer"
                    >
                      <TableCell className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-zinc-900 dark:text-foreground">
                          {po.code}
                        </div>
                        {po.lines.length > 1 && (
                          <span className="text-[10px] text-zinc-400 font-semibold">
                            {po.lines.length} mặt hàng
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 font-semibold text-zinc-800 dark:text-foreground/90 whitespace-normal max-w-[180px]">
                        {po.supplierName}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 max-w-[240px] whitespace-normal">
                        <div className="space-y-1">
                          {po.lines.slice(0, 2).map((l, i) => (
                            <div
                              key={i}
                              className="text-zinc-700 dark:text-foreground/85 leading-snug font-semibold"
                            >
                              {l.productName}
                            </div>
                          ))}
                        </div>
                        {po.lines.length > 2 && (
                          <div className="text-[10px] text-sky-600 dark:text-sky-400 font-bold mt-0.5">
                            + {po.lines.length - 2} mặt hàng khác (bấm xem chi tiết)
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div className="space-y-1">
                          {po.lines.slice(0, 2).map((l, i) => {
                            const hasRecv = l.receivedQuantity !== undefined;
                            const defQty = l.receivedDefectiveQuantity ?? 0;
                            return (
                              <div
                                key={i}
                                className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 leading-snug"
                              >
                                Đặt <strong className="text-foreground">x{l.quantity}</strong>
                                {l.confirmedQuantity !== undefined &&
                                l.confirmedQuantity !== l.quantity
                                  ? ` → Chốt x${l.confirmedQuantity}`
                                  : ""}
                                {hasRecv ? ` → Đạt x${l.receivedQuantity}` : ""}
                                {defQty > 0 ? `, Lỗi x${defQty}` : ""}
                              </div>
                            );
                          })}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-right font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                        {formatVnd(poTotal(po))}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center text-zinc-500 font-mono whitespace-nowrap">
                        {formatDateDdMmYyyy(po.expectedDate)}
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            po.status === "received"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              : po.status === "received_at_dock"
                              ? "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25"
                              : po.status === "received_partial" ||
                                po.status === "supplier_adjusted"
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                              : po.status === "delivering" ||
                                po.status === "supplier_confirmed"
                              ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25"
                              : po.status === "supplier_rejected" ||
                                po.status === "closed_short"
                              ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                              : "bg-zinc-100 text-zinc-600 dark:bg-muted border-zinc-200 dark:border-border"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </TableCell>
                      <TableCell className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div
                          className="inline-flex items-center justify-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!readOnly && po.status === "draft" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onSendDraftPO(po)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3 h-3" />
                                Gửi NCC
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditDraftModal(po)}
                                title="Sửa nháp"
                                className="p-1.5 rounded-lg border border-border bg-muted/60 hover:bg-muted text-foreground cursor-pointer"
                              >
                                <FileEdit className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : !readOnly && po.status === "supplier_adjusted" ? (
                            <>
                              {onAcceptSupplierAdjustment && (
                                <button
                                  type="button"
                                  onClick={() => onAcceptSupplierAdjustment(po)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  Chấp nhận ĐC
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelTarget(po);
                                  setCancelReason("");
                                }}
                                title="Hủy đơn"
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : po.status === "supplier_adjusted" ? (
                            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                              Chờ QL duyệt ĐC
                            </span>
                          ) : !readOnly && po.status === "delivering" ? (
                            <button
                              type="button"
                              onClick={() => onMarkReceivedAtDock(po)}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ClipboardCheck className="w-3 h-3" />
                              Đã nhận hàng
                            </button>
                          ) : !readOnly && po.status === "received_at_dock" ? (
                            <button
                              type="button"
                              onClick={() => openReceiveModalForPO(po)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              {po.lines.some(
                                (l) =>
                                  (l.receivedQuantity ?? 0) > 0 ||
                                  (l.receivedDefectiveQuantity ?? 0) > 0
                              )
                                ? "Nhập bù"
                                : "Kiểm đếm"}
                            </button>
                          ) : po.status === "received_partial" ? (
                            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                              Chờ NCC giao bù
                            </span>
                          ) : po.status === "received" ||
                            po.status === "closed_short" ? (
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {formatDateDdMmYyyy(
                                po.receivedAt || po.expectedDate
                              )}
                            </span>
                          ) : po.status === "sent" ? (
                            <span className="text-[11px] text-zinc-400 font-medium">
                              Chờ NCC xác nhận
                            </span>
                          ) : po.status === "supplier_confirmed" ? (
                            <span className="text-[11px] text-sky-500 font-medium">
                              Chờ NCC giao
                            </span>
                          ) : po.status === "supplier_rejected" ? (
                            <span className="text-[11px] text-rose-500 font-medium">
                              Đã từ chối / Hủy
                            </span>
                          ) : (
                            <span className="text-[11px] text-zinc-400 font-medium">
                              —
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
            currentPage={safePoPage}
            totalPages={poTotalPages}
            onPageChange={setPoPage}
          />
        </div>
      </TabsContent>

      {/* Drawer Chi Tiết PO 5 Mốc */}
      <PurchaseOrderDetailDrawer
        readOnly={readOnly}
        po={selectedPO}
        supplierInfo={selectedPOSupplier}
        onClose={() => setSelectedPOId(null)}
        onEditDraft={openEditDraftModal}
        onSendDraft={onSendDraftPO}
        onDeleteDraft={onDeleteDraftPO}
        onAcceptSupplierAdjustment={onAcceptSupplierAdjustment}
        onRequestCancelPO={(po) => {
          setCancelTarget(po);
          setCancelReason("");
        }}
        onMarkReceivedAtDock={onMarkReceivedAtDock}
        onOpenReceiveModal={openReceiveModalForPO}
      />

      {/* Modal Tạo / Sửa Đơn PO Đa Dòng (Nháp hoặc Gửi ngay NCC) */}
      <Dialog
        open={isCreatePOModalOpen}
        onOpenChange={(open) => {
          setIsCreatePOModalOpen(open);
          if (!open) setEditingDraftPO(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
          <DialogHeader className="pr-8">
            <DialogTitle className="text-lg font-bold">
              {editingDraftPO
                ? `Chỉnh Sửa Đơn Nháp — ${editingDraftPO.code}`
                : "Tạo Đơn Đặt Hàng Nhà Cung Cấp"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Chọn 1 Nhà cung cấp, thêm nhiều mặt hàng cần nhập để tạo và gửi trực tiếp tới Cổng NCC.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-xs mt-1 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Nhà cung cấp <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={poSupplier}
                  onValueChange={(val) => {
                    if (val) {
                      if (val !== poSupplier && poLines.length > 0) {
                        setPoLines([]);
                        toast.info("Đã đổi NCC — danh sách dòng hàng được làm mới theo NCC mới.");
                      }
                      setPoSupplier(val);
                      const sup = suppliers.find((s) => s.name === val);
                      setPoExpectedDate(
                        defaultDesiredDeliveryDate(sup?.leadTimeDays || 3)
                      );
                    }
                  }}
                >
                  <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                    <SelectValue>{poSupplier}</SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    className="w-auto min-w-[270px] rounded-2xl"
                  >
                    {supplierOptions.map((sup) => (
                      <SelectItem key={sup} value={sup}>
                        {sup}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Ngày giao mong muốn
                </label>
                <div className="relative h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted flex items-center justify-between">
                  <span className="font-mono font-semibold">
                    {formatDateDdMmYyyy(poExpectedDate || defaultDesiredDeliveryDate(3))}
                  </span>
                  <Calendar className="w-4 h-4 text-zinc-400" />
                  <input
                    type="date"
                    min={todayIso()}
                    value={poExpectedDate || defaultDesiredDeliveryDate(3)}
                    onChange={(e) => setPoExpectedDate(e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Add Line Picker */}
            <div className="p-3.5 rounded-2xl bg-muted/40 border border-border space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-foreground">
                  Thêm mặt hàng vào đơn hàng
                </span>
                <div className="inline-flex rounded-lg bg-background p-0.5 border border-border text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPickerMode("existing")}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      pickerMode === "existing"
                        ? "bg-[#6B1F2E] text-white"
                        : "text-muted-foreground"
                    }`}
                  >
                    Có trong kho ({supplierProducts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerMode("new")}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      pickerMode === "new"
                        ? "bg-[#6B1F2E] text-white"
                        : "text-muted-foreground"
                    }`}
                  >
                    SP mới từ NCC ({supplierOfferings.length})
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
                {pickerMode === "existing" ? (
                  <Select
                    value={pickerProductId || supplierProducts[0]?.id || ""}
                    onValueChange={(val) => {
                      if (val) setPickerProductId(val);
                    }}
                  >
                    <SelectTrigger
                      title={(() => {
                        const sel =
                          supplierProducts.find(
                            (p) => p.id === pickerProductId
                          ) || supplierProducts[0];
                        return sel
                          ? `${sel.name} (Còn: ${sel.stock ?? 0})`
                          : undefined;
                      })()}
                      className="flex-1 w-full min-w-0 overflow-hidden h-10! rounded-xl bg-background border-border text-xs font-semibold px-3"
                    >
                      <SelectValue className="min-w-0 flex-1 overflow-hidden">
                        <span className="block truncate min-w-0">
                          {(() => {
                            const sel =
                              supplierProducts.find(
                                (p) => p.id === pickerProductId
                              ) || supplierProducts[0];
                            return sel
                              ? `${sel.name} (Còn: ${sel.stock ?? 0})`
                              : "Không có SP thuộc NCC này";
                          })()}
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent
                      align="start"
                      className="w-auto min-w-[320px] max-w-[90vw] rounded-2xl"
                    >
                      {supplierProducts.map((p) => {
                        const supStock = catalogMeta[p.id]?.supplierStock ?? 250;
                        const supStatus = catalogMeta[p.id]?.supplyStatus;
                        return (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name} — Kho: {p.stock ?? 0} · NCC:{" "}
                            {supStatus === "discontinued" ? "Tạm ngưng" : supStock}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select
                    value={pickerOfferingId || supplierOfferings[0]?.id || ""}
                    onValueChange={(val) => {
                      if (val) setPickerOfferingId(val);
                    }}
                  >
                    <SelectTrigger
                      title={(() => {
                        const sel =
                          supplierOfferings.find(
                            (o) => o.id === pickerOfferingId
                          ) || supplierOfferings[0];
                        return sel
                          ? `${sel.name} (${formatVnd(sel.costPrice)})`
                          : undefined;
                      })()}
                      className="flex-1 w-full min-w-0 overflow-hidden h-10! rounded-xl bg-background border-border text-xs font-semibold px-3"
                    >
                      <SelectValue className="min-w-0 flex-1 overflow-hidden">
                        <span className="block truncate min-w-0">
                          {(() => {
                            const sel =
                              supplierOfferings.find(
                                (o) => o.id === pickerOfferingId
                              ) || supplierOfferings[0];
                            return sel
                              ? `${sel.name} (${formatVnd(sel.costPrice)})`
                              : "Không có SP mới từ NCC này";
                          })()}
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent
                      align="start"
                      className="w-auto min-w-[320px] max-w-[90vw] rounded-2xl"
                    >
                      {supplierOfferings.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.name} — NCC: {o.supplierStock} · Giá nhập{" "}
                          {formatVnd(o.costPrice)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <input
                  type="number"
                  min={1}
                  value={pickerQty}
                  onChange={(e) =>
                    setPickerQty(Math.max(1, Number(e.target.value)))
                  }
                  className="w-24 h-10 px-3 rounded-xl border border-border bg-background text-xs font-bold text-center"
                  placeholder="SL"
                />

                <button
                  type="button"
                  onClick={handleAddLineToDraft}
                  className="h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm
                </button>
              </div>

              {/* Live supplier stock & price summary for the selected product */}
              {(() => {
                if (pickerMode === "existing") {
                  const sel =
                    supplierProducts.find((p) => p.id === pickerProductId) ||
                    supplierProducts[0];
                  if (!sel) return null;
                  const meta = catalogMeta[sel.id];
                  const supStock = meta?.supplierStock ?? 250;
                  const isDiscontinued = meta?.supplyStatus === "discontinued";
                  const isLow =
                    !isDiscontinued &&
                    (meta?.supplyStatus === "low_stock" || supStock < 15);
                  const unitCost =
                    sel.costPrice ?? Math.round((sel.price || 200000) * 0.65);
                  return (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground pt-0.5">
                      <span>
                        Trong kho phòng khám:{" "}
                        <strong className="text-foreground">
                          {sel.stock ?? 0}
                        </strong>
                      </span>
                      <span>
                        Sẵn có tại NCC:{" "}
                        {isDiscontinued ? (
                          <strong className="text-rose-500">
                            Tạm ngưng cung cấp
                          </strong>
                        ) : (
                          <strong
                            className={
                              isLow
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {supStock} sản phẩm
                          </strong>
                        )}
                      </span>
                      <span>
                        Đơn giá nhập:{" "}
                        <strong className="text-foreground">
                          {formatVnd(unitCost)}
                        </strong>
                      </span>
                    </div>
                  );
                }
                const sel =
                  supplierOfferings.find((o) => o.id === pickerOfferingId) ||
                  supplierOfferings[0];
                if (!sel) return null;
                const isDiscontinued = sel.supplyStatus === "discontinued";
                const isLow =
                  !isDiscontinued &&
                  (sel.supplyStatus === "low_stock" || sel.supplierStock < 15);
                return (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground pt-0.5">
                    <span>
                      Sẵn có tại NCC:{" "}
                      {isDiscontinued ? (
                        <strong className="text-rose-500">
                          Tạm ngưng cung cấp
                        </strong>
                      ) : (
                        <strong
                          className={
                            isLow
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          }
                        >
                          {sel.supplierStock} sản phẩm
                        </strong>
                      )}
                    </span>
                    <span>
                      Đơn giá nhập:{" "}
                      <strong className="text-foreground">
                        {formatVnd(sel.costPrice)}
                      </strong>
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Draft Lines Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground">
                  Danh sách mặt hàng trong đơn ({poLines.length})
                </span>
                <span className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                  Tổng ước tính: {formatVnd(draftOrderTotal)}
                </span>
              </div>

              {poLines.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-border text-center text-muted-foreground">
                  Chưa có mặt hàng nào. Hãy chọn sản phẩm phía trên và bấm &quot;Thêm&quot;.
                </div>
              ) : (
                <div className="space-y-2">
                  {poLines.map((line) => {
                    const supply = getSupplierSupplyForProduct(line.productId);
                    const maxStock = Math.max(1, supply.supplierStock);
                    return (
                    <div
                      key={line.productId}
                      className="p-3 rounded-xl border border-border bg-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-foreground truncate">
                          {line.productName}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Đơn giá vốn: {formatVnd(line.unitCost)} · Tối đa NCC:{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {supply.supplierStock}
                          </strong>{" "}
                          · Thành tiền:{" "}
                          <strong className="text-foreground">
                            {formatVnd(line.quantity * line.unitCost)}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="text-[11px] text-muted-foreground">
                          SL:
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={maxStock}
                          value={line.quantity}
                          onChange={(e) => {
                            const raw = Math.max(1, Math.trunc(Number(e.target.value) || 1));
                            if (raw > supply.supplierStock) {
                              toast.error(
                                `"${line.productName}": NCC hiện chỉ còn ${supply.supplierStock} sản phẩm.`
                              );
                            }
                            const val = Math.min(raw, maxStock);
                            setPoLines((prev) =>
                              prev.map((l) =>
                                l.productId === line.productId
                                  ? { ...l, quantity: val }
                                  : l
                              )
                            );
                          }}
                          className="w-20 h-8 px-2 rounded-lg border border-border bg-background text-xs font-bold text-center"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPoLines((prev) =>
                              prev.filter((l) => l.productId !== line.productId)
                            )
                          }
                          aria-label="Xóa dòng"
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Ghi chú gửi Nhà cung cấp (tùy chọn)
              </label>
              <Textarea
                rows={2}
                value={poNote}
                onChange={(e) => setPoNote(e.target.value)}
                placeholder="VD: Giao trong giờ hành chính, ưu tiên hàng date xa..."
                className="rounded-xl text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setIsCreatePOModalOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleSubmitPO("sent")}
                className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Tạo &amp; Gửi tới NCC
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Kiểm Đếm & Nhập Kho Đa Dòng (BR-SHP-06 / EC-SHP-06) */}
      <Dialog
        open={Boolean(receiveTarget)}
        onOpenChange={(open) => {
          if (!open) setReceiveTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
          {receiveTarget && receivePreview && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                  Kiểm Đếm &amp; Nhập Kho — {receiveTarget.code}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Tách riêng SL Đạt chuẩn (nhập vào kho bán) và SL Hàng lỗi (ghi nhận mục Hàng lỗi, không cộng vào kho bán).
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs my-2">
                {receivePreview.rows.map((r) => (
                  <div
                    key={r.line.productId}
                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                      r.overLimit
                        ? "border-rose-500 bg-rose-500/5"
                        : "border-border bg-muted/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-foreground">
                        {r.line.productName}
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        Cần nhận đợt này:{" "}
                        <strong className="text-foreground">
                          {r.remainingBefore}
                        </strong>
                        {r.prevGood + r.prevDef > 0 && (
                          <span> (Đã nhận: {r.prevGood + r.prevDef})</span>
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 block mb-1">
                          SL Đạt chuẩn (+)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={r.remainingBefore}
                          value={r.good}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setReceiveInputs((prev) => ({
                              ...prev,
                              [r.line.productId]: {
                                good: val,
                                defective: prev[r.line.productId]?.defective ?? 0,
                              },
                            }));
                          }}
                          className="w-full h-9 px-3 rounded-xl border border-border bg-background font-bold text-xs"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 block mb-1">
                          SL Hàng lỗi (không nhập kho)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={r.remainingBefore}
                          value={r.defective}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setReceiveInputs((prev) => ({
                              ...prev,
                              [r.line.productId]: {
                                good: prev[r.line.productId]?.good ?? r.remainingBefore,
                                defective: val,
                              },
                            }));
                          }}
                          className="w-full h-9 px-3 rounded-xl border border-border bg-background font-bold text-xs"
                        />
                      </div>

                      <div className="flex flex-col justify-end">
                        <div className="h-9 px-3 rounded-xl bg-muted/60 border border-border/60 flex items-center justify-between text-[11px]">
                          <span className="text-muted-foreground">Còn thiếu:</span>
                          <strong
                            className={
                              r.remainingAfter > 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {r.remainingAfter}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {r.overLimit && (
                      <div className="text-[11px] font-semibold text-rose-600">
                        Tổng SL Đạt + Lỗi ({r.good + r.defective}) vượt quá phần còn lại ({r.remainingBefore}).
                      </div>
                    )}
                  </div>
                ))}

                {/* Shortage choice when totalRemainingAfter > 0 */}
                {receivePreview.totalRemainingAfter > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 space-y-2">
                    <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Còn thiếu {receivePreview.totalRemainingAfter} đơn vị so với SL NCC chốt — chọn hướng xử lý:
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setShortageResolution("wait_backorder")}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                          shortageResolution === "wait_backorder"
                            ? "border-amber-600 bg-white dark:bg-card font-bold"
                            : "border-amber-300/60 dark:border-amber-900 bg-transparent"
                        }`}
                      >
                        <div className="text-foreground">
                          Chờ giao phần còn lại (Backorder)
                        </div>
                        <div className="text-[10px] text-muted-foreground font-normal mt-0.5">
                          Đơn chuyển sang &quot;Nhập thiếu&quot; để tiếp nhận đợt 2 từ NCC.
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShortageResolution("close_short")}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                          shortageResolution === "close_short"
                            ? "border-rose-600 bg-white dark:bg-card font-bold"
                            : "border-amber-300/60 dark:border-amber-900 bg-transparent"
                        }`}
                      >
                        <div className="text-foreground">
                          Đóng đơn chốt theo thực nhận
                        </div>
                        <div className="text-[10px] text-muted-foreground font-normal mt-0.5">
                          Không chờ giao bù phần thiếu — đóng đơn ngay.
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Ghi chú kiểm đếm{" "}
                    {(receivePreview.totalRemainingAfter > 0 ||
                      receivePreview.totalBatchDefective > 0) && (
                      <span className="text-rose-500">*</span>
                    )}
                  </label>
                  <Textarea
                    ref={receiveNoteRef}
                    rows={2}
                    value={receiveNote}
                    onChange={(e) => {
                      setReceiveNote(e.target.value);
                      if (receiveNoteError) setReceiveNoteError(false);
                    }}
                    placeholder="VD: 2 túi rách bao bì khi bốc dỡ (ghi nhận hàng lỗi), 5 túi giao thiếu hẹn đợt 2..."
                    className={`rounded-xl text-xs ${
                      receiveNoteError
                        ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/30"
                        : ""
                    }`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setReceiveTarget(null)}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={receivePreview.hasValidationError}
                  onClick={handleConfirmReceive}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
                >
                  Xác nhận Nhập kho
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Hủy Đơn PO (khi không đồng ý SL điều chỉnh của NCC) */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          {cancelTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-bold text-rose-600 dark:text-rose-400">
                  Hủy Đơn Đặt Hàng — {cancelTarget.code}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Xác nhận hủy đơn đặt hàng đang gửi tới {cancelTarget.supplierName}.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 text-xs my-2">
                <label className="font-bold text-foreground block">
                  Lý do hủy đơn <span className="text-rose-500">*</span>
                </label>
                <Textarea
                  ref={cancelReasonRef}
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => {
                    setCancelReason(e.target.value);
                    if (cancelReasonError) setCancelReasonError(false);
                  }}
                  placeholder="VD: Số lượng điều chỉnh quá ít, chuyển đặt sang nhà cung cấp khác..."
                  className={`rounded-xl text-xs ${
                    cancelReasonError
                      ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/30"
                      : ""
                  }`}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCancelReasonError(false);
                    setCancelTarget(null);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (cancelReason.trim().length < 4) {
                      setCancelReasonError(true);
                      cancelReasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                      cancelReasonRef.current?.focus();
                      toast.error("Vui lòng nhập rõ lý do hủy đơn.");
                      return;
                    }
                    setCancelReasonError(false);
                    onCancelPO(cancelTarget, cancelReason.trim());
                    setCancelTarget(null);
                    setSelectedPOId(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Xác nhận Hủy đơn
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
