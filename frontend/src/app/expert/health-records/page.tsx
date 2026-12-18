"use client";

import React, { useMemo, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileHeart, FileText, Pill, Stethoscope } from "lucide-react";
import { useExpert } from "@/components/expert/ExpertProvider";
import { VetRouteGuard } from "@/components/expert/VetOnly";
import { PetSelectorBar } from "@/components/expert/health-records/PetSelectorBar";
import { ClinicalRecordCard } from "@/components/expert/health-records/ClinicalRecordCard";
import { HealthCareTimeline } from "@/components/expert/health-records/HealthCareTimeline";
import { PetWeightTracker } from "@/components/expert/health-records/PetWeightTracker";
import {
  PetClinicalHeroCard,
  PetSafetySidebarCard,
} from "@/components/expert/health-records/PetQuickProfileCard";
import { ServiceNoteModal } from "@/components/expert/health-records/ServiceNoteModal";
import { Skeleton } from "@/components/ui/skeleton";
import { usePetHealthRecords } from "@/hooks/expert/usePetHealthRecords";
import { ROUTES } from "@/constants/config.constant";
import { getTodayLocalIso } from "@/utils/dateFormat";

function HealthRecordsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-72 rounded-xl" />
          <Skeleton className="h-4 w-96 max-w-full rounded-lg" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-36 rounded-xl" />
          <Skeleton className="h-9 w-40 rounded-xl" />
          <Skeleton className="h-9 w-44 rounded-xl" />
        </div>
      </div>
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-3xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <Skeleton className="h-52 w-full rounded-3xl" />
          <Skeleton className="h-72 w-full rounded-3xl" />
        </div>
        <div className="lg:col-span-4 space-y-6">
          <Skeleton className="h-64 w-full rounded-3xl" />
          <Skeleton className="h-56 w-full rounded-3xl" />
        </div>
      </div>
    </div>
  );
}

