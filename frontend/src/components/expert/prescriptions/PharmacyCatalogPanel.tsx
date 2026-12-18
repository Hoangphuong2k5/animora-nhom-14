"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  Package,
  Pill,
  Plus,
  Search,
} from "lucide-react";
import {
  ExpertPet,
  MedicineItem,
  PrescriptionLine,
} from "@/types/expert.type";
import { useExpert } from "@/components/expert/ExpertProvider";
import { useLivePrescriptionCatalog } from "@/hooks/expert/useLivePrescriptionCatalog";
import { PET_SPECIES_LABELS } from "@/constants/expert.constant";

type CatalogFilter =
  | "all"
  | "species_match"
  | "antibiotic"
  | "topical"
  | "parasite";

function matchCategory(
  med: MedicineItem,
  filter: CatalogFilter,
  pet?: ExpertPet
): boolean {
  if (filter === "all") return true;
  if (filter === "species_match") {
    return pet ? med.speciesHint.includes(pet.species) : true;
  }
  const text = `${med.name} ${med.activeIngredient} ${med.form}`.toLowerCase();
  if (filter === "antibiotic") {
    return (
      text.includes("amoxicillin") ||
      text.includes("cefalexin") ||
      text.includes("enrofloxacin") ||
      text.includes("meloxicam") ||
      text.includes("prednisolone") ||
      text.includes("apoquel")
    );
  }
  if (filter === "topical") {
    return text.includes("nhỏ tai") || text.includes("tra mắt");
  }
  if (filter === "parasite") {
    return (
      text.includes("ký sinh") ||
      text.includes("giun") ||
      text.includes("nexgard") ||
      text.includes("men vi sinh")
    );
  }
  return true;
}

interface PharmacyCatalogPanelProps {
  selectedPet?: ExpertPet;
  lines: PrescriptionLine[];
  onAddMedicine: (medicineId: string) => void;
}

export function PharmacyCatalogPanel({
  selectedPet,
  lines,
  onAddMedicine,
}: PharmacyCatalogPanelProps) {
  const { profile } = useExpert();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>("all");
  const catalog = useLivePrescriptionCatalog(profile.id);

  const filteredMedicines = catalog.filter((m) => {
    if (!matchCategory(m, activeFilter, selectedPet)) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      m.name.toLowerCase().includes(q) ||
      m.activeIngredient.toLowerCase().includes(q) ||
      m.form.toLowerCase().includes(q)
    );
  });

  const filterButtons: { id: CatalogFilter; label: string }[] = [
    { id: "all", label: `Tất cả (${catalog.length})` },
    {
      id: "species_match",
      label: selectedPet
        ? `Phù hợp cho ${PET_SPECIES_LABELS[selectedPet.species]}`
        : "Theo loài",
    },
    { id: "antibiotic", label: "Kháng sinh & Kháng viêm" },
    { id: "topical", label: "Nhỏ tai & Mắt" },
    { id: "parasite", label: "Ký sinh & Tiêu hóa" },
  ];

  return (
    <div className="p-4 sm:p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-border/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground truncate">
              Kho Dược Phẩm Animora
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-muted-foreground truncate">
              Bấm chọn thuốc để thêm nhanh sang đơn bên phải
            </p>
          </div>
        </div>
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground shrink-0">
          {filteredMedicines.length} món
        </span>
      </div>

      {/* Search Box */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm tên thuốc, hoạt chất, dạng bào chế..."
          className="w-full h-9.5 pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50/70 dark:bg-muted/40 text-xs text-zinc-900 dark:text-foreground placeholder:text-zinc-400 outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B] focus:bg-white dark:focus:bg-card transition-colors"
        />
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {filterButtons.map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setActiveFilter(btn.id)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
              activeFilter === btn.id
                ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 shadow-2xs"
                : "bg-zinc-100 dark:bg-muted/60 text-zinc-600 dark:text-muted-foreground hover:bg-zinc-200/75 dark:hover:bg-muted hover:text-zinc-900 dark:hover:text-foreground"
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Medicine Shelf List */}
      <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
        {filteredMedicines.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-border rounded-2xl">
            Không tìm thấy dược phẩm phù hợp.
          </div>
        ) : (
          filteredMedicines.map((med) => {
            const isInPrescription = lines.some((l) => l.medicineId === med.id);
            const isOutOfStock = med.stock <= 0;
            const isSpeciesMismatch =
              selectedPet && !med.speciesHint.includes(selectedPet.species);

            return (
              <div
                key={med.id}
                className={`p-3 rounded-2xl border transition-all space-y-2 ${
                  isInPrescription
                    ? "border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20"
                    : "border-zinc-200/80 dark:border-border bg-zinc-50/40 dark:bg-muted/20 hover:border-zinc-300 dark:hover:border-border/90 hover:bg-white dark:hover:bg-card"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                      <span className="truncate">{med.name}</span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5 truncate">
                      {med.activeIngredient} • {med.form}
                    </div>
                  </div>

                  <span className="font-extrabold text-xs text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums shrink-0">
                    {med.price.toLocaleString("vi-VN")}đ/{med.unit}
                  </span>
                </div>

                {/* Bottom row: Stock + Species + CTA */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        isOutOfStock
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : "bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {isOutOfStock
                        ? "Hết hàng"
                        : `Còn ${med.stock} ${med.unit}`}
                    </span>
                    <span className="text-[10px] text-zinc-500 dark:text-muted-foreground font-medium">
                      {med.speciesHint
                        .map((sp) => PET_SPECIES_LABELS[sp])
                        .join(", ")}
                    </span>
                    {isSpeciesMismatch && selectedPet && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Khác loài
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => onAddMedicine(med.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors shrink-0 ${
                      isOutOfStock
                        ? "bg-zinc-200 dark:bg-muted text-zinc-400 cursor-not-allowed"
                        : isInPrescription
                          ? "bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          : "bg-[#6B1F2E] text-white hover:bg-[#521723] cursor-pointer"
                    }`}
                  >
                    {isOutOfStock ? (
                      <span>Hết hàng</span>
                    ) : isInPrescription ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Đã thêm</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Thêm</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
