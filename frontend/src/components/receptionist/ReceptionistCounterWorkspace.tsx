"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ConciergeBell,
  CreditCard,
  Loader2,
  RefreshCw,
  Search,
  UserX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatBookingInternalNote } from "@/utils/auditLogFormatter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TablePagination } from "@/components/ui/table-pagination";
import { ROUTES } from "@/constants/config.constant";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import { evaluateCheckinGraceState } from "@/policies/bookingPolicy";
import {
  type ExtendedBooking,
  isBookingPaid,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import {
  type CounterBookingPrescriptionSummary,
  evaluateCustomerViolationStatus,
  evaluateWeightPriceAdjustment,
  isBookingOverdue15Min,
  resolveBookingSpeciesForWeight,
  resolveDeclaredWeightKg,
  validatePetWeightForSpecies,
  type ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";
import {
  adjustCounterWeightApi,
  checkInBookingApi,
  collectCashPaymentApi,
  completeEmergencyRefundApi,
  createCounterManualLedgerApi,
  createCounterPayosQrApi,
  delayBooking30mApi,
  fetchCounterAppointmentsApi,
  fetchEmergencyRefundsApi,
  markBookingNoShowApi,
  revertBookingNoShowApi,
  type CounterAppointmentRow,
  type CounterPrescriptionRow,
  type EmergencyRefundRow,
} from "@/services/animora/receptionistApi";
import {
  cancelBookingApi,
} from "@/services/animora/bookingApi";
import { getPayosPaymentStatusApi } from "@/services/animora/paymentApi";
import { useReceptionistActor } from "@/hooks/receptionist/useReceptionistActor";
import { usePublicServicesCatalog } from "@/hooks/booking/useSyncedActiveServices";
import {
  mapCounterItemsToBookingLineItems,
  mapSqlAppointmentStatus,
  resolveCounterServiceDisplayName,
  resolveCounterWeightRange,
} from "@/data/receptionist/counterAppointmentMapper";
import { CounterActionModals } from "./modals/CounterActionModals";
import { CounterV15ActionModals } from "./modals/CounterV15ActionModals";
import {
  CounterBookingRowCard,
  hasActualWeightRecorded,
} from "./counter/CounterBookingRowCard";
import {
  type CounterDateScope,
  filterBookingsByDateScope,
  formatWeekRangeLabel,
  getCurrentWeekDateBounds,
  isBookingEligibleForPendingSettlementTab,
} from "@/policies/receptionist/counterTabPolicy";
const PAGE_SIZE = 5;

type CounterTab =
  | "all"
  | "waiting_checkin"
  | "in_clinic"
  | "unpaid"
  | "completed"
  | "noshow";

function mapSpeciesName(code?: string, name?: string): string {
  if (name) return name;
  switch (String(code || "").toUpperCase()) {
    case "CAT":
      return "Mèo";
    case "RABBIT":
      return "Thỏ";
    case "RODENT":
      return "Chuột";
    default:
      return "Chó";
  }
}

function mapCounterAppointmentToBooking(row: CounterAppointmentRow): ExtendedBooking {
  const start = String(row.start_time || "09:00").slice(0, 5);
  const end = String(row.end_time || "10:00").slice(0, 5);
  const amount = Number(row.final_total_amount ?? row.subtotal_amount ?? 0);
  const rawPaid = Number(row.paid_amount ?? 0);
  const sqlPaidFlag = String(row.payment_status || "").toUpperCase() === "PAID";
  const resolvedPaidAmount =
    sqlPaidFlag && rawPaid === 0 ? amount : rawPaid;
  const serviceBalanceDue =
    row.service_balance_due !== undefined
      ? Math.max(0, Number(row.service_balance_due))
      : Math.max(0, amount - resolvedPaidAmount);
  const refundedAmt = Math.max(0, Number(row.refunded_amount ?? 0));
  const rowStatusUpper = String(row.appointment_status || "").toUpperCase();
  const isInactiveRow = ["CANCELLED", "HOLD_EXPIRED", "NO_SHOW"].includes(rowStatusUpper);
  const serviceRefundDue =
    row.service_refund_due !== undefined
      ? Math.max(0, Number(row.service_refund_due))
      : !isInactiveRow && resolvedPaidAmount > 0
        ? Math.max(0, resolvedPaidAmount - refundedAmt - amount)
        : 0;
  const isPaid = sqlPaidFlag && serviceBalanceDue <= 0;
  const isPostpaid = String(row.payment_timing || "").toUpperCase() === "POSTPAID";
  const declaredWeightKg =
    row.booked_weight_kg !== null && row.booked_weight_kg !== undefined
      ? Number(row.booked_weight_kg)
      : row.pet_weight_kg !== null && row.pet_weight_kg !== undefined
        ? Number(row.pet_weight_kg)
        : undefined;
  const lineItems = mapCounterItemsToBookingLineItems(row.items);
  const preferredSurcharge = Number(row.preferred_surcharge_total ?? 0);
  const weightDelta = Number(row.weight_adjustment_delta ?? 0);
  return {
    id: String(row.appointment_id),
    code: row.appointment_code || `DL-${row.appointment_id}`,
    fullName: row.customer_name || "Khách hàng",
    phone: row.customer_phone || "",
    email: row.customer_email || "",
    petId: String(row.pet_id),
    petName: row.pet_name || "Thú cưng",
    petType: mapSpeciesName(row.species_code, row.species_name),
    service: resolveCounterServiceDisplayName(row),
    items: lineItems,
    date: String(row.scheduled_date || "").slice(0, 10),
    timeSlot: `${start} - ${end}`,
    startTime: start,
    endTime: end,
    durationMinutes: Number(row.total_duration_minutes ?? 45),
    status: mapSqlAppointmentStatus(row.appointment_status),
    bookingChannel: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentTiming: isPostpaid ? "postpaid" : "prepaid",
    paymentMethod: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentStatus: isPaid ? "paid" : "unpaid",
    paymentState: isPaid ? "paid" : "unpaid",
    estimatedPrice: amount,
    price: amount,
    paidAmount: resolvedPaidAmount,
    serviceBalanceDue,
    serviceRefundDue,
    refundAmount: refundedAmt,
    differenceAmount: weightDelta !== 0 ? weightDelta : undefined,
    adjustedPrice: weightDelta !== 0 ? amount : undefined,
    isPreferredStaff: Boolean(row.is_preferred_staff) || preferredSurcharge > 0,
    preferredStaffSurcharge: preferredSurcharge > 0 ? preferredSurcharge : undefined,
    weightRange: resolveCounterWeightRange(declaredWeightKg),
    declaredWeightKg,
    actualWeightKg:
      row.counter_actual_weight_kg !== null && row.counter_actual_weight_kg !== undefined
        ? Number(row.counter_actual_weight_kg)
        : undefined,
    checkedInAt: row.checked_in_at || undefined,
    delayed30mCount: Number(row.delayed_30m_count ?? 0),
    doctorId: row.primary_staff_user_id ? String(row.primary_staff_user_id) : undefined,
    doctorName: row.primary_staff_name || undefined,
    staffName: row.primary_staff_name || undefined,
    note: row.customer_note || undefined,
    internalNote: formatBookingInternalNote(row.internal_note),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapCounterPrescriptionToSummary(
  rx: CounterPrescriptionRow,
  ownerId: string
): CounterBookingPrescriptionSummary {
  const lines = (rx.items || []).map((it) => {
    const qty = Math.max(1, Number(it.quantity ?? 1));
    const unitPrice = Number(it.unit_price_snapshot ?? it.selling_price ?? 0);
    const currentStock = Number(it.stock_quantity ?? 0);
    return {
      medicineId: String(it.product_id),
      shopProductId: String(it.product_id),
      name: it.product_name,
      dosage: it.dosage || "Theo chỉ định",
      days: Number(it.duration_days ?? 5) || 5,
      instruction: it.instructions || "Theo hướng dẫn của bác sĩ",
      quantity: qty,
      unitPrice,
      lineTotal: Number(it.line_total ?? unitPrice * qty),
      currentStock,
      hasEnoughStock: currentStock >= qty,
    };
  });
  const totalAmount = Number(
    rx.total_amount ?? lines.reduce((sum, l) => sum + l.lineTotal, 0)
  );
  const allInStock = lines.every((l) => l.hasEnoughStock);
  const isPaidAtCounter =
    String(rx.counter_payment_status || "NONE").toUpperCase() === "PAID_AT_COUNTER";

  return {
    prescription: {
      id: String(rx.prescription_id),
      code: rx.prescription_code || `RX-${rx.prescription_id}`,
      expertId: String(rx.doctor_user_id),
      doctorName: rx.doctor_name || undefined,
      petId: String(rx.pet_id),
      ownerId,
      appointmentId: String(rx.appointment_id),
      medicalRecordId: rx.medical_record_id ? String(rx.medical_record_id) : undefined,
      issuedAt: String(rx.prescribed_date || rx.created_at || "").slice(0, 10),
      diagnosis: rx.diagnosis || rx.notes || "Đơn thuốc bác sĩ kê",
      severity: String(rx.severity_level || "").toUpperCase() === "SEVERE" ? "severe" : "mild",
      lines: lines.map((l) => ({
        medicineId: l.medicineId,
        medicineName: l.name,
        unitPrice: l.unitPrice,
        lineTotal: l.lineTotal,
        quantity: l.quantity,
        dosage: l.dosage,
        days: l.days,
        instruction: l.instruction,
      })),
      refillsAllowed: Number(rx.max_refills ?? 0),
      refillsUsed: Number(rx.used_refills ?? 0),
      refillLog: [],
      counterPaymentStatus: rx.counter_payment_status || "NONE",
      totalAmount,
      note: rx.notes || undefined,
    },
    vetName: rx.doctor_name || "Bác sĩ Thú y",
    lines,
    totalAmount,
    allInStock,
    isPaidAtCounter,
  };
}

export function ReceptionistCounterWorkspace() {
  const { actorName } = useReceptionistActor();
  const { services: liveServices, weightTiers: liveWeightTiers } = usePublicServicesCatalog();
  const todayIso = useMemo(() => getTodayLocalIso(), []);

  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [prescriptionsByBookingId, setPrescriptionsByBookingId] = useState<
    Record<string, CounterBookingPrescriptionSummary[]>
  >({});
  const [serviceDueByBookingId, setServiceDueByBookingId] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [dateScope, setDateScope] = useState<CounterDateScope>("all");
  const [weekOffset, setWeekOffset] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState<CounterTab>("all");

  const [undoNoShowTarget, setUndoNoShowTarget] = useState<ExtendedBooking | null>(null);
  const [undoNoShowReason, setUndoNoShowReason] = useState("");

  const [weightModalTarget, setWeightModalTarget] = useState<ExtendedBooking | null>(null);
  const [actualWeightInput, setActualWeightInput] = useState<string>("5.0");
  const [weightSource, setWeightSource] = useState<"vet_measured" | "counter_measured">(
    "counter_measured"
  );
  const [weightDecisionReason, setWeightDecisionReason] = useState("");

  const [collectTarget, setCollectTarget] = useState<ExtendedBooking | null>(null);
  const [collectMethod, setCollectMethod] = useState<"cash" | "bank_transfer" | "payos_qr">("cash");
  const [collectIncludeRx, setCollectIncludeRx] = useState<boolean>(true);

  const [manualLedgerTarget, setManualLedgerTarget] = useState<ExtendedBooking | null>(null);
  const [manualAmount, setManualAmount] = useState<string>("0");
  const [manualMethod, setManualMethod] = useState<"cash" | "bank_transfer">("cash");
  const [manualTxRef, setManualTxRef] = useState("");
  const [manualReason, setManualReason] = useState("");
  const [isSubmittingManualLedger, setIsSubmittingManualLedger] = useState(false);

  const [emergencyRefunds, setEmergencyRefunds] = useState<EmergencyRefundRow[]>([]);
  const [refundTarget, setRefundTarget] = useState<EmergencyRefundRow | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundTxRef, setRefundTxRef] = useState("");
  const [isCompletingRefund, setIsCompletingRefund] = useState(false);

  const [previewInvoice, setPreviewInvoice] = useState<ServiceInvoiceRecord | null>(null);

  const [rxTarget, setRxTarget] = useState<{
    booking: ExtendedBooking;
    summary: CounterBookingPrescriptionSummary;
  } | null>(null);
  const [rxPaymentMethod, setRxPaymentMethod] = useState<"cash" | "bank_transfer" | "payos_qr">("cash");

  const [rescheduleTarget, setRescheduleTarget] = useState<ExtendedBooking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("09:00");
  const [rescheduleReason, setRescheduleReason] = useState("");

  const [cancelTarget, setCancelTarget] = useState<ExtendedBooking | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelWaivePenalty, setCancelWaivePenalty] = useState(false);

  const [pendingPayosOrders, setPendingPayosOrders] = useState<
    Array<{ orderCode: number; bookingCode: string; label: string; createdAt: number }>
  >([]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, pendingRefunds] = await Promise.all([
        fetchCounterAppointmentsApi(),
        fetchEmergencyRefundsApi().catch(() => [] as EmergencyRefundRow[]),
      ]);
      setEmergencyRefunds(pendingRefunds);
      const nextRxMap: Record<string, CounterBookingPrescriptionSummary[]> = {};
      const nextDueMap: Record<string, number> = {};
      for (const row of rows) {
        const key = String(row.appointment_id);
        nextRxMap[key] = Array.isArray(row.prescriptions)
          ? row.prescriptions.map((rx) =>
              mapCounterPrescriptionToSummary(rx, String(row.customer_id))
            )
          : [];
        nextDueMap[key] =
          row.service_balance_due !== undefined
            ? Number(row.service_balance_due)
            : String(row.payment_status || "").toUpperCase() === "PAID"
              ? 0
              : Number(row.final_total_amount ?? row.subtotal_amount ?? 0);
      }
      setPrescriptionsByBookingId(nextRxMap);
      setServiceDueByBookingId(nextDueMap);
      setBookings(rows.map(mapCounterAppointmentToBooking));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách lịch hẹn tại quầy từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadBookings();
    });
    const timer = window.setInterval(() => {
      void loadBookings();
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [loadBookings]);

  useEffect(() => {
    if (pendingPayosOrders.length === 0) return;
    let cancelled = false;
    let checking = false;

    const checkPendingOrders = async () => {
      if (cancelled || checking) return;
      checking = true;
      const now = Date.now();
      const settledCodes = new Set<number>();
      let hasPaid = false;

      try {
        for (const item of pendingPayosOrders) {
          if (now - item.createdAt > 10 * 60 * 1000) {
            settledCodes.add(item.orderCode);
            continue;
          }
          try {
            const info = await getPayosPaymentStatusApi(item.orderCode);
            const normalized = String(info?.status || "").toUpperCase();
            if (normalized === "PAID") {
              settledCodes.add(item.orderCode);
              hasPaid = true;
              if (!cancelled) {
                toast.success(
                  `PayOS đã xác nhận ${item.label} cho đơn ${item.bookingCode}!`
                );
              }
            } else if (normalized === "CANCELLED" || normalized === "EXPIRED") {
              settledCodes.add(item.orderCode);
            }
          } catch {
            // Chờ chu kỳ đối soát tiếp theo nếu PayOS/API tạm gián đoạn
          }
        }

        if (!cancelled && settledCodes.size > 0) {
          setPendingPayosOrders((prev) =>
            prev.filter((entry) => !settledCodes.has(entry.orderCode))
          );
        }
        if (!cancelled && hasPaid) {
          await loadBookings();
        }
      } finally {
        checking = false;
      }
    };

    const timer = window.setInterval(() => {
      void checkPendingOrders();
    }, 3_000);

    const handleResumeCheck = () => {
      if (document.visibilityState === "hidden") return;
      void checkPendingOrders();
    };

    window.addEventListener("focus", handleResumeCheck);
    document.addEventListener("visibilitychange", handleResumeCheck);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", handleResumeCheck);
      document.removeEventListener("visibilitychange", handleResumeCheck);
    };
  }, [pendingPayosOrders, loadBookings]);

  const handleCheckIn = async (booking: ExtendedBooking) => {
    try {
      await checkInBookingApi(booking.id);
      toast.success(
        `Đã Check-in cho khách ${booking.fullName} (Bé ${booking.petName || "cưng"})!`
      );
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể check-in.");
    }
  };

  const handleDelay30Minutes = async (booking: ExtendedBooking) => {
    try {
      await delayBooking30mApi(booking.id, "Lễ tân dời 30 phút tại quầy");
      toast.success(`Đã dời 30 phút cho lịch hẹn ${booking.code || booking.id}!`);
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể dời 30 phút.");
    }
  };

  const handleMarkNoShow = async (booking: ExtendedBooking) => {
    try {
      await markBookingNoShowApi(booking.id, "Khách quá 15 phút ân hạn chưa đến");
      toast.warning(
        `Đã chuyển đơn ${booking.code || booking.id} sang "Không đến" và nhả slot!`
      );
      await loadBookings();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể đánh dấu Không đến."
      );
    }
  };

  const handleConfirmUndoNoShow = async () => {
    if (!undoNoShowTarget) return;
    if (undoNoShowReason.trim().length < 4) {
      toast.error("Vui lòng nhập lý do hoàn tác Không đến (≥ 4 ký tự).");
      return;
    }
    try {
      await revertBookingNoShowApi(undoNoShowTarget.id, undoNoShowReason.trim());
      toast.success(`Đã hoàn tác Không đến cho đơn ${undoNoShowTarget.code}!`);
      setUndoNoShowTarget(null);
      setUndoNoShowReason("");
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể hoàn tác Không đến.");
    }
  };

  const handleOpenWeightModal = (booking: ExtendedBooking) => {
    if (hasActualWeightRecorded(booking)) {
      toast.info("Đơn này đã ghi nhận cân nặng thực tế, không cần nhập lại.");
      return;
    }
    const declaredKg = resolveDeclaredWeightKg(booking);
    setWeightModalTarget(booking);
    setActualWeightInput(String(declaredKg));
    setWeightSource("counter_measured");
    setWeightDecisionReason("");
  };

  const weightInputValidation = useMemo(() => {
    if (!weightModalTarget) return null;
    const species = resolveBookingSpeciesForWeight(weightModalTarget);
    return validatePetWeightForSpecies(species, actualWeightInput);
  }, [weightModalTarget, actualWeightInput]);

  const currentWeightQuote = useMemo(() => {
    if (!weightModalTarget || !weightInputValidation?.valid) return null;
    const parsed = weightInputValidation.weightKg;
    if (!parsed || parsed <= 0) return null;
    try {
      return evaluateWeightPriceAdjustment(weightModalTarget, parsed, {
        services: liveServices,
        weightTiers: liveWeightTiers,
      });
    } catch {
      return null;
    }
  }, [weightModalTarget, weightInputValidation, liveServices, liveWeightTiers]);

  const handleApplyWeightDecision = async (customerAccepted: boolean) => {
    if (!weightModalTarget) return;
    if (!weightInputValidation?.valid || !weightInputValidation.weightKg) {
      toast.error(
        weightInputValidation?.error ||
          "Vui lòng nhập cân nặng thực tế nằm trong ngưỡng hợp lệ của loài."
      );
      return;
    }
    const targetStatus = weightModalTarget.status || "";
    const needsCheckin =
      targetStatus === "Mới" ||
      targetStatus === "Đã xác nhận" ||
      targetStatus === "Giữ chỗ";
    try {
      if (customerAccepted && needsCheckin) {
        await checkInBookingApi(weightModalTarget.id);
      }
      const res = await adjustCounterWeightApi(weightModalTarget.id, {
        counterActualWeightKg: weightInputValidation.weightKg,
        customerAccepted,
        reason: weightDecisionReason.trim() || undefined,
      });
      setWeightModalTarget(null);
      if (customerAccepted) {
        if (res?.actionRequired === "COLLECT_DELTA" && Number(res.balanceDue || 0) > 0) {
          toast.warning(
            needsCheckin
              ? `Đã Check-in & cập nhật cân ${weightInputValidation.weightKg}kg. Cần thu bù thêm ${Number(res.balanceDue).toLocaleString("vi-VN")}đ trước khi hoàn thành ca!`
              : `Đã cập nhật cân ${weightInputValidation.weightKg}kg. Cần thu bù thêm ${Number(res.balanceDue).toLocaleString("vi-VN")}đ trước khi hoàn thành ca!`
          );
        } else if (res?.actionRequired === "REFUND_DELTA" && Number(res.overpaidRefundDue || 0) > 0) {
          toast.info(
            needsCheckin
              ? `Đã Check-in & cập nhật cân giảm ${weightInputValidation.weightKg}kg. Cần hoàn lại ${Number(res.overpaidRefundDue).toLocaleString("vi-VN")}đ cho khách — bấm "Hoàn chênh lệch" để chi hoàn!`
              : `Đã cập nhật cân giảm ${weightInputValidation.weightKg}kg. Cần hoàn lại ${Number(res.overpaidRefundDue).toLocaleString("vi-VN")}đ cho khách!`
          );
        } else {
          toast.success(
            needsCheckin
              ? `Đã Check-in & ghi nhận cân thực tế ${weightInputValidation.weightKg}kg cho bé ${weightModalTarget.petName || "cưng"}!`
              : `Đã cập nhật cân nặng thực tế ${weightInputValidation.weightKg}kg và đồng bộ giá mới!`
          );
        }
      } else {
        toast.success("Khách từ chối giá cân mới — Đã hủy miễn phí (0đ, 0 vi phạm)!");
      }
      await loadBookings();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Lỗi xử lý check-in & cân thực tế."
      );
    }
  };

  const collectUnpaidRx = useMemo(() => {
    if (!collectTarget) return null;
    const list = prescriptionsByBookingId[collectTarget.id] || [];
    return list.find((s) => !s.isPaidAtCounter) || null;
  }, [collectTarget, prescriptionsByBookingId]);

  const handleConfirmCollectPayment = async () => {
    if (!collectTarget) return;
    const shouldIncludeRx = Boolean(
      collectUnpaidRx && collectIncludeRx && collectUnpaidRx.allInStock
    );
    const collectMode = shouldIncludeRx ? "ALL" : "SERVICE_ONLY";
    const prescriptionId = shouldIncludeRx
      ? Number(collectUnpaidRx?.prescription.id)
      : null;

    try {
      if (collectMethod === "payos_qr") {
        const qr = await createCounterPayosQrApi(collectTarget.id, {
          collectMode,
          includePrescription: shouldIncludeRx,
          prescriptionId,
        });
        if (qr?.orderCode) {
          const orderCodeNum = Number(qr.orderCode);
          const bookingCode = collectTarget.code || collectTarget.id;
          setPendingPayosOrders((prev) => [
            ...prev.filter((item) => item.orderCode !== orderCodeNum),
            {
              orderCode: orderCodeNum,
              bookingCode,
              label: shouldIncludeRx ? "thanh toán dịch vụ & đơn thuốc" : "thanh toán dịch vụ",
              createdAt: Date.now(),
            },
          ]);
        }
        if (qr?.checkoutUrl) {
          window.open(qr.checkoutUrl, "_blank", "noopener,noreferrer");
        }
        toast.success(
          `Đã tạo mã QR PayOS cho đơn ${collectTarget.code} (${Number(qr.grandTotal || 0).toLocaleString("vi-VN")}đ)!`
        );
      } else {
        const res = await collectCashPaymentApi(collectTarget.id, {
          paymentMethod: collectMethod === "bank_transfer" ? "BANK_TRANSFER" : "CASH",
          collectMode,
          includePrescription: shouldIncludeRx,
          prescriptionId,
        });
        const serviceAmount = Number(collectTarget.price ?? collectTarget.estimatedPrice ?? 0);
        const rxAmount = Number(res.prescription_collected ?? res.prescriptionTotal ?? 0);
        const finalGrand = Number(res.grand_total ?? serviceAmount + rxAmount);
        setPreviewInvoice({
          id: String(res.invoice_id || `inv-${Date.now()}`),
          invoiceCode: res.invoice_code || `INV-${collectTarget.code}`,
          bookingId: collectTarget.id,
          bookingCode: collectTarget.code || collectTarget.id,
          customerName: collectTarget.fullName,
          customerPhone: collectTarget.phone,
          petName: collectTarget.petName || "Thú cưng",
          petSpecies: collectTarget.petType || "Chó",
          serviceName: collectTarget.service,
          bookingChannel: collectTarget.bookingChannel || "counter",
          paymentTiming: collectTarget.paymentTiming || "postpaid",
          originalPrice: serviceAmount,
          prescriptionTotal: rxAmount,
          alreadyPaidService: Number(res.already_paid_service ?? res.alreadyPaidService ?? 0),
          collectedNow: Number(res.collected_now ?? res.collectedNow ?? finalGrand),
          weightDifferenceAmount: 0,
          finalAmount: finalGrand,
          paymentMethod: collectMethod === "bank_transfer" ? "bank_transfer" : "cash",
          issuedAt: new Date().toISOString(),
          issuedBy: actorName,
        });
        toast.success(
          shouldIncludeRx
            ? `Đã thu gộp dịch vụ & đơn thuốc (${Number(res.collected_now ?? finalGrand).toLocaleString("vi-VN")}đ) cho đơn ${collectTarget.code}!`
            : `Đã thu tiền dịch vụ và xuất hóa đơn cho đơn ${collectTarget.code}!`
        );
      }
      setCollectTarget(null);
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể thu tiền tại quầy.");
    }
  };

  const handleConfirmManualLedger = async () => {
    if (!manualLedgerTarget || isSubmittingManualLedger) return;
    const parsedAmount = Number(manualAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Vui lòng nhập số tiền hoàn hợp lệ lớn hơn 0.");
      return;
    }
    const cleanReason = manualReason.trim();
    if (cleanReason.length < 3) {
      toast.error("Vui lòng nhập lý do hoàn tiền tối thiểu 3 ký tự.");
      return;
    }
    setIsSubmittingManualLedger(true);
    try {
      const paymentMethod = manualMethod === "cash" ? "CASH" : "BANK_TRANSFER";
      await createCounterManualLedgerApi({
        appointmentId: manualLedgerTarget.id,
        direction: "REFUND",
        amount: parsedAmount,
        paymentMethod,
        transactionRef: manualMethod !== "cash" ? manualTxRef.trim() || undefined : undefined,
        reason: cleanReason,
      });
      toast.success(
        `Đã xác nhận hoàn chênh lệch ${parsedAmount.toLocaleString("vi-VN")}đ cho đơn ${manualLedgerTarget.code}!`
      );
      setManualLedgerTarget(null);
      setManualTxRef("");
      setManualReason("");
      await loadBookings();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể xác nhận hoàn tiền chênh lệch."
      );
    } finally {
      setIsSubmittingManualLedger(false);
    }
  };

  const handleConfirmEmergencyRefund = async () => {
    if (!refundTarget || isCompletingRefund) return;
    const cleanReason = refundReason.trim();
    if (cleanReason.length < 2) {
      toast.error("Vui lòng nhập ghi chú xác nhận chi hoàn.");
      return;
    }
    const needsRef = String(refundTarget.payment_method || "").toUpperCase() !== "CASH";
    if (needsRef && !refundTxRef.trim()) {
      toast.error("Khoản hoàn không dùng tiền mặt bắt buộc nhập mã giao dịch chuyển khoản.");
      return;
    }
    setIsCompletingRefund(true);
    try {
      await completeEmergencyRefundApi(refundTarget.payment_id, {
        reason: cleanReason,
        transactionRef: refundTxRef.trim() || undefined,
      });
      toast.success(
        `Đã xác nhận chi hoàn ${Number(refundTarget.amount).toLocaleString("vi-VN")}đ cho đơn ${refundTarget.appointment_code}!`
      );
      setRefundTarget(null);
      setRefundReason("");
      setRefundTxRef("");
      await loadBookings();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xác nhận chi hoàn khẩn cấp."
      );
    } finally {
      setIsCompletingRefund(false);
    }
  };

  const handleConfirmCollectRx = async () => {
    if (!rxTarget) return;
    const rxId = Number(rxTarget.summary.prescription.id);
    try {
      if (rxPaymentMethod === "payos_qr") {
        const qr = await createCounterPayosQrApi(rxTarget.booking.id, {
          collectMode: "PRESCRIPTION_ONLY",
          includePrescription: true,
          prescriptionId: rxId,
        });
        if (qr?.orderCode) {
          const orderCodeNum = Number(qr.orderCode);
          const bookingCode = rxTarget.booking.code || rxTarget.booking.id;
          setPendingPayosOrders((prev) => [
            ...prev.filter((item) => item.orderCode !== orderCodeNum),
            {
              orderCode: orderCodeNum,
              bookingCode,
              label: `thanh toán đơn thuốc ${rxTarget.summary.prescription.code}`,
              createdAt: Date.now(),
            },
          ]);
        }
        if (qr?.checkoutUrl) {
          window.open(qr.checkoutUrl, "_blank", "noopener,noreferrer");
        }
        toast.success(
          `Đã tạo mã VietQR PayOS thu tiền đơn thuốc ${rxTarget.summary.prescription.code} (${Number(qr.grandTotal || rxTarget.summary.totalAmount).toLocaleString("vi-VN")}đ)!`
        );
      } else {
        const rxAutoNote = `Thu tiền đơn thuốc ${rxTarget.summary.prescription.code} tại quầy`;
        const res = await collectCashPaymentApi(rxTarget.booking.id, {
          paymentMethod: rxPaymentMethod === "bank_transfer" ? "BANK_TRANSFER" : "CASH",
          collectMode: "PRESCRIPTION_ONLY",
          includePrescription: true,
          prescriptionId: rxId,
          notes: rxAutoNote,
        });
        const servicePrice = Number(rxTarget.booking.price ?? rxTarget.booking.estimatedPrice ?? 0);
        const rxAmount = Number(res.prescription_collected ?? rxTarget.summary.totalAmount);
        setPreviewInvoice({
          id: String(res.invoice_id || `inv-rx-${Date.now()}`),
          invoiceCode: res.invoice_code || `INV-${rxTarget.booking.code}`,
          bookingId: rxTarget.booking.id,
          bookingCode: rxTarget.booking.code || rxTarget.booking.id,
          customerName: rxTarget.booking.fullName,
          customerPhone: rxTarget.booking.phone,
          petName: rxTarget.booking.petName || "Thú cưng",
          petSpecies: rxTarget.booking.petType || "Chó",
          serviceName: `${rxTarget.booking.service} + Đơn thuốc ${rxTarget.summary.prescription.code}`,
          bookingChannel: rxTarget.booking.bookingChannel || "counter",
          paymentTiming: rxTarget.booking.paymentTiming || "prepaid",
          originalPrice: servicePrice,
          prescriptionTotal: rxAmount,
          alreadyPaidService: Number(res.already_paid_service ?? (isBookingPaid(rxTarget.booking) ? servicePrice : 0)),
          collectedNow: Number(res.collected_now ?? rxAmount),
          weightDifferenceAmount: 0,
          finalAmount: Number(res.grand_total ?? servicePrice + rxAmount),
          paymentMethod: rxPaymentMethod === "bank_transfer" ? "bank_transfer" : "cash",
          issuedAt: new Date().toISOString(),
          issuedBy: actorName,
          note: rxAutoNote,
        });
        toast.success(
          `Đã thu tiền đơn thuốc ${rxTarget.summary.prescription.code} (${rxAmount.toLocaleString("vi-VN")}đ) & trừ kho chung thành công!`
        );
      }
      setRxTarget(null);
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể thu tiền đơn thuốc.");
    }
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget) return;
    try {
      await delayBooking30mApi(
        rescheduleTarget.id,
        rescheduleReason.trim() || `Dời lịch tại quầy (${rescheduleDate} ${rescheduleTime})`
      );
      setRescheduleTarget(null);
      setRescheduleReason("");
      toast.success("Đã cập nhật dời lịch hẹn tại quầy!");
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đổi lịch tại quầy.");
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      await cancelBookingApi(
        Number(cancelTarget.id),
        cancelReason.trim() || "Hủy lịch hẹn tại quầy Lễ tân"
      );
      setCancelTarget(null);
      setCancelReason("");
      setCancelWaivePenalty(false);
      toast.success(`Đã hủy lịch ${cancelTarget.code || cancelTarget.id}!`);
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể hủy lịch tại quầy.");
    }
  };

  const weekBounds = useMemo(
    () => getCurrentWeekDateBounds(todayIso, weekOffset),
    [todayIso, weekOffset]
  );

  const scopedBookings = useMemo(
    () => filterBookingsByDateScope(bookings, dateScope, todayIso, weekOffset),
    [bookings, dateScope, todayIso, weekOffset]
  );

  const weekBookingsCount = useMemo(
    () => filterBookingsByDateScope(bookings, "week", todayIso, weekOffset).length,
    [bookings, todayIso, weekOffset]
  );

  const todayBookingsCount = useMemo(
    () => filterBookingsByDateScope(bookings, "today", todayIso).length,
    [bookings, todayIso]
  );

  const counts = useMemo(() => {
    const waitingCheckin = scopedBookings.filter((b) => {
      const st = b.status || "Mới";
      return st === "Mới" || st === "Đã xác nhận";
    }).length;
    const inClinic = scopedBookings.filter(
      (b) => b.status === "Đã đến" || b.status === "Đang làm"
    ).length;
    const unpaid = scopedBookings.filter((b) =>
      isBookingEligibleForPendingSettlementTab(
        b,
        prescriptionsByBookingId[b.id] || []
      )
    ).length;
    const completed = scopedBookings.filter((b) => b.status === "Hoàn thành").length;
    const noshow = scopedBookings.filter((b) => b.status === "Không đến").length;
    return { waitingCheckin, inClinic, unpaid, completed, noshow };
  }, [scopedBookings, prescriptionsByBookingId]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return scopedBookings.filter((b) => {
      const status = b.status || "Mới";
      if (
        activeTab === "waiting_checkin" &&
        status !== "Mới" &&
        status !== "Đã xác nhận"
      ) {
        return false;
      }
      if (activeTab === "in_clinic" && status !== "Đã đến" && status !== "Đang làm") {
        return false;
      }
      if (
        activeTab === "unpaid" &&
        !isBookingEligibleForPendingSettlementTab(
          b,
          prescriptionsByBookingId[b.id] || []
        )
      ) {
        return false;
      }
      if (activeTab === "completed" && status !== "Hoàn thành") {
        return false;
      }
      if (activeTab === "noshow" && status !== "Không đến") {
        return false;
      }
      if (!q) return true;
      return (
        b.fullName.toLowerCase().includes(q) ||
        b.phone.replace(/\s+/g, "").includes(q.replace(/\s+/g, "")) ||
        (b.petName && b.petName.toLowerCase().includes(q)) ||
        (b.code && b.code.toLowerCase().includes(q)) ||
        b.service.toLowerCase().includes(q)
      );
    });
  }, [scopedBookings, activeTab, searchQuery, prescriptionsByBookingId]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBookings = filteredBookings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const hasActiveFilter = Boolean(
    searchQuery.trim() || activeTab !== "all" || dateScope !== "all"
  );

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      {/* Compact Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <ConciergeBell className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Quầy Tiếp Nhận &amp; Thu Ngân</span>
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2">
            <span>
              Ca trực: <strong className="text-zinc-700 dark:text-zinc-300">{actorName}</strong>
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              Hôm nay: {formatDateDdMmYyyy(todayIso)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadBookings()}
            disabled={loading}
            className="w-10 h-10 rounded-xl bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted border border-zinc-200 dark:border-border text-zinc-700 dark:text-foreground inline-flex items-center justify-center cursor-pointer transition-colors"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Link
            href={ROUTES.RECEPTIONIST_BOOKING}
            className="h-10 px-7 sm:min-w-[220px] rounded-xl bg-[#6B1F2E] hover:bg-[#581825] text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Đặt lịch tại quầy</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 4 Interactive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            id: "waiting_checkin" as const,
            label: "Chờ Check-in",
            count: counts.waitingCheckin,
            sub: "Khách hẹn sắp đến quầy",
            icon: Clock,
            topBar: "bg-sky-500",
            iconWrap:
              "bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300 ring-1 ring-sky-500/20",
            borderHover: "hover:border-sky-300/90 dark:hover:border-sky-700/70",
            activeRing:
              "border-sky-500 ring-2 ring-sky-500/15 bg-sky-50/35 dark:bg-sky-950/20",
            countColor: "text-sky-700 dark:text-sky-300",
          },
          {
            id: "in_clinic" as const,
            label: "Đang phục vụ",
            count: counts.inClinic,
            sub: "Đã đến & đang khám/spa",
            icon: CheckCircle2,
            topBar: "bg-emerald-500",
            iconWrap:
              "bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300 ring-1 ring-emerald-500/20",
            borderHover: "hover:border-emerald-300/90 dark:hover:border-emerald-700/70",
            activeRing:
              "border-emerald-500 ring-2 ring-emerald-500/15 bg-emerald-50/35 dark:bg-emerald-950/20",
            countColor: "text-emerald-700 dark:text-emerald-300",
          },
          {
            id: "unpaid" as const,
            label: "Chờ thu / hoàn",
            count: counts.unpaid,
            sub: "Ca đã hoàn thành cần thu / hoàn",
            icon: CreditCard,
            topBar: "bg-amber-500",
            iconWrap:
              "bg-amber-500/12 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300 ring-1 ring-amber-500/20",
            borderHover: "hover:border-amber-300/90 dark:hover:border-amber-700/70",
            activeRing:
              "border-amber-500 ring-2 ring-amber-500/15 bg-amber-50/40 dark:bg-amber-950/20",
            countColor: "text-amber-700 dark:text-amber-300",
          },
          {
            id: "noshow" as const,
            label: "Không đến (>15p)",
            count: counts.noshow,
            sub: "Khách quá 15p • Đã nhả slot",
            icon: UserX,
            topBar: "bg-rose-500",
            iconWrap:
              "bg-rose-500/12 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300 ring-1 ring-rose-500/20",
            borderHover: "hover:border-rose-300/90 dark:hover:border-rose-700/70",
            activeRing:
              "border-rose-500 ring-2 ring-rose-500/15 bg-rose-50/35 dark:bg-rose-950/20",
            countColor: "text-rose-700 dark:text-rose-300",
          },
        ].map((card) => {
          const Icon = card.icon;
          const isSelected = activeTab === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setActiveTab((prev) => (prev === card.id ? "all" : card.id));
                setCurrentPage(1);
              }}
              className={`group relative overflow-hidden rounded-2xl border text-left transition-all duration-200 cursor-pointer hover:-translate-y-0.5 hover:shadow-md ${
                isSelected
                  ? `${card.activeRing} shadow-sm`
                  : `bg-white dark:bg-card border-zinc-200/80 dark:border-border ${card.borderHover} shadow-xs`
              }`}
            >
              {/* Top semantic accent bar */}
              <div className={`h-1 w-full ${card.topBar}`} />

              <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block truncate">
                      {card.label}
                    </span>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span
                        className={`text-3xl font-heading font-extrabold leading-none tabular-nums ${
                          card.count > 0 ? card.countColor : "text-zinc-900 dark:text-foreground"
                        }`}
                      >
                        {card.count}
                      </span>
                      <span className="text-xs font-bold text-zinc-400">ca</span>
                    </div>
                  </div>

                  <span
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${card.iconWrap}`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                </div>

                <div className="pt-2 border-t border-zinc-100 dark:border-border/70 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-500 dark:text-muted-foreground truncate">
                    {card.sub}
                  </span>
                  <span
                    className={`font-bold shrink-0 transition-opacity ${
                      isSelected
                        ? `${card.countColor} opacity-100`
                        : "text-zinc-400 opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    {isSelected ? "Đang lọc" : "Lọc →"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Emergency Refunds Panel (PA1 / Hủy đột xuất chờ Lễ tân xác nhận chi hoàn) */}
      {emergencyRefunds.length > 0 && (
        <div className="p-3.5 sm:p-4 rounded-2xl border border-amber-300/75 dark:border-amber-700/60 bg-amber-50/75 dark:bg-amber-950/20 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertCircle className="w-3.5 h-3.5" />
              </span>
              <h3 className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-200">
                Hoàn tiền khẩn cấp PA1 / Hủy đột xuất chờ chi
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-200/70 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200 tabular-nums">
                {emergencyRefunds.length}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-amber-800/80 dark:text-amber-300">
              Cần Lễ tân xác nhận đã chi hoàn cho khách
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {emergencyRefunds.map((rf) => (
              <div
                key={rf.payment_id}
                className="px-3.5 py-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-white dark:bg-card flex items-center justify-between gap-3 shadow-2xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-xs font-extrabold text-zinc-900 dark:text-foreground">
                      {rf.appointment_code}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 uppercase">
                      {rf.payment_method}
                    </span>
                    <span className="text-xs font-extrabold font-mono text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                      {Number(rf.amount || 0).toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  {rf.reason && (
                    <p className="text-[11px] text-zinc-500 dark:text-muted-foreground truncate">
                      {rf.reason}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRefundTarget(rf);
                    setRefundReason(`Đã chi hoàn cho khách lịch hẹn ${rf.appointment_code}`);
                    setRefundTxRef("");
                  }}
                  className="h-8 px-3 rounded-lg text-xs font-bold bg-[#6B1F2E] text-white hover:bg-[#581825] shrink-0 cursor-pointer transition-colors"
                >
                  Xác nhận chi hoàn
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal xác nhận chi hoàn khẩn cấp */}
      {refundTarget && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !isCompletingRefund) setRefundTarget(null);
          }}
        >
          <DialogContent
            className="sm:max-w-md rounded-3xl p-5 gap-4"
            showCloseButton={!isCompletingRefund}
          >
            <DialogHeader className="text-left space-y-1">
              <DialogTitle className="text-base font-extrabold text-zinc-900 dark:text-foreground">
                Xác nhận chi hoàn khẩn cấp
              </DialogTitle>
              <DialogDescription className="sr-only">
                Xác nhận đã chi hoàn tiền cho lịch hẹn bị hủy đột xuất hoặc điều phối quá hạn.
              </DialogDescription>
            </DialogHeader>
            <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-xs space-y-1">
              <div>
                Mã lịch hẹn: <strong>{refundTarget.appointment_code}</strong>
              </div>
              <div>
                Số tiền hoàn:{" "}
                <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
                  {Number(refundTarget.amount || 0).toLocaleString("vi-VN")} đ
                </strong>{" "}
                ({refundTarget.payment_method})
              </div>
              {refundTarget.reason && (
                <div className="text-zinc-600 dark:text-muted-foreground">
                  Lý do phát sinh: {refundTarget.reason}
                </div>
              )}
            </div>
            <div className="space-y-2.5">
              {String(refundTarget.payment_method || "").toUpperCase() !== "CASH" && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-700 dark:text-foreground block">
                    Mã giao dịch chuyển khoản / hoàn tiền *
                  </label>
                  <input
                    type="text"
                    value={refundTxRef}
                    onChange={(e) => setRefundTxRef(e.target.value)}
                    placeholder="VD: FT261209887766"
                    className="w-full h-9 px-3 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-background"
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block">
                  Ghi chú xác nhận đã chi hoàn *
                </label>
                <textarea
                  rows={3}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="w-full p-2.5 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-background"
                />
              </div>
            </div>
            <DialogFooter className="gap-2 bg-transparent border-t-0 p-0 mx-0 mb-0 flex-row justify-end">
              <button
                type="button"
                disabled={isCompletingRefund}
                onClick={() => setRefundTarget(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border border-zinc-200 dark:border-border cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isCompletingRefund}
                onClick={() => void handleConfirmEmergencyRefund()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#6B1F2E] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {isCompletingRefund ? "Đang xác nhận..." : "Xác nhận đã chi hoàn"}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Unified Queue Workspace Container */}
      <div className="p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
        <div className="space-y-3 pb-3.5 border-b border-zinc-100 dark:border-border">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm SĐT, tên khách, tên bé hoặc mã DL-..."
                className="w-full h-9 pl-9.5 pr-8 rounded-full text-xs border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-background text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/20 focus:border-[#6B1F2E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {dateScope === "week" && (
                <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-zinc-200/80 dark:border-border bg-zinc-50/90 dark:bg-muted/50 text-xs">
                  {weekOffset !== 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setWeekOffset(0);
                        setCurrentPage(1);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#6B1F2E] text-white text-[10px] font-bold hover:bg-[#521723] transition-colors cursor-pointer"
                    >
                      Tuần này
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Tuần trước (-7 ngày)"
                    title="Lùi 7 ngày"
                    onClick={() => {
                      setWeekOffset((w) => w - 1);
                      setCurrentPage(1);
                    }}
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-card hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-bold text-zinc-800 dark:text-foreground whitespace-nowrap tabular-nums">
                    {formatWeekRangeLabel(weekBounds.startIso, weekBounds.endIso)}
                  </span>
                  <button
                    type="button"
                    aria-label="Tuần sau (+7 ngày)"
                    title="Tiến 7 ngày"
                    onClick={() => {
                      setWeekOffset((w) => w + 1);
                      setCurrentPage(1);
                    }}
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-card hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-zinc-100/80 dark:bg-muted/60 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setDateScope("all");
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    dateScope === "all"
                      ? "bg-white dark:bg-card text-zinc-900 dark:text-foreground shadow-xs"
                      : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  }`}
                >
                  Tất cả ngày ({bookings.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (dateScope !== "week") {
                      setWeekOffset(0);
                    }
                    setDateScope("week");
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    dateScope === "week"
                      ? "bg-white dark:bg-card text-zinc-900 dark:text-foreground shadow-xs"
                      : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  }`}
                >
                  {weekOffset === 0 ? `Tuần này (${weekBookingsCount})` : `Theo tuần (${weekBookingsCount})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDateScope("today");
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    dateScope === "today"
                      ? "bg-white dark:bg-card text-zinc-900 dark:text-foreground shadow-xs"
                      : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  }`}
                >
                  Hôm nay ({todayBookingsCount})
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all" as const, label: "Tất cả", count: scopedBookings.length },
                { id: "waiting_checkin" as const, label: "Chờ Check-in", count: counts.waitingCheckin },
                { id: "in_clinic" as const, label: "Đang phục vụ", count: counts.inClinic },
                { id: "unpaid" as const, label: "Chờ thu / hoàn", count: counts.unpaid },
                { id: "completed" as const, label: "Hoàn thành", count: counts.completed },
                { id: "noshow" as const, label: "Không đến", count: counts.noshow },
              ].map((t) => {
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(t.id);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                      isActive
                        ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B]"
                        : "bg-zinc-50 dark:bg-muted/60 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted"
                    }`}
                  >
                    <span>{t.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        isActive
                          ? "bg-white/20 text-white dark:bg-zinc-950/15 dark:text-zinc-950"
                          : "bg-zinc-200/80 dark:bg-background text-zinc-600 dark:text-zinc-300"
                      }`}
                    >
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setActiveTab("all");
                  setDateScope("all");
                  setWeekOffset(0);
                  setCurrentPage(1);
                }}
                className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline cursor-pointer"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        </div>

        {/* Counter Bookings List */}
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
            <span>Đang tải danh sách lịch hẹn tại quầy...</span>
          </div>
        ) : paginatedBookings.length === 0 ? (
          <div className="py-12 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center space-y-2">
            <ConciergeBell className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-zinc-600 dark:text-zinc-300">
              Không có lịch hẹn nào phù hợp với bộ lọc hiện tại.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {paginatedBookings.map((b) => {
              const declaredKg = resolveDeclaredWeightKg(b);
              const vetKg =
                typeof b.actualWeightKg === "number" && b.actualWeightKg > 0
                  ? b.actualWeightKg
                  : null;
              const violationInfo = evaluateCustomerViolationStatus(b.phone, bookings);
              const overdue15m = isBookingOverdue15Min(b);
              const graceState = evaluateCheckinGraceState(b);

              const bookingRxList = prescriptionsByBookingId[b.id] || [];
              const unpaidRx = bookingRxList.find((rx) => !rx.isPaidAtCounter);

              return (
                <CounterBookingRowCard
                  key={b.id}
                  booking={b}
                  declaredKg={declaredKg}
                  vetKg={vetKg}
                  violationInfo={violationInfo}
                  overdue15m={overdue15m}
                  graceState={graceState}
                  bookingPrescriptions={bookingRxList}
                  unpaidRx={unpaidRx}
                  hideMoreMenu={activeTab === "unpaid"}
                  showCashierActions={activeTab === "unpaid"}
                  onCheckIn={(target) => void handleCheckIn(target)}
                  onDelay30m={(target) => void handleDelay30Minutes(target)}
                  onOpenReschedule={(target) => {
                    setRescheduleTarget(target);
                    setRescheduleDate(target.date);
                    setRescheduleTime(
                      (target.startTime || target.timeSlot || "09:00")
                        .split(" - ")[0]
                        .trim()
                        .slice(0, 5)
                    );
                    setRescheduleReason("");
                  }}
                  onOpenCancel={(target) => {
                    setCancelTarget(target);
                    setCancelReason("");
                    setCancelWaivePenalty(false);
                  }}
                  onMarkNoShow={(target) => void handleMarkNoShow(target)}
                  onOpenWeightModal={handleOpenWeightModal}
                  onOpenCollectRx={(target, summary) => {
                    setRxTarget({ booking: target, summary });
                    setRxPaymentMethod("cash");
                  }}
                  onOpenCollectPayment={(target) => {
                    const targetUnpaid = (prescriptionsByBookingId[target.id] || []).find(
                      (rx) => !rx.isPaidAtCounter
                    );
                    setCollectTarget(target);
                    setCollectMethod("cash");
                    setCollectIncludeRx(Boolean(targetUnpaid && targetUnpaid.allInStock));
                  }}
                  onOpenWeightRefund={(target) => {
                    const refundDue = Math.max(
                      0,
                      Number(target.serviceRefundDue ?? Math.abs(target.differenceAmount || 0))
                    );
                    const dKg = resolveDeclaredWeightKg(target);
                    const aKg = target.actualWeightKg ?? dKg;
                    setManualLedgerTarget(target);
                    setManualAmount(String(refundDue || 1000));
                    setManualMethod("cash");
                    setManualTxRef("");
                    setManualReason(
                      `Hoàn chênh lệch cân thực tế thấp hơn lúc đặt (${dKg}kg → ${aKg}kg)`
                    );
                  }}
                />
              );
            })}
          </div>
        )}

        <TablePagination
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          tone="manager"
        />
      </div>

      <CounterActionModals
        undoNoShowTarget={undoNoShowTarget}
        undoNoShowReason={undoNoShowReason}
        onChangeUndoReason={setUndoNoShowReason}
        onCloseUndoNoShow={() => setUndoNoShowTarget(null)}
        onConfirmUndoNoShow={() => void handleConfirmUndoNoShow()}
        weightModalTarget={weightModalTarget}
        actualWeightInput={actualWeightInput}
        weightSource={weightSource}
        weightDecisionReason={weightDecisionReason}
        currentWeightQuote={currentWeightQuote}
        weightInputValidation={weightInputValidation}
        onChangeActualWeight={setActualWeightInput}
        onChangeWeightSource={setWeightSource}
        onChangeWeightReason={setWeightDecisionReason}
        onCloseWeightModal={() => setWeightModalTarget(null)}
        onApplyWeightDecision={(accepted) => void handleApplyWeightDecision(accepted)}
        collectTarget={collectTarget}
        collectServiceDue={collectTarget ? serviceDueByBookingId[collectTarget.id] : undefined}
        collectUnpaidRx={collectUnpaidRx}
        collectIncludeRx={collectIncludeRx}
        onChangeCollectIncludeRx={setCollectIncludeRx}
        collectMethod={collectMethod}
        onChangeCollectMethod={setCollectMethod}
        onCloseCollect={() => setCollectTarget(null)}
        onConfirmCollect={() => void handleConfirmCollectPayment()}
        manualLedgerTarget={manualLedgerTarget}
        manualAmount={manualAmount}
        manualMethod={manualMethod}
        manualTxRef={manualTxRef}
        manualReason={manualReason}
        isSubmittingManualLedger={isSubmittingManualLedger}
        onChangeManualAmount={setManualAmount}
        onChangeManualMethod={setManualMethod}
        onChangeManualTxRef={setManualTxRef}
        onChangeManualReason={setManualReason}
        onCloseManualLedger={() => {
          if (!isSubmittingManualLedger) setManualLedgerTarget(null);
        }}
        onConfirmManualLedger={() => void handleConfirmManualLedger()}
        previewInvoice={previewInvoice}
        onCloseInvoice={() => setPreviewInvoice(null)}
      />

      <CounterV15ActionModals
        rxTarget={rxTarget}
        rxPaymentMethod={rxPaymentMethod}
        onChangeRxPaymentMethod={setRxPaymentMethod}
        onCloseRx={() => setRxTarget(null)}
        onConfirmCollectRx={() => void handleConfirmCollectRx()}
        rescheduleTarget={rescheduleTarget}
        rescheduleDate={rescheduleDate}
        rescheduleTime={rescheduleTime}
        rescheduleReason={rescheduleReason}
        onChangeRescheduleDate={setRescheduleDate}
        onChangeRescheduleTime={setRescheduleTime}
        onChangeRescheduleReason={setRescheduleReason}
        onCloseReschedule={() => setRescheduleTarget(null)}
        onConfirmReschedule={() => void handleConfirmReschedule()}
        cancelTarget={cancelTarget}
        cancelReason={cancelReason}
        cancelWaivePenalty={cancelWaivePenalty}
        onChangeCancelReason={setCancelReason}
        onChangeCancelWaivePenalty={setCancelWaivePenalty}
        onCloseCancel={() => setCancelTarget(null)}
        onConfirmCancel={() => void handleConfirmCancel()}
      />
    </div>
  );
}
