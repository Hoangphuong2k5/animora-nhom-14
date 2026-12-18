"use client";

import { useState, useMemo } from "react";
import {
  DiseaseSeverity,
  ExpertAppointment,
  PrescriptionLine,
} from "@/types/expert.type";
import { useExpert } from "@/components/expert/ExpertProvider";
import { useLivePrescriptionCatalog } from "@/hooks/expert/useLivePrescriptionCatalog";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { getMedicinePrescriptionPresets } from "@/utils/prescriptionPresets";
import { toast } from "sonner";

export interface UsePrescriptionFormInit {
  appointmentId?: string | null;
  petId?: string | null;
  medicalRecordId?: string | null;
  autoApplyLatestRecord?: boolean;
}

export function usePrescriptionForm(
  initialAppointmentOrInit?: ExpertAppointment | UsePrescriptionFormInit | null,
  onSuccess?: () => void
) {
  const { profile, allPets, allOwners, store, addPrescription } = useExpert();
  const liveCatalog = useLivePrescriptionCatalog(profile.id);

  const queryMedicalRecordId =
    initialAppointmentOrInit && !("code" in initialAppointmentOrInit)
      ? initialAppointmentOrInit.medicalRecordId || ""
      : "";

  // Resolve initial appointment & petId from either ExpertAppointment or UsePrescriptionFormInit
  const resolvedInit = useMemo(() => {
    if (!initialAppointmentOrInit) {
      return {
        petId: store.appointments[0]?.petId || allPets[0]?.id || "",
        appointmentId: "",
      };
    }
    if ("code" in initialAppointmentOrInit) {
      return {
        petId: initialAppointmentOrInit.petId,
        appointmentId: initialAppointmentOrInit.id,
      };
    }
    const queryApptId = initialAppointmentOrInit.appointmentId || "";
    const matchedAppt = queryApptId
      ? store.appointments.find((a) => a.id === queryApptId)
      : undefined;
    const matchedMr = initialAppointmentOrInit.medicalRecordId
      ? store.medicalRecords.find((r) => r.id === initialAppointmentOrInit.medicalRecordId)
      : undefined;
    const queryPetId =
      initialAppointmentOrInit.petId ||
      matchedAppt?.petId ||
      matchedMr?.petId ||
      store.appointments[0]?.petId ||
      allPets[0]?.id ||
      "";
    return {
      petId: queryPetId,
      appointmentId: matchedAppt?.id || matchedMr?.appointmentId || "",
    };
  }, [initialAppointmentOrInit, store.appointments, store.medicalRecords, allPets]);

  const [manualPetId, setManualPetId] = useState<string | null>(null);
  const [manualApptId, setManualApptId] = useState<string | null>(null);

  const selectedPetId = manualPetId ?? resolvedInit.petId;
  const selectedApptId = manualApptId ?? resolvedInit.appointmentId;

  const pet = allPets.find((p) => p.id === selectedPetId);
  const owner = pet ? allOwners.find((o) => o.id === pet.ownerId) : null;

  // Bệnh án SOAP liên kết (ưu tiên đúng medicalRecordId từ Chặng 1 -> đúng appointmentId -> mới nhất của bé)
  const latestMedicalRecord = useMemo(() => {
    if (!selectedPetId) return undefined;
    const records = store.medicalRecords.filter((r) => r.petId === selectedPetId);
    if (records.length === 0) return undefined;
    if (queryMedicalRecordId && manualPetId === null && manualApptId === null) {
      const exactMr = records.find((r) => r.id === queryMedicalRecordId);
      if (exactMr) return exactMr;
    }
    if (selectedApptId) {
      const apptRecord = records.find((r) => r.appointmentId === selectedApptId);
      if (apptRecord) return apptRecord;
    }
    return [...records].sort(
      (a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id)
    )[0];
  }, [
    selectedPetId,
    selectedApptId,
    queryMedicalRecordId,
    manualPetId,
    manualApptId,
    store.medicalRecords,
  ]);

  const effectiveMedicalRecordId =
    latestMedicalRecord?.id ||
    (queryMedicalRecordId && manualPetId === null && manualApptId === null
      ? queryMedicalRecordId
      : "");

  const [diagnosisOverride, setDiagnosisOverride] = useState<string | null>(null);
  const [severityOverride, setSeverityOverride] = useState<DiseaseSeverity | null>(null);
  const [refillsOverride, setRefillsOverride] = useState<number | null>(null);
  const [refillInstruction, setRefillInstruction] = useState<string>("");
  const [noteOverride, setNoteOverride] = useState<string | null>(null);

  const isLockedSevereBySoap = latestMedicalRecord?.severity === "severe";

  const diagnosis = diagnosisOverride ?? latestMedicalRecord?.diagnosis ?? "";
  const severity: DiseaseSeverity = isLockedSevereBySoap
    ? "severe"
    : severityOverride ?? latestMedicalRecord?.severity ?? "mild";
  const refillsAllowed = isLockedSevereBySoap
    ? 0
    : refillsOverride ?? (severity === "severe" ? 0 : 1);
  const note = noteOverride ?? latestMedicalRecord?.note ?? "";

  const setDiagnosis = (val: string) => setDiagnosisOverride(val);
  const setSeverity = (val: DiseaseSeverity) => {
    if (isLockedSevereBySoap && val === "mild") {
      toast.info(
        "Bệnh án SOAP đã phân loại Bệnh nặng (SEVERE), hệ thống tự động khóa 0 lượt mua lại Online."
      );
      return;
    }
    setSeverityOverride(val);
    if (val === "severe") setRefillsOverride(0);
  };
  const setRefillsAllowed = (val: number) =>
    setRefillsOverride(
      isLockedSevereBySoap ? 0 : Math.max(0, Math.min(10, Math.floor(Number.isFinite(val) ? val : 0)))
    );
  const setNote = (val: string) => setNoteOverride(val);

  const [lines, setLines] = useState<PrescriptionLine[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSelectPet = (newPetId: string) => {
    setManualPetId(newPetId);
    setDiagnosisOverride(null);
    setSeverityOverride(null);
    setRefillsOverride(null);
    setNoteOverride(null);
    if (selectedApptId) {
      const currentAppt = store.appointments.find((a) => a.id === selectedApptId);
      if (currentAppt && currentAppt.petId !== newPetId) {
        setManualApptId("");
      }
    }
  };

  const handleSelectAppt = (newApptId: string) => {
    setManualApptId(newApptId);
    setDiagnosisOverride(null);
    setSeverityOverride(null);
    setRefillsOverride(null);
    setNoteOverride(null);
    if (newApptId) {
      const matched = store.appointments.find((a) => a.id === newApptId);
      if (matched && matched.petId !== selectedPetId) {
        setManualPetId(matched.petId);
      }
    }
  };

  const applyLatestMedicalRecord = () => {
    if (!latestMedicalRecord) return;
    setDiagnosisOverride(latestMedicalRecord.diagnosis);
    setSeverityOverride(latestMedicalRecord.severity);
    setRefillsOverride(latestMedicalRecord.severity === "severe" ? 0 : 1);
    if (latestMedicalRecord.note) {
      setNoteOverride(latestMedicalRecord.note);
    }
    toast.success("Đã nạp thông tin chẩn đoán từ bệnh án gần nhất!");
  };

  const handleAddLine = () => {
    const usedIds = new Set(lines.map((l) => l.medicineId));
    const defaultMed =
      liveCatalog.find((m) => m.stock > 0 && !usedIds.has(m.id)) ||
      liveCatalog.find((m) => m.stock > 0) ||
      liveCatalog[0];
    if (!defaultMed) {
      toast.error("Danh mục thuốc từ máy chủ đang trống hoặc đang tải.");
      return;
    }
    if (usedIds.has(defaultMed.id)) {
      toast.info("Tất cả thuốc còn tồn kho trong danh mục đã nằm trên đơn thuốc.");
      return;
    }
    const presets = getMedicinePrescriptionPresets(defaultMed);
    setLines((prev) => [
      ...prev,
      {
        medicineId: defaultMed.id,
        medicineName: defaultMed.name,
        unit: defaultMed.unit,
        unitPrice: defaultMed.price,
        quantity: presets.defaultQuantity,
        dosage: presets.defaultDosage,
        days: presets.defaultDays,
        instruction: presets.defaultInstruction,
      },
    ]);
  };

  const handleAddMedicineFromCatalog = (medicineId: string) => {
    const med = liveCatalog.find((m) => m.id === medicineId);
    if (!med) return;
    if (med.stock <= 0) {
      toast.error(`Thuốc "${med.name}" hiện đã hết tồn kho trong Kho thuốc chung!`);
      return;
    }

    const alreadyExists = lines.some((l) => l.medicineId === medicineId);
    if (alreadyExists) {
      toast.info(`"${med.name}" đã có sẵn trong tờ đơn thuốc bên phải!`);
      return;
    }

    const presets = getMedicinePrescriptionPresets(med);

    setLines((prev) => [
      ...prev,
      {
        medicineId: med.id,
        medicineName: med.name,
        unit: med.unit,
        unitPrice: med.price,
        quantity: presets.defaultQuantity,
        dosage: presets.defaultDosage,
        days: presets.defaultDays,
        instruction: presets.defaultInstruction,
      },
    ]);
    toast.success(`Đã thêm "${med.name}" vào tờ đơn thuốc ℞`);
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateLine = (idx: number, patch: Partial<PrescriptionLine>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const isSwitchingMedicine =
          Boolean(patch.medicineId) && patch.medicineId !== l.medicineId;
        const nextMed = isSwitchingMedicine
          ? liveCatalog.find((m) => m.id === patch.medicineId)
          : undefined;
        const nextPresets = nextMed
          ? getMedicinePrescriptionPresets(nextMed)
          : undefined;
        return {
          ...l,
          ...patch,
          ...(nextMed && nextPresets
            ? {
                medicineName: nextMed.name,
                unit: nextMed.unit,
                unitPrice: nextMed.price,
                quantity: patch.quantity ?? nextPresets.defaultQuantity,
                dosage: patch.dosage ?? nextPresets.defaultDosage,
                days: patch.days ?? nextPresets.defaultDays,
                instruction: patch.instruction ?? nextPresets.defaultInstruction,
              }
            : {}),
        };
      })
    );
  };

  const handleSubmit = async () => {
    if (!pet || !owner) {
      toast.error("Vui lòng chọn thú cưng và chủ nuôi!");
      return;
    }
    if (!effectiveMedicalRecordId) {
      toast.error(
        "Bé chưa có Bệnh án SOAP cho ca khám này. Vui lòng hoàn tất Chặng 1 (Ghi Bệnh án SOAP) trước khi kê đơn thuốc!"
      );
      return;
    }
    if (!diagnosis.trim()) {
      toast.error("Vui lòng nhập chẩn đoán xác định bệnh!");
      return;
    }
    if (lines.length === 0) {
      toast.error("Vui lòng thêm ít nhất 1 loại thuốc vào đơn!");
      return;
    }
    if (lines.some((l) => !l.dosage.trim() || !l.instruction.trim())) {
      toast.error("Vui lòng nhập đầy đủ liều dùng và hướng dẫn sử dụng cho tất cả thuốc!");
      return;
    }
    const seenIds = new Set<string>();
    for (const l of lines) {
      if (seenIds.has(l.medicineId)) {
        toast.error("Đơn thuốc bị trùng sản phẩm. Vui lòng gộp số lượng trên 1 dòng duy nhất!");
        return;
      }
      seenIds.add(l.medicineId);
      const qty = Math.max(1, Math.round(Number(l.quantity ?? 1) || 1));
      const m = liveCatalog.find((item) => item.id === l.medicineId);
      if (!m || m.stock <= 0) {
        toast.error(`Thuốc "${m?.name || l.medicineName || l.medicineId}" hiện đã hết tồn kho!`);
        return;
      }
      if (qty > m.stock) {
        toast.error(
          `Thuốc "${m.name}" chỉ còn ${m.stock} ${m.unit} trong kho (đang kê ${qty} ${m.unit}).`
        );
        return;
      }
    }

    setLoading(true);
    try {
      const normalizedLines: PrescriptionLine[] = lines.map((l) => ({
        ...l,
        quantity: Math.max(1, Math.round(Number(l.quantity ?? 1) || 1)),
        days: Math.max(1, Math.round(Number(l.days ?? 5) || 5)),
        dosage: l.dosage.trim(),
        instruction: l.instruction.trim(),
      }));

      const res = await addPrescription({
        id: "",
        code: "",
        expertId: profile.id,
        petId: pet.id,
        ownerId: owner.id,
        appointmentId: selectedApptId || latestMedicalRecord?.appointmentId || undefined,
        medicalRecordId: effectiveMedicalRecordId,
        issuedAt: getTodayLocalIso(),
        diagnosis: diagnosis.trim(),
        severity,
        refillsAllowed: severity === "severe" ? 0 : refillsAllowed,
        refillInstruction: refillInstruction.trim() || undefined,
        refillsUsed: 0,
        refillLog: [],
        lines: normalizedLines,
        note: note.trim() || undefined,
      });

      if (res.ok) {
        onSuccess?.();
      }
    } finally {
      setLoading(false);
    }
  };

  return {
    selectedPetId,
    setSelectedPetId: handleSelectPet,
    selectedApptId,
    setSelectedApptId: handleSelectAppt,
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
  };
}
