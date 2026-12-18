"use client";

import React from "react";
import { AlertTriangle, Check, Pill, Plus, Trash2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  ExpertPet,
  MedicineItem,
  PrescriptionLine,
} from "@/types/expert.type";
import { PET_SPECIES_LABELS } from "@/constants/expert.constant";
import { getMedicinePrescriptionPresets } from "@/utils/prescriptionPresets";

interface RxMedicationLinesTableProps {
  pet?: ExpertPet;
  catalog: MedicineItem[];
  lines: PrescriptionLine[];
  onAddLine: () => void;
  onRemoveLine: (idx: number) => void;
  onUpdateLine: (idx: number, patch: Partial<PrescriptionLine>) => void;
}

export function RxMedicationLinesTable({
  pet,
  catalog,
  lines,
  onAddLine,
  onRemoveLine,
  onUpdateLine,
}: RxMedicationLinesTableProps) {
  const catalogSelectItems = Object.fromEntries(
    catalog.map((m) => [
      m.id,
      `${m.name} (${m.price.toLocaleString("vi-VN")}đ/${m.unit})`,
    ])
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
            <Pill className="w-4 h-4" />
          </div>
          <h3 className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground">
            Chỉ Định Thuốc Điều Trị ({lines.length} món)
          </h3>
        </div>

        <button
          type="button"
          onClick={onAddLine}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-zinc-200 dark:border-border bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-[#6B1F2E] hover:text-white hover:border-[#6B1F2E] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm thuốc</span>
        </button>
      </div>

      <div className="space-y-3">
        {lines.map((line, idx) => {
          const selectedMed = catalog.find((m) => m.id === line.medicineId);
          const presets = getMedicinePrescriptionPresets(
            selectedMed ?? {
              name: line.medicineName,
              unit: line.unit,
            }
          );
          const isSpeciesMismatch =
            pet && selectedMed && !selectedMed.speciesHint.includes(pet.species);
          const normalizedDosage = line.dosage.trim().toLowerCase();
          const normalizedInstruction = line.instruction.trim().toLowerCase();

          return (
            <div
              key={idx}
              className={`p-3.5 rounded-2xl border transition-all space-y-3 ${
                isSpeciesMismatch
                  ? "border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20"
                  : "border-zinc-200/80 dark:border-border bg-white dark:bg-card"
              }`}
            >
              {/* Row 1: Number + Clean Select Medicine + Delete */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-[#6B1F2E] text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <Select
                    value={line.medicineId}
                    items={catalogSelectItems}
                    onValueChange={(val) => {
                      if (val) onUpdateLine(idx, { medicineId: val });
                    }}
                  >
                    <SelectTrigger className="flex-1 h-9 rounded-xl border-zinc-200 dark:border-border bg-zinc-50/60 dark:bg-muted/40 text-xs font-bold text-zinc-900 dark:text-foreground min-w-0 cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-70 max-w-md">
                      {catalog.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name} ({m.price.toLocaleString("vi-VN")}đ/{m.unit})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveLine(idx)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                  title="Xóa thuốc này khỏi đơn"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Species Mismatch Warning */}
              {isSpeciesMismatch && pet && selectedMed && (
                <div className="p-2.5 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>Lưu ý loài:</strong> Thuốc này khuyến cáo cho{" "}
                    <strong>
                      {selectedMed.speciesHint
                        .map((sp) => PET_SPECIES_LABELS[sp])
                        .join(", ")}
                    </strong>
                    , còn bé hiện tại là{" "}
                    <strong>{PET_SPECIES_LABELS[pet.species]}</strong>.
                  </span>
                </div>
              )}

              {/* Row 2: Dosage, Days & Quantity — with active preset state */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-600 dark:text-muted-foreground block">
                    Liều dùng mỗi lần <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={line.dosage}
                    onChange={(e) =>
                      onUpdateLine(idx, { dosage: e.target.value })
                    }
                    placeholder={`VD: ${presets.defaultDosage}...`}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-semibold text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
                  />
                  <div className="flex items-center gap-1 flex-wrap">
                    {presets.dosages.map((d) => {
                      const isActive = normalizedDosage === d.toLowerCase();
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => onUpdateLine(idx, { dosage: d })}
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition-colors cursor-pointer ${
                            isActive
                              ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 shadow-2xs"
                              : "bg-zinc-100 dark:bg-muted/60 text-zinc-600 dark:text-muted-foreground hover:bg-[#6B1F2E]/10 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B]"
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-600 dark:text-muted-foreground block">
                    Số ngày dùng thuốc <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={line.days}
                    onChange={(e) =>
                      onUpdateLine(idx, {
                        days: Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-semibold text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
                  />
                  <div className="flex items-center gap-1 flex-wrap">
                    {presets.daysOptions.map((d) => {
                      const isActive = line.days === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => onUpdateLine(idx, { days: d })}
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition-colors cursor-pointer ${
                            isActive
                              ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 shadow-2xs"
                              : "bg-zinc-100 dark:bg-muted/60 text-zinc-600 dark:text-muted-foreground hover:bg-[#6B1F2E]/10 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B]"
                          }`}
                        >
                          {d} ngày
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-600 dark:text-muted-foreground block">
                    Số lượng kê ({selectedMed?.unit || line.unit || "đơn vị"}) *
                    {selectedMed && (
                      <span className="ml-1 font-normal text-zinc-400">
                        (Kho: {selectedMed.stock})
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedMed ? Math.max(1, selectedMed.stock) : 100}
                    value={line.quantity ?? 1}
                    onChange={(e) =>
                      onUpdateLine(idx, {
                        quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-semibold text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
                  />
                  <div className="flex items-center gap-1 flex-wrap">
                    {presets.quantities.map((q) => {
                      const isActive = (line.quantity ?? 1) === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => onUpdateLine(idx, { quantity: q })}
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition-colors cursor-pointer ${
                            isActive
                              ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 shadow-2xs"
                              : "bg-zinc-100 dark:bg-muted/60 text-zinc-600 dark:text-muted-foreground hover:bg-[#6B1F2E]/10 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B]"
                          }`}
                        >
                          {q}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Row 3: Instruction — with active preset state */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-zinc-600 dark:text-muted-foreground block">
                  Cách dùng chi tiết (ghi trên nhãn thuốc){" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={line.instruction}
                  onChange={(e) =>
                    onUpdateLine(idx, { instruction: e.target.value })
                  }
                  placeholder={`VD: ${presets.defaultInstruction}...`}
                  className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {presets.instructions.map((inst) => {
                    const isActive =
                      normalizedInstruction === inst.toLowerCase();
                    return (
                      <button
                        key={inst}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => onUpdateLine(idx, { instruction: inst })}
                        className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 font-semibold shadow-2xs"
                            : "bg-zinc-100 dark:bg-muted/60 text-zinc-600 dark:text-muted-foreground hover:bg-[#6B1F2E]/10 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B]"
                        }`}
                      >
                        {isActive && <Check className="w-3 h-3 shrink-0" />}
                        <span>{inst}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

