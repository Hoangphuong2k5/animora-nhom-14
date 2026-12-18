"use client";

import React from "react";
import { History, RotateCcw, Search, X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PetSpecies } from "@/types/animora.type";
import type { PetDirectoryFilterState } from "@/policies/petDirectoryPolicy";

const SPECIES_LABELS: Record<"all" | PetSpecies, string> = {
  all: "Mọi loài (4 loài chuẩn)",
  Chó: "Chó",
  Mèo: "Mèo",
  Chuột: "Chuột",
  Thỏ: "Thỏ",
};

const MEDICAL_SOURCE_LABELS: Record<
  PetDirectoryFilterState["medicalSource"],
  string
> = {
  all: "Mọi nguồn & khóa y tế",
  vet_locked: "BS đã khóa y tế",
  customer_declared: "Khách tự khai",
  walk_in: "Khách vãng lai (Quầy LT)",
};

const STATUS_ALERT_LABELS: Record<
  PetDirectoryFilterState["statusAlert"],
  string
> = {
  all: "Mọi trạng thái & nhắc lịch",
  active: "Đang hoạt động",
  hidden: "Đã ẩn bởi KH",
  overdue_care: "Quá hạn tiêm / tẩy giun",
  due_soon_care: "Sắp tới hạn (≤ 30 ngày)",
  pending_notes: "Có ghi chú KH chờ BS",
};

interface PetsFilterBarProps {
  totalMatched: number;
  totalPets: number;
  auditLogCount: number;
  searchQuery: string;
  onChangeSearch: (query: string) => void;
  filterSpecies: "all" | PetSpecies;
  onChangeSpecies: (species: "all" | PetSpecies) => void;
  filterMedicalSource: PetDirectoryFilterState["medicalSource"];
  onChangeMedicalSource: (
    next: PetDirectoryFilterState["medicalSource"]
  ) => void;
  filterStatusAlert: PetDirectoryFilterState["statusAlert"];
  onChangeStatusAlert: (next: PetDirectoryFilterState["statusAlert"]) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onOpenAuditDrawer: () => void;
}

export function PetsFilterBar({
  totalMatched,
  totalPets,
  auditLogCount,
  searchQuery,
  onChangeSearch,
  filterSpecies,
  onChangeSpecies,
  filterMedicalSource,
  onChangeMedicalSource,
  filterStatusAlert,
  onChangeStatusAlert,
  hasActiveFilters,
  onResetFilters,
  onOpenAuditDrawer,
}: PetsFilterBarProps) {
  return (
    <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3">
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Tìm theo tên bé, giống, chủ nuôi, SĐT 10 số..."
            className="w-full h-10 pl-9 pr-9 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch("")}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Compact Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={filterSpecies}
            onValueChange={(val) => {
              if (val) onChangeSpecies(val as "all" | PetSpecies);
            }}
          >
            <SelectTrigger
              aria-label="Lọc theo loài thú cưng"
              className="w-44 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3"
            >
              <SelectValue>{SPECIES_LABELS[filterSpecies]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="w-auto min-w-[180px] rounded-2xl">
              {(Object.keys(SPECIES_LABELS) as Array<"all" | PetSpecies>).map(
                (key) => (
                  <SelectItem key={key} value={key}>
                    {SPECIES_LABELS[key]}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </Select>

          <Select
            value={filterMedicalSource}
            onValueChange={(val) => {
              if (val) {
                onChangeMedicalSource(
                  val as PetDirectoryFilterState["medicalSource"]
                );
              }
            }}
          >
            <SelectTrigger
              aria-label="Lọc theo nguồn và khóa y tế"
              className="w-48 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3"
            >
              <SelectValue>
                {MEDICAL_SOURCE_LABELS[filterMedicalSource]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="w-auto min-w-[210px] rounded-2xl">
              {(
                Object.keys(MEDICAL_SOURCE_LABELS) as Array<
                  PetDirectoryFilterState["medicalSource"]
                >
              ).map((key) => (
                <SelectItem key={key} value={key}>
                  {MEDICAL_SOURCE_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filterStatusAlert}
            onValueChange={(val) => {
              if (val) {
                onChangeStatusAlert(
                  val as PetDirectoryFilterState["statusAlert"]
                );
              }
            }}
          >
            <SelectTrigger
              aria-label="Lọc theo trạng thái và nhắc lịch"
              className="w-52 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3"
            >
              <SelectValue>
                {STATUS_ALERT_LABELS[filterStatusAlert]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="w-auto min-w-[220px] rounded-2xl">
              {(
                Object.keys(STATUS_ALERT_LABELS) as Array<
                  PetDirectoryFilterState["statusAlert"]
                >
              ).map((key) => (
                <SelectItem key={key} value={key}>
                  {STATUS_ALERT_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted hover:bg-zinc-100 dark:hover:bg-muted/80 text-xs font-bold text-zinc-600 dark:text-muted-foreground inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAuditDrawer}
            className="h-10 px-3.5 rounded-xl border border-[#6B1F2E]/25 dark:border-[#FF7F6B]/30 bg-[#6B1F2E]/8 dark:bg-[#FF7F6B]/12 hover:bg-[#6B1F2E]/15 dark:hover:bg-[#FF7F6B]/20 text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <History className="w-3.5 h-3.5" />
            <span>Nhật ký y tế ({auditLogCount})</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-zinc-500">
        <span>
          Hiển thị{" "}
          <strong className="text-zinc-800 dark:text-foreground">
            {totalMatched}
          </strong>{" "}
          / {totalPets} hồ sơ thú cưng
        </span>
        <span className="hidden sm:inline text-zinc-400">
          Nhấn trực tiếp vào dòng thú cưng để mở Sổ sức khỏe 5 tab
        </span>
      </div>
    </div>
  );
}
