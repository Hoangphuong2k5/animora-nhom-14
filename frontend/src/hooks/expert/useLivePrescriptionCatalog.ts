"use client";

import { useEffect, useState } from "react";
import type { MedicineItem } from "@/types/expert.type";
import { apiRaw } from "@/services/animora/apiClient";
import type { BackendProductDTO } from "@/services/animora/productApi";
import { inferMedicineFormLabel } from "@/utils/prescriptionPresets";

function mapDtoToMedicineItem(dto: BackendProductDTO): MedicineItem {
  const id = String(dto.product_id ?? dto.id ?? "");
  const name = String(dto.product_name ?? dto.name ?? "Thuốc thú y").trim();
  const catName = String(dto.category_name ?? dto.category ?? "").toLowerCase();
  const isVaccine =
    String(dto.product_type || "").toUpperCase() === "VACCINE" ||
    catName.includes("vaccine") ||
    catName.includes("vắc-xin");
  const unit = dto.unit_name || dto.spec || "Hộp";
  return {
    id,
    shopProductId: id,
    name,
    activeIngredient: dto.description || (isVaccine ? "Vắc-xin thú y" : "Hoạt chất thú y"),
    form: inferMedicineFormLabel({
      name,
      unit,
      description: dto.description ?? undefined,
      isVaccine,
    }),
    unit,
    stock: Number(dto.stock_quantity ?? dto.stock ?? 0),
    price: Number(dto.unit_price ?? dto.price ?? 0),
    requiresPrescription: true,
    speciesHint: ["dog", "cat"],
  };
}

/**
 * React hook returning the live prescription/medicine catalog from SQL Server (`/api/v1/products`).
 */
export function useLivePrescriptionCatalog(_expertId?: string): MedicineItem[] {
  void _expertId;
  const [catalog, setCatalog] = useState<MedicineItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const env = await apiRaw<BackendProductDTO[] | { items?: BackendProductDTO[] }>(
          "/products?limit=200&page=1",
          { method: "GET" }
        );
        const list = Array.isArray(env.data)
          ? env.data
          : Array.isArray(env.data?.items)
            ? env.data.items
            : [];
        const meds = list
          .filter((p) => {
            const t = String(p.product_type || "").toUpperCase();
            const c = String(p.category_name || p.category || "").toLowerCase();
            return (
              t === "MEDICINE" ||
              t === "VACCINE" ||
              Boolean(p.requires_prescription ?? p.requiresPrescription) ||
              c.includes("thuốc") ||
              c.includes("vaccine") ||
              c.includes("vắc-xin")
            );
          })
          .map(mapDtoToMedicineItem);
        if (!cancelled) setCatalog(meds);
      } catch {
        if (!cancelled) setCatalog([]);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return catalog;
}
