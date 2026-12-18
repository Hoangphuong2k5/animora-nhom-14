"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchCareStaffLeavesApi,
  fetchCareStaffTasksApi,
  fetchDoctorAppointmentsApi,
  fetchDoctorLeavesApi,
  fetchDoctorPetAuditLogsApi,
  fetchDoctorPrescriptionsApi,
  fetchPetHealthSchedulesApi,
  fetchPetMedicalRecordsApi,
  fetchStaffReviewsApi,
  fetchStaffWeekScheduleApi,
  reportStaffReviewApi,
  type CareStaffTaskRow,
  type DoctorAppointmentRow,
  type DoctorHealthScheduleRow,
  type DoctorMedicalRecordRow,
  type DoctorPetAuditLogRow,
  type DoctorPrescriptionRow,
  type ExpertBookingItemRow,
  type StaffLeaveRow,
  type StaffReviewRow,
  type StaffWeekScheduleResponse,
} from "@/services/animora/clinicApi";
import {
  getProfileUser,
  updateProfileUser,
} from "@/services/animora/authApi";
import {
  fetchNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type BackendNotificationDTO,
} from "@/services/animora/notificationApi";
import { fetchPetDetailApi } from "@/services/animora/petApi";
import {
  fetchPublicServices,
  type LiveServiceEntity,
} from "@/services/animora/serviceApi";
import { getTodayLocalIso } from "@/utils/dateFormat";
import {
  mapBackendReasonGroupToLeaveType,
  mergeConsecutiveSameStaffAppointments,
} from "@/policies/expertPolicy";
import type {
  CareServiceStage,
  ExpertAppointment,
  ExpertBookingServiceItem,
  ExpertNotification,
  ExpertNotificationType,
  ExpertPet,
  ExpertPetOwner,
  ExpertProfile,
  ExpertReview,
  ExpertServiceDef,
  ExpertShift,
  ExpertStoreState,
  HealthEntry,
  MedicalRecord,
  PetMedicalAuditLogEntry,
  PetSpeciesCode,
  Prescription,
  ShiftRequest,
  WeightLog,
} from "@/types/expert.type";
import { useExpertAppointmentActions } from "./provider/useExpertAppointmentActions";
import {
  useExpertClinicalAndPetActions,
  type ClinicalActionResult,
} from "./provider/useExpertClinicalAndPetActions";
import { useExpertShiftActions } from "./provider/useExpertShiftActions";
import { resolvePetAvatarSrc } from "./PetAvatar";

interface ExpertContextValue {
  profile: ExpertProfile;
  isVet: boolean;
  store: ExpertStoreState;
  scopedPets: ExpertPet[];
  scopedOwners: ExpertPetOwner[];
  allServices: ExpertServiceDef[];
  allPets: ExpertPet[];
  allOwners: ExpertPetOwner[];
  loading: boolean;
  error: string | null;
  updateAppointment: (id: string, patch: Partial<ExpertAppointment>) => void;
  confirmAppointment: (id: string) => void;
  startAppointment: (id: string) => void;
  advanceCareStage: (id: string, stage: CareServiceStage, note?: string) => void;
  completeAppointment: (
    id: string,
    note: string,
    condition?: string,
    followUp?: string
  ) => void;
  rejectAppointment: (id: string, reason: string) => void;
  acceptReschedule: (id: string) => void;
  addPrescription: (
    prescription: Prescription
  ) => Promise<ClinicalActionResult<DoctorPrescriptionRow>>;
  addMedicalRecord: (
    record: MedicalRecord
  ) => Promise<ClinicalActionResult<DoctorMedicalRecordRow>>;
  updateMedicalRecord: (
    recordId: string,
    record: Partial<MedicalRecord>
  ) => Promise<ClinicalActionResult<DoctorMedicalRecordRow>>;
  addHealthEntry: (
    entry: HealthEntry
  ) => Promise<ClinicalActionResult<DoctorHealthScheduleRow>>;
  addWeightLog: (log: WeightLog) => void;
  updatePet: (petId: string, patch: Partial<ExpertPet>) => void;
  confirmCustomerNoteToMedicalProfile: (
    petId: string,
    noteId: string,
    targetField: "allergies" | "behaviors"
  ) => void;
  submitShiftRequest: (
    req: Omit<ShiftRequest, "id" | "expertId" | "createdAt" | "status">
  ) => void;
  cancelShiftRequest: (id: string) => void;
  reportReview: (reviewId: string, reason: string) => void;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  isRefreshingNotifications: boolean;
  refreshNotifications: (withSpinner?: boolean) => Promise<void>;
  updateProfile: (
    patch: Partial<ExpertProfile>,
    options?: { silent?: boolean }
  ) => Promise<void> | void;
  refreshFromStorage: () => void;
}

const ExpertContext = createContext<ExpertContextValue | undefined>(undefined);

function mapSqlStatusToExpertStatus(
  apptStatus: string,
  itemStatus?: string
): ExpertAppointment["status"] {
  const appt = String(apptStatus || "").toUpperCase();
  const item = String(itemStatus || "").toUpperCase();
  if (
    appt === "CANCELLED" ||
    appt === "EXPIRED" ||
    appt === "HOLD_EXPIRED" ||
    appt === "NO_SHOW" ||
    item === "CANCELLED"
  ) {
    return "cancelled";
  }
  if (appt === "COMPLETED" || item === "COMPLETED") return "completed";
  if (appt === "IN_PROGRESS" || item === "IN_PROGRESS") return "in_progress";
  if (appt === "CHECKED_IN" || appt === "CONFIRMED") return "upcoming";
  return "pending";
}

function normalizeSqlDateIso(raw?: string | null): string {
  if (!raw) return getTodayLocalIso();
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s.includes("T")) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    }
  }
  return s.slice(0, 10) || getTodayLocalIso();
}

function normalizeSqlTimeHhMm(raw?: string | null, fallback = "09:00"): string {
  if (!raw) return fallback;
  const s = String(raw).trim();
  const plain = s.match(/^(\d{2}:\d{2})/);
  if (plain) return plain[1];
  if (s.includes("T")) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
    }
  }
  const m = s.match(/(\d{2}:\d{2})/);
  return m ? m[1] : fallback;
}

function mapStageNumberToCareStage(stage?: number | null): CareServiceStage | undefined {
  if (stage === 1) return "checked_in";
  if (stage === 2) return "performing";
  if (stage === 3) return "finishing";
  if (stage === 4) return "ready_handover";
  return undefined;
}

function mapSpeciesCodeToExpert(code?: string | null): PetSpeciesCode {
  const c = String(code || "").toUpperCase();
  if (c === "CAT") return "cat";
  if (c === "RABBIT") return "rabbit";
  if (c === "RODENT") return "hamster";
  return "dog";
}

