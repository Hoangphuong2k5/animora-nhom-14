"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  createSupplierCatalogProductApi,
  fetchSupplierProductsApi,
  fetchSupplierProfileApi,
  updateSupplierCatalogItemApi,
  type CreateSupplierCatalogProductPayload,
  type SupplierProductRow,
  type SupplierProfileRow,
  type SupplierSupplyStatus,
} from "@/services/animora/supplierApi";
import {
  getEffectiveSupplyStatus,
  SUPPLIER_CATALOG_PAGE_SIZE,
} from "@/components/supplier/catalog/supplierCatalogConstants";

export type SupplierCatalogFilter =
  | "ALL"
  | "NEW_OFFERING"
  | SupplierSupplyStatus;

/** Quản lý state, bộ lọc, phân trang và các thao tác CRUD danh mục cung ứng của Nhà cung cấp. */
export function useSupplierCatalog() {
  const [profile, setProfile] = useState<SupplierProfileRow | null>(null);
  const [products, setProducts] = useState<SupplierProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [supplyFilter, setSupplyFilter] =
    useState<SupplierCatalogFilter>("ALL");
  const [currentPage, setCurrentPage] = useState(1);

  const [editingRow, setEditingRow] = useState<SupplierProductRow | null>(null);
  const [editAvailableStock, setEditAvailableStock] = useState<number>(0);
  const [editUnitCost, setEditUnitCost] = useState<number>(1000);
  const [editLeadTimeDays, setEditLeadTimeDays] = useState<number>(3);
  const [editSupplyStatus, setEditSupplyStatus] =
    useState<SupplierSupplyStatus>("AVAILABLE");
  const [editNote, setEditNote] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] =
    useState<CreateSupplierCatalogProductPayload["categoryKey"]>("food");
  const [newUnitName, setNewUnitName] = useState("Túi / Hộp chuẩn");
  const [newBrand, setNewBrand] = useState("");
  const [newSpecies, setNewSpecies] = useState<string[]>(["DOG", "CAT"]);
  const [newUnitCost, setNewUnitCost] = useState<number>(180000);
  const [newAvailableStock, setNewAvailableStock] = useState<number>(100);
  const [newLeadTimeDays, setNewLeadTimeDays] = useState<number>(3);
  const [newSupplyStatus, setNewSupplyStatus] = useState<
    "AVAILABLE" | "LOW_STOCK"
  >("AVAILABLE");
  const [newNote, setNewNote] = useState("");
  const [creating, setCreating] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prof, list] = await Promise.all([
        fetchSupplierProfileApi(),
        fetchSupplierProductsApi({ limit: 200 }),
      ]);
      setProfile(prof);
      setProducts(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh mục sản phẩm cung ứng từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadCatalog();
    });
    return () => {
      cancelled = true;
    };
  }, [loadCatalog]);

  const statusCounts = useMemo(() => {
    let available = 0;
    let lowStock = 0;
    let discontinued = 0;
    let newOfferings = 0;
    for (const p of products) {
      const effectiveStatus = getEffectiveSupplyStatus(p);
      if (!Boolean(p.in_clinic_catalog ?? 1)) newOfferings += 1;
      if (effectiveStatus === "DISCONTINUED") discontinued += 1;
      else if (effectiveStatus === "LOW_STOCK") lowStock += 1;
      else available += 1;
    }
    return {
      total: products.length,
      newOfferings,
      available,
      lowStock,
      discontinued,
    };
  }, [products]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((row) => {
      if (supplyFilter === "NEW_OFFERING") {
        if (Boolean(row.in_clinic_catalog ?? 1)) return false;
      } else if (supplyFilter !== "ALL") {
        if (getEffectiveSupplyStatus(row) !== supplyFilter) return false;
      }
      if (!q) return true;
      return (
        row.product_name.toLowerCase().includes(q) ||
        row.product_code.toLowerCase().includes(q) ||
        (row.sku || "").toLowerCase().includes(q) ||
        (row.category_name || "").toLowerCase().includes(q) ||
        (row.brand || "").toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, supplyFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredRows.length / SUPPLIER_CATALOG_PAGE_SIZE)
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * SUPPLIER_CATALOG_PAGE_SIZE;
    return filteredRows.slice(start, start + SUPPLIER_CATALOG_PAGE_SIZE);
  }, [filteredRows, safePage]);

  const openAddDialog = () => {
    const codeUpper = String(profile?.supplier_code || "").toUpperCase();
    setNewName("");
    setNewCategory(
      codeUpper.includes("VMD")
        ? "medicine"
        : codeUpper.includes("PET")
          ? "accessories"
          : "food"
    );
    setNewUnitName("Túi / Hộp chuẩn");
    setNewBrand(profile?.supplier_name?.split(" ").slice(-2).join(" ") || "");
    setNewSpecies(["DOG", "CAT"]);
    setNewUnitCost(180000);
    setNewAvailableStock(100);
    setNewLeadTimeDays(
      codeUpper.includes("VMD") ? 2 : codeUpper.includes("PET") ? 4 : 3
    );
    setNewSupplyStatus("AVAILABLE");
    setNewNote("");
    setAddModalOpen(true);
  };

  const toggleNewSpecies = (code: string) => {
    setNewSpecies((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code]
    );
  };

  const handleCreateOffering = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    const cleanName = newName.trim();
    if (cleanName.length < 2) {
      toast.error("Vui lòng nhập tên sản phẩm cung ứng (tối thiểu 2 ký tự).");
      return;
    }
    const cleanCost = Math.round(Number(newUnitCost));
    const cleanStock = Math.trunc(Number(newAvailableStock));
    const cleanLead = Math.trunc(Number(newLeadTimeDays));
    if (!Number.isFinite(cleanCost) || cleanCost < 1000) {
      toast.error("Đơn giá nhập sỉ tối thiểu 1.000đ.");
      return;
    }
    if (!Number.isFinite(cleanStock) || cleanStock < 0) {
      toast.error("Tồn sẵn có tại kho NCC không được âm.");
      return;
    }
    if (!Number.isFinite(cleanLead) || cleanLead < 1 || cleanLead > 30) {
      toast.error("Thời gian giao hàng (LeadTime) từ 1 đến 30 ngày.");
      return;
    }

    setCreating(true);
    try {
      await createSupplierCatalogProductApi({
        productName: cleanName,
        categoryKey: newCategory,
        unitName: newUnitName.trim() || "Đơn vị chuẩn",
        brand: newBrand.trim() || null,
        targetSpeciesCodes: newSpecies.join(","),
        supplierUnitCost: cleanCost,
        availableStock: cleanStock,
        leadTimeDays: cleanLead,
        supplyStatus: newSupplyStatus,
        supplierNote: newNote.trim() || null,
      });
      toast.success(
        `Đã thêm "${cleanName}" vào danh mục NCC (trạng thái Chờ Quản lý tiếp nhận). Sau khi Quản lý tiếp nhận và nhập kho qua PO, sản phẩm sẽ mở bán trên Shop.`
      );
      setAddModalOpen(false);
      await loadCatalog();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể thêm sản phẩm cung ứng mới."
      );
    } finally {
      setCreating(false);
    }
  };

  const openEditDialog = (row: SupplierProductRow) => {
    setEditingRow(row);
    setEditAvailableStock(Math.max(0, Number(row.available_stock ?? 0)));
    setEditUnitCost(
      Math.max(
        1000,
        Math.round(
          Number(
            row.supplier_unit_cost ?? row.cost_price ?? row.unit_price ?? 1000
          )
        )
      )
    );
    setEditLeadTimeDays(
      Math.min(30, Math.max(1, Number(row.lead_time_days ?? 3)))
    );
    const rawStatus = String(row.supply_status || "AVAILABLE").toUpperCase();
    setEditSupplyStatus(
      rawStatus === "DISCONTINUED" || rawStatus === "LOW_STOCK"
        ? (rawStatus as SupplierSupplyStatus)
        : "AVAILABLE"
    );
    setEditNote(row.supplier_note || "");
  };

  const handleSaveCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;

    const cleanStock = Math.trunc(Number(editAvailableStock));
    const cleanCost = Math.round(Number(editUnitCost));
    const cleanLead = Math.trunc(Number(editLeadTimeDays));

    if (!Number.isFinite(cleanStock) || cleanStock < 0 || cleanStock > 100000) {
      toast.error("Tồn sẵn có tại NCC phải là số nguyên từ 0 đến 100.000.");
      return;
    }
    if (!Number.isFinite(cleanCost) || cleanCost < 1000) {
      toast.error("Đơn giá nhập phải tối thiểu 1.000đ.");
      return;
    }
    if (!Number.isFinite(cleanLead) || cleanLead < 1 || cleanLead > 30) {
      toast.error("Thời gian giao hàng (LeadTime) hợp lệ từ 1 đến 30 ngày.");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateSupplierCatalogItemApi(
        editingRow.product_id,
        {
          availableStock: cleanStock,
          supplierUnitCost: cleanCost,
          leadTimeDays: cleanLead,
          supplyStatus: editSupplyStatus,
          supplierNote: editNote.trim() || null,
        }
      );

      setProducts((prev) =>
        prev.map((item) =>
          item.product_id === editingRow.product_id
            ? {
                ...item,
                ...updated,
                available_stock: Number(updated?.available_stock ?? cleanStock),
                supplier_unit_cost: Number(
                  updated?.supplier_unit_cost ?? cleanCost
                ),
                cost_price: Number(updated?.cost_price ?? cleanCost),
                lead_time_days: Number(updated?.lead_time_days ?? cleanLead),
                supply_status: (updated?.supply_status ||
                  editSupplyStatus) as SupplierSupplyStatus,
                supplier_note:
                  updated?.supplier_note !== undefined
                    ? updated.supplier_note
                    : editNote.trim() || null,
              }
            : item
        )
      );
      toast.success(
        `Đã cập nhật năng lực cung ứng cho "${editingRow.product_name}" và đồng bộ về Animora!`
      );
      setEditingRow(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật thông tin danh mục cung ứng."
      );
    } finally {
      setSaving(false);
    }
  };

  return {
    profile,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    supplyFilter,
    setSupplyFilter,
    safePage,
    totalPages,
    setCurrentPage,
    statusCounts,
    paginatedRows,
    loadCatalog,
    editingRow,
    setEditingRow,
    editAvailableStock,
    setEditAvailableStock,
    editUnitCost,
    setEditUnitCost,
    editLeadTimeDays,
    setEditLeadTimeDays,
    editSupplyStatus,
    setEditSupplyStatus,
    editNote,
    setEditNote,
    saving,
    openEditDialog,
    handleSaveCatalogItem,
    addModalOpen,
    setAddModalOpen,
    newName,
    setNewName,
    newCategory,
    setNewCategory,
    newUnitName,
    setNewUnitName,
    newBrand,
    setNewBrand,
    newSpecies,
    toggleNewSpecies,
    newUnitCost,
    setNewUnitCost,
    newAvailableStock,
    setNewAvailableStock,
    newLeadTimeDays,
    setNewLeadTimeDays,
    newSupplyStatus,
    setNewSupplyStatus,
    newNote,
    setNewNote,
    creating,
    openAddDialog,
    handleCreateOffering,
  };
}
