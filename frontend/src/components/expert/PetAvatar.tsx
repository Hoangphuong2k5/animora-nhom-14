/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState } from "react";
import { Cat, Dog, PawPrint, Rabbit } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PetSpeciesCode } from "@/types/expert.type";
import { resolvePetSpeciesFallback } from "@/utils/mediaFallbacks";

export const DEFAULT_EXPERT_PET_AVATARS: Record<PetSpeciesCode, string> = {
  dog: "/assets/images/hero_golden_retriever_1793177482877.jpg",
  cat: "/assets/images/about_fluffy_cat_1793177483392.jpg",
  rabbit: "/assets/adoption/tuyet-nhung-1.jpg",
  hamster: "/assets/adoption/banh-quy-1.jpg",
};

export function getDefaultPetAvatar(
  species?: PetSpeciesCode,
  seedKey?: string | number
): string {
  return resolvePetSpeciesFallback(species || "dog", seedKey);
}

export function resolvePetAvatarSrc(
  photo?: string | null,
  species?: PetSpeciesCode,
  seedKey?: string | number
): string {
  const trimmed = String(photo || "").trim();
  if (trimmed) return trimmed;
  return getDefaultPetAvatar(species, seedKey);
}

const EMPTY_ALLERGY_TOKENS = new Set([
  "",
  "khong co",
  "khong",
  "khong ghi nhan",
  "chua co",
  "chua ghi nhan",
  "none",
  "n/a",
  "na",
  "-",
  "—",
]);

function normalizeTextToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ");
}

/**
 * Xác định thú cưng có tiền sử dị ứng thực sự hay không
 * (loại trừ các chuỗi đánh dấu không dị ứng như "Không có", "None", "—").
 */
export function hasRealAllergy(allergies?: string | null): boolean {
  if (!allergies) return false;
  const normalized = normalizeTextToken(allergies);
  return !EMPTY_ALLERGY_TOKENS.has(normalized);
}

/**
 * Tính tuổi hiển thị tiếng Việt tự nhiên từ ngày sinh ISO (YYYY-MM-DD).
 */
export function formatPetAgeVi(birthDate?: string | null): string {
  if (!birthDate) return "";
  const dt = new Date(birthDate);
  if (Number.isNaN(dt.getTime())) return "";

  const now = new Date();
  const totalMonths =
    (now.getFullYear() - dt.getFullYear()) * 12 +
    (now.getMonth() - dt.getMonth());

  if (totalMonths <= 0) return "< 1 tháng";
  if (totalMonths < 12) return `${totalMonths} tháng tuổi`;

  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  return remMonths > 0 ? `${years} tuổi ${remMonths} tháng` : `${years} tuổi`;
}

const SPECIES_FALLBACK_STYLE: Record<PetSpeciesCode, string> = {
  dog: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  cat: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  rabbit: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  hamster: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
};

function SpeciesFallbackIcon({
  species,
  className,
}: {
  species?: PetSpeciesCode;
  className?: string;
}) {
  if (species === "dog") return <Dog className={className} />;
  if (species === "cat") return <Cat className={className} />;
  if (species === "rabbit") return <Rabbit className={className} />;
  return <PawPrint className={className} />;
}

interface PetAvatarProps {
  src?: string | null;
  name: string;
  species?: PetSpeciesCode;
  className?: string;
  iconClassName?: string;
}

export function PetAvatar({
  src,
  name,
  species = "dog",
  className = "w-10 h-10 rounded-full",
  iconClassName = "w-4 h-4",
}: PetAvatarProps) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);

  const trimmedSrc = String(src || "").trim();
  const defaultSrc = getDefaultPetAvatar(species);

  const activeSrc =
    trimmedSrc && !failedUrls.includes(trimmedSrc)
      ? trimmedSrc
      : !failedUrls.includes(defaultSrc)
        ? defaultSrc
        : null;

  if (!activeSrc) {
    return (
      <span
        aria-label={name}
        className={cn(
          "inline-flex items-center justify-center shrink-0 font-extrabold select-none",
          SPECIES_FALLBACK_STYLE[species] || SPECIES_FALLBACK_STYLE.dog,
          className
        )}
      >
        <SpeciesFallbackIcon species={species} className={iconClassName} />
      </span>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={name}
      loading="lazy"
      onError={() => {
        setFailedUrls((prev) =>
          prev.includes(activeSrc) ? prev : [...prev, activeSrc]
        );
      }}
      className={cn(
        "object-cover shrink-0 bg-zinc-100 dark:bg-muted",
        className
      )}
    />
  );
}

