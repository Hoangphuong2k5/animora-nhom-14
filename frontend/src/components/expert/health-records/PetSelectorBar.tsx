"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Search,
  X,
} from "lucide-react";
import type {
  ExpertPet,
  ExpertPetOwner,
  PetSpeciesCode,
} from "@/types/expert.type";
import { PET_SPECIES_LABELS } from "@/constants/expert.constant";
import { PetAvatar, hasRealAllergy } from "@/components/expert/PetAvatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface PetSelectorBarProps {
  pets: ExpertPet[];
  owners?: ExpertPetOwner[];
  selectedPetId: string;
  onSelect: (id: string) => void;
}

const SPECIES_ORDER: PetSpeciesCode[] = ["dog", "cat", "rabbit", "hamster"];

function getShortOwnerName(fullName?: string): string {
  if (!fullName) return "";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 2) return fullName.trim();
  return parts.slice(-2).join(" ");
}

export function PetSelectorBar({
  pets,
  owners = [],
  selectedPetId,
  onSelect,
}: PetSelectorBarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState<"all" | PetSpeciesCode>("all");
  const [gridOpen, setGridOpen] = useState(false);
  const railRef = useRef<HTMLDivElement | null>(null);

  const ownerById = useMemo(() => {
    const map = new Map<string, ExpertPetOwner>();
    for (const o of owners) {
      map.set(o.id, o);
    }
    return map;
  }, [owners]);

  // Phát hiện các tên bé bị trùng (vd: có 2 bé "Bơ") để ưu tiên hiển thị tên chủ phân biệt
  const duplicatePetNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of pets) {
      const key = p.name.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([key]) => key)
    );
  }, [pets]);

  const speciesCounts = useMemo(() => {
    const counts: Record<PetSpeciesCode, number> = {
      dog: 0,
      cat: 0,
      rabbit: 0,
      hamster: 0,
    };
    for (const p of pets) {
      if (p.species in counts) {
        counts[p.species] += 1;
      }
    }
    return counts;
  }, [pets]);

  const availableSpecies = useMemo(
    () => SPECIES_ORDER.filter((sp) => speciesCounts[sp] > 0),
    [speciesCounts]
  );

  const filteredPets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pets.filter((pet) => {
      if (speciesFilter !== "all" && pet.species !== speciesFilter) {
        return false;
      }
      if (!q) return true;
      const owner = ownerById.get(pet.ownerId);
      return (
        pet.name.toLowerCase().includes(q) ||
        pet.breed.toLowerCase().includes(q) ||
        (PET_SPECIES_LABELS[pet.species] || "").toLowerCase().includes(q) ||
        (owner?.fullName || "").toLowerCase().includes(q) ||
        (owner?.phone || "").toLowerCase().includes(q)
      );
    });
  }, [pets, speciesFilter, searchQuery, ownerById]);

  const scrollRail = (direction: "left" | "right") => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(240, el.clientWidth * 0.65);
    el.scrollBy({
      left: direction === "left" ? -step : step,
      behavior: "smooth",
    });
  };

  const handleSelectPet = (petId: string, closePopover = false) => {
    onSelect(petId);
    if (closePopover) {
      setGridOpen(false);
    }
  };

  const hasActiveFilter = searchQuery.trim().length > 0 || speciesFilter !== "all";

  return (
    <section
      aria-label="Chọn bệnh nhân thú cưng"
      className="rounded-2xl border border-[#EBCFC6]/85 dark:border-border bg-white/90 dark:bg-card/90 backdrop-blur-md shadow-xs p-3.5 space-y-3"
    >
      {/* Hàng 1: Tìm kiếm + Lọc loài + Nút mở lưới toàn bộ */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
          {/* Ô tìm kiếm */}
          <div className="relative w-full sm:w-64 lg:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-zinc-400 dark:text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên bé, giống, tên/SĐT chủ..."
              aria-label="Tìm thú cưng"
              className="w-full pl-8 pr-8 py-1.5 rounded-xl border border-zinc-200/90 dark:border-border bg-[#FAF6F0]/75 dark:bg-muted/60 text-xs text-zinc-900 dark:text-foreground placeholder:text-zinc-400 dark:placeholder:text-muted-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B] focus:ring-2 focus:ring-[#6B1F2E]/10 dark:focus:ring-[#FF7F6B]/15 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Chip lọc loài */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() => setSpeciesFilter("all")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-colors cursor-pointer ${
                speciesFilter === "all"
                  ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-[#1B1117]"
                  : "bg-zinc-100/90 dark:bg-muted/70 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
              }`}
            >
              Tất cả ({pets.length})
            </button>
            {availableSpecies.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeciesFilter(sp)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-colors cursor-pointer ${
                  speciesFilter === sp
                    ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-[#1B1117]"
                    : "bg-zinc-100/90 dark:bg-muted/70 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
                }`}
              >
                {PET_SPECIES_LABELS[sp]} ({speciesCounts[sp]})
              </button>
            ))}
          </div>
        </div>

        {/* Bên phải: Trạng thái lọc + Nút cuộn + Popover danh sách lưới */}
        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-zinc-400 dark:text-muted-foreground">
            Hiển thị{" "}
            <strong className="text-zinc-700 dark:text-foreground">
              {filteredPets.length}
            </strong>
            /{pets.length} bé
          </span>

          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollRail("left")}
              aria-label="Cuộn danh sách sang trái"
              className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-muted/50 text-zinc-600 dark:text-foreground/80 hover:border-[#6B1F2E]/40 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail("right")}
              aria-label="Cuộn danh sách sang phải"
              className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-muted/50 text-zinc-600 dark:text-foreground/80 hover:border-[#6B1F2E]/40 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <Popover open={gridOpen} onOpenChange={setGridOpen}>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#EBCFC6] dark:border-border bg-[#FFF4E8]/70 dark:bg-muted/70 text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-[#FBE3E3]/70 dark:hover:bg-muted transition-colors cursor-pointer"
                />
              }
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Danh sách</span>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={8}
              className="w-[min(92vw,540px)] p-3.5 rounded-2xl border border-[#EBCFC6] dark:border-border bg-white dark:bg-popover shadow-xl space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground">
                  Chọn nhanh bệnh nhân ({filteredPets.length})
                </span>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSpeciesFilter("all");
                    }}
                    className="text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline cursor-pointer"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>

              {filteredPets.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-400">
                  Không tìm thấy thú cưng khớp bộ lọc hiện tại.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                  {filteredPets.map((pet) => {
                    const isSelected = pet.id === selectedPetId;
                    const owner = ownerById.get(pet.ownerId);
                    const allergic = hasRealAllergy(pet.allergies);
                    return (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => handleSelectPet(pet.id, true)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected
                            ? "border-[#6B1F2E] bg-[#6B1F2E]/8 dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/12"
                            : "border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/40 hover:border-[#6B1F2E]/40 dark:hover:border-[#FF7F6B]/40"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PetAvatar
                            src={pet.photo}
                            name={pet.name}
                            species={pet.species}
                            className="w-9 h-9 rounded-xl border border-zinc-200/80 dark:border-border"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-xs text-zinc-900 dark:text-foreground truncate">
                                {pet.name}
                              </span>
                              {allergic && (
                                <span
                                  title={`Dị ứng: ${pet.allergies}`}
                                  className="inline-flex items-center text-rose-600 dark:text-rose-400 shrink-0"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-zinc-500 dark:text-muted-foreground truncate">
                              {pet.breed} • {pet.weightKg} kg
                            </div>
                            {owner?.fullName && (
                              <div className="text-[10px] text-zinc-400 dark:text-muted-foreground/80 truncate">
                                Chủ: {owner.fullName}
                              </div>
                            )}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-[#6B1F2E] dark:bg-[#FF7F6B] text-white dark:text-[#1B1117] flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Hàng 2: Dải chọn ngang 1 hàng duy nhất, cuộn mượt */}
      {filteredPets.length === 0 ? (
        <div className="py-3 px-4 rounded-xl border border-dashed border-zinc-200 dark:border-border bg-zinc-50/50 dark:bg-muted/30 flex items-center justify-between gap-3 text-xs">
          <span className="text-zinc-500 dark:text-muted-foreground">
            Không có thú cưng nào khớp với từ khóa &ldquo;{searchQuery}&rdquo;.
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSpeciesFilter("all");
            }}
            className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline shrink-0 cursor-pointer"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        <div
          ref={railRef}
          role="listbox"
          aria-label="Danh sách thú cưng"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth pb-0.5"
        >
          {filteredPets.map((pet) => {
            const isSelected = pet.id === selectedPetId;
            const owner = ownerById.get(pet.ownerId);
            const allergic = hasRealAllergy(pet.allergies);
            const isDuplicate = duplicatePetNames.has(pet.name.trim().toLowerCase());
            const shortOwner = getShortOwnerName(owner?.fullName);

            return (
              <button
                key={pet.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelectPet(pet.id)}
                title={
                  owner?.fullName
                    ? `${pet.name} (${pet.breed}) — Chủ: ${owner.fullName}${allergic ? ` • Dị ứng: ${pet.allergies}` : ""}`
                    : `${pet.name} (${pet.breed})`
                }
                className={`group flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left shrink-0 transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#6B1F2E] dark:border-[#FF7F6B]/70 shadow-md shadow-[#6B1F2E]/20"
                    : "bg-[#FAF6F0]/75 dark:bg-muted/55 text-zinc-800 dark:text-foreground/90 border-zinc-200/80 dark:border-border hover:border-[#6B1F2E]/40 dark:hover:border-[#FF7F6B]/50 hover:bg-white dark:hover:bg-muted"
                }`}
              >
                <div className="relative shrink-0">
                  <PetAvatar
                    src={pet.photo}
                    name={pet.name}
                    species={pet.species}
                    className={`w-8 h-8 rounded-full ${
                      isSelected
                        ? "ring-2 ring-white/80"
                        : "ring-1 ring-zinc-200 dark:ring-border"
                    }`}
                  />
                  {allergic && (
                    <span
                      aria-label="Có tiền sử dị ứng"
                      className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ${
                        isSelected
                          ? "ring-[#6B1F2E]"
                          : "ring-white dark:ring-card"
                      }`}
                    />
                  )}
                </div>

                <div className="min-w-0 max-w-[160px]">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-extrabold truncate">
                      {pet.name}
                    </span>
                  </div>
                  <div
                    className={`text-[10px] truncate ${
                      isSelected
                        ? "text-white/80"
                        : "text-zinc-500 dark:text-muted-foreground"
                    }`}
                  >
                    {pet.breed}
                    {isDuplicate && shortOwner ? ` • ${shortOwner}` : ""}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
