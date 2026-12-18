import type {
  CareServiceStage,
  ExpertAppointment,
  ExpertBookingServiceItem,
} from "@/types/expert.type";

export const CARE_SERVICE_STAGES: ReadonlyArray<{
  id: CareServiceStage;
  stepNumber: number;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "checked_in",
    stepNumber: 1,
    label: "Đã tiếp nhận & kiểm tra lông/da/tâm lý bé",
    shortLabel: "Tiếp nhận",
    description:
      "Kiểm tra tình trạng lông, da, tai móng và mức độ hợp tác trước khi làm.",
  },
  {
    id: "performing",
    stepNumber: 2,
    label: "Đang thực hiện dịch vụ chăm sóc / Spa",
    shortLabel: "Đang thực hiện",
    description:
      "Tiến hành tắm thảo mộc, cắt tỉa tạo kiểu, vệ sinh tai/móng và chăm sóc lông da.",
  },
  {
    id: "finishing",
    stepNumber: 3,
    label: "Hoàn thiện, sấy tạo kiểu & kiểm tra cuối",
    shortLabel: "Hoàn thiện",
    description:
      "Sấy khô êm ái, chải tạo kiểu, kiểm tra lại tai/móng và vệ sinh khu vực bàn làm việc.",
  },
  {
    id: "ready_handover",
    stepNumber: 4,
    label: "Hoàn tất dịch vụ chăm sóc & bàn giao bé",
    shortLabel: "Hoàn tất (Xong)",
    description:
      "Đã hoàn tất dịch vụ chăm sóc (Xong), ghi nhận tình trạng bé và tính 1 ca hoàn thành.",
  },
];

export function getCareStageMeta(stage?: CareServiceStage) {
  return (
    CARE_SERVICE_STAGES.find((s) => s.id === stage) ?? CARE_SERVICE_STAGES[0]
  );
}

export function getNextCareStage(
  current?: CareServiceStage
): CareServiceStage | null {
  if (!current) return "checked_in";
  const idx = CARE_SERVICE_STAGES.findIndex((s) => s.id === current);
  if (idx < 0 || idx >= CARE_SERVICE_STAGES.length - 1) return null;
  return CARE_SERVICE_STAGES[idx + 1].id;
}

/**
 * Returns the earliest preceding service item in a multi-service appointment that is still pending.
 * Backend sequential execution requires all lower `sequenceOrder` items to be COMPLETED or CANCELLED
 * before starting the next service item.
 */
export function getPendingPreviousServiceItem(
  appt: Pick<ExpertAppointment, "appointmentItemId" | "bookingItems">
): ExpertBookingServiceItem | undefined {
  if (!appt.bookingItems?.length || !appt.appointmentItemId) return undefined;
  const currentItem = appt.bookingItems.find(
    (it) => it.appointmentItemId === appt.appointmentItemId
  );
  if (!currentItem) return undefined;
  return appt.bookingItems.find(
    (it) =>
      it.sequenceOrder < currentItem.sequenceOrder &&
      it.itemStatus !== "COMPLETED" &&
      it.itemStatus !== "CANCELLED"
  );
}

export type AppointmentStartReadiness =
  | { ready: true }
  | { ready: false; reason: "waiting_checkin" }
  | { ready: false; reason: "waiting_previous_item"; pendingPrev: ExpertBookingServiceItem };

/**
 * Xác định điều kiện sẵn sàng bắt đầu ca cho chuyên viên: ưu tiên check-in tại quầy trước,
 * sau đó mới kiểm tra dịch vụ nối tiếp trước đó đã hoàn tất hay chưa.
 */
export function getAppointmentStartReadiness(
  appt: Pick<
    ExpertAppointment,
    "status" | "checkedInAt" | "appointmentItemId" | "bookingItems"
  >
): AppointmentStartReadiness {
  if (appt.status === "upcoming" && !appt.checkedInAt) {
    return { ready: false, reason: "waiting_checkin" };
  }
  const pendingPrev =
    appt.status === "upcoming" ? getPendingPreviousServiceItem(appt) : undefined;
  if (pendingPrev) {
    return { ready: false, reason: "waiting_previous_item", pendingPrev };
  }
  return { ready: true };
}

/**
 * Kiểm tra ca trả trước (PREPAID) có phát sinh thiếu phụ thu cân nặng cần Lễ tân thu bù trước khi hoàn thành hay không.
 */
export function getUnpaidWeightTopupRequirement(
  appt: Pick<
    ExpertAppointment,
    | "paymentTiming"
    | "serviceBalanceDue"
    | "weightAdjustmentDelta"
    | "bookedWeightKg"
    | "actualWeightKg"
  >
): {
  blocked: boolean;
  balanceDue: number;
  reasonText: string;
} {
  const balanceDue = Math.max(0, Number(appt.serviceBalanceDue ?? 0));
  const blocked = appt.paymentTiming === "prepaid" && balanceDue > 0;
  if (!blocked) {
    return { blocked: false, balanceDue: 0, reasonText: "" };
  }
  const weightHint =
    appt.bookedWeightKg !== undefined &&
    appt.actualWeightKg !== undefined &&
    appt.bookedWeightKg !== appt.actualWeightKg
      ? ` (${appt.bookedWeightKg}kg → ${appt.actualWeightKg}kg)`
      : "";
  const reasonText = `Cân nặng thay đổi${weightHint} làm phát sinh phụ thu còn thiếu ${balanceDue.toLocaleString(
    "vi-VN"
  )}đ. Vui lòng báo Lễ tân thu bổ sung tại quầy trước khi hoàn thành ca.`;
  return { blocked: true, balanceDue, reasonText };
}

