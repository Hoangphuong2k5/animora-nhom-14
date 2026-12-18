"use client";

import React from "react";
import { AlertTriangle, Dog, Lock, Syringe } from "lucide-react";
import type {
  PetDirectoryFilterState,
  PetDirectoryKpiStats,
} from "@/policies/petDirectoryPolicy";

interface PetsKpiStripProps {
  kpis: PetDirectoryKpiStats;
  activeMedicalSource: PetDirectoryFilterState["medicalSource"];
  activeStatusAlert: PetDirectoryFilterState["statusAlert"];
  onClickTotal: () => void;
  onClickVetLocked: () => void;
  onClickCareAttention: () => void;
  onClickOperationalAttention: () => void;
}

export function PetsKpiStrip({
  kpis,
  activeMedicalSource,
  activeStatusAlert,
  onClickTotal,
  onClickVetLocked,
  onClickCareAttention,
  onClickOperationalAttention,
}: PetsKpiStripProps) {
  const isAllActive =
    activeMedicalSource === "all" && activeStatusAlert === "all";
  const isVetLockedActive = activeMedicalSource === "vet_locked";
  const isCareActive =
    activeStatusAlert === "overdue_care" ||
    activeStatusAlert === "due_soon_care";
  const isAttentionActive =
    activeStatusAlert === "pending_notes" || activeStatusAlert === "hidden";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {/* KPI 1: Tổng hồ sơ thú cưng */}
      <button
        type="button"
        onClick={onClickTotal}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isAllActive
            ? "border-[#6B1F2E]/40 dark:border-[#FF7F6B]/50 ring-1 ring-[#6B1F2E]/15"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Tổng hồ sơ thú cưng
          </span>
          <div className="w-8 h-8 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center">
            <Dog className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {kpis.totalPets}
          </span>
          <span className="text-xs text-zinc-500">bé (4 loài chuẩn)</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
            {kpis.activePets} hoạt động
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300">
            {kpis.hiddenPets} đã ẩn
          </span>
          {kpis.walkInPets > 0 && (
            <span className="px-2 py-0.5 rounded-full font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
              {kpis.walkInPets} vãng lai
            </span>
          )}
        </div>
      </button>

      {/* KPI 2: Trạng thái khóa 4 trường y tế BS */}
      <button
        type="button"
        onClick={onClickVetLocked}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isVetLockedActive
            ? "border-sky-500/50 ring-1 ring-sky-500/25"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Khóa 4 trường y tế BS
          </span>
          <div className="w-8 h-8 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {kpis.vetLockedPets}
          </span>
          <span className="text-xs text-zinc-500">
            / {kpis.totalPets} bé đã khóa
          </span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300">
            {kpis.vetLockedPets} BS xác thực
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
            {kpis.customerDeclaredPets} khách tự khai
          </span>
        </div>
      </button>

      {/* KPI 3: Nhắc tiêm phòng & tẩy giun */}
      <button
        type="button"
        onClick={onClickCareAttention}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isCareActive
            ? "border-rose-500/50 ring-1 ring-rose-500/25"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Tiêm phòng &amp; Tẩy giun
          </span>
          <div className="w-8 h-8 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Syringe className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {kpis.careAttentionPets}
          </span>
          <span className="text-xs text-zinc-500">bé cần nhắc lịch</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-400">
            {kpis.overdueCarePets} quá hạn
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300">
            {kpis.dueSoonCarePets} sắp tới ≤30N
          </span>
        </div>
      </button>

      {/* KPI 4: Cần chú ý vận hành (Ghi chú KH chờ BS / Hồ sơ ẩn) */}
      <button
        type="button"
        onClick={onClickOperationalAttention}
        className={`text-left p-4 rounded-3xl border transition-all cursor-pointer bg-white dark:bg-card shadow-xs hover:shadow-md ${
          isAttentionActive
            ? "border-amber-500/50 ring-1 ring-amber-500/25"
            : "border-zinc-200/80 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-muted-foreground">
            Cần chú ý vận hành
          </span>
          <div className="w-8 h-8 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground">
            {kpis.operationalAttentionCount}
          </span>
          <span className="text-xs text-zinc-500">hồ sơ cần theo dõi</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300">
            {kpis.totalUnconfirmedNotes} ghi chú chờ BS
          </span>
          <span className="px-2 py-0.5 rounded-full font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
            {kpis.hiddenPets} bé đang ẩn
          </span>
        </div>
      </button>
    </div>
  );
}
