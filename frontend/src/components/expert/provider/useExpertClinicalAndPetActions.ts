"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import {
  addDoctorPetWeightLogApi,
  confirmDoctorPetNoteApi,
  createDoctorMedicalRecordApi,
  createDoctorPrescriptionApi,
  createPetHealthScheduleApi,
  updateDoctorMedicalRecordApi,
  updateDoctorPetMedicalApi,
  type DoctorHealthScheduleRow,
  type DoctorMedicalRecordRow,
  type DoctorPrescriptionRow,
} from "@/services/animora/clinicApi";
import type {
  ExpertPet,
  ExpertProfile,
  ExpertStoreState,
  HealthEntry,
  MedicalRecord,
  Prescription,
  WeightLog,
} from "@/types/expert.type";

export interface ClinicalActionResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

interface UseExpertClinicalAndPetActionsParams {
  profile: ExpertProfile;
  isVet: boolean;
  setStore: React.Dispatch<React.SetStateAction<ExpertStoreState>>;
  setPets: React.Dispatch<React.SetStateAction<ExpertPet[]>>;
  reload: () => Promise<void>;
}

export function useExpertClinicalAndPetActions({
  isVet,
  setStore,
  setPets,
  reload,
}: UseExpertClinicalAndPetActionsParams) {
  const addPrescription = useCallback(
    async (prescription: Prescription): Promise<ClinicalActionResult<DoctorPrescriptionRow>> => {
      if (!isVet) {
        const msg = "Quyền hạn bị từ chối: Nhân viên chăm sóc không có quyền kê đơn thuốc.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
      const medRecordId = Number(prescription.medicalRecordId);
      if (!Number.isFinite(medRecordId) || medRecordId <= 0) {
        const msg = "Cần lập Bệnh án SOAP trước khi kê đơn thuốc điện tử.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
      try {
        const mergedNotes = [
          prescription.note?.trim(),
          prescription.refillInstruction?.trim()
            ? `Hướng dẫn tái mua: ${prescription.refillInstruction.trim()}`
            : "",
        ]
          .filter(Boolean)
          .join("\n");

        const created = await createDoctorPrescriptionApi({
          medicalRecordId: medRecordId,
          maxRefills: prescription.severity === "severe" ? 0 : prescription.refillsAllowed ?? 0,
          notes: mergedNotes || undefined,
          items: (prescription.lines || []).map((item) => ({
            productId: Number(item.medicineId),
            quantity: Math.max(1, Math.round(Number(item.quantity ?? 1) || 1)),
            dosage: item.dosage?.trim() || "Theo chỉ định bác sĩ",
            durationDays: Number(item.days ?? 5) || undefined,
            instructions: item.instruction?.trim() || undefined,
          })),
        });
        await reload();
        toast.success(`Đã lưu & phát hành đơn thuốc ${created.prescription_code || ""} thành công!`);
        return { ok: true, data: created };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Không thể lưu đơn thuốc.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
    },
    [isVet, reload]
  );

  const addMedicalRecord = useCallback(
    async (record: MedicalRecord): Promise<ClinicalActionResult<DoctorMedicalRecordRow>> => {
      if (!isVet) {
        const msg = "Quyền hạn bị từ chối: Nhân viên chăm sóc không có quyền lập bệnh án.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
      const apptId = Number(record.appointmentId);
      if (!Number.isFinite(apptId) || apptId <= 0) {
        const msg = "Vui lòng chọn một ca khám hợp lệ của thú cưng để lưu Bệnh án SOAP.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
      try {
        const created = await createDoctorMedicalRecordApi({
          appointmentId: apptId,
          subjectiveSymptoms: record.symptoms?.trim() || "Khám lâm sàng",
          objectiveFindings: record.note?.trim() || "Đã kiểm tra tổng quát",
          actualWeightKg: Number(record.weightKg ?? 5.0),
          temperatureC: Number(record.temperatureC ?? 38.5),
          assessmentDiagnosis: record.diagnosis?.trim() || "Khám định kỳ",
          severityLevel: record.severity === "severe" ? "SEVERE" : "MILD",
          planTreatment: record.planTreatment?.trim() || record.note?.trim() || undefined,
          doctorAdvice: record.doctorAdvice?.trim() || record.note?.trim() || undefined,
          careNotesForStaff: record.note?.trim() || undefined,
          followUpDate: record.revisitDate || null,
          nextVaccineDate: record.nextVaccineDate || null,
          nextDewormDate: record.nextDewormDate || null,
        });
        await reload();
        toast.success(
          `Đã lưu bệnh án ${created.record_code || "SOAP"}, đồng bộ lịch nhắc & khóa cân nặng y tế!`
        );
        return { ok: true, data: created };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Không thể lập bệnh án SOAP.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
    },
    [isVet, reload]
  );

  const updateMedicalRecord = useCallback(
    async (
      recordId: string,
      record: Partial<MedicalRecord>
    ): Promise<ClinicalActionResult<DoctorMedicalRecordRow>> => {
      if (!isVet) {
        const msg = "Quyền hạn bị từ chối: Nhân viên chăm sóc không có quyền sửa bệnh án.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
      const numericId = Number(recordId);
      if (!Number.isFinite(numericId) || numericId <= 0) {
        const msg = "Mã bệnh án không hợp lệ để cập nhật.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
      try {
        const updated = await updateDoctorMedicalRecordApi(numericId, {
          subjectiveSymptoms: record.symptoms?.trim(),
          objectiveFindings: record.note?.trim(),
          actualWeightKg: record.weightKg !== undefined ? Number(record.weightKg) : undefined,
          temperatureC: record.temperatureC !== undefined ? Number(record.temperatureC) : undefined,
          assessmentDiagnosis: record.diagnosis?.trim(),
          severityLevel:
            record.severity !== undefined
              ? record.severity === "severe"
                ? "SEVERE"
                : "MILD"
              : undefined,
          planTreatment: record.planTreatment?.trim() || record.note?.trim(),
          doctorAdvice: record.doctorAdvice?.trim() || record.note?.trim(),
          careNotesForStaff: record.note?.trim(),
          followUpDate: record.revisitDate ?? null,
          nextVaccineDate: record.nextVaccineDate ?? null,
          nextDewormDate: record.nextDewormDate ?? null,
        });
        await reload();
        toast.success(`Đã cập nhật bệnh án ${updated.record_code || "SOAP"} lên Sổ sức khỏe!`);
        return { ok: true, data: updated };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Không thể cập nhật bệnh án SOAP.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
    },
    [isVet, reload]
  );

  const addHealthEntry = useCallback(
    async (entry: HealthEntry): Promise<ClinicalActionResult<DoctorHealthScheduleRow>> => {
      if (!isVet) {
        const msg = "Quyền hạn bị từ chối: Nhân viên chăm sóc không có quyền ghi sổ sức khỏe.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
      const scheduleType =
        entry.kind === "vaccine"
          ? "VACCINATION"
          : entry.kind === "deworm"
            ? "DEWORMING"
            : "FOLLOW_UP";
      try {
        const created = await createPetHealthScheduleApi({
          petId: Number(entry.petId),
          medicalRecordId: entry.medicalRecordId ? Number(entry.medicalRecordId) : null,
          scheduleType,
          performedDate: entry.performedDate || entry.date || null,
          nextDueDate: entry.nextDueDate || null,
          scheduledDate: entry.nextDueDate || entry.date,
          reminderStatus:
            entry.reminderStatus === "COMPLETED" || (!entry.nextDueDate && Boolean(entry.performedDate || entry.date))
              ? "COMPLETED"
              : "PENDING",
          title: entry.title.trim(),
          notes: entry.detail?.trim() || undefined,
        });
        await reload();
        toast.success("Đã lưu nhật ký sức khỏe thú cưng!");
        return { ok: true, data: created };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Không thể lưu lịch sức khỏe.";
        toast.error(msg);
        return { ok: false, error: msg };
      }
    },
    [isVet, reload]
  );

  const addWeightLog = useCallback(
    (log: WeightLog) => {
      if (!isVet) {
        toast.error("Nhân viên chăm sóc không có quyền cập nhật cân nặng y tế.");
        return;
      }
      const numericPetId = Number(log.petId);
      if (!Number.isFinite(numericPetId) || numericPetId <= 0) {
        toast.error("Mã thú cưng không hợp lệ để lưu cân nặng.");
        return;
      }
      void (async () => {
        try {
          await addDoctorPetWeightLogApi(numericPetId, {
            weightKg: Number(log.weightKg),
          });
          setStore((prev) => ({
            ...prev,
            weightLogs: [...prev.weightLogs, log],
          }));
          toast.success("Đã lưu cân nặng y tế và khóa dữ liệu y tế!");
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể lưu cân nặng y tế."
          );
        }
      })();
    },
    [isVet, reload, setStore]
  );

  const updatePet = useCallback(
    (petId: string, patch: Partial<ExpertPet>) => {
      if (!isVet) {
        toast.error("Nhân viên chăm sóc chỉ có quyền xem hồ sơ thú cưng.");
        return;
      }
      const numericPetId = Number(petId);
      if (!Number.isFinite(numericPetId) || numericPetId <= 0) {
        toast.error("Mã thú cưng không hợp lệ.");
        return;
      }
      const medicalPayload: {
        weightKg?: number;
        allergies?: string | null;
        specialBehaviors?: string | null;
        isNeutered?: boolean;
      } = {};
      if (patch.weightKg !== undefined && Number(patch.weightKg) > 0) {
        medicalPayload.weightKg = Number(patch.weightKg);
      }
      if (patch.allergies !== undefined) {
        medicalPayload.allergies = patch.allergies;
      }
      if (patch.behaviors !== undefined) {
        medicalPayload.specialBehaviors = patch.behaviors;
      }
      if (patch.isNeutered !== undefined) {
        medicalPayload.isNeutered = Boolean(patch.isNeutered);
      }

      if (Object.keys(medicalPayload).length === 0) {
        setPets((prev) =>
          prev.map((p) => (p.id === petId ? { ...p, ...patch } : p))
        );
        return;
      }

      void (async () => {
        try {
          await updateDoctorPetMedicalApi(numericPetId, medicalPayload);
          setPets((prev) =>
            prev.map((p) => (p.id === petId ? { ...p, ...patch, medicalLocked: true } : p))
          );
          toast.success("Đã cập nhật hồ sơ y tế thú cưng!");
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể cập nhật dữ liệu y tế thú cưng."
          );
        }
      })();
    },
    [isVet, reload, setPets]
  );

  const confirmCustomerNoteToMedicalProfile = useCallback(
    (
      petId: string,
      noteId: string,
      targetField: "allergies" | "behaviors"
    ) => {
      void petId;
      if (!isVet) {
        toast.error("Chỉ Bác sĩ thú y mới có quyền xác nhận ghi chú vào hồ sơ y tế.");
        return;
      }
      const numericNoteId = Number(noteId);
      if (!Number.isFinite(numericNoteId) || numericNoteId <= 0) {
        toast.error("Mã ghi chú không hợp lệ để xác nhận.");
        return;
      }
      void (async () => {
        try {
          await confirmDoctorPetNoteApi(
            numericNoteId,
            targetField === "allergies" ? "ALLERGY" : "BEHAVIOR"
          );
          toast.success(
            targetField === "allergies"
              ? "Đã xác nhận & hợp nhất ghi chú vào trường Dị ứng!"
              : "Đã xác nhận & hợp nhất ghi chú vào trường Hành vi!"
          );
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể xác nhận ghi chú khách hàng."
          );
        }
      })();
    },
    [isVet, reload]
  );

  return {
    addPrescription,
    addMedicalRecord,
    updateMedicalRecord,
    addHealthEntry,
    addWeightLog,
    updatePet,
    confirmCustomerNoteToMedicalProfile,
  };
}