function mapSqlPaymentState(status?: string | null): ExpertAppointment["paymentState"] {
  const s = String(status || "").toUpperCase();
  if (s === "PAID") return "paid";
  if (s === "REFUNDED") return "refunded";
  if (s === "PARTIAL_FEE") return "partial_fee";
  return "unpaid";
}

function getCurrentWeekMondayIso(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
  return getTodayLocalIso(monday);
}

function mapBookingItemsToExpert(
  rawItems?: ExpertBookingItemRow[]
): ExpertBookingServiceItem[] | undefined {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return undefined;
  return rawItems.map((it) => {
    const basePrice = Number(
      it.effective_base_price ?? it.adjusted_base_price ?? it.base_price_snapshot ?? 0
    );
    const surcharge = Number(it.preferred_staff_surcharge ?? 0);
    return {
      appointmentItemId: Number(it.appointment_item_id),
      sequenceOrder: Number(it.sequence_order ?? 1),
      serviceId: String(it.service_id),
      serviceName: it.service_name || "Dịch vụ Animora",
      serviceKind: it.service_kind || undefined,
      staffName: it.staff_name || undefined,
      startTime: it.item_start_time ? String(it.item_start_time).slice(0, 5) : undefined,
      endTime: it.item_end_time ? String(it.item_end_time).slice(0, 5) : undefined,
      durationMinutes: it.duration_minutes ? Number(it.duration_minutes) : undefined,
      isPreferredStaff: Boolean(it.is_preferred_staff) || surcharge > 0,
      basePrice,
      preferredStaffSurcharge: surcharge,
      lineFinalAmount: Number(it.line_final_amount ?? basePrice + surcharge),
      itemStatus: it.item_status || undefined,
    };
  });
}

function mapExpertPricingAndItems(
  row: DoctorAppointmentRow | CareStaffTaskRow
): Pick<
  ExpertAppointment,
  | "appointmentId"
  | "serviceName"
  | "bookingServiceNames"
  | "bookingItems"
  | "isPreferredStaff"
  | "basePrice"
  | "preferredStaffSurcharge"
  | "voucherDiscountAmount"
  | "weightAdjustmentDelta"
  | "lineFinalAmount"
  | "finalTotalAmount"
  | "paidAmount"
  | "serviceBalanceDue"
  | "bookedWeightKg"
  | "adjustedPrice"
  | "actualWeightKg"
  | "paymentState"
> {
  const basePrice = Number(
    row.effective_base_price ??
      row.adjusted_base_price ??
      row.base_price_snapshot ??
      row.subtotal_amount ??
      0
  );
  const preferredSurcharge = Number(
    row.preferred_staff_surcharge ?? row.preferred_surcharge_total ?? 0
  );
  const voucherDiscount = Number(row.voucher_discount_amount ?? 0);
  const weightDelta = Number(row.weight_adjustment_delta ?? 0);
  const lineFinalAmount = Number(row.line_final_amount ?? 0);
  const finalTotalAmount = Number(row.final_total_amount ?? lineFinalAmount ?? 0);
  const rawPaymentState = mapSqlPaymentState(row.payment_status);
  const rawPaid = Number(row.paid_amount ?? 0);
  const resolvedPaidAmount =
    rawPaymentState === "paid" && rawPaid === 0 ? finalTotalAmount : rawPaid;
  const serviceBalanceDue = Math.max(0, finalTotalAmount - resolvedPaidAmount);
  const effectivePaymentState =
    String(row.payment_timing || "").toUpperCase() === "PREPAID" &&
    serviceBalanceDue > 0 &&
    rawPaymentState === "paid"
      ? "unpaid"
      : rawPaymentState;
  const hasAdjustedItemPrice =
    row.adjusted_base_price !== null &&
    row.adjusted_base_price !== undefined &&
    Number(row.adjusted_base_price) !== Number(row.base_price_snapshot ?? 0);

  return {
    appointmentId: Number(row.appointment_id),
    serviceName: row.service_name || undefined,
    bookingServiceNames: row.booking_service_names || undefined,
    bookingItems: mapBookingItemsToExpert(row.booking_items),
    isPreferredStaff: Boolean(row.is_preferred_staff) || preferredSurcharge > 0,
    basePrice: basePrice > 0 ? basePrice : undefined,
    preferredStaffSurcharge: preferredSurcharge > 0 ? preferredSurcharge : undefined,
    voucherDiscountAmount: voucherDiscount > 0 ? voucherDiscount : undefined,
    weightAdjustmentDelta: weightDelta !== 0 ? weightDelta : undefined,
    lineFinalAmount: lineFinalAmount > 0 ? lineFinalAmount : undefined,
    finalTotalAmount: finalTotalAmount > 0 ? finalTotalAmount : undefined,
    paidAmount: resolvedPaidAmount > 0 ? resolvedPaidAmount : undefined,
    serviceBalanceDue: serviceBalanceDue > 0 ? serviceBalanceDue : undefined,
    bookedWeightKg:
      row.booked_weight_kg !== null && row.booked_weight_kg !== undefined
        ? Number(row.booked_weight_kg)
        : undefined,
    adjustedPrice:
      hasAdjustedItemPrice && lineFinalAmount > 0 ? lineFinalAmount : undefined,
    actualWeightKg:
      row.counter_actual_weight_kg !== null && row.counter_actual_weight_kg !== undefined
        ? Number(row.counter_actual_weight_kg)
        : undefined,
    paymentState: effectivePaymentState,
  };
}

function buildExpertAppointmentHistory(params: {
  role: "vet" | "care";
  status: ExpertAppointment["status"];
  bookingChannel?: string;
  createdAt?: string;
  checkedInAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
}): ExpertAppointment["history"] {
  const {
    role,
    status,
    bookingChannel,
    createdAt,
    checkedInAt,
    startedAt,
    completedAt,
    cancelledAt,
  } = params;
  const entries: ExpertAppointment["history"] = [];
  const isCounter = String(bookingChannel || "").toUpperCase() === "COUNTER";

  if (createdAt) {
    entries.push({
      at: createdAt,
      status: "upcoming",
      note: {
        vi: isCounter ? "Tạo lịch hẹn tại quầy" : "Khách đặt lịch & đã xác nhận",
        en: isCounter ? "Counter booking created" : "Booking created & confirmed",
      },
    });
  }

  if (checkedInAt) {
    entries.push({
      at: checkedInAt,
      status: "in_progress",
      note: {
        vi: "Lễ tân xác nhận khách đã check-in tại quầy",
        en: "Checked in at reception",
      },
    });
  }

  if (startedAt) {
    entries.push({
      at: startedAt,
      status: "in_progress",
      note: {
        vi: role === "vet" ? "Bác sĩ bắt đầu thăm khám" : "NVCS bắt đầu thực hiện chăm sóc",
        en: role === "vet" ? "Vet started consultation" : "Care staff started service",
      },
    });
  }

  if (status === "completed") {
    const doneAt = completedAt || startedAt || checkedInAt || createdAt;
    if (doneAt) {
      entries.push({
        at: doneAt,
        status: "completed",
        note: {
          vi:
            role === "vet"
              ? "Hoàn tất khám & lưu hồ sơ bệnh án"
              : "Hoàn tất chăm sóc & bàn giao bé",
          en:
            role === "vet"
              ? "Completed consultation & saved medical record"
              : "Completed care service & handed over pet",
        },
      });
    }
  } else if (status === "cancelled") {
    const cancelTime = cancelledAt || createdAt;
    if (cancelTime) {
      entries.push({
        at: cancelTime,
        status: "cancelled",
        note: {
          vi: "Lịch hẹn đã hủy",
          en: "Appointment cancelled",
        },
      });
    }
  }

  return entries;
}

