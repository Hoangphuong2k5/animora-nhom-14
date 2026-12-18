import React from "react";
import { Ban, CheckCircle2, TriangleAlert } from "lucide-react";
import type {
  CreateSupplierCatalogProductPayload,
  SupplierProductRow,
  SupplierSupplyStatus,
} from "@/services/animora/supplierApi";

export const SUPPLIER_CATALOG_PAGE_SIZE = 5;

export const CATEGORY_OPTIONS: Array<{
  key: CreateSupplierCatalogProductPayload["categoryKey"];
  label: string;
}> = [
  { key: "food", label: "Thức ăn & Dinh dưỡng" },
  { key: "care", label: "Chăm sóc & Vệ sinh" },
  { key: "accessories", label: "Phụ kiện & Trang bị" },
  { key: "toys", label: "Đồ chơi thú cưng" },
  { key: "medicine", label: "Thuốc thú y & Vắc-xin (Rx)" },
];

export const SPECIES_OPTIONS = [
  { code: "DOG", label: "Chó" },
  { code: "CAT", label: "Mèo" },
  { code: "RODENT", label: "Chuột" },
  { code: "RABBIT", label: "Thỏ" },
] as const;

export const SUPPLY_STATUS_META: Record<
  SupplierSupplyStatus,
  { label: string; badgeCls: string; icon: React.ReactNode }
> = {
  AVAILABLE: {
    label: "Sẵn hàng",
    badgeCls:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    icon: <CheckCircle2 className="w-3 h-3" />,
  },
  LOW_STOCK: {
    label: "Sắp hết tại NCC",
    badgeCls:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
    icon: <TriangleAlert className="w-3 h-3" />,
  },
  DISCONTINUED: {
    label: "Tạm ngưng cung ứng",
    badgeCls:
      "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",
    icon: <Ban className="w-3 h-3" />,
  },
};

export function getEffectiveSupplyStatus(
  row: SupplierProductRow
): SupplierSupplyStatus {
  const st = String(row.supply_status || "AVAILABLE").toUpperCase();
  if (st === "DISCONTINUED") return "DISCONTINUED";
  if (st === "LOW_STOCK" || Number(row.available_stock ?? 0) === 0) {
    return "LOW_STOCK";
  }
  return "AVAILABLE";
}