function HealthRecordsContent() {
  const searchParams = useSearchParams();
  const queryPetId = searchParams.get("petId");

  const {
    profile,
    isVet,
    scopedPets,
    allOwners,
    store,
    loading,
    addHealthEntry,
    addWeightLog,
  } = useExpert();

  const {
    selectedPetId,
    setSelectedPetId,
    selectedPet,
    petHealthEntries,
    petMedicalRecords,
    latestWeightKg,
    weightDeltaKg,
    weightPoints,
    upcomingRemindersCount,
  } = usePetHealthRecords(scopedPets, store, queryPetId);

  // Modal state for Health Entry / Clinical Note
  const [showNoteModal, setShowNoteModal] = useState(false);

  const selectedOwner = useMemo(
    () =>
      selectedPet
        ? allOwners.find((o) => o.id === selectedPet.ownerId) ?? null
        : null,
    [allOwners, selectedPet]
  );

  const petPrescriptions = useMemo(
    () =>
      store.prescriptions
        .filter((rx) => rx.petId === selectedPetId)
        .sort(
          (a, b) =>
            b.issuedAt.localeCompare(a.issuedAt) || Number(b.id) - Number(a.id)
        ),
    [store.prescriptions, selectedPetId]
  );

  // Submit Health Entry (Follow-up / Vaccine / Deworming)
  const handleSaveServiceNote = async (payload: {
    kind: "service_note" | "vaccine" | "deworm";
    title: string;
    detail: string;
    performedDate?: string;
    nextDueDate?: string;
  }) => {
    const res = await addHealthEntry({
      id: `he-${Date.now()}`,
      petId: selectedPetId,
      kind: payload.kind,
      date: payload.performedDate || getTodayLocalIso(),
      performedDate: payload.performedDate || getTodayLocalIso(),
      nextDueDate: payload.nextDueDate || undefined,
      title: payload.title,
      detail: payload.detail,
      authorName: profile.fullName,
    });
    if (res.ok) {
      setShowNoteModal(false);
    }
    return res.ok;
  };

  const handleQuickAddWeight = (weightKg: number) => {
    if (!selectedPetId) return;
    addWeightLog({
      petId: selectedPetId,
      date: getTodayLocalIso(),
      weightKg,
    });
  };

  if (loading && scopedPets.length === 0) {
    return <HealthRecordsSkeleton />;
  }

  if (scopedPets.length === 0) {
    return (
      <div className="p-12 rounded-3xl border border-dashed border-[#EBCFC6] dark:border-border bg-white/80 dark:bg-card/70 flex flex-col items-center justify-center text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#FFF4E8] dark:bg-muted text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center">
          <FileHeart className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md">
          <h2 className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
            Chưa có hồ sơ thú cưng trong phạm vi phụ trách
          </h2>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground leading-relaxed">
            Chưa có thú cưng nào được gán hoặc đã hoàn thành lịch khám với chuyên viên để mở sổ sức khỏe điện tử.
          </p>
        </div>
        <Link
          href={ROUTES.EXPERT_APPOINTMENTS}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#6B1F2E] text-white hover:bg-[#521723] transition-colors"
        >
          <span>Xem danh sách ca khám</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="space-y-0.5 min-w-0">
          <h1 className="text-2xl font-extrabold font-heading text-[#6B1F2E] dark:text-foreground tracking-tight">
            Sổ Sức Khỏe &amp; Bệnh Án Thú Cưng
          </h1>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground">
            Lịch sử tiêm chủng, tẩy giun, hồ sơ bệnh án lâm sàng và theo dõi cân nặng định kỳ.
          </p>
        </div>

        {/* Action Buttons [Chỉ Bác sĩ] */}
        {isVet && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setShowNoteModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-zinc-200/90 dark:border-border bg-white dark:bg-card text-zinc-800 dark:text-foreground/90 hover:bg-zinc-50 dark:hover:bg-muted transition-colors cursor-pointer shadow-2xs"
            >
              <FileText className="w-3.5 h-3.5 text-zinc-500 dark:text-muted-foreground" />
              <span>Thêm ghi chú theo dõi</span>
            </button>

            <Link
              href={
                selectedPet
                  ? `${ROUTES.EXPERT_HEALTH_RECORDS_NEW}?petId=${selectedPet.id}`
                  : ROUTES.EXPERT_HEALTH_RECORDS_NEW
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-[#6B1F2E]/35 dark:border-[#FF7F6B]/40 bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-[#6B1F2E]/5 dark:hover:bg-[#FF7F6B]/10 transition-colors cursor-pointer shadow-2xs"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Ghi bệnh án khám bệnh</span>
            </Link>

            {selectedPet && (
              <Link
                href={`${ROUTES.EXPERT_PRESCRIPTIONS_NEW}?petId=${selectedPet.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#6B1F2E] text-white hover:bg-[#521723] transition-colors cursor-pointer shadow-sm shadow-[#6B1F2E]/25"
              >
                <Pill className="w-3.5 h-3.5 text-[#FF7F6B]" />
                <span>Kê đơn thuốc cho {selectedPet.name}</span>
              </Link>
            )}
          </div>
        )}
      </header>

      {/* 1. Compact Searchable Pet Selector Bar */}
      <PetSelectorBar
        pets={scopedPets}
        owners={allOwners}
        selectedPetId={selectedPetId}
        onSelect={setSelectedPetId}
      />

      {selectedPet && (
        <>
          {/* 2. Prominent Clinical Hero Card (Hồ sơ & Cảnh báo Dị ứng trên cùng) */}
          <PetClinicalHeroCard
            pet={selectedPet}
            owner={selectedOwner}
            latestWeightKg={latestWeightKg}
            weightDeltaKg={weightDeltaKg}
            medicalRecordsCount={petMedicalRecords.length}
            prescriptionsCount={petPrescriptions.length}
            healthEntriesCount={petHealthEntries.length}
            upcomingRemindersCount={upcomingRemindersCount}
          />

          {/* 3. Main 12-Col Clinical Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (8 cols): Bệnh án lâm sàng & Nhật ký chăm sóc */}
            <div className="lg:col-span-8 space-y-6">
              <ClinicalRecordCard
                petId={selectedPet.id}
                petName={selectedPet.name}
                records={petMedicalRecords}
                prescriptions={petPrescriptions}
              />

              <HealthCareTimeline
                key={selectedPet.id}
                entries={petHealthEntries}
                petName={selectedPet.name}
                onAddNote={isVet ? () => setShowNoteModal(true) : undefined}
              />
            </div>

            {/* Right Column (4 cols, sticky): Biểu đồ cân nặng & Lưu ý lâm sàng */}
            <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20">
              <PetWeightTracker
                key={selectedPet.id}
                currentWeight={latestWeightKg}
                weightDeltaKg={weightDeltaKg}
                points={weightPoints}
                onAddWeight={isVet ? handleQuickAddWeight : undefined}
              />

              <PetSafetySidebarCard
                pet={selectedPet}
                owner={selectedOwner}
                healthEntries={petHealthEntries}
                medicalRecords={petMedicalRecords}
              />
            </aside>
          </div>
        </>
      )}

      {/* Modal Thêm Ghi Chú Dịch Vụ */}
      <ServiceNoteModal
        petName={selectedPet?.name || "bé cưng"}
        isOpen={showNoteModal}
        onClose={() => setShowNoteModal(false)}
        onSave={handleSaveServiceNote}
      />
    </div>
  );
}

export default function ExpertHealthRecordsPage() {
  return (
    <VetRouteGuard>
      <Suspense fallback={<HealthRecordsSkeleton />}>
        <HealthRecordsContent />
      </Suspense>
    </VetRouteGuard>
  );
}
