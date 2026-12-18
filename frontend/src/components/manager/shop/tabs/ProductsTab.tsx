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
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { TablePagination } from "@/components/ui/table-pagination";
import { calcDiscountPercent } from "@/services/animora/productApi";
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
import type { PurchaseOrder } from "@/data/managerOpsData";
import type {
  SupplierCatalogMeta,
  SupplierProfile,
} from "@/data/supplierPortalData";
import type {
  AdoptSupplierProductPayload,
  ManagerSupplierOfferingRow,
} from "@/services/animora/managerApi";
import {
  type StockMovementRecord,
  downloadInventoryReorderCsv,
} from "@/sync/stockLedger";
import {
  type GroupedSupplierReorderBatch,
  type ProductReorderSuggestion,
  computeProductReorderSuggestion,
  groupReorderProductsBySupplier,
} from "@/policies/shopInventoryPolicy";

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
  externalSuggestionsByProductId?: Record<string, ProductReorderSuggestion>;
  periodDays: 7 | 14 | 30;
  reserveDays: 5 | 7 | 14;
  onChangePeriodDays: (days: 7 | 14 | 30) => void;
  onChangeReserveDays: (days: 5 | 7 | 14) => void;
  externalStatusFilter?: ProductStatusFilter | null;
  onClearExternalStatusFilter?: () => void;
  onCreatePOForProduct: (product: ExtendedProduct, suggestedQty?: number) => void;
  onCreateBatchPOsBySupplier: (
    batches: GroupedSupplierReorderBatch[],
    mode: "draft" | "sent",
    draftConflictMode?: "MERGE_EXISTING_DRAFT" | "CREATE_NEW"
  ) => void;
  supplierOfferings?: ManagerSupplierOfferingRow[];
  onAdoptSupplierProduct?: (
    payload: AdoptSupplierProductPayload,
    openPoAfter?: boolean
  ) => Promise<boolean> | void;
  onAddProduct?: (product: ExtendedProduct, supplierName: string) => Promise<boolean> | void;
  onUpdateProduct: (
    product: ExtendedProduct,
    stockAdjustmentReason?: string,
    supplierName?: string
  ) => void;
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
  externalSuggestionsByProductId,
  periodDays,
  reserveDays,
  onChangePeriodDays,
  onChangeReserveDays,
  externalStatusFilter,
  onClearExternalStatusFilter,
  onCreatePOForProduct,
  onCreateBatchPOsBySupplier,
  supplierOfferings = [],
  onAdoptSupplierProduct,
  onUpdateProduct,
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
      selectedProduct.supplierName ||
      "";
    if (!supName) return null;
    return (
      suppliers.find(
        (s) => s.name.trim().toLowerCase() === supName.trim().toLowerCase()
      ) ?? null
    );
  }, [selectedProduct, catalogMeta, suppliers]);
  const [isBatchPoModalOpen, setIsBatchPoModalOpen] = useState(false);
  const [batchExcludedIds, setBatchExcludedIds] = useState<Record<string, boolean>>({});
  const [batchQtyOverrides, setBatchQtyOverrides] = useState<Record<string, number>>({});
  const [batchDraftConflictMode, setBatchDraftConflictMode] = useState<
    "MERGE_EXISTING_DRAFT" | "CREATE_NEW"
  >("MERGE_EXISTING_DRAFT");

  // Form state (shared between Add & Edit)
  const [formName, setFormName] = useState("");
  const [formPrice, setFormPrice] = useState(250000);
  const [formOriginalPrice, setFormOriginalPrice] = useState("");
  const [formCostPrice, setFormCostPrice] = useState(160000);
  const [formCategory, setFormCategory] =
    useState<ExtendedProduct["category"]>("food");
  const [formSpec, setFormSpec] = useState("Đơn vị chuẩn");
  const [formStock, setFormStock] = useState(10);
  const [formMinFloor, setFormMinFloor] = useState(3);
  const [formSafetyDays, setFormSafetyDays] = useState(7);
  const [formStockAdjustReason, setFormStockAdjustReason] = useState("");
  const [formSupplierName, setFormSupplierName] = useState("");
  const [formSpecies, setFormSpecies] = useState<PetSpecies[]>(["Chó", "Mèo"]);
  const [formRx, setFormRx] = useState(false);
  const [formHidden, setFormHidden] = useState(false);

  // Adopt-from-Supplier-Offerings state (Add mode: QL chỉ được thêm SP đã có ở NCC nhưng chưa vào kho)
  const [adoptSupplierName, setAdoptSupplierName] = useState<string>("");
  const [adoptOfferingId, setAdoptOfferingId] = useState<string>("");
  const [adoptOpenPoAfter, setAdoptOpenPoAfter] = useState<boolean>(true);

  const availableOfferings = useMemo(
    () =>
      supplierOfferings.filter(
        (o) => String(o.supply_status || "AVAILABLE").toUpperCase() !== "DISCONTINUED"
      ),
    [supplierOfferings]
  );

  const offeringsBySupplier = useMemo(() => {
    const map = new Map<string, ManagerSupplierOfferingRow[]>();
    for (const off of availableOfferings) {
      const key = off.supplier_name || "Nhà cung cấp";
      const list = map.get(key) || [];
      list.push(off);
      map.set(key, list);
    }
    return map;
  }, [availableOfferings]);

  const adoptSupplierNames = useMemo(
    () => Array.from(offeringsBySupplier.keys()),
    [offeringsBySupplier]
  );

  const filteredAdoptOfferings = useMemo(() => {
    if (!adoptSupplierName) return availableOfferings;
    return offeringsBySupplier.get(adoptSupplierName) || [];
  }, [adoptSupplierName, availableOfferings, offeringsBySupplier]);

  const selectedAdoptOffering = useMemo(
    () =>
      filteredAdoptOfferings.find((o) => String(o.product_id) === adoptOfferingId) ||
      filteredAdoptOfferings[0] ||
      null,
    [filteredAdoptOfferings, adoptOfferingId]
  );

  const parseSpeciesCodesToUi = (raw?: string | null): PetSpecies[] => {
    const upper = String(raw || "").toUpperCase();
    const out: PetSpecies[] = [];
    if (upper.includes("DOG")) out.push("Chó");
    if (upper.includes("CAT")) out.push("Mèo");
    if (upper.includes("RODENT") || upper.includes("HAMSTER")) out.push("Chuột");
    if (upper.includes("RABBIT")) out.push("Thỏ");
    return out.length > 0 ? out : ["Chó", "Mèo"];
  };

  const applyOfferingToForm = (off: ManagerSupplierOfferingRow) => {
    const isPharma =
      String(off.product_type || "").toUpperCase() === "MEDICINE" ||
      String(off.product_type || "").toUpperCase() === "VACCINE";
    const cost = Number(off.supplier_unit_cost ?? off.cost_price ?? 0);
    const suggestedPrice =
      Number(off.unit_price || 0) > cost
        ? Number(off.unit_price)
        : Math.ceil((cost * 1.45) / 1000) * 1000;
    const offOrig =
      off.original_price !== null &&
      off.original_price !== undefined &&
      Number(off.original_price) > suggestedPrice
        ? String(Math.round(Number(off.original_price)))
        : "";
    setAdoptOfferingId(String(off.product_id));
    setFormName(off.product_name);
    setFormCostPrice(cost);
    setFormPrice(suggestedPrice);
    setFormOriginalPrice(offOrig);
    setFormSpec(off.unit_name || "Đơn vị chuẩn");
    setFormMinFloor(Number(off.min_stock_threshold ?? (isPharma ? 5 : 3)));
    setFormSafetyDays(Number(off.safety_stock_days ?? 7));
    setFormSpecies(parseSpeciesCodesToUi(off.target_species_codes));
    setFormRx(Boolean(off.requires_prescription) || isPharma);
    setFormHidden(false);
  };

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
    if (
      externalSuggestionsByProductId &&
      Object.keys(externalSuggestionsByProductId).length > 0
    ) {
      return externalSuggestionsByProductId;
    }
    const record: Record<string, ProductReorderSuggestion> = {};
    for (const p of products) {
      const supName =
        p.supplierName ||
        catalogMeta[p.id]?.supplierName ||
        suppliers[0]?.name ||
        "";
      const leadTimeDays = p.leadTimeDays ?? supplierLeadTimeMap[supName] ?? 3;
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
    externalSuggestionsByProductId,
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

  const openSmartBatchModal = () => {
    setBatchExcludedIds({});
    setBatchQtyOverrides({});
    setBatchDraftConflictMode("MERGE_EXISTING_DRAFT");
    setIsBatchPoModalOpen(true);
  };

  const effectiveSmartBatches = useMemo(() => {
    const out: GroupedSupplierReorderBatch[] = [];
    for (const batch of groupedReorderBatches) {
      const selectedItems: GroupedSupplierReorderBatch["items"] = [];
      let totalCost = 0;
      for (const entry of batch.items) {
        const pid = entry.product.id;
        const canFulfill = entry.suggestion.supplierCanFulfill ?? true;
        if (!canFulfill || batchExcludedIds[pid]) continue;
        const maxAllowed =
          entry.suggestion.maxOrderableQty !== undefined
            ? entry.suggestion.maxOrderableQty
            : 10000;
        const rawQty = batchQtyOverrides[pid] ?? entry.recommendedOrderQty;
        const clampedQty = Math.max(1, Math.min(maxAllowed, Math.trunc(rawQty || 1)));
        const unitCost =
          entry.suggestion.supplierUnitCost ??
          entry.product.costPrice ??
          Math.round((entry.product.price || 100000) * 0.65);
        selectedItems.push({
          ...entry,
          recommendedOrderQty: clampedQty,
        });
        totalCost += clampedQty * unitCost;
      }
      if (selectedItems.length > 0) {
        out.push({
          supplierName: batch.supplierName,
          items: selectedItems,
          estimatedTotalCost: totalCost,
        });
      }
    }
    return out;
  }, [groupedReorderBatches, batchExcludedIds, batchQtyOverrides]);

  const hasAnyDraftConflict = useMemo(
    () =>
      groupedReorderBatches.some((b) =>
        b.items.some((it) => (it.suggestion.openDraftPos?.length ?? 0) > 0)
      ),
    [groupedReorderBatches]
  );

  const lowStockCount = useMemo(
    () =>
      products.filter(
        (p) => !p.isHidden && (p.stock || 0) < (p.minStockThreshold ?? 5)
      ).length,
    [products]
  );

  const criticalCount = useMemo(
    () =>
      Object.values(suggestionsByProductId).filter(
        (s) => s.reorderStatus === "CRITICAL"
      ).length,
    [suggestionsByProductId]
  );

  const inTransitCount = useMemo(
    () =>
      Object.values(suggestionsByProductId).filter(
        (s) => s.reorderStatus === "IN_TRANSIT"
      ).length,
    [suggestionsByProductId]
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
      const supName = p.supplierName || catalogMeta[p.id]?.supplierName || "";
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
        p.supplierName ||
        catalogMeta[p.id]?.supplierName ||
        "";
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
    setFormStockAdjustReason("");
    setAdoptOpenPoAfter(true);
    const firstSup = adoptSupplierNames[0] || "";
    setAdoptSupplierName(firstSup);
    const firstList = firstSup ? offeringsBySupplier.get(firstSup) || [] : availableOfferings;
    if (firstList.length > 0) {
      applyOfferingToForm(firstList[0]);
    } else {
      setAdoptOfferingId("");
      setFormName("");
      setFormPrice(0);
      setFormOriginalPrice("");
      setFormCostPrice(0);
      setFormSpec("Đơn vị chuẩn");
      setFormMinFloor(3);
      setFormSafetyDays(7);
      setFormSpecies(["Chó", "Mèo"]);
      setFormRx(false);
      setFormHidden(false);
    }
    setIsProductModalOpen(true);
  };

  const openEditModal = (product: ExtendedProduct) => {
    setEditingProduct(product);
    setFormName(product.name);
    setFormPrice(product.price || 0);
    setFormOriginalPrice(
      product.oldPrice && product.oldPrice > (product.price || 0)
        ? String(Math.round(product.oldPrice))
        : ""
    );
    setFormCostPrice(
      product.costPrice ?? Math.round((product.price || 0) * 0.65)
    );
    setFormCategory(product.category || "food");
    setFormSpec(product.spec || "Đơn vị chuẩn");
    setFormStock(product.stock || 0);
    setFormMinFloor(
      product.minStockThreshold ?? (product.requiresPrescription ? 5 : 3)
    );
    setFormSafetyDays(product.safetyStockDays ?? 7);
    setFormStockAdjustReason("");
    setFormSupplierName(
      catalogMeta[product.id]?.supplierName ||
        product.supplierName ||
        suppliers[0]?.name ||
        ""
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
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const formNameRef = useRef<HTMLInputElement>(null);
  const formStockAdjustReasonRef = useRef<HTMLInputElement>(null);

  const parsedFormOriginalPrice =
    formOriginalPrice.trim() !== "" &&
    Number.isFinite(Number(formOriginalPrice)) &&
    Number(formOriginalPrice) > Number(formPrice || 0)
      ? Math.round(Number(formOriginalPrice))
      : null;
  const previewDiscountPercent = calcDiscountPercent(
    Number(formPrice || 0),
    parsedFormOriginalPrice
  );

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProduct) return;

    if (!editingProduct) {
      if (!selectedAdoptOffering) {
        toast.error(
          "Không có sản phẩm nào từ Nhà cung cấp chưa nhập kho để thêm. Hãy yêu cầu NCC khai báo tại /supplier/catalog!"
        );
        return;
      }
      const speciesCodes: string[] = [];
      if (formSpecies.includes("Chó")) speciesCodes.push("DOG");
      if (formSpecies.includes("Mèo")) speciesCodes.push("CAT");
      if (formSpecies.includes("Chuột")) speciesCodes.push("RODENT");
      if (formSpecies.includes("Thỏ")) speciesCodes.push("RABBIT");

      setIsSavingProduct(true);
      try {
        const ok = await onAdoptSupplierProduct?.(
          {
            productId: selectedAdoptOffering.product_id,
            unitPrice: Math.max(0, Math.round(Number(formPrice || 0))),
            originalPrice: parsedFormOriginalPrice,
            unitName: formSpec.trim() || selectedAdoptOffering.unit_name,
            minStockThreshold: Math.max(0, Math.trunc(formMinFloor || 0)),
            safetyStockDays: Math.max(1, Math.trunc(formSafetyDays || 7)),
            requiresPrescription: formRx,
            targetSpeciesCodes: speciesCodes.length > 0 ? speciesCodes.join(",") : "DOG,CAT",
            isHidden: formHidden,
          },
          adoptOpenPoAfter
        );
        if (ok !== false) {
          setIsProductModalOpen(false);
        }
      } finally {
        setIsSavingProduct(false);
      }
      return;
    }

    const cleanName = formName.trim();
    if (!cleanName) {
      setFormNameError(true);
      formNameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      formNameRef.current?.focus();
      toast.error("Vui lòng nhập tên sản phẩm!");
      return;
    }
    setFormNameError(false);
    const cleanSupplier = formSupplierName || suppliers[0]?.name || "";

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
        oldPrice: parsedFormOriginalPrice ?? undefined,
        discountPercent:
          parsedFormOriginalPrice !== null ? previewDiscountPercent : undefined,
        costPrice: Math.max(0, formCostPrice),
        category: formCategory,
        petTypes: speciesToPetGroups(formSpecies),
        spec: formSpec.trim() || editingProduct.spec,
        stock: nextStock,
        minStockThreshold: Math.max(0, Math.trunc(formMinFloor || 0)),
        safetyStockDays: Math.max(1, Math.trunc(formSafetyDays || 7)),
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
        supplierName:
          sug?.supplierName ||
          p.supplierName ||
          catalogMeta[p.id]?.supplierName ||
          "Chưa gán NCC",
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
          criticalCount={criticalCount}
          inTransitCount={inTransitCount}
          onFilterReorder={() => {
            setStatusFilter("reorder");
            setCurrentPage(1);
          }}
          onOpenBatchPO={openSmartBatchModal}
        />

        {availableOfferings.length > 0 && (
          <div className="p-3.5 sm:p-4 rounded-2xl border border-sky-500/25 bg-sky-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-sky-900 dark:text-sky-200">
              <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Có <strong>{availableOfferings.length} sản phẩm mới từ Nhà cung cấp</strong> đang{" "}
                <span className="font-bold text-sky-700 dark:text-sky-300">
                  chờ tiếp nhận vào danh mục phòng khám
                </span>
                . Tiếp nhận xong sản phẩm khởi tạo với tồn kho <code>0</code> — cần tạo đơn{" "}
                <strong>PO nhập kho</strong> để mở bán trên Shop.
              </p>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={openAddModal}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px] inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tiếp nhận từ NCC ({availableOfferings.length})</span>
              </button>
            )}
          </div>
        )}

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
                  <span>
                    Thêm từ NCC
                    {availableOfferings.length > 0
                      ? ` (${availableOfferings.length})`
                      : ""}
                  </span>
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
                  onClick={openSmartBatchModal}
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
                        <div className="flex items-center justify-end gap-1.5 font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                          {p.oldPrice && p.oldPrice > (p.price || 0) && (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                              -{p.discountPercent || calcDiscountPercent(p.price || 0, p.oldPrice)}%
                            </span>
                          )}
                          <span>{(p.price || 0).toLocaleString("vi-VN")}₫</span>
                        </div>
                        {p.oldPrice && p.oldPrice > (p.price || 0) && (
                          <div className="text-[10px] text-zinc-400 line-through">
                            {p.oldPrice.toLocaleString("vi-VN")}₫
                          </div>
                        )}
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

                      {/* Reorder Suggestion + Formula Popover (4 trạng thái ưu tiên SSOT) */}
                      <TableCell
                        className={`py-3.5 px-3 text-center whitespace-nowrap ${dimCell}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {sug ? (
                          <div className="inline-flex flex-col items-center gap-1">
                            <Popover>
                              <PopoverTrigger
                                render={
                                  <button
                                    type="button"
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                                      p.isHidden
                                        ? "bg-zinc-100 dark:bg-muted/50 text-zinc-400 border-zinc-200 dark:border-border"
                                        : sug.reorderStatus === "CRITICAL"
                                        ? "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35 hover:bg-rose-500/20"
                                        : sug.needsReorder
                                        ? "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20"
                                        : sug.reorderStatus === "IN_TRANSIT"
                                        ? "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30 hover:bg-sky-500/20"
                                        : "bg-zinc-100/80 dark:bg-muted/60 text-zinc-500 dark:text-zinc-300 border-zinc-200/80 dark:border-border hover:bg-zinc-200/70 dark:hover:bg-muted dark:hover:text-foreground"
                                    }`}
                                  >
                                    <Calculator className="w-3 h-3" />
                                    {p.isHidden
                                      ? "Ngừng KD"
                                      : sug.reorderStatus === "CRITICAL"
                                      ? `Dưới sàn · +${sug.suggestedQty}`
                                      : sug.suggestedQty > 0
                                      ? `Nhập +${sug.suggestedQty}`
                                      : sug.reorderStatus === "IN_TRANSIT"
                                      ? `Đang về +${sug.inTransitQty}`
                                      : "Đủ hàng"}
                                  </button>
                                }
                              />
                              <PopoverContent
                                align="center"
                                className="w-84 rounded-2xl p-4 text-xs space-y-2.5"
                              >
                                <div className="font-bold text-foreground flex items-center justify-between">
                                  <span>Diễn giải Gợi ý nhập (SSOT 6.4)</span>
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
                                    <span>Số ngày còn hàng (tái tạo ngày):</span>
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
                                    <span>Định mức tốc độ / Tồn sàn tối thiểu:</span>
                                    <strong className="text-foreground">
                                      {sug.velocityTargetStock ?? sug.targetStock} /{" "}
                                      {sug.minStockThreshold ?? (p.minStockThreshold ?? 3)} →{" "}
                                      {sug.targetStock} đv
                                    </strong>
                                  </div>
                                  <div className="flex justify-between">
                                    <span>Trừ tồn kho &amp; PO đang về:</span>
                                    <strong className="text-foreground">
                                      −{sug.currentStock} − {sug.inTransitQty}
                                    </strong>
                                  </div>
                                  {(sug.approvedProposalQty ?? 0) > 0 && (
                                    <div className="flex justify-between text-violet-600 dark:text-violet-400">
                                      <span>Đề xuất BS đã duyệt (chưa lên PO):</span>
                                      <strong>+{sug.approvedProposalQty} đv</strong>
                                    </div>
                                  )}
                                  <div className="flex justify-between pt-1 border-t border-border/50">
                                    <span>Sẵn có tại NCC ({sug.supplierName}):</span>
                                    <strong
                                      className={
                                        sug.supplyStatus === "DISCONTINUED" ||
                                        sug.supplierShortfall
                                          ? "text-rose-600 dark:text-rose-400"
                                          : "text-emerald-600 dark:text-emerald-400"
                                      }
                                    >
                                      {sug.supplyStatus === "DISCONTINUED"
                                        ? "Tạm ngưng"
                                        : `${sug.supplierAvailableStock ?? 0} đv`}
                                    </strong>
                                  </div>
                                </div>
                                <div className="pt-2 border-t border-border flex items-center justify-between font-bold">
                                  <span>Đề xuất đặt nhập cuối:</span>
                                  <span
                                    className={
                                      sug.reorderStatus === "CRITICAL"
                                        ? "text-rose-600 dark:text-rose-400"
                                        : sug.suggestedQty > 0
                                        ? "text-amber-600 dark:text-amber-400"
                                        : sug.reorderStatus === "IN_TRANSIT"
                                        ? "text-sky-600 dark:text-sky-400"
                                        : "text-emerald-600 dark:text-emerald-400"
                                    }
                                  >
                                    {sug.suggestedQty > 0
                                      ? `+${sug.suggestedQty} đơn vị`
                                      : sug.reorderStatus === "IN_TRANSIT"
                                      ? `Đang chờ +${sug.inTransitQty} từ PO`
                                      : "0 (Đủ hàng)"}
                                  </span>
                                </div>
                              </PopoverContent>
                            </Popover>

                            {(sug.approvedProposalQty ?? 0) > 0 && (
                              <span className="text-[10px] font-bold text-violet-600 dark:text-violet-400">
                                BS đề xuất +{sug.approvedProposalQty}
                              </span>
                            )}
                            {sug.needsReorder && sug.supplyStatus === "DISCONTINUED" && (
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                NCC tạm ngưng
                              </span>
                            )}
                            {sug.needsReorder &&
                              sug.supplyStatus !== "DISCONTINUED" &&
                              sug.supplierShortfall && (
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                  NCC còn {sug.supplierAvailableStock ?? 0}
                                </span>
                              )}
                          </div>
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
                        <div className="inline-flex flex-col items-center gap-0.5">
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
                              : "Chưa có tồn kho"}
                          </span>
                          {!p.isHidden && (p.stock || 0) <= 0 && (
                            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              {sug && sug.inTransitQty > 0
                                ? "Đang chờ nhận PO"
                                : "Cần nhập qua PO"}
                            </span>
                          )}
                        </div>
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
                : "Thêm Sản Phẩm Từ Danh Mục NCC Vào Kho"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingProduct
                ? "Chỉnh sửa thông tin bán, NCC mặc định, cờ kê đơn hoặc điều chỉnh số lượng trong kho."
                : "Chỉ cho phép chọn các sản phẩm đã có tại Nhà cung cấp nhưng chưa nhập vào kho Animora (tồn ban đầu = 0, nhập hàng qua PO)."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveProduct(e)} className="space-y-3 text-xs">
            {!editingProduct ? (
              availableOfferings.length === 0 ? (
                <div className="p-5 rounded-2xl border border-dashed border-zinc-300 dark:border-border bg-zinc-50 dark:bg-muted/40 text-center space-y-2">
                  <p className="font-bold text-zinc-800 dark:text-foreground">
                    Toàn bộ sản phẩm của các Nhà cung cấp đều đã có trong kho hiện tại!
                  </p>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Theo quy trình chuỗi cung ứng, Nhà cung cấp cần khai báo mặt hàng mới tại{" "}
                    <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                      /supplier/catalog
                    </span>{" "}
                    trước khi Quản lý chọn đưa vào kho hoặc lên đơn đặt hàng (PO).
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setIsProductModalOpen(false)}
                      className="px-4 py-2 rounded-xl bg-zinc-200 dark:bg-muted text-zinc-700 dark:text-foreground font-bold cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Step 1: Select Supplier with un-imported items */}
                  <div>
                    <label className="font-semibold text-zinc-500 block mb-1">
                      1. Chọn Nhà cung cấp có mặt hàng chưa nhập kho{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <Select
                      value={adoptSupplierName}
                      onValueChange={(val) => {
                        if (val) {
                          setAdoptSupplierName(val);
                          const nextList = offeringsBySupplier.get(val) || [];
                          if (nextList.length > 0) applyOfferingToForm(nextList[0]);
                        }
                      }}
                    >
                      <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                        <SelectValue>
                          {adoptSupplierName
                            ? `${adoptSupplierName} (${offeringsBySupplier.get(adoptSupplierName)?.length || 0} SP mới)`
                            : "Chọn nhà cung cấp"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent align="start" className="w-auto min-w-[300px] rounded-2xl">
                        {adoptSupplierNames.map((supName) => (
                          <SelectItem key={supName} value={supName}>
                            {supName} ({offeringsBySupplier.get(supName)?.length || 0} SP chưa nhập kho)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Step 2: Select Offering from that Supplier */}
                  <div>
                    <label className="font-semibold text-zinc-500 block mb-1">
                      2. Chọn sản phẩm của NCC chưa có trong kho{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <Select
                      value={selectedAdoptOffering ? String(selectedAdoptOffering.product_id) : ""}
                      onValueChange={(val) => {
                        const found = filteredAdoptOfferings.find(
                          (o) => String(o.product_id) === val
                        );
                        if (found) applyOfferingToForm(found);
                      }}
                    >
                      <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-bold px-3">
                        <SelectValue className="min-w-0 flex-1 overflow-hidden">
                          <span className="block truncate">
                            {selectedAdoptOffering
                              ? `${selectedAdoptOffering.product_name} (${Number(selectedAdoptOffering.supplier_unit_cost || 0).toLocaleString("vi-VN")}đ)`
                              : "Chọn sản phẩm"}
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent align="start" className="w-auto min-w-[340px] rounded-2xl">
                        {filteredAdoptOfferings.map((off) => (
                          <SelectItem key={off.product_id} value={String(off.product_id)}>
                            {off.product_name} — Sỉ{" "}
                            {Number(off.supplier_unit_cost || 0).toLocaleString("vi-VN")}đ (Tồn NCC:{" "}
                            {off.supplier_available_stock})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Read-only Supplier Snapshot Card */}
                  {selectedAdoptOffering && (
                    <div className="p-3 rounded-2xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-900/50 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-teal-800 dark:text-teal-300">
                          Thông tin từ NCC ({selectedAdoptOffering.sku})
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-600/15 text-teal-700 dark:text-teal-300">
                          {selectedAdoptOffering.category_name}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <div>
                          <span className="text-zinc-500 block">Giá nhập sỉ</span>
                          <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
                            {Number(selectedAdoptOffering.supplier_unit_cost || 0).toLocaleString("vi-VN")}đ
                          </strong>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">Tồn sẵn tại NCC</span>
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {selectedAdoptOffering.supplier_available_stock}{" "}
                            {selectedAdoptOffering.unit_name}
                          </strong>
                        </div>
                        <div>
                          <span className="text-zinc-500 block">LeadTime giao</span>
                          <strong className="text-zinc-800 dark:text-foreground">
                            {selectedAdoptOffering.lead_time_days} ngày
                          </strong>
                        </div>
                      </div>
                      {selectedAdoptOffering.supplier_note && (
                        <p className="text-[11px] text-zinc-500 italic">
                          Ghi chú NCC: {selectedAdoptOffering.supplier_note}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Step 3: Clinic Retail & Inventory Config */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="font-semibold text-zinc-500 block mb-1">
                        Giá bán lẻ tại Animora (VNĐ) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={formPrice}
                        onChange={(e) => setFormPrice(Number(e.target.value))}
                        className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-zinc-500 block mb-1">
                        Giá gốc / niêm yết (VNĐ)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="Trống = không giảm"
                        value={formOriginalPrice}
                        onChange={(e) => setFormOriginalPrice(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                      />
                      {previewDiscountPercent > 0 && (
                        <p className="mt-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                          Đang giảm -{previewDiscountPercent}% trên Cửa hàng
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="font-semibold text-zinc-500 block mb-1">
                        Quy cách / Đơn vị hiển thị
                      </label>
                      <input
                        type="text"
                        value={formSpec}
                        onChange={(e) => setFormSpec(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="font-semibold text-zinc-500 block mb-1">
                        Tồn sàn tối thiểu (đv)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={formMinFloor}
                        onChange={(e) => setFormMinFloor(Number(e.target.value))}
                        className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-zinc-500 block mb-1">
                        Ngày dự trữ an toàn (ngày)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={formSafetyDays}
                        onChange={(e) => setFormSafetyDays(Number(e.target.value))}
                        className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                      />
                    </div>
                  </div>
                </>
              )
            ) : (
              <>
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted font-bold"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Giá gốc (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Trống = 0%"
                  value={formOriginalPrice}
                  onChange={(e) => setFormOriginalPrice(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                />
                {previewDiscountPercent > 0 && (
                  <p className="mt-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                    Giảm -{previewDiscountPercent}%
                  </p>
                )}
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

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Tồn sàn tối thiểu (đv)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={formMinFloor}
                  onChange={(e) => setFormMinFloor(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Ngày dự trữ an toàn riêng (ngày)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={formSafetyDays}
                  onChange={(e) => setFormSafetyDays(Number(e.target.value))}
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
              </>
            )}

            {/* 4 Standard Species */}
            {(editingProduct || availableOfferings.length > 0) && (
              <>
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

            {!editingProduct && (
              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/50 flex items-start gap-2.5">
                <Checkbox
                  id="openPoAfterAdopt"
                  checked={adoptOpenPoAfter}
                  onCheckedChange={(checked) => setAdoptOpenPoAfter(Boolean(checked))}
                  className="mt-0.5 data-checked:bg-emerald-600 data-checked:border-emerald-600"
                />
                <label
                  htmlFor="openPoAfterAdopt"
                  className="cursor-pointer text-zinc-700 dark:text-foreground/80"
                >
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 block">
                    Mở ngay form Tạo đơn nhập hàng (PO) sau khi thêm vào kho
                  </span>
                  Tồn kho khởi tạo là 0 — tạo ngay PO tới Nhà cung cấp để nhập lô đầu tiên đúng quy trình 5 mốc.
                </label>
              </div>
            )}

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
                disabled={isSavingProduct}
                className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                {isSavingProduct
                  ? "Đang lưu..."
                  : editingProduct
                    ? "Lưu cập nhật"
                    : "Thêm vào kho Animora"}
              </button>
            </div>
              </>
            )}
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Gom Tạo PO Đa Dòng Thông Minh Theo Nhà Cung Cấp (BR-RST-08 / BR-RST-09) */}
      <Dialog open={isBatchPoModalOpen} onOpenChange={setIsBatchPoModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              Gom Đơn Nhập Hàng Thông Minh Theo NCC (SSOT)
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Tick chọn từng sản phẩm &amp; điều chỉnh số lượng cần nhập (Kỳ {periodDays}N · Dự trữ{" "}
              {reserveDays}N). Hệ thống tự kiểm tra tồn sẵn có tại NCC và chống trùng đơn nháp.
            </DialogDescription>
          </DialogHeader>

          {hasAnyDraftConflict && (
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-amber-800 dark:text-amber-300 font-semibold">
                Phát hiện sản phẩm đã nằm trong đơn PO Nháp (DRAFT). Khi lưu nháp bạn muốn:
              </span>
              <div className="inline-flex rounded-xl border border-amber-500/30 overflow-hidden shrink-0 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setBatchDraftConflictMode("MERGE_EXISTING_DRAFT")}
                  className={`px-2.5 py-1 cursor-pointer ${
                    batchDraftConflictMode === "MERGE_EXISTING_DRAFT"
                      ? "bg-amber-600 text-white"
                      : "bg-white/70 dark:bg-card text-amber-800 dark:text-amber-300"
                  }`}
                >
                  Gộp vào nháp cũ
                </button>
                <button
                  type="button"
                  onClick={() => setBatchDraftConflictMode("CREATE_NEW")}
                  className={`px-2.5 py-1 cursor-pointer ${
                    batchDraftConflictMode === "CREATE_NEW"
                      ? "bg-amber-600 text-white"
                      : "bg-white/70 dark:bg-card text-amber-800 dark:text-amber-300"
                  }`}
                >
                  Tạo PO mới
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3 text-xs my-2">
            {groupedReorderBatches.length === 0 ? (
              <div className="py-6 text-center text-muted-foreground">
                Hiện tại tất cả sản phẩm đều đủ hàng theo định mức.
              </div>
            ) : (
              groupedReorderBatches.map((batch) => {
                const maxLead = Math.max(
                  1,
                  ...batch.items.map((it) => it.suggestion.leadTimeDays || 3)
                );
                const selectedBatch = effectiveSmartBatches.find(
                  (b) => b.supplierName === batch.supplierName
                );
                const batchSubtotal = selectedBatch?.estimatedTotalCost ?? 0;

                return (
                  <div
                    key={batch.supplierName}
                    className="p-3.5 rounded-2xl border border-border bg-muted/30 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-foreground block">
                          {batch.supplierName}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Dự kiến giao: +{maxLead} ngày · Đã chọn{" "}
                          {selectedBatch?.items.length ?? 0}/{batch.items.length} SP
                        </span>
                      </div>
                      <span className="text-[11px] font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        Ước tính: {batchSubtotal.toLocaleString("vi-VN")}₫
                      </span>
                    </div>

                    <div className="divide-y divide-border/50">
                      {batch.items.map(({ product, recommendedOrderQty, suggestion }) => {
                        const canFulfill = suggestion.supplierCanFulfill ?? true;
                        const maxAllowed =
                          suggestion.maxOrderableQty !== undefined
                            ? suggestion.maxOrderableQty
                            : 10000;
                        const isChecked = canFulfill && !batchExcludedIds[product.id];
                        const currentQty = Math.max(
                          1,
                          Math.min(
                            Math.max(1, maxAllowed),
                            batchQtyOverrides[product.id] ?? recommendedOrderQty
                          )
                        );
                        const unitCost =
                          suggestion.supplierUnitCost ??
                          product.costPrice ??
                          Math.round((product.price || 100000) * 0.65);

                        return (
                          <div
                            key={product.id}
                            className={`py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] ${
                              !canFulfill ? "opacity-60" : ""
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <Checkbox
                                checked={isChecked}
                                disabled={!canFulfill}
                                onCheckedChange={(checked) =>
                                  setBatchExcludedIds((prev) => ({
                                    ...prev,
                                    [product.id]: !checked,
                                  }))
                                }
                                className="mt-0.5"
                              />
                              <div className="min-w-0">
                                <span className="font-semibold text-foreground block truncate">
                                  {product.name}
                                </span>
                                <span className="text-muted-foreground block">
                                  Kho: {suggestion.currentStock} · PO về:{" "}
                                  {suggestion.inTransitQty} · Giá nhập:{" "}
                                  {unitCost.toLocaleString("vi-VN")}₫ · NCC còn:{" "}
                                  <strong
                                    className={
                                      !canFulfill || suggestion.supplierShortfall
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-emerald-600 dark:text-emerald-400"
                                    }
                                  >
                                    {suggestion.supplyStatus === "DISCONTINUED"
                                      ? "Tạm ngưng"
                                      : `${suggestion.supplierAvailableStock ?? 0}`}
                                  </strong>
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  {(suggestion.approvedProposalQty ?? 0) > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-violet-500/12 text-violet-700 dark:text-violet-300 text-[10px] font-bold">
                                      BS đề xuất +{suggestion.approvedProposalQty}
                                    </span>
                                  )}
                                  {suggestion.openDraftPos?.map((d) => (
                                    <span
                                      key={d.po_id}
                                      className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
                                    >
                                      Đã có nháp {d.po_code} (SL: {d.ordered_quantity})
                                    </span>
                                  ))}
                                  {!canFulfill && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                                      Không thể đặt (NCC ngưng/hết hàng)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {canFulfill && (
                              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                <span className="text-[10px] text-muted-foreground">SL:</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={maxAllowed}
                                  disabled={!isChecked}
                                  value={currentQty}
                                  onChange={(e) => {
                                    const val = Math.max(
                                      1,
                                      Math.min(maxAllowed, Math.trunc(Number(e.target.value) || 1))
                                    );
                                    setBatchQtyOverrides((prev) => ({
                                      ...prev,
                                      [product.id]: val,
                                    }));
                                  }}
                                  className="w-20 h-8 px-2 rounded-lg border border-border bg-background text-right font-bold text-xs disabled:opacity-50"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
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
            {effectiveSmartBatches.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onCreateBatchPOsBySupplier(
                    effectiveSmartBatches,
                    "sent",
                    "CREATE_NEW"
                  );
                  setIsBatchPoModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Tạo &amp; Gửi ngay {effectiveSmartBatches.length} đơn nhập tới NCC
              </button>
            )}
          </div>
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
        onOpenPOByCode={onOpenPOByCode}
        onOpenOrderByCode={onOpenOrderByCode}
      />
    </>
  );
}
