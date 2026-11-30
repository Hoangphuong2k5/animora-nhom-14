"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calculator,
  Download,
  Layers,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { TablePagination } from "@/components/ui/table-pagination";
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TabsContent } from "@/components/ui/tabs";
import type { PetSpecies, ShopPetGroup } from "@/types/animora.type";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import { LowStockAlertBanner } from "@/components/manager/shop/LowStockAlertBanner";
import { ProductDetailDrawer } from "./ProductDetailDrawer";
import { checkProductDeletionConstraints } from "@/utils/medicineBoxSync";
import type { PurchaseOrder } from "@/data/managerOpsData";
import type {
  SupplierCatalogMeta,
  SupplierProfile,
} from "@/data/supplierPortalData";
import { defaultSupplierForCategory } from "@/data/supplierPortalData";
import {
  type StockMovementRecord,
  downloadInventoryReorderCsv,
} from "@/utils/stockLedger";
import {
  type GroupedSupplierReorderBatch,
  type ProductReorderSuggestion,
  computeProductReorderSuggestion,
  groupReorderProductsBySupplier,
} from "@/utils/shopInventoryPolicy";

const CATEGORY_LABELS: Record<string, string> = {
  food: "Thức ăn & Dinh dưỡng",
  care: "Chăm sóc & Vệ sinh",
  toys: "Đồ chơi thú cưng",
  accessories: "Phụ kiện & Trang bị",
  medicine: "Thuốc & Vắc-xin",
};

const PRESET_CATEGORIES: Array<ExtendedProduct["category"]> = [
  "food",
  "care",
  "toys",
  "accessories",
  "medicine",
];

const STANDARD_SPECIES: PetSpecies[] = ["Chó", "Mèo", "Chuột", "Thỏ"];

export type ProductStatusFilter =
  | "all"
  | "active"
  | "out_of_stock"
  | "hidden"
  | "rx"
  | "reorder"
  | "low_stock";

const STATUS_FILTER_LABELS: Record<ProductStatusFilter, string> = {
  all: "Mọi trạng thái",
  active: "Đang bán",
  out_of_stock: "Tạm hết hàng",
  hidden: "Đang ẩn (Ngừng KD)",
  rx: "Chỉ thuốc kê đơn",
  reorder: "Cần nhập (theo công thức)",
  low_stock: "Sắp hết hàng (< 5)",
};

function getCategoryLabel(category?: string): string {
  if (!category) return "Khác";
  return CATEGORY_LABELS[category] ?? category;
}

function speciesToPetGroups(speciesList: PetSpecies[]): ShopPetGroup[] {
  const groups = new Set<ShopPetGroup>();
  if (speciesList.includes("Chó")) groups.add("dog");
  if (speciesList.includes("Mèo")) groups.add("cat");
  if (speciesList.includes("Chuột") || speciesList.includes("Thỏ")) {
    groups.add("rabbit_rodent");
  }
  return Array.from(groups);
}

function petGroupsToSpecies(groups?: ShopPetGroup[]): PetSpecies[] {
  if (!groups || groups.length === 0) return ["Chó", "Mèo"];
  const res: PetSpecies[] = [];
  if (groups.includes("dog")) res.push("Chó");
  if (groups.includes("cat")) res.push("Mèo");
  if (groups.includes("rabbit_rodent")) {
    res.push("Chuột", "Thỏ");
  }
  return res.length > 0 ? res : ["Chó", "Mèo"];
}

interface ProductsTabProps {
  readOnly?: boolean;
  products: ExtendedProduct[];
  movements: StockMovementRecord[];
  purchaseOrders: PurchaseOrder[];
  suppliers: SupplierProfile[];
  catalogMeta: Record<string, SupplierCatalogMeta>;
  periodDays: 7 | 14 | 30;
  reserveDays: 5 | 7 | 14;
  onChangePeriodDays: (days: 7 | 14 | 30) => void;
  onChangeReserveDays: (days: 5 | 7 | 14) => void;
  externalStatusFilter?: ProductStatusFilter | null;
  onClearExternalStatusFilter?: () => void;
  onCreatePOForProduct: (product: ExtendedProduct, suggestedQty?: number) => void;
  onCreateBatchPOsBySupplier: (
    batches: GroupedSupplierReorderBatch[],
    mode: "draft" | "sent"
  ) => void;
  onAddProduct: (product: ExtendedProduct, supplierName: string) => void;
  onUpdateProduct: (
    product: ExtendedProduct,
    stockAdjustmentReason?: string,
    supplierName?: string
  ) => void;
  onDeleteProduct: (productId: string) => void;
  onOpenPOByCode?: (poCode: string) => void;
  onOpenOrderByCode?: (orderCode: string) => void;
}

