"use client";

import React, { useState, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, ShieldCheck, Stethoscope } from "lucide-react";
import { useExpert } from "@/components/expert/ExpertProvider";
import { VetRouteGuard } from "@/components/expert/VetOnly";
import { ClinicalWorkflowHeader } from "@/components/expert/ClinicalWorkflowHeader";
import { ExamVitalsAndSymptomsCard } from "@/components/expert/health-records/ExamVitalsAndSymptomsCard";
import { ExamFollowUpScheduleCard } from "@/components/expert/health-records/ExamFollowUpScheduleCard";
import { ExamHistoryReferenceSidebar } from "@/components/expert/health-records/ExamHistoryReferenceSidebar";
import { DiseaseSeverity, ExpertAppointment } from "@/types/expert.type";
import { ROUTES } from "@/constants/config.constant";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { toast } from "sonner";

function pickBestAppointmentForPet(
  appointments: ExpertAppointment[],
  petId: string,
  existingRecordApptIds: Set<string>
): string {
  if (!petId) return "";
  const petAppts = appointments.filter(
    (a) => a.petId === petId && a.status !== "cancelled"
  );
  if (petAppts.length === 0) return "";
  const inProgress = petAppts.find((a) => a.status === "in_progress");
  if (inProgress) return inProgress.id;
  const upcomingNoRecord = petAppts.find(
    (a) => a.status === "upcoming" && !existingRecordApptIds.has(a.id)
  );
  if (upcomingNoRecord) return upcomingNoRecord.id;
  const upcoming = petAppts.find((a) => a.status === "upcoming");
  if (upcoming) return upcoming.id;
  const completedNoRecord = petAppts.find(
    (a) => a.status === "completed" && !existingRecordApptIds.has(a.id)
  );
  if (completedNoRecord) return completedNoRecord.id;
  return [...petAppts].sort((a, b) => b.startAt.localeCompare(a.startAt))[0]?.id || "";
}

function NewClinicalExamRecordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryApptId = searchParams.get("appointmentId") || "";
  const queryPetId = searchParams.get("petId") || "";

  const {
    profile,
    allPets,
    allOwners,
    store,
    addMedicalRecord,
    updateMedicalRecord,
  } = useExpert();

  const existingRecordApptIds = useMemo(
    () =>
      new Set(
        store.medicalRecords
          .map((r) => r.appointmentId)
          .filter((id): id is string => Boolean(id))
      ),
    [store.medicalRecords]
  );

  const matchedQueryAppt = useMemo(
    () =>
      queryApptId
        ? store.appointments.find((a) => a.id === queryApptId)
        : undefined,
    [queryApptId, store.appointments]
  );

  const resolvedDefaultPetId =
    queryPetId ||
    matchedQueryAppt?.petId ||
    store.appointments[0]?.petId ||
    allPets[0]?.id ||
    "";

  const [manualPetId, setManualPetId] = useState<string | null>(null);
  const [manualApptId, setManualApptId] = useState<string | null>(null);

  const selectedPetId = manualPetId ?? resolvedDefaultPetId;
  const autoApptId = useMemo(() => {
    if (matchedQueryAppt && matchedQueryAppt.petId === selectedPetId) {
      return matchedQueryAppt.id;
    }
    return pickBestAppointmentForPet(
      store.appointments,
      selectedPetId,
      existingRecordApptIds
    );
  }, [matchedQueryAppt, selectedPetId, store.appointments, existingRecordApptIds]);

  const selectedApptId = manualApptId !== null ? manualApptId : autoApptId;

  const pet = useMemo(
    () => allPets.find((p) => p.id === selectedPetId),
    [allPets, selectedPetId]
  );
  const owner = useMemo(
    () => (pet ? allOwners.find((o) => o.id === pet.ownerId) : null),
    [pet, allOwners]
  );
  const selectedAppt = useMemo(
    () => store.appointments.find((a) => a.id === selectedApptId),
    [store.appointments, selectedApptId]
  );

  // Kiểm tra xem lịch hẹn đang chọn đã có Bệnh án SOAP trong SQL Server chưa (nếu có -> chế độ Cập nhật thay vì lỗi 409)
  const existingRecordForAppt = useMemo(() => {
    if (!selectedApptId) return undefined;
    return store.medicalRecords.find((r) => r.appointmentId === selectedApptId);
  }, [store.medicalRecords, selectedApptId]);

  const formScopeKey = `${selectedApptId || "none"}::${existingRecordForAppt?.id || "new"}`;
  const linkedSchedules = useMemo(
    () =>
      existingRecordForAppt
        ? store.healthEntries.filter((h) => h.medicalRecordId === existingRecordForAppt.id)
        : [],
    [existingRecordForAppt, store.healthEntries]
  );

  const defaultFormValues = useMemo(() => {
    if (existingRecordForAppt) {
      const vac = linkedSchedules.find((h) => h.kind === "vaccine");
      const dew = linkedSchedules.find((h) => h.kind === "deworm");
      return {
        weightKg: existingRecordForAppt.weightKg ?? pet?.weightKg ?? 5.0,
        temperatureC: existingRecordForAppt.temperatureC || 38.5,
        symptoms: existingRecordForAppt.symptoms || "",
        diagnosis: existingRecordForAppt.diagnosis || "",
        severity: (existingRecordForAppt.severity || "mild") as DiseaseSeverity,
        note: existingRecordForAppt.note || "",
        revisitDate: existingRecordForAppt.revisitDate || "",
        nextVaccineDate: vac?.nextDueDate || "",
        nextDewormDate: dew?.nextDueDate || "",
      };
    }
    return {
      weightKg: pet?.weightKg ?? 5.0,
      temperatureC: 38.5,
      symptoms: selectedAppt?.customerNote || "",
      diagnosis: "",
      severity: "mild" as DiseaseSeverity,
      note: "",
      revisitDate: "",
      nextVaccineDate: "",
      nextDewormDate: "",
    };
  }, [existingRecordForAppt, linkedSchedules, pet?.weightKg, selectedAppt?.customerNote]);

  const [draftState, setDraftState] = useState<{
    scopeKey: string;
    patch: Partial<typeof defaultFormValues>;
  }>({ scopeKey: "", patch: {} });

  const activePatch = draftState.scopeKey === formScopeKey ? draftState.patch : {};
  const weightKg = activePatch.weightKg ?? defaultFormValues.weightKg;
  const temperatureC = activePatch.temperatureC ?? defaultFormValues.temperatureC;
  const symptoms = activePatch.symptoms ?? defaultFormValues.symptoms;
  const diagnosis = activePatch.diagnosis ?? defaultFormValues.diagnosis;
  const severity = activePatch.severity ?? defaultFormValues.severity;
  const note = activePatch.note ?? defaultFormValues.note;
  const revisitDate = activePatch.revisitDate ?? defaultFormValues.revisitDate;
  const nextVaccineDate = activePatch.nextVaccineDate ?? defaultFormValues.nextVaccineDate;
  const nextDewormDate = activePatch.nextDewormDate ?? defaultFormValues.nextDewormDate;

  const updateField = <K extends keyof typeof defaultFormValues>(
    field: K,
    value: (typeof defaultFormValues)[K]
  ) => {
    setDraftState((prev) => ({
      scopeKey: formScopeKey,
      patch: prev.scopeKey === formScopeKey ? { ...prev.patch, [field]: value } : { [field]: value },
    }));
  };

  const setWeightKg = (val: number) => updateField("weightKg", val);
  const setTemperatureC = (val: number) => updateField("temperatureC", val);
  const setSymptoms = (val: string) => updateField("symptoms", val);
  const setDiagnosis = (val: string) => updateField("diagnosis", val);
  const setSeverity = (val: DiseaseSeverity) => updateField("severity", val);
  const setNote = (val: string) => updateField("note", val);
  const setRevisitDate = (val: string) => updateField("revisitDate", val);
  const setNextVaccineDate = (val: string) => updateField("nextVaccineDate", val);
  const setNextDewormDate = (val: string) => updateField("nextDewormDate", val);
  const [loading, setLoading] = useState<boolean>(false);

  const handleSelectPet = (newPetId: string) => {
    setManualPetId(newPetId);
    const nextAppt = pickBestAppointmentForPet(
      store.appointments,
      newPetId,
      existingRecordApptIds
    );
    setManualApptId(nextAppt);
  };

  const handleSelectAppt = (newApptId: string) => {
    setManualApptId(newApptId);
    if (newApptId) {
      const matched = store.appointments.find((a) => a.id === newApptId);
      if (matched && matched.petId !== selectedPetId) {
        setManualPetId(matched.petId);
      }
    }
  };

  const petMedicalRecords = useMemo(
    () =>
      store.medicalRecords
        .filter((r) => r.petId === selectedPetId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [store.medicalRecords, selectedPetId]
  );

  const petHealthEntries = useMemo(
    () =>
      store.healthEntries
        .filter((h) => h.petId === selectedPetId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [store.healthEntries, selectedPetId]
  );

  const handleSaveRecord = async (prescribeNext: boolean) => {
    if (!selectedPetId || !pet) {
      toast.error("Vui lòng chọn thú cưng cần khám!");
      return;
    }
    if (!selectedApptId) {
      toast.error(
        "Vui lòng chọn một Ca khám thú y liên kết ở thanh phía trên trước khi lưu Bệnh án SOAP!"
      );
      return;
    }
    if (!symptoms.trim()) {
      toast.error("Vui lòng nhập triệu chứng lâm sàng ghi nhận!");
      return;
    }
    if (diagnosis.trim().length < 2) {
      toast.error("Vui lòng nhập kết luận chẩn đoán bệnh án (tối thiểu 2 ký tự)!");
      return;
    }
    if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 200) {
      toast.error("Cân nặng thực tế phải lớn hơn 0 và nhỏ hơn 200 kg!");
      return;
    }
    if (!Number.isFinite(temperatureC) || temperatureC < 30 || temperatureC > 45) {
      toast.error("Thân nhiệt đo được phải nằm trong khoảng 30.0°C – 45.0°C!");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        id: existingRecordForAppt?.id || "",
        petId: selectedPetId,
        appointmentId: selectedApptId,
        expertId: profile.id,
        date: getTodayLocalIso(),
        symptoms: symptoms.trim(),
        diagnosis: diagnosis.trim(),
        severity,
        weightKg,
        temperatureC,
        note: note.trim(),
        planTreatment: note.trim(),
        doctorAdvice: note.trim(),
        revisitDate: revisitDate || undefined,
        nextVaccineDate: nextVaccineDate || undefined,
        nextDewormDate: nextDewormDate || undefined,
      };

      const res = existingRecordForAppt
        ? await updateMedicalRecord(existingRecordForAppt.id, payload)
        : await addMedicalRecord(payload);

      if (!res.ok) {
        return;
      }

      const savedRecordId = res.data?.medical_record_id
        ? String(res.data.medical_record_id)
        : existingRecordForAppt?.id || "";

      if (prescribeNext) {
        const query = new URLSearchParams();
        query.set("petId", selectedPetId);
        if (selectedApptId) query.set("appointmentId", selectedApptId);
        if (savedRecordId) query.set("medicalRecordId", savedRecordId);
        query.set("fromExam", "1");
        router.push(`${ROUTES.EXPERT_PRESCRIPTIONS_NEW}?${query.toString()}`);
      } else {
        router.push(`${ROUTES.EXPERT_HEALTH_RECORDS}?petId=${selectedPetId}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Top Breadcrumb & Page Header (Warm Blush/Coral Clinical Chart Theme) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <Link
            href={
              selectedPetId
                ? `${ROUTES.EXPERT_HEALTH_RECORDS}?petId=${selectedPetId}`
                : ROUTES.EXPERT_HEALTH_RECORDS
            }
            className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 dark:text-[#E5BFC4]/80 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại Sổ sức khỏe &amp; Bệnh án</span>
          </Link>

          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-extrabold font-heading text-[#6B1F2E] dark:text-[#FFF4E8]">
              Phiếu Khám Lâm Sàng &amp; Ghi Bệnh Án (SOAP)
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border border-[#EBCFC6] dark:border-[#FF7F6B]/30 bg-[#FBE3E3] dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
              <Stethoscope className="w-3.5 h-3.5 text-[#FF7F6B]" />
              <span>{existingRecordForAppt ? "Chế độ Cập nhật SOAP" : "Lập Bệnh án Mới"}</span>
            </span>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border border-[#EBCFC6] dark:border-[#6E2E40] bg-[#FFF4E8]/85 dark:bg-[#4D1B2A]/60 text-xs text-[#3B1520] dark:text-[#FFF4E8] self-start sm:self-auto">
          <ShieldCheck className="w-4 h-4 text-[#FF7F6B] shrink-0" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B1F2E] dark:text-[#FF7F6B]">
              Bác sĩ khám lâm sàng
            </div>
            <div className="font-extrabold text-xs">
              {profile.fullName}
            </div>
          </div>
        </div>
      </div>

      {/* Shared 2-Stage Stepper + Compact 1-Row Patient Strip */}
      <ClinicalWorkflowHeader
        activeStage="exam"
        pets={allPets}
        owners={allOwners}
        appointments={store.appointments}
        selectedPetId={selectedPetId}
        onSelectPet={handleSelectPet}
        selectedApptId={selectedApptId}
        onSelectAppt={handleSelectAppt}
      />

      {/* Link Status Banner */}
      {!selectedApptId ? (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold">Chưa chọn Ca khám liên kết cho bệnh án SOAP</div>
            <p className="text-[11px] opacity-90 mt-0.5">
              Theo quy chuẩn y khoa Animora, mỗi phiếu khám SOAP gắn 1–1 với một lịch hẹn khám thú y. Vui lòng chọn mã lịch hẹn ở góc phải thanh bệnh nhân phía trên.
            </p>
          </div>
        </div>
      ) : existingRecordForAppt ? (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold">
              Ca khám {selectedAppt?.code} đã có Bệnh án {existingRecordForAppt.recordCode || `#${existingRecordForAppt.id}`}
            </div>
            <p className="text-[11px] opacity-90 mt-0.5">
              Thông tin bệnh án đã được nạp tự động. Khi bạn bấm Lưu, hệ thống sẽ cập nhật trực tiếp bệnh án này &amp; đồng bộ lại lịch nhắc tiêm/tẩy giun/tái khám trên Sổ sức khỏe.
            </p>
          </div>
        </div>
      ) : null}

      {/* 8/4 Clinical SOAP Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* Vital Signs Monitor + SOAP Assessment */}
          <ExamVitalsAndSymptomsCard
            weightKg={weightKg}
            referenceWeightKg={pet?.weightKg}
            onChangeWeight={setWeightKg}
            temperatureC={temperatureC}
            onChangeTemperature={setTemperatureC}
            customerBookingNote={selectedAppt?.customerNote}
            symptoms={symptoms}
            onChangeSymptoms={setSymptoms}
            diagnosis={diagnosis}
            onChangeDiagnosis={setDiagnosis}
            severity={severity}
            onChangeSeverity={setSeverity}
            note={note}
            onChangeNote={setNote}
          />

          {/* Follow-up & Preventive Care Schedule */}
          <ExamFollowUpScheduleCard
            revisitDate={revisitDate}
            onChangeRevisitDate={setRevisitDate}
            nextVaccineDate={nextVaccineDate}
            onChangeNextVaccineDate={setNextVaccineDate}
            nextDewormDate={nextDewormDate}
            onChangeNextDewormDate={setNextDewormDate}
          />
        </div>

        {/* Right Sticky Column: Past Medical Records & Submit Actions */}
        <div className="lg:col-span-4 lg:sticky lg:top-20">
          <ExamHistoryReferenceSidebar
            pet={pet}
            owner={owner}
            medicalRecords={petMedicalRecords}
            healthEntries={petHealthEntries}
            loading={loading}
            onSaveOnly={() => handleSaveRecord(false)}
            onSaveAndPrescribe={() => handleSaveRecord(true)}
            onCancel={() =>
              router.push(
                selectedPetId
                  ? `${ROUTES.EXPERT_HEALTH_RECORDS}?petId=${selectedPetId}`
                  : ROUTES.EXPERT_HEALTH_RECORDS
              )
            }
          />
        </div>
      </div>
    </div>
  );
}

export default function NewClinicalExamRecordPage() {
  return (
    <VetRouteGuard>
      <Suspense
        fallback={
          <div className="p-8 text-center text-xs text-zinc-400">
            Đang mở phiếu khám lâm sàng...
          </div>
        }
      >
        <NewClinicalExamRecordContent />
      </Suspense>
    </VetRouteGuard>
  );
}
