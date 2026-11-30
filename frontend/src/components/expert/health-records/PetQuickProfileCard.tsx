/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { Mail, PawPrint, Phone, UserRound } from "lucide-react";
import { ExpertPet, ExpertPetOwner } from "@/types/expert.type";

interface PetQuickProfileCardProps {
  pet: ExpertPet;
  owner?: ExpertPetOwner | null;
  siblingPets?: ExpertPet[];
  onSelectPet?: (petId: string) => void;
  latestWeightKg?: number;
}

export function PetQuickProfileCard({
  pet,
  owner,
  siblingPets = [],
  onSelectPet,
  latestWeightKg,
}: PetQuickProfileCardProps) {
  const displayWeight = latestWeightKg ?? pet.weightKg;
  return (
    <div className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white/80 dark:bg-card/80 backdrop-blur-md p-5 space-y-3.5 text-xs">
      <div className="flex items-center gap-3">
        <img
          src={pet.photo}
          alt={pet.name}
          className="w-14 h-14 rounded-2xl object-cover border border-zinc-200 dark:border-border shrink-0"
        />
        <div className="min-w-0">
          <h4 className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground truncate">
            {pet.name}
          </h4>
          <div className="text-zinc-500">
            {pet.breed} • {displayWeight} kg
          </div>
          <div className="text-[11px] text-zinc-400">Sinh: {pet.birthDate}</div>
        </div>
      </div>

      {/* Chủ nuôi đi kèm hồ sơ thú cưng */}
      {owner && (
        <div className="p-3 rounded-2xl bg-[#FFF4E8]/80 dark:bg-[#4D1B2A]/35 border border-[#EBCFC6] dark:border-[#6E2E40] space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#6B1F2E] dark:text-[#FF7F6B]">
            <UserRound className="w-3.5 h-3.5" />
            <span>Chủ nuôi đi kèm</span>
          </div>
          <div className="font-extrabold text-zinc-900 dark:text-foreground">
            {owner.fullName}
          </div>
          <div className="flex flex-col gap-1 text-[11px] text-zinc-600 dark:text-zinc-300">
            {owner.phone && (
              <a
                href={`tel:${owner.phone.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1.5 font-semibold hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] transition-colors"
              >
                <Phone className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>{owner.phone}</span>
              </a>
            )}
            {owner.email && (
              <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 truncate">
                <Mail className="w-3 h-3 shrink-0" />
                <span className="truncate">{owner.email}</span>
              </span>
            )}
          </div>

          {siblingPets.length > 0 && (
            <div className="pt-2 mt-1 border-t border-[#EBCFC6]/70 dark:border-[#6E2E40]/70 space-y-1.5">
              <div className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                <PawPrint className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>Thú cưng khác cùng chủ:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {siblingPets.map((sib) => (
                  <button
                    key={sib.id}
                    type="button"
                    onClick={() => onSelectPet?.(sib.id)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white dark:bg-card border border-zinc-200 dark:border-border hover:border-[#6B1F2E]/50 dark:hover:border-[#FF7F6B]/60 text-[11px] font-bold text-zinc-800 dark:text-foreground transition-colors cursor-pointer"
                  >
                    <img
                      src={sib.photo}
                      alt={sib.name}
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                    <span>{sib.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {pet.allergies && (
        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-semibold text-[11px]">
          Tiền sử dị ứng: {pet.allergies}
        </div>
      )}
    </div>
  );
}

