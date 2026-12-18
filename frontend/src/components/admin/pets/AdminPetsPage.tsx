"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Dog, Eye, ShieldCheck } from "lucide-react";
import { useAdminPets } from "@/hooks/admin/useAdminPets";
import type { PetDirectoryMode } from "@/policies/petDirectoryPolicy";
import { PetsKpiStrip } from "./PetsKpiStrip";
import { PetsFilterBar } from "./PetsFilterBar";
import { PetsTable } from "./PetsTable";
import { PetDetailSheet } from "./PetDetailSheet";
import { PetAuditLogDrawer } from "./PetAuditLogDrawer";
import { RestorePetDialog } from "./RestorePetDialog";

export interface AdminPetsPageProps {
  mode?: PetDirectoryMode;
}

function AdminPetsContent({ mode = "readonly" }: AdminPetsPageProps) {
  const searchParams = useSearchParams();
  const initialPetId = searchParams.get("petId");
  const initialOwnerPhone = searchParams.get("ownerPhone") || searchParams.get("q");
  const initialVisibility = searchParams.get("visibility");

  const admin = useAdminPets({
    mode,
    initialPetId,
    initialOwnerPhone,
    initialVisibility,
  });
  const canRestore = mode === "manager";

  const handleKpiTotalClick = () => {
    admin.resetFilters();
  };

  const handleKpiVetLockedClick = () => {
    admin.setFilterMedicalSource(
      admin.filterMedicalSource === "vet_locked" ? "all" : "vet_locked"
    );
  };

  const handleKpiCareClick = () => {
    admin.setFilterStatusAlert(
      admin.filterStatusAlert === "due_soon_care" ? "all" : "due_soon_care"
    );
  };

  const handleKpiAttentionClick = () => {
    admin.setFilterStatusAlert(
      admin.filterStatusAlert === "pending_notes"
        ? "hidden"
        : admin.filterStatusAlert === "hidden"
        ? "all"
        : admin.kpis.totalUnconfirmedNotes > 0
        ? "pending_notes"
        : "hidden"
    );
  };

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      {/* 1. Header + Role Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <Dog className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>
              {canRestore
                ? "Quản Lý Hồ Sơ Thú Cưng & Sổ Sức Khỏe"
                : "Tra Cứu Hồ Sơ Thú Cưng & Sổ Sức Khỏe"}
            </span>
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Hợp nhất 4 loài chuẩn (Chó, Mèo, Chuột, Thỏ) từ Web &amp; Quầy Lễ tân, đối chiếu 3 nguồn cân nặng, 4 trường y tế khóa BS
            {canRestore
              ? " và khôi phục thú cưng đã ẩn (bắt buộc lý do & Audit Log)."
              : " và tra cứu toàn bộ Audit Log y tế."}
          </p>
        </div>

        <span
          className={`self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-[11px] font-bold border ${
            canRestore
              ? "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30"
              : "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25"
          }`}
        >
          {canRestore ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Quản lý · Tra cứu &amp; Khôi phục thú cưng</span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" />
              <span>Admin · Chỉ xem &amp; Audit Log</span>
            </>
          )}
        </span>
      </div>

      {/* 2. 4 Interactive KPI Cards */}
      <PetsKpiStrip
        kpis={admin.kpis}
        activeMedicalSource={admin.filterMedicalSource}
        activeStatusAlert={admin.filterStatusAlert}
        onClickTotal={handleKpiTotalClick}
        onClickVetLocked={handleKpiVetLockedClick}
        onClickCareAttention={handleKpiCareClick}
        onClickOperationalAttention={handleKpiAttentionClick}
      />

      {/* 3. Compact Dropdown Filter Bar + Audit Log Trigger */}
      <PetsFilterBar
        totalMatched={admin.filteredPets.length}
        totalPets={admin.pets.length}
        auditLogCount={admin.auditLogs.length}
        searchQuery={admin.searchQuery}
        onChangeSearch={admin.setSearchQuery}
        filterSpecies={admin.filterSpecies}
        onChangeSpecies={admin.setFilterSpecies}
        filterMedicalSource={admin.filterMedicalSource}
        onChangeMedicalSource={admin.setFilterMedicalSource}
        filterStatusAlert={admin.filterStatusAlert}
        onChangeStatusAlert={admin.setFilterStatusAlert}
        hasActiveFilters={admin.hasActiveFilters}
        onResetFilters={admin.resetFilters}
        onOpenAuditDrawer={() => admin.setIsAuditDrawerOpen(true)}
      />

      {/* 4. Paginated Pets Table (Max 5 rows/page) */}
      <PetsTable
        pets={admin.filteredPets}
        canRestore={canRestore}
        onSelectPet={admin.setSelectedPet}
        onRequestRestorePet={canRestore ? admin.requestRestorePet : undefined}
      />

      {/* 5. 5-Tab Sổ Sức Khỏe Drawer */}
      <PetDetailSheet
        selectedPet={admin.selectedPet}
        mode={mode}
        onRequestRestorePet={canRestore ? admin.requestRestorePet : undefined}
        onClose={() => admin.setSelectedPet(null)}
      />

      {/* 6. Unified Medical & Profile Audit Log Drawer */}
      <PetAuditLogDrawer
        open={admin.isAuditDrawerOpen}
        logs={admin.auditLogs}
        onClose={() => admin.setIsAuditDrawerOpen(false)}
      />

      {/* 7. Manager-only Restore Hidden Pet Modal (Mandatory Reason >= 5 chars) */}
      {canRestore && (
        <RestorePetDialog
          pet={admin.restoreModalPet}
          onClose={() => admin.setRestoreModalPet(null)}
          onConfirm={admin.confirmRestorePet}
        />
      )}
    </div>
  );
}

export function AdminPetsPage(props: AdminPetsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-zinc-400">
          Đang tải hồ sơ thú cưng...
        </div>
      }
    >
      <AdminPetsContent {...props} />
    </Suspense>
  );
}
