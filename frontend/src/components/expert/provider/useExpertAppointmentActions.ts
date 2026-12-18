"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { getCareStageMeta } from "@/policies/expertPolicy";
import {
  completeCareTaskApi,
  completeDoctorAppointmentApi,
  startDoctorAppointmentApi,
  updateCareStaffNotesApi,
  updateCareStepApi,
} from "@/services/animora/clinicApi";
import type {
  CareServiceStage,
  ExpertAppointment,
  ExpertProfile,
  ExpertStoreState,
} from "@/types/expert.type";

interface UseExpertAppointmentActionsParams {
  profile: ExpertProfile;
  isVet: boolean;
  appointments: ExpertAppointment[];
  setStore: React.Dispatch<React.SetStateAction<ExpertStoreState>>;
  reload: () => Promise<void>;
}

function stageToNumber(stage: CareServiceStage): 1 | 2 | 3 | 4 {
  switch (stage) {
    case "checked_in":
      return 1;
    case "performing":
      return 2;
    case "finishing":
      return 3;
    case "ready_handover":
      return 4;
    default:
      return 1;
  }
}

export function useExpertAppointmentActions({
  isVet,
  appointments,
  setStore,
  reload,
}: UseExpertAppointmentActionsParams) {
  const updateAppointment = useCallback(
    (id: string, patch: Partial<ExpertAppointment>) => {
      setStore((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) =>
          a.id === id ? { ...a, ...patch } : a
        ),
      }));
    },
    [setStore]
  );

  const confirmAppointment = useCallback(
    (_id: string) => {
      void _id;
      toast.info("Lịch hẹn đã được xác nhận qua hệ thống đặt lịch / Lễ tân.");
      void reload();
    },
    [reload]
  );

  const startAppointment = useCallback(
    (id: string) => {
      const targetBefore = appointments.find((a) => a.id === id);
      if (targetBefore && !targetBefore.checkedInAt) {
        toast.error(
          "Chưa check-in tại quầy — vui lòng yêu cầu Lễ tân check-in trước khi bắt đầu ca."
        );
        return;
      }
      void (async () => {
        try {
          if (isVet) {
            await startDoctorAppointmentApi(targetBefore?.appointmentId ?? id);
            toast.success(
              "Đã bắt đầu ca khám! Bạn có thể lập bệnh án & kê đơn."
            );
          } else {
            const firstCareItemId =
              targetBefore?.mergedAppointmentItemIds?.[0] ??
              targetBefore?.appointmentItemId ??
              id;
            await updateCareStepApi(firstCareItemId, {
              stepStage: 1,
              stepLabel: "Tiếp nhận & kiểm tra ban đầu",
              petConditionNote: "Đã tiếp nhận bé và bắt đầu quy trình chăm sóc",
            });
            toast.success("Đã bắt đầu thực hiện dịch vụ!");
          }
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể bắt đầu ca phục vụ."
          );
        }
      })();
    },
    [appointments, isVet, reload]
  );

  const advanceCareStage = useCallback(
    (id: string, stage: CareServiceStage, note?: string) => {
      const stageMeta = getCareStageMeta(stage);
      const stepNumber = stageToNumber(stage);
      void (async () => {
        try {
          await updateCareStepApi(id, {
            stepStage: stepNumber,
            stepLabel: stageMeta.label,
            petConditionNote: note?.trim() || stageMeta.description,
            idempotencyKey:
              stepNumber === 4 ? `care-item-${id}-stage-4` : undefined,
          });
          toast.success(
            `Đã cập nhật bước ${stageMeta.stepNumber}: ${stageMeta.shortLabel}!`
          );
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error
              ? err.message
              : "Không thể cập nhật tiến trình chăm sóc."
          );
        }
      })();
    },
    [reload]
  );

  const completeAppointment = useCallback(
    (id: string, note: string, condition?: string, _followUp?: string) => {
      void _followUp;
      const targetBefore = appointments.find((a) => a.id === id);
      if (
        !targetBefore ||
        targetBefore.status === "completed" ||
        targetBefore.status === "cancelled"
      ) {
        return;
      }

      void (async () => {
        try {
          const finalNote =
            [note.trim(), condition?.trim()].filter(Boolean).join(" • ") ||
            "Đã hoàn tất quy trình phục vụ.";
          if (isVet) {
            await completeDoctorAppointmentApi(
              targetBefore.appointmentId ?? id,
              {
                appointmentItemId: targetBefore.appointmentItemId,
                appointmentItemIds: targetBefore.mergedAppointmentItemIds,
                supplies: [],
              }
            );
          } else {
            const targetCareIds = targetBefore.mergedAppointmentItemIds?.length
              ? targetBefore.mergedAppointmentItemIds
              : [Number(targetBefore.appointmentItemId ?? id)];
            const primaryCareId = targetCareIds[0] ?? id;
            await completeCareTaskApi(primaryCareId, {
              appointmentItemIds: targetCareIds,
              petConditionNote: finalNote,
              idempotencyKey: `care-item-${primaryCareId}-stage-4`,
            });
            await Promise.all(
              targetCareIds.map((careId) =>
                updateCareStaffNotesApi(careId, finalNote).catch(() => {})
              )
            );
          }
          toast.success(
            isVet
              ? "Đã hoàn tất & đóng ca khám thành công!"
              : "Đã hoàn thành dịch vụ chăm sóc!"
          );
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể hoàn tất ca phục vụ."
          );
        }
      })();
    },
    [appointments, isVet, reload]
  );

  const rejectAppointment = useCallback((_id: string, _reason: string) => {
    void _id;
    void _reason;
    toast.info(
      "Theo quy tắc v1.5, vui lòng báo Quản lý tạo Nghỉ đột xuất (PA1/PA2) khi có sự cố."
    );
  }, []);

  const acceptReschedule = useCallback((_id: string) => {
    void _id;
    toast.info("Điều phối dời lịch do Lễ tân / Quản lý xử lý trên hệ thống.");
  }, []);

  return {
    updateAppointment,
    confirmAppointment,
    startAppointment,
    advanceCareStage,
    completeAppointment,
    rejectAppointment,
    acceptReschedule,
  };
}