function mapDoctorRowToAppt(row: DoctorAppointmentRow, expertId: string): ExpertAppointment {
  const dateStr = normalizeSqlDateIso(row.scheduled_date);
  const startTime = normalizeSqlTimeHhMm(row.scheduled_start_time, "09:00");
  const endTime = row.scheduled_end_time
    ? normalizeSqlTimeHhMm(row.scheduled_end_time, "")
    : undefined;
  const checkedInAt = row.checked_in_at || undefined;
  const startedAt = row.started_at || undefined;
  const completedAt = row.completed_at || undefined;
  const cancelledAt = row.cancelled_at || undefined;
  const createdAt = row.created_at || `${dateStr}T${startTime}:00.000Z`;
  const status = mapSqlStatusToExpertStatus(row.appointment_status, row.item_status);
  return {
    id: String(row.appointment_id),
    appointmentItemId: Number(row.appointment_item_id),
    code: row.appointment_code || `DL-${row.appointment_id}`,
    expertId,
    petId: String(row.pet_id),
    ownerId: String(row.customer_id),
    serviceId: String(row.service_id),
    startAt: `${dateStr}T${startTime}`,
    endTime: endTime || undefined,
    status,
    paymentTiming:
      String(row.payment_timing || "").toUpperCase() === "PREPAID"
        ? "prepaid"
        : "postpaid",
    ...mapExpertPricingAndItems(row),
    customerNote: row.customer_note || undefined,
    checkedInAt,
    startedAt,
    completedAt,
    createdAt,
    history: buildExpertAppointmentHistory({
      role: "vet",
      status,
      bookingChannel: row.booking_channel,
      createdAt,
      checkedInAt,
      startedAt,
      completedAt,
      cancelledAt,
    }),
  };
}

function mapCareRowToAppt(row: CareStaffTaskRow, expertId: string): ExpertAppointment {
  const dateStr = normalizeSqlDateIso(row.scheduled_date);
  const startTime = normalizeSqlTimeHhMm(row.item_start_time, "09:00");
  const endTime = row.item_end_time
    ? normalizeSqlTimeHhMm(row.item_end_time, "")
    : undefined;
  const checkedInAt = row.checked_in_at || undefined;
  const startedAt = row.started_at || undefined;
  const completedAt = row.completed_at || undefined;
  const cancelledAt = row.cancelled_at || undefined;
  const createdAt = row.created_at || `${dateStr}T${startTime}:00.000Z`;
  const status = mapSqlStatusToExpertStatus(row.appointment_status, row.item_status);
  return {
    id: String(row.appointment_item_id),
    appointmentItemId: Number(row.appointment_item_id),
    code: row.appointment_code || `DL-${row.appointment_id}`,
    expertId,
    petId: String(row.pet_id),
    ownerId: row.customer_id ? String(row.customer_id) : `owner-${row.pet_id}`,
    serviceId: String(row.service_id),
    startAt: `${dateStr}T${startTime}`,
    endTime: endTime || undefined,
    status,
    paymentTiming:
      String(row.payment_timing || "").toUpperCase() === "PREPAID"
        ? "prepaid"
        : "postpaid",
    careStage: mapStageNumberToCareStage(row.care_step_stage),
    ...mapExpertPricingAndItems(row),
    customerNote: row.customer_note || undefined,
    checkedInAt,
    startedAt,
    completedAt,
    completionNote: row.staff_notes || undefined,
    createdAt,
    history: buildExpertAppointmentHistory({
      role: "care",
      status,
      bookingChannel: row.booking_channel,
      createdAt,
      checkedInAt,
      startedAt,
      completedAt,
      cancelledAt,
    }),
  };
}