export function ProductsTab({
  readOnly = false,
  products,
  movements,
  purchaseOrders,
  suppliers,
  catalogMeta,
  periodDays,
  reserveDays,
  onChangePeriodDays,
  onChangeReserveDays,
  externalStatusFilter,
  onClearExternalStatusFilter,
  onCreatePOForProduct,
  onCreateBatchPOsBySupplier,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onOpenPOByCode,
  onOpenOrderByCode,
}: ProductsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<ProductStatusFilter>("all");
  const [stockSort, setStockSort] = useState<"asc" | "desc" | null>("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 5;

  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ExtendedProduct | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExtendedProduct | null>(null);

  const selectedProduct = useMemo(
    () =>
      selectedProductId
        ? products.find((p) => p.id === selectedProductId) ?? null
        : null,
    [products, selectedProductId]
  );

  const selectedProductSupplier = useMemo(() => {
    if (!selectedProduct) return null;
    const supName =
      catalogMeta[selectedProduct.id]?.supplierName ||
      defaultSupplierForCategory(selectedProduct.category);
    return (
      suppliers.find(
        (s) => s.name.trim().toLowerCase() === supName.trim().toLowerCase()
      ) ?? null
    );
  }, [selectedProduct, catalogMeta, suppliers]);
  const [isBatchPoModalOpen, setIsBatchPoModalOpen] = useState(false);

  // Form state (shared between Add & Edit)
  const [formName, setFormName] = useState("");
  const [formPrice, setFormPrice] = useState(250000);
  const [formCostPrice, setFormCostPrice] = useState(160000);
  const [formCategory, setFormCategory] =
    useState<ExtendedProduct["category"]>("food");
  const [formSpec, setFormSpec] = useState("Đơn vị chuẩn");
  const [formStock, setFormStock] = useState(10);
  const [formStockAdjustReason, setFormStockAdjustReason] = useState("");
  const [formSupplierName, setFormSupplierName] = useState("");
  const [formSpecies, setFormSpecies] = useState<PetSpecies[]>(["Chó", "Mèo"]);
  const [formRx, setFormRx] = useState(false);
  const [formHidden, setFormHidden] = useState(false);

  useEffect(() => {
    if (!externalStatusFilter) return;
    queueMicrotask(() => {
      setStatusFilter(externalStatusFilter);
      setCurrentPage(1);
      onClearExternalStatusFilter?.();
    });
  }, [externalStatusFilter, onClearExternalStatusFilter]);

  const supplierLeadTimeMap = useMemo(() => {
    const map: Record<string, number> = {};
    suppliers.forEach((s) => {
      map[s.name] = s.leadTimeDays || 3;
    });
    return map;
  }, [suppliers]);

  const suggestionsByProductId = useMemo(() => {
    const record: Record<string, ProductReorderSuggestion> = {};
    for (const p of products) {
      const supName =
        catalogMeta[p.id]?.supplierName ||
        defaultSupplierForCategory(p.category);
      const leadTimeDays = supplierLeadTimeMap[supName] ?? 3;
      record[p.id] = computeProductReorderSuggestion({
        product: p,
        movements,
        purchaseOrders,
        supplierName: supName,
        leadTimeDays,
        periodDays,
        reserveDays,
      });
    }
    return record;
  }, [
    products,
    catalogMeta,
    supplierLeadTimeMap,
    movements,
    purchaseOrders,
    periodDays,
    reserveDays,
  ]);

  const groupedReorderBatches = useMemo(
    () => groupReorderProductsBySupplier(products, suggestionsByProductId),
    [products, suggestionsByProductId]
  );

  const lowStockCount = useMemo(
    () => products.filter((p) => !p.isHidden && (p.stock || 0) < 5).length,
    [products]
  );

  const reorderNeededCount = useMemo(
    () =>
      Object.values(suggestionsByProductId).filter((s) => s.needsReorder).length,
    [suggestionsByProductId]
  );

  const rxCount = useMemo(
    () => products.filter((p) => Boolean(p.requiresPrescription)).length,
    [products]
  );

  const categories = useMemo(() => {
    const set = new Set<string>(PRESET_CATEGORIES);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const supplierFilterOptions = useMemo(() => {
    const set = new Set<string>();
    suppliers.forEach((s) => {
      if (s.name) set.add(s.name);
    });
    products.forEach((p) => {
      const supName =
        catalogMeta[p.id]?.supplierName ||
        defaultSupplierForCategory(p.category);
      if (supName) set.add(supName);
    });
    return Array.from(set);
  }, [suppliers, products, catalogMeta]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) {
        return false;
      }
      const sug = suggestionsByProductId[p.id];
      const supName =
        sug?.supplierName ||
        catalogMeta[p.id]?.supplierName ||
        defaultSupplierForCategory(p.category);
      if (supplierFilter !== "all" && supName !== supplierFilter) {
        return false;
      }
      if (statusFilter === "active" && (p.isHidden || (p.stock || 0) <= 0)) {
        return false;
      }
      if (statusFilter === "out_of_stock" && (p.isHidden || (p.stock || 0) > 0)) {
        return false;
      }
      if (statusFilter === "hidden" && !p.isHidden) return false;
      if (statusFilter === "rx" && !p.requiresPrescription) return false;
      if (statusFilter === "reorder" && !sug?.needsReorder) return false;
      if (
        statusFilter === "low_stock" &&
        (p.isHidden || (p.stock || 0) >= 5)
      ) {
        return false;
      }

      if (q) {
        const hay = `${p.name} ${p.id} ${p.category} ${getCategoryLabel(
          p.category
        )} ${supName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (stockSort) {
      return [...list].sort((a, b) => {
        const diff = (a.stock ?? 0) - (b.stock ?? 0);
        return stockSort === "asc" ? diff : -diff;
      });
    }
    return list;
  }, [
    products,
    searchQuery,
    categoryFilter,
    supplierFilter,
    statusFilter,
    stockSort,
    suggestionsByProductId,
    catalogMeta,
  ]);

  const toggleStockSort = () => {
    setStockSort((prev) =>
      prev === null ? "asc" : prev === "asc" ? "desc" : null
    );
    setCurrentPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safePage]);

  const openAddModal = () => {
    setEditingProduct(null);
    setFormName("");
    setFormPrice(250000);
    setFormCostPrice(160000);
    setFormCategory("food");
    setFormSpec("Túi / Hộp chuẩn");
    setFormStock(10);
    setFormStockAdjustReason("");
    setFormSupplierName(
      suppliers[0]?.name || defaultSupplierForCategory("food")
    );
    setFormSpecies(["Chó", "Mèo"]);
    setFormRx(false);
    setFormHidden(false);
    setIsProductModalOpen(true);
  };

  const openEditModal = (product: ExtendedProduct) => {
    setEditingProduct(product);
    setFormName(product.name);
    setFormPrice(product.price || 0);
    setFormCostPrice(
      product.costPrice ?? Math.round((product.price || 0) * 0.65)
    );
    setFormCategory(product.category || "food");
    setFormSpec(product.spec || "Đơn vị chuẩn");
    setFormStock(product.stock || 0);
    setFormStockAdjustReason("");
    setFormSupplierName(
      catalogMeta[product.id]?.supplierName ||
        defaultSupplierForCategory(product.category)
    );
    setFormSpecies(petGroupsToSpecies(product.petTypes));
    setFormRx(Boolean(product.requiresPrescription));
    setFormHidden(Boolean(product.isHidden));
    setIsProductModalOpen(true);
  };

  const toggleSpecies = (sp: PetSpecies) => {
    setFormSpecies((prev) =>
      prev.includes(sp)
        ? prev.length > 1
          ? prev.filter((item) => item !== sp)
          : prev
        : [...prev, sp]
    );
  };

  const [formNameError, setFormNameError] = useState(false);
  const [formStockReasonError, setFormStockReasonError] = useState(false);
  const formNameRef = useRef<HTMLInputElement>(null);
  const formStockAdjustReasonRef = useRef<HTMLInputElement>(null);

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) {
      setFormNameError(true);
      formNameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      formNameRef.current?.focus();
      toast.error("Vui lòng nhập tên sản phẩm!");
      return;
    }
    setFormNameError(false);
    const cleanSupplier =
      formSupplierName || defaultSupplierForCategory(formCategory);

    if (!editingProduct) {
      const isMedicine = formCategory === "medicine";
      const newId = `${isMedicine ? "prod-rx" : "prod"}-${Date.now()
        .toString()
        .slice(-5)}`;
      const created: ExtendedProduct = {
        id: newId,
        medicineId: isMedicine ? `med-${Date.now().toString().slice(-4)}` : undefined,
        name: cleanName,
        price: Math.max(0, formPrice),
        costPrice: Math.max(0, formCostPrice),
        category: formCategory,
        petTypes: speciesToPetGroups(formSpecies),
        spec: formSpec.trim() || "Đơn vị chuẩn",
        stock: Math.max(0, formStock),
        requiresPrescription: isMedicine ? true : formRx,
        isHidden: formHidden,
        image: "/assets/aistudio/cute_dog_transparent.png",
        images: ["/assets/aistudio/cute_dog_transparent.png"],
        description:
          "Sản phẩm chính hãng thuộc danh mục Cửa hàng & Kho phòng khám Animora.",
        rating: 5.0,
        reviewCount: 0,
      };
      onAddProduct(created, cleanSupplier);
      setIsProductModalOpen(false);
      return;
    }

    const oldStock = editingProduct.stock || 0;
    const nextStock = Math.max(0, formStock);
    if (nextStock !== oldStock && !formStockAdjustReason.trim()) {
      setFormStockReasonError(true);
      formStockAdjustReasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      formStockAdjustReasonRef.current?.focus();
      toast.error(
        "Bắt buộc nhập lý do điều chỉnh số lượng (hao hụt / hết hạn / kiểm kê) để lưu Lịch sử kho!"
      );
      return;
    }
    setFormStockReasonError(false);

    onUpdateProduct(
      {
        ...editingProduct,
        name: cleanName,
        price: Math.max(0, formPrice),
        costPrice: Math.max(0, formCostPrice),
        category: formCategory,
        petTypes: speciesToPetGroups(formSpecies),
        spec: formSpec.trim() || editingProduct.spec,
        stock: nextStock,
        requiresPrescription: formRx,
        isHidden: formHidden,
      },
      nextStock !== oldStock ? formStockAdjustReason.trim() : undefined,
      cleanSupplier
    );

    setIsProductModalOpen(false);
    setEditingProduct(null);
  };

  const handleExportInventoryCsv = () => {
    if (filteredProducts.length === 0) {
      toast.info("Không có sản phẩm nào trong bộ lọc để xuất CSV.");
      return;
    }
    const rows = filteredProducts.map((p) => {
      const sug = suggestionsByProductId[p.id];
      return {
        productId: p.id,
        productName: p.name,
        categoryLabel: getCategoryLabel(p.category),
        supplierName: sug?.supplierName || defaultSupplierForCategory(p.category),
        costPrice: p.costPrice ?? Math.round((p.price || 0) * 0.65),
        retailPrice: p.price || 0,
        currentStock: p.stock || 0,
        inTransitQty: sug?.inTransitQty ?? 0,
        dailyVelocity: sug?.dailyVelocity ?? 0,
        leadTimeDays: sug?.leadTimeDays ?? 3,
        reserveDays,
        suggestedQty: sug?.suggestedQty ?? 0,
        requiresPrescription: Boolean(p.requiresPrescription),
        isHidden: Boolean(p.isHidden),
      };
    });
    downloadInventoryReorderCsv(rows, periodDays, reserveDays);
    toast.success(
      `Đã xuất danh sách kho hàng & gợi ý nhập (${rows.length} SP) ra file CSV!`
    );
  };

  return (
    <>
      <TabsContent value="products" className="space-y-4">
        <LowStockAlertBanner
          readOnly={readOnly}
          lowStockCount={lowStockCount}
          reorderNeededCount={reorderNeededCount}
          onFilterReorder={() => {
            setStatusFilter("reorder");
            setCurrentPage(1);
          }}
          onOpenBatchPO={() => setIsBatchPoModalOpen(true)}
        />

        {/* Polished 2-row Filter & Reorder Parameters Bar */}
        <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3">
          {/* Row 1: Search + Category + Status + Export + Add */}
          <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm tên sản phẩm, mã SP, danh mục, nhà cung cấp..."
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-foreground cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={categoryFilter}
                onValueChange={(val) => {
                  if (val) {
                    setCategoryFilter(val);
                    setCurrentPage(1);
                  }
                }}
              >
                <SelectTrigger className="w-44 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue>
                    {categoryFilter === "all"
                      ? "Mọi danh mục"
                      : getCategoryLabel(categoryFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[215px] rounded-2xl"
                >
                  <SelectItem value="all">Mọi danh mục</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {getCategoryLabel(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={supplierFilter}
                onValueChange={(val) => {
                  if (val) {
                    setSupplierFilter(val);
                    setCurrentPage(1);
                  }
                }}
              >
                <SelectTrigger className="w-48 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue className="min-w-0 flex-1 overflow-hidden">
                    <span className="block truncate">
                      {supplierFilter === "all" ? "Mọi nhà cung cấp" : supplierFilter}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[260px] rounded-2xl"
                >
                  <SelectItem value="all">Mọi nhà cung cấp</SelectItem>
                  {supplierFilterOptions.map((sup) => (
                    <SelectItem key={sup} value={sup}>
                      {sup}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  if (val) {
                    setStatusFilter(val as ProductStatusFilter);
                    setCurrentPage(1);
                  }
                }}
              >
                <SelectTrigger className="w-48 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue>{STATUS_FILTER_LABELS[statusFilter]}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[225px] rounded-2xl"
                >
                  {(Object.keys(STATUS_FILTER_LABELS) as ProductStatusFilter[]).map(
                    (key) => (
                      <SelectItem key={key} value={key}>
                        {STATUS_FILTER_LABELS[key]}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>

              <button
                type="button"
                onClick={handleExportInventoryCsv}
                className="h-10 px-3.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted hover:bg-zinc-100 dark:hover:bg-muted/80 text-xs font-bold text-zinc-700 dark:text-foreground inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                Xuất CSV
              </button>

              {!readOnly && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="h-10 px-3.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm sản phẩm
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Reorder Formula Params + Quick Chips + Batch PO */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-zinc-100 dark:border-border/60">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
                <Calculator className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>Công thức gợi ý:</span>
              </div>

              <Select
                value={String(periodDays)}
                onValueChange={(val) => {
                  if (val === "7" || val === "14" || val === "30") {
                    onChangePeriodDays(Number(val) as 7 | 14 | 30);
                  }
                }}
              >
                <SelectTrigger className="w-32 h-8! rounded-lg bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-[11px] font-bold px-2.5">
                  <SelectValue>Kỳ {periodDays} ngày</SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[165px] rounded-xl"
                >
                  <SelectItem value="7">Kỳ 7 ngày</SelectItem>
                  <SelectItem value="14">Kỳ 14 ngày</SelectItem>
                  <SelectItem value="30">Kỳ 30 ngày</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={String(reserveDays)}
                onValueChange={(val) => {
                  if (val === "5" || val === "7" || val === "14") {
                    onChangeReserveDays(Number(val) as 5 | 7 | 14);
                  }
                }}
              >
                <SelectTrigger className="w-36 h-8! rounded-lg bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-[11px] font-bold px-2.5">
                  <SelectValue>Dự trữ {reserveDays} ngày</SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[175px] rounded-xl"
                >
                  <SelectItem value="5">Dự trữ 5 ngày</SelectItem>
                  <SelectItem value="7">Dự trữ 7 ngày</SelectItem>
                  <SelectItem value="14">Dự trữ 14 ngày</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex flex-wrap items-center gap-1.5 pl-1">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter(statusFilter === "reorder" ? "all" : "reorder");
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                    statusFilter === "reorder"
                      ? "bg-amber-600 text-white"
                      : "bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                  }`}
                >
                  Cần nhập ({reorderNeededCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter(statusFilter === "rx" ? "all" : "rx");
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                    statusFilter === "rx"
                      ? "bg-rose-600 text-white"
                      : "bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20"
                  }`}
                >
                  Thuốc kê đơn ({rxCount})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {!readOnly && groupedReorderBatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsBatchPoModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Gom tạo đơn nhập ({reorderNeededCount} SP)
                </button>
              )}
              <span className="text-[11px] text-zinc-500">
                Hiển thị{" "}
                <strong className="text-zinc-800 dark:text-foreground">
                  {filteredProducts.length}
                </strong>{" "}
                / {products.length} SP
              </span>
            </div>
          </div>
        </div>

        {/* Products Table */}
        <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Sản phẩm
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Danh mục
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Giá bán / Vốn
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  <button
                    type="button"
                    onClick={toggleStockSort}
                    className="inline-flex items-center justify-center gap-1 uppercase tracking-wider font-semibold hover:text-zinc-900 dark:hover:text-foreground cursor-pointer transition-colors"
                    title="Sắp xếp theo số lượng trong kho"
                  >
                    <span>Trong kho</span>
                    {stockSort === "asc" ? (
                      <ArrowUp className="w-3.5 h-3.5 text-[#FF7F6B]" />
                    ) : stockSort === "desc" ? (
                      <ArrowDown className="w-3.5 h-3.5 text-[#FF7F6B]" />
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
                    )}
                  </button>
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Gợi ý nhập
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Cần đơn BS
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Trạng thái
                </TableHead>
                {!readOnly && (
                  <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Thao tác
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
              {paginatedProducts.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={readOnly ? 7 : 8}
                    className="py-10 text-center text-zinc-400"
                  >
                    Không có sản phẩm nào phù hợp với bộ lọc.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedProducts.map((p) => {
                  const dimCell = p.isHidden ? "opacity-55" : "";
                  const sug = suggestionsByProductId[p.id];
                  const costPrice =
                    p.costPrice ?? Math.round((p.price || 0) * 0.65);

                  return (
                    <TableRow
                      key={p.id}
                      onClick={() => setSelectedProductId(p.id)}
                      className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors cursor-pointer"
                    >
                      {/* Product Info */}
                      <TableCell
                        className={`py-3.5 px-3 max-w-[260px] whitespace-normal ${dimCell}`}
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              p.images?.[0] ||
                              p.image ||
                              "/assets/aistudio/cute_dog_transparent.png"
                            }
                            alt={p.name}
                            className="w-11 h-11 rounded-2xl object-cover border border-zinc-200 dark:border-border shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-zinc-900 dark:text-foreground leading-snug">
                              {p.name}
                            </div>
                            <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                              {p.id} · {sug?.supplierName}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      {/* Category */}
                      <TableCell
                        className={`py-3.5 px-3 text-center ${dimCell}`}
                      >
                        <span className="inline-block px-2.5 py-0.5 rounded-lg bg-zinc-100/80 dark:bg-muted/70 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                          {getCategoryLabel(p.category)}
                        </span>
                      </TableCell>

                      {/* Price & Cost */}
                      <TableCell
                        className={`py-3.5 px-3 text-right whitespace-nowrap ${dimCell}`}
                      >
                        <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                          {(p.price || 0).toLocaleString("vi-VN")}₫
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          Vốn: {costPrice.toLocaleString("vi-VN")}₫
                        </div>
                      </TableCell>

                      {/* Stock + In-Transit PO */}
                      <TableCell
                        className={`py-3.5 px-3 text-center whitespace-nowrap ${dimCell}`}
                      >
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              (p.stock || 0) < 5
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : (p.stock || 0) < 10
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {p.stock || 0} món
                          </span>
                          {sug && sug.inTransitQty > 0 && (
                            <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                              +{sug.inTransitQty} đang đặt nhập
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Reorder Suggestion + Formula Popover */}
                      <TableCell
                        className={`py-3.5 px-3 text-center whitespace-nowrap ${dimCell}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {sug ? (
                          <Popover>
                            <PopoverTrigger
                              render={
                                <button
                                  type="button"
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                                    sug.needsReorder
                                      ? "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20"
                                      : "bg-zinc-100/80 dark:bg-muted/60 text-zinc-500 dark:text-zinc-300 border-zinc-200/80 dark:border-border hover:bg-zinc-200/70 dark:hover:bg-muted dark:hover:text-foreground"
                                  }`}
                                >
                                  <Calculator className="w-3 h-3" />
                                  {p.isHidden
                                    ? "Ngừng KD"
                                    : sug.suggestedQty > 0
                                    ? `Nhập +${sug.suggestedQty}`
                                    : "Đủ hàng"}
                                </button>
                              }
                            />
                            <PopoverContent
                              align="center"
                              className="w-80 rounded-2xl p-4 text-xs space-y-2.5"
                            >
                              <div className="font-bold text-foreground flex items-center justify-between">
                                <span>Diễn giải Gợi ý nhập (Module 6.4)</span>
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  Kỳ {sug.periodDays}N
                                </span>
                              </div>
                              <div className="space-y-1 text-[11px] text-muted-foreground">
                                <div className="flex justify-between">
                                  <span>Tiêu thụ (Bán + BS dùng):</span>
                                  <strong className="text-foreground">
                                    {sug.soldQty} + {sug.usedQty} ={" "}
                                    {sug.totalConsumedQty}
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Số ngày còn hàng trong kỳ:</span>
                                  <strong className="text-foreground">
                                    {sug.inStockDays} / {sug.periodDays} ngày
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Tốc độ tiêu thụ / ngày:</span>
                                  <strong className="text-foreground">
                                    {sug.dailyVelocity.toFixed(2)} đv/ngày
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>LeadTime NCC + Dự trữ:</span>
                                  <strong className="text-foreground">
                                    {sug.leadTimeDays} + {sug.reserveDays} ={" "}
                                    {sug.leadTimeDays + sug.reserveDays} ngày
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Định mức mục tiêu:</span>
                                  <strong className="text-foreground">
                                    {sug.targetStock} đv
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Trừ hàng đang có &amp; đơn nhập đang mở:</span>
                                  <strong className="text-foreground">
                                    −{sug.currentStock} − {sug.inTransitQty}
                                  </strong>
                                </div>
                              </div>
                              <div className="pt-2 border-t border-border flex items-center justify-between font-bold">
                                <span>Đề xuất đặt nhập:</span>
                                <span
                                  className={
                                    sug.suggestedQty > 0
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-emerald-600 dark:text-emerald-400"
                                  }
                                >
                                  {sug.suggestedQty > 0
                                    ? `+${sug.suggestedQty} đơn vị`
                                    : "0 (Chưa cần nhập)"}
                                </span>
                              </div>
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </TableCell>

                      {/* Prescription Requirement */}
                      <TableCell
                        className={`py-3.5 px-3 text-center whitespace-nowrap ${dimCell}`}
                      >
                        {p.requiresPrescription ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                            <ShieldAlert className="w-3 h-3" />
                            Cần đơn BS
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-zinc-400">
                            Không
                          </span>
                        )}
                      </TableCell>

                      {/* Status */}
                      <TableCell
                        className={`py-3.5 px-3 text-center whitespace-nowrap ${dimCell}`}
                      >
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            p.isHidden
                              ? "bg-zinc-100 dark:bg-muted text-zinc-400"
                              : (p.stock || 0) > 0
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {p.isHidden
                            ? "Đang ẩn"
                            : (p.stock || 0) > 0
                            ? "Đang bán"
                            : "Tạm hết"}
                        </span>
                      </TableCell>

                      {/* Actions */}
                      {!readOnly && (
                        <TableCell
                          className="py-3.5 px-3 text-center whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onCreatePOForProduct(
                                  p,
                                  sug && sug.suggestedQty > 0
                                    ? sug.suggestedQty
                                    : 10
                                )
                              }
                              title={
                                sug && sug.suggestedQty > 0
                                  ? `Tạo đơn nhập gợi ý (+${sug.suggestedQty} đv)`
                                  : "Tạo đơn nhập hàng"
                              }
                              aria-label="Tạo đơn nhập hàng"
                              className="w-8 h-8 rounded-xl inline-flex items-center justify-center border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white cursor-pointer transition-all duration-150 active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              title="Cập nhật sản phẩm"
                              aria-label="Cập nhật sản phẩm"
                              className="w-8 h-8 rounded-xl inline-flex items-center justify-center border border-zinc-200/80 dark:border-border bg-zinc-100/80 dark:bg-muted/50 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-muted hover:text-zinc-900 dark:hover:text-white cursor-pointer transition-all duration-150 active:scale-95"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              title="Xóa / Ngừng kinh doanh"
                              aria-label="Xóa sản phẩm"
                              className="w-8 h-8 rounded-xl inline-flex items-center justify-center border border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:border-rose-600 hover:text-white cursor-pointer transition-all duration-150 active:scale-95"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      )}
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
          />
        </div>
      </TabsContent>

      {/* Modal Thêm / Cập Nhật Sản Phẩm */}
      <Dialog
        open={isProductModalOpen}
        onOpenChange={(open) => {
          setIsProductModalOpen(open);
          if (!open) setEditingProduct(null);
        }}
      >
        <DialogContent
          showCloseButton={true}
          className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl"
        >
          <DialogHeader className="pr-8">
            <DialogTitle className="text-lg font-bold">
              {editingProduct
                ? "Cập Nhật Thông Tin Sản Phẩm"
                : "Thêm Sản Phẩm Mới Vào Kho"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingProduct
                ? "Chỉnh sửa thông tin bán, NCC mặc định, cờ kê đơn hoặc điều chỉnh số lượng trong kho."
                : "Khai báo sản phẩm mới cho 4 loài chuẩn (Chó, Mèo, Chuột, Thỏ) và gắn Nhà cung cấp mặc định."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProduct} className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Tên sản phẩm <span className="text-rose-500">*</span>
              </label>
              <input
                ref={formNameRef}
                type="text"
                required
                value={formName}
                onChange={(e) => {
                  setFormName(e.target.value);
                  if (formNameError) setFormNameError(false);
                }}
                placeholder="VD: Hạt Royal Canin Mini Adult (2kg), Men vi sinh..."
                className={`w-full p-2.5 rounded-xl border bg-zinc-50 dark:bg-muted ${
                  formNameError
                    ? "border-rose-500 ring-2 ring-rose-500/30 outline-none"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Danh mục
                </label>
                <Select
                  value={formCategory}
                  onValueChange={(val) => {
                    if (val) {
                      const nextCat = val as ExtendedProduct["category"];
                      setFormCategory(nextCat);
                      if (nextCat === "medicine") setFormRx(true);
                      if (!editingProduct) {
                        setFormSupplierName(defaultSupplierForCategory(nextCat));
                      }
                    }
                  }}
                >
                  <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                    <SelectValue>{getCategoryLabel(formCategory)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    className="w-auto min-w-[215px] rounded-2xl"
                  >
                    {PRESET_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {getCategoryLabel(cat)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Quy cách / Đơn vị
                </label>
                <input
                  type="text"
                  value={formSpec}
                  onChange={(e) => setFormSpec(e.target.value)}
                  placeholder="VD: Túi 2kg, Hộp 20 gói, Lọ 50ml..."
                  className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Nhà cung cấp mặc định
              </label>
              <Select
                value={formSupplierName}
                onValueChange={(val) => {
                  if (val) setFormSupplierName(val);
                }}
              >
                <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue>
                    {formSupplierName || "Chọn nhà cung cấp"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[280px] rounded-2xl"
                >
                  {suppliers.map((sup) => (
                    <SelectItem key={sup.id} value={sup.name}>
                      {sup.name} ({sup.leadTimeDays}N giao)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Giá vốn (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formCostPrice}
                  onChange={(e) => setFormCostPrice(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Giá bán (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formPrice}
                  onChange={(e) => setFormPrice(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Số lượng trong kho
                </label>
                <input
                  type="number"
                  min={0}
                  value={formStock}
                  onChange={(e) => setFormStock(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                />
              </div>
            </div>

            {editingProduct &&
              Math.max(0, formStock) !== (editingProduct.stock || 0) && (
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50 space-y-1.5">
                  <label className="font-bold text-amber-800 dark:text-amber-300 block">
                    Lý do điều chỉnh số lượng (lưu vào Lịch sử kho){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    ref={formStockAdjustReasonRef}
                    type="text"
                    required
                    value={formStockAdjustReason}
                    onChange={(e) => {
                      setFormStockAdjustReason(e.target.value);
                      if (formStockReasonError) setFormStockReasonError(false);
                    }}
                    placeholder="Ví dụ: Kiểm kê thực tế, hàng hết hạn, hao hụt vỡ hỏng..."
                    className={`w-full p-2.5 rounded-xl border bg-white dark:bg-card text-xs ${
                      formStockReasonError
                        ? "border-rose-500 ring-2 ring-rose-500/30 outline-none"
                        : "border-amber-300 dark:border-amber-800"
                    }`}
                  />
                </div>
              )}

            {/* 4 Standard Species */}
            <div>
              <label className="font-semibold text-zinc-500 block mb-1.5">
                Phù hợp cho loài (4 loài chuẩn)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {STANDARD_SPECIES.map((sp) => {
                  const checked = formSpecies.includes(sp);
                  return (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => toggleSpecies(sp)}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        checked
                          ? "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 border-[#6B1F2E] dark:border-[#FF7F6B] text-[#6B1F2E] dark:text-[#FF7F6B]"
                          : "bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-zinc-500"
                      }`}
                    >
                      {sp}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Trạng thái bán
              </label>
              <Select
                value={formHidden ? "hidden" : "active"}
                onValueChange={(val) => {
                  if (val) setFormHidden(val === "hidden");
                }}
              >
                <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue>
                    {formHidden
                      ? "Đang ẩn (Ngừng kinh doanh)"
                      : "Đang bán (Hiển thị)"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[225px] rounded-2xl"
                >
                  <SelectItem value="active">Đang bán (Hiển thị)</SelectItem>
                  <SelectItem value="hidden">
                    Đang ẩn (Ngừng kinh doanh)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 flex items-start gap-2.5">
              <Checkbox
                id="rxCheckbox"
                checked={formRx}
                onCheckedChange={(checked) => setFormRx(Boolean(checked))}
                className="mt-0.5 data-checked:bg-rose-600 data-checked:border-rose-600"
              />
              <label
                htmlFor="rxCheckbox"
                className="cursor-pointer text-zinc-700 dark:text-foreground/80"
              >
                <span className="font-bold text-rose-600 dark:text-rose-400 block">
                  Chỉ bán khi có đơn thuốc của Bác sĩ
                </span>
                Khách chỉ mua lại trực tuyến qua đơn thuốc hợp lệ từ Bác sĩ thú y Animora.
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer"
              >
                {editingProduct ? "Lưu cập nhật" : "Tạo sản phẩm"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Gom Tạo PO Đa Dòng Theo Nhà Cung Cấp */}
      <Dialog open={isBatchPoModalOpen} onOpenChange={setIsBatchPoModalOpen}>
        <DialogContent className="sm:max-w-xl max-h-[88vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              Gom Sản Phẩm Cần Nhập Thành Đơn Theo NCC
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Hệ thống tự động gom {reorderNeededCount} sản phẩm cần đặt nhập (Kỳ{" "}
              {periodDays}N · Dự trữ {reserveDays}N) thành{" "}
              {groupedReorderBatches.length} đơn nhập theo từng Nhà cung cấp mặc định.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs my-2">
            {groupedReorderBatches.length === 0 ? (
              <div className="py-6 text-center text-muted-foreground">
                Hiện tại tất cả sản phẩm đều đủ hàng theo định mức.
              </div>
            ) : (
              groupedReorderBatches.map((batch) => (
                <div
                  key={batch.supplierName}
                  className="p-3.5 rounded-2xl border border-border bg-muted/30 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-foreground">
                      {batch.supplierName}
                    </span>
                    <span className="text-[11px] font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                      Ước tính: {batch.estimatedTotalCost.toLocaleString("vi-VN")}₫
                    </span>
                  </div>
                  <div className="divide-y divide-border/50">
                    {batch.items.map(({ product, recommendedOrderQty, suggestion }) => (
                      <div
                        key={product.id}
                        className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-foreground block truncate">
                            {product.name}
                          </span>
                          <span className="text-muted-foreground">
                            Còn: {suggestion.currentStock} · Đang đặt:{" "}
                            {suggestion.inTransitQty} · Tốc độ:{" "}
                            {suggestion.dailyVelocity.toFixed(1)}/N
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold shrink-0">
                          Đặt +{recommendedOrderQty}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={() => setIsBatchPoModalOpen(false)}
              className="px-3.5 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
            >
              Đóng
            </button>
            {groupedReorderBatches.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onCreateBatchPOsBySupplier(groupedReorderBatches, "draft");
                    setIsBatchPoModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl border border-[#6B1F2E]/30 dark:border-[#FF7F6B]/40 bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] text-xs font-bold cursor-pointer hover:opacity-90"
                >
                  Lưu {groupedReorderBatches.length} đơn Nháp (Draft)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCreateBatchPOsBySupplier(groupedReorderBatches, "sent");
                    setIsBatchPoModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Gửi ngay {groupedReorderBatches.length} đơn nhập tới NCC
                </button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Xác Nhận Xóa / Ngừng Kinh Doanh Sản Phẩm */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          {deleteTarget &&
            (() => {
              const constraints = checkProductDeletionConstraints(deleteTarget.id);
              return (
                <>
                  <DialogHeader>
                    <DialogTitle className="text-base font-bold">
                      {constraints.canHardDelete
                        ? "Xác nhận xóa sản phẩm"
                        : "Không thể xóa vật lý — Ràng buộc dữ liệu"}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                      {constraints.canHardDelete ? (
                        <>
                          Bạn có chắc chắn muốn xóa sản phẩm{" "}
                          <strong className="text-foreground">
                            {deleteTarget.name}
                          </strong>{" "}
                          khỏi danh mục cửa hàng? Thao tác này không thể hoàn tác.
                        </>
                      ) : (
                        <>
                          Sản phẩm{" "}
                          <strong className="text-foreground">
                            {deleteTarget.name}
                          </strong>{" "}
                          đang có dữ liệu liên kết nên không thể xóa vật lý. Chuyển sang{" "}
                          <strong>Ngừng kinh doanh (Ẩn khỏi Shop)</strong> để bảo toàn lịch sử.
                        </>
                      )}
                    </DialogDescription>
                  </DialogHeader>

                  {!constraints.canHardDelete && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
                      <div className="font-bold">Ràng buộc đang tồn tại:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {constraints.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(null)}
                      className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                    >
                      Hủy
                    </button>
                    {constraints.canHardDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProduct(deleteTarget.id);
                          setDeleteTarget(null);
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Xóa sản phẩm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateProduct({ ...deleteTarget, isHidden: true });
                          setDeleteTarget(null);
                        }}
                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Ngừng kinh doanh (Ẩn)
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
        </DialogContent>
      </Dialog>

      <ProductDetailDrawer
        readOnly={readOnly}
        product={selectedProduct}
        suggestion={
          selectedProduct
            ? suggestionsByProductId[selectedProduct.id] ?? null
            : null
        }
        catalogMeta={
          selectedProduct ? catalogMeta[selectedProduct.id] ?? null : null
        }
        supplierProfile={selectedProductSupplier}
        movements={movements}
        purchaseOrders={purchaseOrders}
        onClose={() => setSelectedProductId(null)}
        onCreatePO={onCreatePOForProduct}
        onEdit={openEditModal}
        onDelete={setDeleteTarget}
        onOpenPOByCode={onOpenPOByCode}
        onOpenOrderByCode={onOpenOrderByCode}
      />
    </>
  );
}
