/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { ExpertPet, ExpertPetOwner } from "@/types/expert.type";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface PetSelectorBarProps {
  pets: ExpertPet[];
  owners?: ExpertPetOwner[];
  selectedPetId: string;
  onSelect: (id: string) => void;
}

export function PetSelectorBar({
  pets,
  owners = [],
  selectedPetId,
  onSelect,
}: PetSelectorBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="text-xs font-bold text-zinc-400 shrink-0">
        Chọn bé thú cưng (kèm chủ nuôi):
      </span>
      <Tabs
        value={selectedPetId}
        onValueChange={(val) => {
          if (val !== null && val !== undefined) onSelect(String(val));
        }}
      >
        <TabsList className="h-auto! flex-wrap items-center justify-start gap-1.5 p-1.5 rounded-2xl bg-[#f1f3f6] dark:bg-muted/90 border border-zinc-200/80 dark:border-border shadow-xs">
          {pets.map((pet) => {
            const owner = owners.find((o) => o.id === pet.ownerId);
            return (
              <TabsTrigger
                key={pet.id}
                value={pet.id}
                title={
                  owner
                    ? `${pet.name} (${pet.breed}) — Chủ nuôi: ${owner.fullName}${
                        owner.phone ? ` (${owner.phone})` : ""
                      }`
                    : `${pet.name} (${pet.breed})`
                }
                className="h-auto! flex items-center gap-2 px-3 py-1.5 rounded-xl text-left text-xs font-bold cursor-pointer shrink-0 text-zinc-700 dark:text-foreground/80 hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E] data-active:text-white dark:data-active:bg-[#6B1F2E] dark:data-active:text-white data-active:shadow-sm transition-all"
              >
                <img
                  src={pet.photo}
                  alt={pet.name}
                  className="w-6 h-6 rounded-full object-cover shrink-0 border border-white/40"
                />
                <div className="leading-tight">
                  <div className="flex items-center gap-1">
                    <span>{pet.name}</span>
                    <span className="text-[10px] font-medium opacity-75">
                      ({pet.breed})
                    </span>
                  </div>
                  {owner && (
                    <div className="text-[10px] font-medium opacity-80">
                      Chủ: {owner.fullName}
                      {owner.phone ? ` · ${owner.phone}` : ""}
                    </div>
                  )}
                </div>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
    </div>
  );
}