function mapLeaveRowToShiftRequest(row: StaffLeaveRow, expertId: string): ShiftRequest {
  const st = String(row.leave_status || "").toUpperCase();
  const status: ShiftRequest["status"] =
    st === "APPROVED" ? "approved" : st === "REJECTED" || st === "CANCELLED" ? "rejected" : "pending";
  return {
    id: String(row.leave_request_id),
    expertId,
    kind: "leave",
    date: String(row.leave_date || "").slice(0, 10),
    reason: row.reason_detail || row.reason || row.leave_reason_group || "Nghỉ phép cá nhân",
    leaveType: mapBackendReasonGroupToLeaveType(
      row.leave_category,
      row.leave_reason_group
    ),
    status,
    exceedsMonthlyLeaveLimit: Boolean(row.is_over_quota_unpaid),
    adminNote: row.review_note || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapMedicalRecordRow(row: DoctorMedicalRecordRow): MedicalRecord {
  return {
    id: String(row.medical_record_id),
    recordCode: row.record_code || undefined,
    petId: String(row.pet_id),
    appointmentId: String(row.appointment_id),
    appointmentCode: row.appointment_code || undefined,
    expertId: String(row.doctor_user_id),
    doctorName: row.doctor_name || undefined,
    date: normalizeSqlDateIso(row.visit_date),
    symptoms: row.subjective_symptoms || "",
    diagnosis: row.assessment_diagnosis || "",
    severity: row.severity_level === "SEVERE" ? "severe" : "mild",
    weightKg: Number(row.actual_weight_kg ?? 5) || 5,
    temperatureC: Number(row.temperature_c ?? 38.5) || 38.5,
    note: row.plan_treatment || row.doctor_advice || row.care_notes_for_staff || "",
    planTreatment: row.plan_treatment || undefined,
    doctorAdvice: row.doctor_advice || undefined,
    revisitDate: row.follow_up_date ? normalizeSqlDateIso(row.follow_up_date) : undefined,
  };
}

function mapHealthScheduleRow(row: DoctorHealthScheduleRow): HealthEntry {
  const t = String(row.schedule_type || "").toUpperCase();
  const kind: HealthEntry["kind"] =
    t === "VACCINATION" ? "vaccine" : t === "DEWORMING" ? "deworm" : "service_note";
  const performedDate = row.performed_date ? normalizeSqlDateIso(row.performed_date) : undefined;
  const nextDue = row.next_due_date
    ? normalizeSqlDateIso(row.next_due_date)
    : row.scheduled_date
      ? normalizeSqlDateIso(row.scheduled_date)
      : undefined;
  return {
    id: String(row.health_schedule_id),
    petId: String(row.pet_id),
    kind,
    date: performedDate || normalizeSqlDateIso(row.created_at || row.scheduled_date),
    performedDate,
    title: row.title,
    detail: row.notes || "",
    nextDueDate: nextDue,
    reminderStatus: row.reminder_status || undefined,
    medicalRecordId: row.medical_record_id ? String(row.medical_record_id) : undefined,
    authorId: String(row.created_by_user_id),
    authorName: row.created_by_name || "Bác sĩ Thú y",
  };
}

function mapPrescriptionRow(row: DoctorPrescriptionRow): Prescription {
  const lines = (row.items || []).map((it) => {
    const qty = Math.max(1, Number(it.quantity ?? 1));
    const unitPrice = Number(it.unit_price_snapshot ?? 0);
    return {
      prescriptionItemId: String(it.prescription_item_id),
      medicineId: String(it.product_id),
      medicineName: it.product_name,
      unit: it.unit || undefined,
      unitPrice,
      lineTotal: Number(it.line_total ?? unitPrice * qty),
      stockQuantity:
        it.stock_quantity !== null && it.stock_quantity !== undefined
          ? Number(it.stock_quantity)
          : undefined,
      quantity: qty,
      dosage: it.dosage || "Theo chỉ định",
      days: Number(it.duration_days ?? 5) || 5,
      instruction: it.instructions || "Theo hướng dẫn của bác sĩ",
    };
  });
  const totalAmount = Number(
    row.total_amount ?? lines.reduce((sum, l) => sum + Number(l.lineTotal ?? 0), 0)
  );
  return {
    id: String(row.prescription_id),
    code: row.prescription_code || `RX-${row.prescription_id}`,
    expertId: String(row.doctor_user_id),
    doctorName: row.doctor_name || undefined,
    petId: String(row.pet_id),
    ownerId: String(row.customer_id),
    appointmentId: row.appointment_id ? String(row.appointment_id) : undefined,
    appointmentCode: row.appointment_code || undefined,
    medicalRecordId: row.medical_record_id ? String(row.medical_record_id) : undefined,
    issuedAt: normalizeSqlDateIso(row.prescribed_date || row.created_at),
    diagnosis: row.diagnosis || row.notes || "Đơn thuốc chỉ định điều trị",
    severity: row.severity_level === "SEVERE" ? "severe" : "mild",
    lines,
    refillsAllowed: Number(row.max_refills ?? 0),
    refillsUsed: Number(row.used_refills ?? 0),
    refillLog: [],
    counterPaymentStatus: row.counter_payment_status || "NONE",
    counterPaidAt: row.counter_paid_at || null,
    prescriptionStatus: row.prescription_status || "ISSUED",
    totalAmount,
    note: row.notes || undefined,
  };
}

function mapAuditLogsToPetEntries(
  petId: string,
  rows: DoctorPetAuditLogRow[]
): PetMedicalAuditLogEntry[] {
  return (rows || []).map((row) => {
    let parsedNew: Record<string, unknown> = {};
    let parsedOld: Record<string, unknown> = {};
    try {
      if (row.new_values) parsedNew = JSON.parse(row.new_values);
    } catch {
      /* ignore non-JSON */
    }
    try {
      if (row.old_values) parsedOld = JSON.parse(row.old_values);
    } catch {
      /* ignore non-JSON */
    }

    const changes: PetMedicalAuditLogEntry["changes"] = [];
    if (parsedNew.weight_kg !== undefined || parsedNew.weightKg !== undefined) {
      changes.push({
        field: "weightKg",
        label: "Cân nặng",
        oldValue:
          parsedOld.weight_kg !== undefined && parsedOld.weight_kg !== null
            ? `${parsedOld.weight_kg} kg`
            : "—",
        newValue: `${parsedNew.weight_kg ?? parsedNew.weightKg} kg`,
      });
    }
    if (parsedNew.allergies !== undefined) {
      changes.push({
        field: "allergies",
        label: "Tiền sử dị ứng",
        oldValue: String(parsedOld.allergies ?? "—"),
        newValue: String(parsedNew.allergies || "Không có"),
      });
    }
    if (parsedNew.specialBehaviors !== undefined || parsedNew.special_behaviors !== undefined) {
      changes.push({
        field: "behaviors",
        label: "Hành vi đặc biệt",
        oldValue: String(parsedOld.special_behaviors ?? "—"),
        newValue: String(parsedNew.specialBehaviors ?? parsedNew.special_behaviors ?? "Không có"),
      });
    }
    if (parsedNew.isNeutered !== undefined || parsedNew.neuteredStatus !== undefined) {
      changes.push({
        field: "isNeutered",
        label: "Triệt sản",
        oldValue: String(parsedOld.neutered_status ?? "—"),
        newValue:
          parsedNew.isNeutered === true || parsedNew.neuteredStatus === "NEUTERED"
            ? "Đã triệt sản"
            : "Chưa triệt sản",
      });
    }
    if (changes.length === 0) {
      const summary =
        row.reason ||
        (parsedNew.assessment_diagnosis
          ? `Chẩn đoán: ${String(parsedNew.assessment_diagnosis)}`
          : parsedNew.prescription_code
            ? `Đơn thuốc: ${String(parsedNew.prescription_code)}`
            : row.action);
      changes.push({
        field: "behaviors",
        label: row.action.replace(/_/g, " "),
        oldValue: "—",
        newValue: summary,
      });
    }

    const source: PetMedicalAuditLogEntry["source"] = row.action.includes("NOTE")
      ? "customer_note_confirm"
      : row.action.includes("SOAP") || row.action.includes("PRESCRIPTION")
        ? "clinical_exam"
        : "profile_update";

    return {
      id: String(row.audit_log_id),
      petId,
      updatedAt: String(row.created_at || "").slice(0, 16).replace("T", " "),
      updatedByExpertId: String(row.actor_user_id || ""),
      updatedByExpertName: row.actor_name || "Bác sĩ Thú y",
      source,
      changes,
    };
  });
}

function mapWeekScheduleToShifts(
  schedule: StaffWeekScheduleResponse | null,
  expertId: string
): ExpertShift[] {
  if (!schedule) return [];
  const results: ExpertShift[] = [];
  for (const s of schedule.shifts || []) {
    const startHour = parseInt(String(s.start_time || "08:00").slice(0, 2), 10);
    results.push({
      id: `extra-${s.extra_shift_id}`,
      expertId,
      date: String(s.date).slice(0, 10),
      shift: startHour >= 12 ? "afternoon" : "morning",
      shiftType: "fixed",
    });
  }
  for (const lv of schedule.leave || []) {
    if (String(lv.leave_status || "").toUpperCase() === "APPROVED") {
      results.push({
        id: `leave-m-${lv.leave_request_id}`,
        expertId,
        date: String(lv.date).slice(0, 10),
        shift: "morning",
        shiftType: "rotational_off",
      });
      results.push({
        id: `leave-a-${lv.leave_request_id}`,
        expertId,
        date: String(lv.date).slice(0, 10),
        shift: "afternoon",
        shiftType: "rotational_off",
      });
    }
  }
  return results;
}

function mapStaffReviewRow(row: StaffReviewRow, expertId: string): ExpertReview {
  const rawRating = Number(row.rating ?? 5);
  const clampedRating = (
    rawRating <= 1 ? 1 : rawRating >= 5 ? 5 : Math.round(rawRating)
  ) as 1 | 2 | 3 | 4 | 5;
  return {
    id: String(row.review_id),
    expertId: String(row.staff_user_id || expertId),
    appointmentId: String(row.appointment_id),
    ownerId: String(row.customer_id),
    serviceId: row.service_id ? String(row.service_id) : "",
    rating: clampedRating,
    comment: row.comment || "",
    createdAt: String(row.created_at || getTodayLocalIso()).slice(0, 10),
    reported: row.is_reported
      ? {
          reason: row.report_reason || "Đã báo cáo vi phạm",
          at: String(row.moderated_at || row.created_at || getTodayLocalIso()).slice(0, 10),
          status: row.moderated_at ? "resolved" : "sent",
        }
      : undefined,
  };
}

function mapNotificationType(rawType?: string): ExpertNotificationType {
  const upper = String(rawType || "").toUpperCase();
  if (upper.includes("CANCEL")) return "booking_cancelled";
  if (upper.includes("RESCHED") || upper.includes("REASSIGN")) return "booking_changed";
  if (upper.includes("REVIEW")) return "new_review";
  if (upper.includes("LEAVE") || upper.includes("SHIFT")) return "shift_result";
  if (upper.includes("PROPOSAL") || upper.includes("STOCK") || upper.includes("WAREHOUSE")) {
    return "medicine_box_result";
  }
  return "new_booking";
}

function mapBackendNotificationToExpert(
  row: BackendNotificationDTO,
  expertId: string
): ExpertNotification {
  const rawCode = String(row.notification_type || "").toUpperCase();
  const type = mapNotificationType(rawCode);
  const rawSeverity = String(row.severity || "").toUpperCase();
  const severity: ExpertNotification["severity"] =
    rawSeverity === "URGENT"
      ? "urgent"
      : rawSeverity === "WARNING" ||
          rawCode.includes("REJECT") ||
          rawCode.includes("REMOVED") ||
          rawCode.includes("CANCEL")
        ? "warning"
        : "info";
  const href =
    type === "shift_result"
      ? "/expert/schedule"
      : type === "medicine_box_result"
        ? "/expert/medicine-box"
        : type === "new_review"
          ? "/expert/reviews"
          : "/expert/appointments";
  return {
    id: String(row.notification_id ?? row.id),
    expertId,
    type,
    severity,
    notificationCode: rawCode || undefined,
    title: { vi: row.title, en: row.title },
    body: { vi: row.content, en: row.content },
    at: row.created_at || new Date().toISOString(),
    unread: !row.is_read,
    href,
  };
}

function mapServiceToExpertDef(s: LiveServiceEntity): ExpertServiceDef {
  return {
    id: String(s.serviceId || s.id),
    name: { vi: s.name.vi, en: s.name.en },
    durationMin: s.durationMinutes || 45,
    price: s.priceFrom || 200000,
    medical: s.category === "vet",
    expertTypes: s.category === "vet" ? ["vet"] : ["groomer"],
  };
}

function buildEmptyProfile(
  id: string,
  fullName: string,
  email: string,
  phone: string,
  isVet: boolean
): ExpertProfile {
  return {
    id,
    fullName,
    email,
    phone,
    avatar: "",
    expertType: isVet ? "vet" : "groomer",
    employmentType: "full_time",
    bio: "Chuyên viên thuộc đội ngũ lâm sàng & chăm sóc thú cưng Animora.",
    yearsOfExperience: 4,
    specialties: isVet
      ? ["Khám tổng quát", "Tiêm phòng", "Điều trị nội khoa"]
      : ["Tắm vệ sinh", "Cắt tỉa", "Spa"],
    certificates: [],
    joinedAt: "2026-01-01",
  };
}

export function ExpertProvider({
  expertId: initialExpertId = "exp-vet-01",
  children,
}: {
  expertId?: string;
  children: React.ReactNode;
}) {
  const { currentUser: authUser } = useAuth();
  const isVet = authUser?.role !== "care_staff";
  const resolvedId = authUser?.id || initialExpertId;

  const baseProfile = useMemo<ExpertProfile>(
    () =>
      buildEmptyProfile(
        resolvedId,
        authUser?.fullName || (isVet ? "Bác sĩ Thú y Animora" : "NV Chăm sóc Animora"),
        authUser?.email || (isVet ? "vet@animora.vn" : "spa@animora.vn"),
        authUser?.phone || "",
        isVet
      ),
    [authUser?.email, authUser?.fullName, authUser?.phone, isVet, resolvedId]
  );

  const [profileOverrides, setProfileOverrides] = useState<Partial<ExpertProfile>>({});
  const profile = useMemo<ExpertProfile>(
    () => ({ ...baseProfile, ...profileOverrides }),
    [baseProfile, profileOverrides]
  );

  const [store, setStore] = useState<ExpertStoreState>(() => ({
    version: 1,
    profile: baseProfile,
    appointments: [],
    prescriptions: [],
    medicalRecords: [],
    healthEntries: [],
    weightLogs: [],
    shifts: [],
    shiftRequests: [],
    reviews: [],
    notifications: [],
  }));
  const [pets, setPets] = useState<ExpertPet[]>([]);
  const [owners, setOwners] = useState<ExpertPetOwner[]>([]);
  const [allServices, setAllServices] = useState<ExpertServiceDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshingNotifications, setIsRefreshingNotifications] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadClinicData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const weekMondayIso = getCurrentWeekMondayIso();
      const [publicServices, liveUserProfile, weekSchedule, reviewRows, notifRows] =
        await Promise.all([
          fetchPublicServices({ is_active: true }).catch(() => []),
          getProfileUser().catch(() => null),
          fetchStaffWeekScheduleApi(weekMondayIso).catch(() => null),
          fetchStaffReviewsApi().catch(() => []),
          fetchNotificationsApi({ limit: 50 }).catch(() => []),
        ]);

      setAllServices(publicServices.map(mapServiceToExpertDef));

      let resolvedProfile: ExpertProfile = baseProfile;
      if (liveUserProfile && typeof liveUserProfile === "object") {
        const rawSpec = String(liveUserProfile.specialization ?? "").trim();
        const parsedSpecs = rawSpec
          ? rawSpec
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : baseProfile.specialties;
        const patchFromServer: Partial<ExpertProfile> = {
          fullName: String(
            liveUserProfile.fullName ?? liveUserProfile.full_name ?? baseProfile.fullName
          ),
          email: String(liveUserProfile.email ?? baseProfile.email),
          phone: String(
            liveUserProfile.phone ?? liveUserProfile.phone_number ?? baseProfile.phone ?? ""
          ),
          avatar: String(
            liveUserProfile.avatar_url ?? liveUserProfile.avatar ?? baseProfile.avatar ?? ""
          ),
          bio:
            typeof liveUserProfile.biography === "string" && liveUserProfile.biography.trim()
              ? liveUserProfile.biography.trim()
              : baseProfile.bio,
          specialties: parsedSpecs,
          licenseNumber:
            typeof liveUserProfile.license_number === "string" &&
            liveUserProfile.license_number.trim()
              ? liveUserProfile.license_number.trim()
              : undefined,
          licenseVerified: Boolean(liveUserProfile.license_verified),
          joinedAt: liveUserProfile.hire_date
            ? String(liveUserProfile.hire_date).slice(0, 10)
            : baseProfile.joinedAt,
        };
        setProfileOverrides((prev) => ({ ...prev, ...patchFromServer }));
        resolvedProfile = { ...baseProfile, ...patchFromServer };
      }

      const mappedShifts = mapWeekScheduleToShifts(weekSchedule, resolvedId);
      const mappedReviews = reviewRows.map((r) => mapStaffReviewRow(r, resolvedId));
      const mappedNotifications = notifRows.map((n) =>
        mapBackendNotificationToExpert(n, resolvedId)
      );

      if (isVet) {
        const [apptRows, leaveRows, prescriptionRows] = await Promise.all([
          fetchDoctorAppointmentsApi(),
          fetchDoctorLeavesApi(),
          fetchDoctorPrescriptionsApi().catch(() => []),
        ]);

        const mappedAppts = mergeConsecutiveSameStaffAppointments(
          apptRows.map((r) => mapDoctorRowToAppt(r, resolvedId))
        );
        const mappedPrescriptions = prescriptionRows.map(mapPrescriptionRow);
        const petMap = new Map<string, ExpertPet>();
        const ownerMap = new Map<string, ExpertPetOwner>();

        for (const r of apptRows) {
          const pid = String(r.pet_id);
          const oid = String(r.customer_id);
          if (!petMap.has(pid)) {
            const species = mapSpeciesCodeToExpert(r.species_code);
            petMap.set(pid, {
              id: pid,
              ownerId: oid,
              name: r.pet_name,
              species,
              breed: r.breed_name || r.custom_breed_name || "Thú cưng",
              birthDate: r.pet_birth_date ? String(r.pet_birth_date).slice(0, 10) : "2024-01-01",
              gender: String(r.pet_gender || "").toUpperCase() === "FEMALE" ? "female" : "male",
              weightKg: Number(r.pet_registered_weight ?? 0),
              allergies: r.pet_allergies || undefined,
              behaviors: r.special_behaviors || undefined,
              isNeutered: String(r.pet_neutered_status || "").toUpperCase() === "NEUTERED",
              medicalLocked: Boolean(r.pet_medical_locked),
              photo: resolvePetAvatarSrc(r.pet_avatar_url, species),
            });
          }
          if (!ownerMap.has(oid)) {
            ownerMap.set(oid, {
              id: oid,
              fullName: r.customer_name,
              phone: r.customer_phone || "",
              email: r.customer_email || "",
            });
          }
        }

        for (const rev of reviewRows) {
          const oid = String(rev.customer_id);
          if (!ownerMap.has(oid)) {
            ownerMap.set(oid, {
              id: oid,
              fullName: rev.customer_name || `Khách hàng #${oid}`,
              phone: rev.customer_phone || "",
              email: "",
            });
          }
        }

        const uniquePetIds = Array.from(petMap.keys());
        const [emrResults, scheduleResults, petDetailResults, auditResults] = await Promise.all([
          Promise.all(
            uniquePetIds.map((pid) => fetchPetMedicalRecordsApi(pid).catch(() => []))
          ),
          Promise.all(
            uniquePetIds.map((pid) => fetchPetHealthSchedulesApi(pid).catch(() => []))
          ),
          Promise.all(
            uniquePetIds.map((pid) => fetchPetDetailApi(pid).catch(() => null))
          ),
          Promise.all(
            uniquePetIds.map((pid) => fetchDoctorPetAuditLogsApi(pid).catch(() => []))
          ),
        ]);

        const liveWeightLogs: WeightLog[] = [];
        const rxById = new Map<string, Prescription>();
        for (const rx of mappedPrescriptions) {
          rxById.set(rx.id, rx);
        }

        for (let idx = 0; idx < uniquePetIds.length; idx++) {
          const pid = uniquePetIds[idx];
          const detail = petDetailResults[idx];
          const petAudits = auditResults[idx] || [];

          const existingPet = petMap.get(pid);
          if (detail && existingPet) {
            const detailSpecies = mapSpeciesCodeToExpert(detail.species_code);
            petMap.set(pid, {
              ...existingPet,
              species: detailSpecies,
              breed: detail.breed || detail.breed_name || detail.custom_breed_name || existingPet.breed,
              birthDate: detail.birth_date ? String(detail.birth_date).slice(0, 10) : existingPet.birthDate,
              gender: String(detail.gender || "").toUpperCase() === "FEMALE" ? "female" : "male",
              weightKg: Number(detail.weight_kg ?? existingPet.weightKg),
              allergies: detail.allergies || undefined,
              behaviors: detail.special_behaviors || undefined,
              isNeutered: detail.neutered_status === "NEUTERED" || Boolean(detail.is_neutered),
              medicalLocked: Boolean(detail.medical_locked),
              photo: resolvePetAvatarSrc(
                detail.avatar_url || detail.avatar || existingPet.photo,
                detailSpecies
              ),
              medicalUpdateLogs: mapAuditLogsToPetEntries(pid, petAudits),
              customerNotes: Array.isArray(detail.customer_notes)
                ? detail.customer_notes.map((n) => ({
                    id: String(n.note_id),
                    content: n.content,
                    createdAt: String(n.created_at || "").slice(0, 16).replace("T", " "),
                    confirmedByExpert: Boolean(n.is_confirmed_by_doctor),
                    confirmedTarget:
                      n.merged_target_field === "ALLERGY"
                        ? "allergies"
                        : n.merged_target_field === "BEHAVIOR"
                          ? "behaviors"
                          : undefined,
                    confirmedByName: n.confirmed_by_doctor_name || undefined,
                    confirmedAt: n.confirmed_at
                      ? String(n.confirmed_at).slice(0, 16).replace("T", " ")
                      : undefined,
                  }))
                : [],
            });
          } else if (existingPet && petAudits.length > 0) {
            petMap.set(pid, {
              ...existingPet,
              medicalUpdateLogs: mapAuditLogsToPetEntries(pid, petAudits),
            });
          }

          if (detail && Array.isArray(detail.weight_logs)) {
            for (const wl of detail.weight_logs) {
              liveWeightLogs.push({
                petId: pid,
                date: String(wl.recorded_at || getTodayLocalIso()).slice(0, 10),
                weightKg: Number(wl.weight_kg),
              });
            }
          }

          // Đồng bộ toàn bộ đơn thuốc của bé (kể cả đơn từ bác sĩ khác) vào Sổ sức khỏe
          if (detail && Array.isArray(detail.prescriptions)) {
            for (const rawRx of detail.prescriptions) {
              const rxId = String(rawRx.prescription_id);
              if (!rxById.has(rxId)) {
                rxById.set(
                  rxId,
                  mapPrescriptionRow({
                    prescription_id: rawRx.prescription_id,
                    prescription_code: rawRx.prescription_code,
                    medical_record_id: Number(rawRx.medical_record_id ?? 0),
                    appointment_id: Number(rawRx.appointment_id ?? 0),
                    appointment_code: rawRx.appointment_code ?? null,
                    pet_id: rawRx.pet_id,
                    customer_id: Number(rawRx.customer_id ?? existingPet?.ownerId ?? 0),
                    doctor_user_id: Number(rawRx.doctor_user_id ?? 0),
                    doctor_name: rawRx.doctor_name ?? undefined,
                    prescribed_date: rawRx.prescribed_date,
                    diagnosis: rawRx.diagnosis ?? null,
                    severity_level: rawRx.severity_level === "SEVERE" ? "SEVERE" : "MILD",
                    max_refills: Number(rawRx.max_refills ?? 0),
                    used_refills: Number(rawRx.used_refills ?? 0),
                    prescription_status: rawRx.prescription_status || "ISSUED",
                    notes: rawRx.notes ?? null,
                    counter_payment_status: rawRx.counter_payment_status ?? "NONE",
                    counter_paid_at: rawRx.counter_paid_at ?? null,
                    total_amount: rawRx.total_amount,
                    created_at: rawRx.created_at ?? undefined,
                    items: (rawRx.items || []).map((it) => ({
                      prescription_item_id: it.prescription_item_id,
                      product_id: it.product_id,
                      product_code: it.product_code ?? undefined,
                      product_name: it.product_name,
                      unit: it.unit ?? undefined,
                      stock_quantity: it.stock_quantity ?? null,
                      quantity: it.quantity,
                      dosage: it.dosage,
                      duration_days: it.duration_days ?? null,
                      unit_price_snapshot: it.unit_price_snapshot,
                      instructions: it.instructions ?? null,
                      line_total: it.line_total,
                    })),
                  })
                );
              }
            }
          }
        }

        const allEmrs = emrResults.flat().map(mapMedicalRecordRow);
        const allHealth = scheduleResults.flat().map(mapHealthScheduleRow);
        const allPrescriptions = Array.from(rxById.values()).sort((a, b) =>
          b.issuedAt.localeCompare(a.issuedAt) || Number(b.id) - Number(a.id)
        );

        // Liên kết medicalRecordId & prescriptionId ngược vào appointments để UI nắm chính xác trạng thái
        const emrByApptId = new Map<string, string>();
        for (const mr of allEmrs) {
          if (mr.appointmentId) emrByApptId.set(mr.appointmentId, mr.id);
        }
        const rxByApptId = new Map<string, string>();
        for (const rx of allPrescriptions) {
          if (rx.appointmentId && !rxByApptId.has(rx.appointmentId)) {
            rxByApptId.set(rx.appointmentId, rx.id);
          }
        }
        const linkedAppts = mappedAppts.map((a) => ({
          ...a,
          medicalRecordId: emrByApptId.get(a.id) || a.medicalRecordId,
          prescriptionId: rxByApptId.get(a.id) || a.prescriptionId,
        }));

        setPets(Array.from(petMap.values()));
        setOwners(Array.from(ownerMap.values()));
        setStore((prev) => ({
          ...prev,
          profile: resolvedProfile,
          appointments: linkedAppts,
          prescriptions: allPrescriptions,
          medicalRecords: allEmrs,
          healthEntries: allHealth,
          weightLogs: liveWeightLogs,
          shifts: mappedShifts,
          shiftRequests: leaveRows.map((lr) => mapLeaveRowToShiftRequest(lr, resolvedId)),
          reviews: mappedReviews,
          notifications: mappedNotifications,
        }));
      } else {
        const [taskRows, leaveRows] = await Promise.all([
          fetchCareStaffTasksApi(),
          fetchCareStaffLeavesApi(),
        ]);

        const mappedAppts = mergeConsecutiveSameStaffAppointments(
          taskRows.map((r) => mapCareRowToAppt(r, resolvedId))
        );
        const petMap = new Map<string, ExpertPet>();
        const ownerMap = new Map<string, ExpertPetOwner>();

        for (const r of taskRows) {
          const pid = String(r.pet_id);
          const oid = r.customer_id ? String(r.customer_id) : `owner-${r.pet_id}`;
          if (!petMap.has(pid)) {
            const species = mapSpeciesCodeToExpert(r.species_code);
            petMap.set(pid, {
              id: pid,
              ownerId: oid,
              name: r.pet_name,
              species,
              breed: r.breed_name || r.custom_breed_name || "Thú cưng",
              birthDate: r.pet_birth_date ? String(r.pet_birth_date).slice(0, 10) : "2024-01-01",
              gender: r.pet_gender === "FEMALE" ? "female" : "male",
              weightKg: Number(r.pet_weight_kg ?? 0),
              allergies: r.pet_allergies || undefined,
              behaviors: r.pet_special_behaviors || undefined,
              isNeutered: String(r.pet_neutered_status || "").toUpperCase() === "NEUTERED",
              medicalLocked: Boolean(r.pet_medical_locked),
              photo: resolvePetAvatarSrc(r.pet_avatar_url, species),
            });
          }
          if (!ownerMap.has(oid)) {
            ownerMap.set(oid, {
              id: oid,
              fullName: r.customer_name,
              phone: r.customer_phone || "",
              email: r.customer_email || "",
            });
          }
        }

        for (const rev of reviewRows) {
          const oid = String(rev.customer_id);
          if (!ownerMap.has(oid)) {
            ownerMap.set(oid, {
              id: oid,
              fullName: rev.customer_name || `Khách hàng #${oid}`,
              phone: rev.customer_phone || "",
              email: "",
            });
          }
        }

        const uniquePetIds = Array.from(petMap.keys()).slice(0, 20);
        const petDetailResults = await Promise.all(
          uniquePetIds.map((pid) => fetchPetDetailApi(pid).catch(() => null))
        );
        for (const detail of petDetailResults) {
          if (!detail) continue;
          const pid = String(detail.pet_id ?? detail.id);
          const existingPet = petMap.get(pid);
          if (existingPet) {
            const detailSpecies = mapSpeciesCodeToExpert(detail.species_code);
            petMap.set(pid, {
              ...existingPet,
              species: detailSpecies,
              breed: detail.breed || detail.breed_name || detail.custom_breed_name || existingPet.breed,
              birthDate: detail.birth_date ? String(detail.birth_date).slice(0, 10) : existingPet.birthDate,
              photo: resolvePetAvatarSrc(
                detail.avatar_url || detail.avatar || existingPet.photo,
                detailSpecies
              ),
              medicalLocked: Boolean(detail.medical_locked),
              isNeutered: detail.neutered_status === "NEUTERED" || Boolean(detail.is_neutered),
            });
          }
        }

        setPets(Array.from(petMap.values()));
        setOwners(Array.from(ownerMap.values()));
        setStore((prev) => ({
          ...prev,
          profile: resolvedProfile,
          appointments: mappedAppts,
          shifts: mappedShifts,
          shiftRequests: leaveRows.map((lr) => mapLeaveRowToShiftRequest(lr, resolvedId)),
          reviews: mappedReviews,
          notifications: mappedNotifications,
        }));
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải dữ liệu ca làm việc từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, [baseProfile, isVet, resolvedId]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadClinicData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadClinicData]);

  const refreshNotifications = useCallback(
    async (withSpinner = false) => {
      if (withSpinner) setIsRefreshingNotifications(true);
      try {
        const rows = await fetchNotificationsApi({ limit: 50 });
        const mapped = rows.map((n) => mapBackendNotificationToExpert(n, resolvedId));
        setStore((prev) => ({
          ...prev,
          notifications: mapped,
        }));
      } catch {
        // Giữ nguyên danh sách hiện tại nếu mất mạng tạm thời
      } finally {
        if (withSpinner) setIsRefreshingNotifications(false);
      }
    },
    [resolvedId]
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshNotifications(false);
      }
    }, 30_000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshNotifications(false);
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [refreshNotifications]);

  const refreshFromStorage = useCallback(() => {
    void loadClinicData();
  }, [loadClinicData]);

  const appointmentActions = useExpertAppointmentActions({
    profile,
    isVet,
    appointments: store.appointments,
    setStore,
    reload: loadClinicData,
  });

  const clinicalAndPetActions = useExpertClinicalAndPetActions({
    profile,
    isVet,
    setStore,
    setPets,
    reload: loadClinicData,
  });

  const shiftActions = useExpertShiftActions({
    profile,
    isVet,
    appointments: store.appointments,
    shiftRequests: store.shiftRequests,
    reload: loadClinicData,
  });

  const reportReview = useCallback(
    (reviewId: string, reason: string) => {
      const numericId = Number(reviewId);
      if (!Number.isFinite(numericId) || numericId <= 0) {
        toast.error("Mã đánh giá không hợp lệ.");
        return;
      }
      const todayIso = getTodayLocalIso();
      void (async () => {
        try {
          await reportStaffReviewApi(numericId, reason.trim());
          setStore((prev) => ({
            ...prev,
            reviews: prev.reviews.map((rev) =>
              rev.id === reviewId
                ? { ...rev, reported: { reason: reason.trim(), at: todayIso, status: "sent" } }
                : rev
            ),
          }));
          toast.success("Đã gửi báo cáo đánh giá vi phạm lên Quản lý!");
          await loadClinicData();
        } catch (err) {
          toast.error(
            err instanceof Error
              ? err.message
              : "Không thể gửi báo cáo đánh giá."
          );
        }
      })();
    },
    [loadClinicData]
  );

  const markNotificationAsRead = useCallback((id: string) => {
    setStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, unread: false } : n
      ),
    }));
    const numericId = Number(id);
    if (Number.isInteger(numericId) && numericId > 0) {
      void markNotificationReadApi(numericId).catch(() => {});
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, unread: false })),
    }));
    void markAllNotificationsReadApi().catch(() => {});
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<ExpertProfile>, options?: { silent?: boolean }) => {
      const apiPayload: {
        fullName?: string;
        phone?: string;
        avatar?: string;
        biography?: string;
        specialization?: string;
      } = {};
      if (patch.fullName !== undefined && patch.fullName.trim()) {
        apiPayload.fullName = patch.fullName.trim();
      }
      if (patch.phone !== undefined) {
        apiPayload.phone = patch.phone.trim();
      }
      if (patch.avatar !== undefined && !patch.avatar.startsWith("data:")) {
        apiPayload.avatar = patch.avatar;
      }
      if (patch.bio !== undefined) {
        apiPayload.biography = patch.bio.trim();
      }
      if (Array.isArray(patch.specialties)) {
        apiPayload.specialization = patch.specialties.join(", ").slice(0, 200);
      }

      if (Object.keys(apiPayload).length > 0) {
        await updateProfileUser(apiPayload);
      }
      setProfileOverrides((prev) => ({ ...prev, ...patch }));
      if (!options?.silent) {
        toast.success("Đã lưu hồ sơ chuyên viên.");
      }
    },
    []
  );

  const value: ExpertContextValue = {
    profile,
    isVet,
    store,
    scopedPets: pets,
    scopedOwners: owners,
    allServices,
    allPets: pets,
    allOwners: owners,
    loading,
    error,
    ...appointmentActions,
    ...clinicalAndPetActions,
    ...shiftActions,
    reportReview,
    markNotificationAsRead,
    markAllNotificationsRead,
    isRefreshingNotifications,
    refreshNotifications,
    updateProfile,
    refreshFromStorage,
  };

  return (
    <ExpertContext.Provider value={value}>{children}</ExpertContext.Provider>
  );
}

export function useExpert() {
  const ctx = useContext(ExpertContext);
  if (!ctx) {
    throw new Error("useExpert must be used within an ExpertProvider");
  }
  return ctx;
}
