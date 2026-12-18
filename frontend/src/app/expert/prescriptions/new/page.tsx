"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Pill, ShieldCheck } from "lucide-react";
import { useExpert } from "@/components/expert/ExpertProvider";
import { VetRouteGuard } from "@/components/expert/VetOnly";
import { ClinicalWorkflowHeader } from "@/components/expert/ClinicalWorkflowHeader";
import { usePrescriptionForm } from "@/hooks/expert/usePrescriptionForm";
import { PharmacyCatalogPanel } from "@/components/expert/prescriptions/PharmacyCatalogPanel";
import { InteractiveRxPad } from "@/components/expert/prescriptions/InteractiveRxPad";
import { ROUTES } from "@/constants/config.constant";

function NewPrescriptionWorkstationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryApptId = searchParams.get("appointmentId");
  const queryPetId = searchParams.get("petId");
  const queryMedicalRecordId = searchParams.get("medicalRecordId");
  const fromExam = searchParams.get("fromExam") === "1";

  const { profile, allPets, allOwners, store } = useExpert();

  const {
    selectedPetId,
    setSelectedPetId,
    selectedApptId,
    setSelectedApptId,
    diagnosis,
    setDiagnosis,
    severity,
    setSeverity,
    refillsAllowed,
    setRefillsAllowed,
    refillInstruction,
    setRefillInstruction,
    note,
    setNote,
    lines,
    handleAddLine,
    handleAddMedicineFromCatalog,
    handleRemoveLine,
    handleUpdateLine,
    loading,
    pet,
    owner,
    latestMedicalRecord,
    applyLatestMedicalRecord,
    handleSubmit,
  } = usePrescriptionForm(
    {
      appointmentId: queryApptId,
      petId: queryPetId,
      medicalRecordId: queryMedicalRecordId,
      autoApplyLatestRecord: fromExam,
    },
    () => {
      router.push(
        selectedPetId
          ? `${ROUTES.EXPERT_HEALTH_RECORDS}?petId=${selectedPetId}`
          : ROUTES.EXPERT_PRESCRIPTIONS
      );
    }
  );

  return (
    <div className="space-y-4 pb-8">
      {/* Compact Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="space-y-1">
          <Link
            href={ROUTES.EXPERT_PRESCRIPTIONS}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại Danh sách đơn thuốc</span>
          </Link>

          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold font-heading text-zinc-900 dark:text-zinc-100">
              Kê Đơn Thuốc Điện Tử
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
              <Pill className="w-3 h-3" />
              <span>Quầy Dược Nội Bộ</span>
            </span>
          </div>
        </div>

        {/* Compact CCHN Pill */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-zinc-200/80 dark:border-border bg-white dark:bg-card text-xs text-zinc-700 dark:text-zinc-300 self-start sm:self-auto shadow-2xs">
          <ShieldCheck className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
          <span className="text-[11px] text-zinc-500 dark:text-muted-foreground">
            CCHN:
          </span>
          <span className="font-mono font-bold text-zinc-900 dark:text-foreground">
            {profile.licenseNumber || "CCHN-TY-2019-0842"}
          </span>
        </div>
      </div>

      {/* Shared 2-Stage Stepper + Patient Strip */}
      <ClinicalWorkflowHeader
        activeStage="prescription"
        pets={allPets}
        owners={allOwners}
        appointments={store.appointments}
        selectedPetId={selectedPetId}
        onSelectPet={setSelectedPetId}
        selectedApptId={selectedApptId}
        onSelectAppt={setSelectedApptId}
      />

      {/* 5/7 Split Layout: Left = Pharmacy Catalog | Right = Prescription Pad */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <PharmacyCatalogPanel
            selectedPet={pet}
            lines={lines}
            onAddMedicine={handleAddMedicineFromCatalog}
          />
        </div>

        <div className="lg:col-span-7">
          <InteractiveRxPad
            profile={profile}
            pet={pet}
            owner={owner}
            latestMedicalRecord={latestMedicalRecord}
            onApplyLatestRecord={applyLatestMedicalRecord}
            diagnosis={diagnosis}
            onChangeDiagnosis={setDiagnosis}
            severity={severity}
            onChangeSeverity={setSeverity}
            refillsAllowed={refillsAllowed}
            onChangeRefills={setRefillsAllowed}
            refillInstruction={refillInstruction}
            onChangeRefillInstruction={setRefillInstruction}
            lines={lines}
            onAddLine={handleAddLine}
            onRemoveLine={handleRemoveLine}
            onUpdateLine={handleUpdateLine}
            note={note}
            onChangeNote={setNote}
            loading={loading}
            onSubmit={handleSubmit}
            onCancel={() => router.push(ROUTES.EXPERT_PRESCRIPTIONS)}
          />
        </div>
      </div>
    </div>
  );
}

export default function NewPrescriptionPage() {
  return (
    <VetRouteGuard>
      <Suspense
        fallback={
          <div className="p-8 text-center text-xs text-zinc-400">
            Đang mở quầy dược &amp; tờ đơn thuốc điện tử...
          </div>
        }
      >
        <NewPrescriptionWorkstationContent />
      </Suspense>
    </VetRouteGuard>
  );
}
