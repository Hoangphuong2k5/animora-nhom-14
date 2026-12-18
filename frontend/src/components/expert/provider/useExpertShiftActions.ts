"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import {
  cancelStaffLeaveApi,
  createCareStaffLeaveApi,
  createDoctorLeaveApi,
} from "@/services/animora/clinicApi";
import { isSundayDateIso } from "@/policies/expertPolicy";
import type {
  ExpertAppointment,
  ExpertProfile,
  ShiftRequest,
} from "@/types/expert.type";

interface UseExpertShiftActionsParams {
  profile: ExpertProfile;
  isVet: boolean;
  appointments: ExpertAppointment[];
  shiftRequests: ShiftRequest[];
  reload: () => Promise<void>;
}

export function useExpertShiftActions({
  isVet,
  reload,
}: UseExpertShiftActionsParams) {
  const submitShiftRequest = useCallback(
    (req: Omit<ShiftRequest, "id" | "expertId" | "createdAt" | "status">) => {
      if (isSundayDateIso(req.date)) {
        toast.error(
          "Chủ Nhật là ngày nghỉ cố định của trung tâm (T2–T7), không cần gửi đơn xin nghỉ."
        );
        return;
      }
      void (async () => {
        try {
          const leaveTypePayload =
            req.leaveType && req.leaveType !== "emergency" ? req.leaveType : "rotational";
          if (isVet) {
            await createDoctorLeaveApi({
              leaveDate: req.date,
              reason: req.reason,
              leaveType: leaveTypePayload,
            });
          } else {
            await createCareStaffLeaveApi({
              leaveDate: req.date,
              reason: req.reason,
              leaveType: leaveTypePayload,
            });
          }
          toast.success("Đã gửi đơn xin nghỉ lên Quản lý!");
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể gửi đơn xin nghỉ."
          );
        }
      })();
    },
    [isVet, reload]
  );

  const cancelShiftRequest = useCallback(
    (id: string) => {
      const numericId = Number(id);
      if (!Number.isFinite(numericId) || numericId <= 0) {
        toast.error("Mã đơn xin nghỉ phép không hợp lệ.");
        return;
      }
      void (async () => {
        try {
          await cancelStaffLeaveApi(numericId);
          toast.success("Đã hủy đơn xin nghỉ phép chờ duyệt!");
          await reload();
        } catch (err) {
          toast.error(
            err instanceof Error
              ? err.message
              : "Không thể hủy đơn xin nghỉ phép."
          );
        }
      })();
    },
    [reload]
  );

  return {
    submitShiftRequest,
    cancelShiftRequest,
  };
}
