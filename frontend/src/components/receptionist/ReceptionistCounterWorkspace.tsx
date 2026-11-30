"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ConciergeBell,
  CreditCard,
  Search,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { TablePagination } from "@/components/ui/table-pagination";
import { ROUTES } from "@/constants/config.constant";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
  getDoctorWeightLogsForCustomerPet,
  removeBookingFromExpertStore,
  syncCustomerBookingToExpertStore,
} from "@/utils/clinicalSync";
import {
  autoExpireAndMarkNoShowBookings,
  evaluateCheckinGraceState,
  pushCustomerPortalNotification,
} from "@/utils/bookingPolicy";
import {
  type ExtendedBooking,
  isBookingPaid,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import {
  appendManualLedger,
  appendReceptionistAuditLog,
  appendServiceInvoice,
  applyWeightPriceDecision,
  cancelBookingAtCounter,
  checkInCustomerBooking,
  collectBookingPaymentAndIssueInvoice,
  collectPrescriptionAtCounter,
  type CounterBookingPrescriptionSummary,
  createAuditLogEntry,
  createManualRefundOrCompensation,
  delayBookingBy30Minutes,
  dispatchReceptionistSync,
  evaluateCustomerViolationStatus,
  evaluateWeightPriceAdjustment,
  findPrescriptionsForBooking,
  isBookingOverdue15Min,
  loadReceptionistBookings,
  markBookingNoShow,
  RECEPTIONIST_SYNC_EVENT,
  rescheduleBookingAtCounter,
  resolveBookingSpeciesForWeight,
  resolveDeclaredWeightKg,
  saveReceptionistBookings,
  syncMultiServiceBookingToAllExperts,
  validatePetWeightForSpecies,
  type ManualRefundCompensationEntry,
  type ReceptionistAuditLogEntry,
  type ServiceInvoiceRecord,
} from "@/data/receptionistOpsData";
import { useReceptionistActor } from "@/hooks/receptionist/useReceptionistActor";
import {
  CounterActionModals,
  INVOICE_QUICK_NOTE_OPTIONS,
} from "./modals/CounterActionModals";
import { CounterV15ActionModals } from "./modals/CounterV15ActionModals";
import {
  CounterBookingRowCard,
  hasActualWeightRecorded,
  isClosedOrExpiredBookingStatus,
} from "./counter/CounterBookingRowCard";

const PAGE_SIZE = 8;

type CounterTab =
  | "all"
  | "waiting_checkin"
  | "in_clinic"
  | "unpaid"
  | "completed"
  | "noshow";
type DateScope = "all" | "today";

export function ReceptionistCounterWorkspace() {
  const { actorId, actorName } = useReceptionistActor();
  const todayIso = useMemo(() => getTodayLocalIso(), []);

  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateScope, setDateScope] = useState<DateScope>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeTab, setActiveTab] = useState<CounterTab>("all");

  // Modal states
  const [weightModalTarget, setWeightModalTarget] =
    useState<ExtendedBooking | null>(null);
  const [actualWeightInput, setActualWeightInput] = useState<string>("5.0");
  const [weightSource, setWeightSource] = useState<
    "vet_measured" | "counter_measured"
  >("counter_measured");
  const [weightDecisionReason, setWeightDecisionReason] = useState("");

  const [collectTarget, setCollectTarget] = useState<ExtendedBooking | null>(
    null
  );
  const [collectMethod, setCollectMethod] = useState<"cash" | "bank_transfer">(
    "cash"
  );
  const [collectNote, setCollectNote] = useState<string>(
    INVOICE_QUICK_NOTE_OPTIONS[0].value
  );

  const [manualLedgerTarget, setManualLedgerTarget] =
    useState<ExtendedBooking | null>(null);
  const [manualKind, setManualKind] = useState<"refund" | "surcharge">(
    "refund"
  );
  const [manualAmount, setManualAmount] = useState<string>("100000");
  const [manualMethod, setManualMethod] = useState<"cash" | "vnpay" | "payos">(
    "cash"
  );
  const [manualReason, setManualReason] = useState("");

  const [previewInvoice, setPreviewInvoice] =
    useState<ServiceInvoiceRecord | null>(null);

  // v1.5 Modals: Thu đơn thuốc BS theo ca, Đổi lịch tại quầy, Hủy lịch tại quầy
  const [rxTarget, setRxTarget] = useState<{
    booking: ExtendedBooking;
    summary: CounterBookingPrescriptionSummary;
  } | null>(null);
  const [rxPaymentMethod, setRxPaymentMethod] = useState<
    "cash" | "bank_transfer"
  >("cash");
  const [rxNote, setRxNote] = useState<string>(
    INVOICE_QUICK_NOTE_OPTIONS[0].value
  );

  const [rescheduleTarget, setRescheduleTarget] =
    useState<ExtendedBooking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("09:00");
  const [rescheduleReason, setRescheduleReason] = useState("");

  const [cancelTarget, setCancelTarget] = useState<ExtendedBooking | null>(
    null
  );
  const [cancelReason, setCancelReason] = useState("");
  const [cancelWaivePenalty, setCancelWaivePenalty] = useState(false);

  const [rxSyncTick, setRxSyncTick] = useState(0);

  useEffect(() => {
    const syncBookings = () => {
      const loaded = loadReceptionistBookings();
      const sweep = autoExpireAndMarkNoShowBookings(loaded);
      if (sweep.changed) {
        saveReceptionistBookings(sweep.updatedBookings);
        for (const ns of sweep.autoNoShows) {
          syncCustomerBookingToExpertStore(ns, "Hệ thống (tự động >15p)");
          appendReceptionistAuditLog(
            createAuditLogEntry({
              action: "booking_noshow",
              actionLabel: 'Tự động chuyển "Không đến" (>15p ân hạn)',
              actorId: "system",
              actorName: "Hệ thống",
              targetCode: ns.code || ns.id,
              customerName: ns.fullName,
              customerPhone: ns.phone,
              beforeState: "Trạng thái: Đã xác nhận (quá 15p chưa Check-in)",
              afterState: "Trạng thái: Không đến • Đã nhả slot tự động",
            })
          );
        }
        setBookings(sweep.updatedBookings);
      } else {
        setBookings(loaded);
      }
      setRxSyncTick((t) => t + 1);
    };
    syncBookings();
    const timer = window.setInterval(syncBookings, 30_000);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, syncBookings);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, syncBookings);
    window.addEventListener(EXPERT_SYNC_EVENT, syncBookings);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, syncBookings);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, syncBookings);
      window.removeEventListener(EXPERT_SYNC_EVENT, syncBookings);
    };
  }, []);

  const persistUpdate = (
    nextBookings: ExtendedBooking[],
    auditEntry?: ReceptionistAuditLogEntry,
    ledgerEntry?: ManualRefundCompensationEntry,
    invoiceEntry?: ServiceInvoiceRecord
  ) => {
    setBookings(saveReceptionistBookings(nextBookings));
    if (auditEntry) appendReceptionistAuditLog(auditEntry);
    if (ledgerEntry) appendManualLedger(ledgerEntry);
    if (invoiceEntry) appendServiceInvoice(invoiceEntry);
    dispatchReceptionistSync();
  };

  const getLatestVetWeightForBooking = (b: ExtendedBooking): number | null => {
    if (typeof b.actualWeightKg === "number" && b.actualWeightKg > 0) {
      return b.actualWeightKg;
    }
    const vetLogs = getDoctorWeightLogsForCustomerPet(b.id, b.petName);
    const latest = vetLogs[vetLogs.length - 1];
    return latest && latest.kg > 0 ? latest.kg : null;
  };

  const handleCheckIn = (booking: ExtendedBooking) => {
    try {
      const { updatedBooking, auditLog } = checkInCustomerBooking({
        booking,
        actorId,
        actorName,
      });
      const next = bookings.map((b) =>
        b.id === booking.id ? ({ ...b, ...updatedBooking } as ExtendedBooking) : b
      );
      persistUpdate(next, auditLog);
      syncMultiServiceBookingToAllExperts(
        updatedBooking as ExtendedBooking,
        actorName
      );
      toast.success(
        `Đã Check-in cho khách ${booking.fullName} (Bé ${booking.petName || "cưng"})!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể check-in.");
    }
  };

  const handleDelay30Minutes = (booking: ExtendedBooking) => {
    const res = delayBookingBy30Minutes({
      booking,
      allBookings: bookings,
      actorId,
      actorName,
    });
    if (!res.ok || !res.updatedBooking) {
      toast.error(res.error || "Không thể dời 30 phút.");
      return;
    }
    const next = bookings.map((b) =>
      b.id === booking.id
        ? ({
            ...b,
            ...res.updatedBooking,
            staffName: res.updatedBooking?.doctorName || b.staffName,
          } as ExtendedBooking)
        : b
    );
    persistUpdate(next, res.auditLog);
    const prevDoctorId = booking.doctorId;
    const nextDoctorId = res.updatedBooking.doctorId;
    if (prevDoctorId && nextDoctorId && prevDoctorId !== nextDoctorId) {
      removeBookingFromExpertStore(
        prevDoctorId,
        booking.code || booking.id,
        `Lễ tân (${actorName}) đã chuyển ca sang ${res.updatedBooking.doctorName || "nhân sự rảnh"} khi dời 30 phút.`
      );
    }
    syncCustomerBookingToExpertStore(res.updatedBooking, actorName);
    pushCustomerPortalNotification({
      bookingCode: booking.code || booking.id,
      customerPhone: booking.phone,
      title: `Dời lịch +30 phút (${booking.code || booking.id})`,
      body: `Lễ tân đã dời giờ hẹn bé ${booking.petName || "cưng"} sang khung ${res.updatedBooking.timeSlot}${
        res.reassignedStaffName ? ` (${res.reassignedStaffName})` : ""
      }.`,
      kind: "booking_update",
    });
    toast.success(
      `Đã dời 30 phút sang khung ${res.updatedBooking.timeSlot}${
        res.reassignedStaffName ? ` (Tự gán sang ${res.reassignedStaffName})` : ""
      }!`
    );
  };

  const handleMarkNoShow = (booking: ExtendedBooking) => {
    try {
      const { updatedBooking, auditLog } = markBookingNoShow({
        booking,
        actorId,
        actorName,
      });
      const next = bookings.map((b) =>
        b.id === booking.id ? ({ ...b, ...updatedBooking } as ExtendedBooking) : b
      );
      persistUpdate(next, auditLog);
      syncMultiServiceBookingToAllExperts(
        updatedBooking as ExtendedBooking,
        actorName
      );
      toast.warning(
        `Đã chuyển đơn ${booking.code || booking.id} sang "Không đến" và nhả slot!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể đánh dấu Không đến."
      );
    }
  };

  const handleOpenWeightModal = (booking: ExtendedBooking) => {
    if (hasActualWeightRecorded(booking)) {
      toast.info("Đơn này đã ghi nhận cân nặng thực tế, không cần nhập lại.");
      return;
    }
    const vetKg = getLatestVetWeightForBooking(booking);
    const declaredKg = resolveDeclaredWeightKg(booking);
    setWeightModalTarget(booking);
    setActualWeightInput(String(vetKg ?? declaredKg));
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
      return evaluateWeightPriceAdjustment(weightModalTarget, parsed);
    } catch {
      return null;
    }
  }, [weightModalTarget, weightInputValidation]);

  const handleApplyWeightDecision = (customerAccepted: boolean) => {
    if (!weightModalTarget) return;
    if (!weightInputValidation?.valid || !weightInputValidation.weightKg) {
      toast.error(
        weightInputValidation?.error ||
          "Vui lòng nhập cân nặng thực tế nằm trong ngưỡng hợp lệ của loài."
      );
      return;
    }
    const parsed = weightInputValidation.weightKg;
    try {
      const res = applyWeightPriceDecision({
        booking: weightModalTarget,
        actualWeightKg: parsed,
        weightSource,
        customerAccepted,
        reason: weightDecisionReason,
        actorId,
        actorName,
      });
      const next = bookings.map((b) =>
        b.id === weightModalTarget.id
          ? ({
              ...b,
              ...res.updatedBooking,
              price: res.updatedBooking.estimatedPrice,
            } as ExtendedBooking)
          : b
      );
      persistUpdate(next, res.auditLog, res.manualLedgerEntry);
      syncMultiServiceBookingToAllExperts(
        res.updatedBooking as ExtendedBooking,
        actorName
      );
      pushCustomerPortalNotification({
        bookingCode: weightModalTarget.code || weightModalTarget.id,
        customerPhone: weightModalTarget.phone,
        title: customerAccepted
          ? `Cập nhật giá theo cân thực tế (${weightModalTarget.code || weightModalTarget.id})`
          : `Hủy miễn phí do từ chối giá cân mới (${weightModalTarget.code || weightModalTarget.id})`,
        body: customerAccepted
          ? `Cân thực tế ${res.quote.newWeightKg}kg — Giá dịch vụ cập nhật thành ${res.quote.newPrice.toLocaleString("vi-VN")}đ.`
          : `Đã hủy miễn phí (0đ, 0 violation) theo yêu cầu sau khi cân thực tế ${res.quote.newWeightKg}kg.`,
        kind: "booking_update",
      });
      setWeightModalTarget(null);
      if (customerAccepted) {
        toast.success(
          `Đã xác nhận giá mới ${res.quote.newPrice.toLocaleString("vi-VN")}đ theo cân nặng thực tế ${res.quote.newWeightKg}kg!`
        );
      } else {
        toast.info(
          "Khách không đồng ý giá mới — Đã hủy dịch vụ miễn phí (0đ, 0 violation) và trả bé cho khách!"
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Lỗi điều chỉnh giá theo cân nặng."
      );
    }
  };

  const handleConfirmCollectPayment = () => {
    if (!collectTarget) return;
    try {
      const res = collectBookingPaymentAndIssueInvoice({
        booking: collectTarget,
        paymentMethod: collectMethod,
        note: collectNote,
        actorId,
        actorName,
      });
      const next = bookings.map((b) =>
        b.id === collectTarget.id
          ? ({
              ...b,
              ...res.updatedBooking,
              price: res.updatedBooking.estimatedPrice,
              paymentStatus: "paid",
            } as ExtendedBooking)
          : b
      );
      persistUpdate(next, res.auditLog, undefined, res.invoice);
      syncMultiServiceBookingToAllExperts(
        res.updatedBooking as ExtendedBooking,
        actorName
      );
      setCollectTarget(null);
      setCollectNote("");
      setPreviewInvoice(res.invoice);
      toast.success(
        `Đã thu ${res.invoice.finalAmount.toLocaleString("vi-VN")}đ và xuất hóa đơn ${res.invoice.invoiceCode}!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể thu tiền.");
    }
  };

  const handleConfirmManualLedger = () => {
    if (!manualLedgerTarget) return;
    try {
      const res = createManualRefundOrCompensation({
        bookingId: manualLedgerTarget.id,
        bookingCode: manualLedgerTarget.code || manualLedgerTarget.id,
        customerName: manualLedgerTarget.fullName,
        customerPhone: manualLedgerTarget.phone,
        kind: manualKind,
        amount: parseFloat(manualAmount),
        method: manualMethod,
        reason: manualReason,
        actorId,
        actorName,
      });
      persistUpdate(bookings, res.auditLog, res.entry);
      setManualLedgerTarget(null);
      setManualReason("");
      toast.success(
        `Đã ghi nhận phiếu ${
          manualKind === "refund" ? "Hoàn tiền" : "Thu bù"
        } ${res.entry.code} vào Audit Log!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Vui lòng kiểm tra thông tin."
      );
    }
  };

  const handleConfirmCollectRx = () => {
    if (!rxTarget) return;
    const res = collectPrescriptionAtCounter({
      booking: rxTarget.booking,
      summary: rxTarget.summary,
      paymentMethod: rxPaymentMethod,
      actorId,
      actorName,
      note: rxNote,
    });
    if (!res.ok) {
      toast.error(res.error || "Không thể thu tiền đơn thuốc.");
      return;
    }
    if (res.auditLog) appendReceptionistAuditLog(res.auditLog);
    if (res.invoice) {
      appendServiceInvoice(res.invoice);
      setPreviewInvoice(res.invoice);
    }
    dispatchReceptionistSync();
    setRxSyncTick((t) => t + 1);
    setRxTarget(null);
    setRxNote("");
    toast.success(
      `Đã thu tiền đơn thuốc ${rxTarget.summary.prescription.code} & trừ kho chung!`
    );
  };

  const handleConfirmReschedule = () => {
    if (!rescheduleTarget) return;
    const res = rescheduleBookingAtCounter({
      booking: rescheduleTarget,
      newDate: rescheduleDate,
      newStartTime: rescheduleTime,
      reason: rescheduleReason,
      allBookings: bookings,
      actorId,
      actorName,
    });
    if (!res.ok || !res.updatedBooking) {
      toast.error(res.error || "Không thể đổi lịch tại quầy.");
      return;
    }
    const next = bookings.map((b) =>
      b.id === rescheduleTarget.id ? res.updatedBooking! : b
    );
    persistUpdate(next, res.auditLog);
    if (
      res.prevDoctorId &&
      res.updatedBooking.doctorId &&
      res.prevDoctorId !== res.updatedBooking.doctorId
    ) {
      removeBookingFromExpertStore(
        res.prevDoctorId,
        rescheduleTarget.code || rescheduleTarget.id,
        `Lễ tân (${actorName}) đổi lịch và chuyển ca sang ${res.updatedBooking.doctorName}.`
      );
    }
    syncCustomerBookingToExpertStore(res.updatedBooking, actorName);
    pushCustomerPortalNotification({
      bookingCode: rescheduleTarget.code || rescheduleTarget.id,
      customerPhone: rescheduleTarget.phone,
      title: `Đổi lịch hẹn tại quầy (${rescheduleTarget.code || rescheduleTarget.id})`,
      body: `Lịch hẹn bé ${rescheduleTarget.petName || "cưng"} đã được dời sang ${res.updatedBooking.date} lúc ${res.updatedBooking.timeSlot} (miễn phạt).`,
      kind: "booking_update",
    });
    setRescheduleTarget(null);
    setRescheduleReason("");
    toast.success(
      `Đã đổi lịch sang ${res.updatedBooking.date} ${res.updatedBooking.timeSlot} (miễn phạt)!`
    );
  };

  const handleConfirmCancel = () => {
    if (!cancelTarget) return;
    const res = cancelBookingAtCounter({
      booking: cancelTarget,
      reason: cancelReason,
      waivePenalty: cancelWaivePenalty,
      actorId,
      actorName,
    });
    if (!res.ok || !res.updatedBooking) {
      toast.error(res.error || "Không thể hủy lịch tại quầy.");
      return;
    }
    const next = bookings.map((b) =>
      b.id === cancelTarget.id ? res.updatedBooking! : b
    );
    persistUpdate(next, res.auditLog, res.manualLedgerEntry);
    syncMultiServiceBookingToAllExperts(res.updatedBooking, actorName);
    pushCustomerPortalNotification({
      bookingCode: cancelTarget.code || cancelTarget.id,
      customerPhone: cancelTarget.phone,
      title: `Hủy lịch hẹn tại quầy (${cancelTarget.code || cancelTarget.id})`,
      body: `Lịch hẹn bé ${cancelTarget.petName || "cưng"} đã được hủy tại quầy. Lý do: ${cancelReason.trim()}.`,
      kind: "booking_update",
    });
    setCancelTarget(null);
    setCancelReason("");
    setCancelWaivePenalty(false);
    toast.success(
      `Đã hủy lịch ${cancelTarget.code || cancelTarget.id} tại quầy & ghi Audit Log!`
    );
  };

  // Lọc theo phạm vi ngày trước để KPI và Tabs khớp nhau 100%
  const scopedBookings = useMemo(() => {
    if (dateScope === "today") {
      return bookings.filter((b) => b.date === todayIso);
    }
    return bookings;
  }, [bookings, dateScope, todayIso]);

  const counts = useMemo(() => {
    const waitingCheckin = scopedBookings.filter((b) => {
      const st = b.status || "Mới";
      return st === "Mới" || st === "Đã xác nhận" || st === "Giữ chỗ";
    }).length;
    const inClinic = scopedBookings.filter(
      (b) => b.status === "Đã đến" || b.status === "Đang làm"
    ).length;
    const unpaid = scopedBookings.filter((b) => {
      const st = b.status || "Mới";
      return !isClosedOrExpiredBookingStatus(st) && !isBookingPaid(b);
    }).length;
    const completed = scopedBookings.filter(
      (b) => b.status === "Hoàn thành"
    ).length;
    const noshow = scopedBookings.filter(
      (b) => b.status === "Không đến"
    ).length;
    return { waitingCheckin, inClinic, unpaid, completed, noshow };
  }, [scopedBookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return scopedBookings.filter((b) => {
      const status = b.status || "Mới";
      if (
        activeTab === "waiting_checkin" &&
        status !== "Mới" &&
        status !== "Đã xác nhận" &&
        status !== "Giữ chỗ"
      ) {
        return false;
      }
      if (
        activeTab === "in_clinic" &&
        status !== "Đã đến" &&
        status !== "Đang làm"
      ) {
        return false;
      }
      if (
        activeTab === "unpaid" &&
        (isClosedOrExpiredBookingStatus(status) || isBookingPaid(b))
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
  }, [scopedBookings, activeTab, searchQuery]);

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
          <Link
            href={ROUTES.RECEPTIONIST_BOOKING}
            className="px-4 py-2.5 rounded-xl bg-[#6B1F2E] hover:bg-[#581825] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Đặt lịch tại quầy</span>
          </Link>
          <Link
            href={ROUTES.RECEPTIONIST_CUSTOMERS}
            className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted border border-zinc-200 dark:border-border text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <UserCheck className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Khách vãng lai &amp; TK Web</span>
          </Link>
        </div>
      </div>

      {/* 4 Sleek Interactive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            id: "waiting_checkin" as const,
            label: "Chờ Check-in",
            count: counts.waitingCheckin,
            sub: "Khách hẹn sắp đến quầy",
            icon: Clock,
            iconClass: "text-sky-600 dark:text-sky-400",
          },
          {
            id: "in_clinic" as const,
            label: "Đang phục vụ",
            count: counts.inClinic,
            sub: "Đã đến & đang khám/spa",
            icon: CheckCircle2,
            iconClass: "text-emerald-600 dark:text-emerald-400",
          },
          {
            id: "unpaid" as const,
            label: "Chờ thu tiền",
            count: counts.unpaid,
            sub: "Đơn hiệu lực chưa thanh toán",
            icon: CreditCard,
            iconClass: "text-amber-600 dark:text-amber-400",
          },
          {
            id: "noshow" as const,
            label: "Không đến (>15p)",
            count: counts.noshow,
            sub: "Khách quá 15p chưa đến • Đã nhả slot",
            icon: UserX,
            iconClass: "text-rose-600 dark:text-rose-400",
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
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer shadow-xs ${
                isSelected
                  ? "border-[#6B1F2E] dark:border-[#FF7F6B] ring-2 ring-[#6B1F2E]/10 dark:ring-[#FF7F6B]/15 bg-white dark:bg-card"
                  : "bg-white dark:bg-card border-zinc-200/80 dark:border-border hover:border-zinc-300"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span className="font-semibold">{card.label}</span>
                <Icon className={`w-4 h-4 ${card.iconClass}`} />
              </div>
              <div className="text-2xl font-heading font-extrabold mt-1.5 text-zinc-900 dark:text-foreground">
                {card.count}{" "}
                <span className="text-xs font-semibold text-zinc-400">ca</span>
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                {card.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Unified Queue Workspace Container */}
      <div className="p-4 sm:p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
        {/* Toolbar: Search + Date Scope + Status Tabs */}
        <div className="space-y-3 pb-4 border-b border-zinc-100 dark:border-border">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm SĐT, tên khách, tên bé hoặc mã DL-..."
                className="w-full h-9 pl-9 pr-8 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-background text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/20 focus:border-[#6B1F2E]"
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

            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100/80 dark:bg-muted/60 text-xs font-bold self-start sm:self-auto">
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
                  setDateScope("today");
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  dateScope === "today"
                    ? "bg-white dark:bg-card text-zinc-900 dark:text-foreground shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                Hôm nay
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all" as const, label: "Tất cả", count: scopedBookings.length },
                {
                  id: "waiting_checkin" as const,
                  label: "Chờ Check-in",
                  count: counts.waitingCheckin,
                },
                {
                  id: "in_clinic" as const,
                  label: "Đang phục vụ",
                  count: counts.inClinic,
                },
                {
                  id: "unpaid" as const,
                  label: "Chờ thu tiền",
                  count: counts.unpaid,
                },
                {
                  id: "completed" as const,
                  label: "Hoàn thành",
                  count: counts.completed,
                },
                {
                  id: "noshow" as const,
                  label: "Không đến",
                  count: counts.noshow,
                },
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
        {paginatedBookings.length === 0 ? (
          <div className="py-12 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center space-y-2">
            <ConciergeBell className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-zinc-600 dark:text-zinc-300">
              Không có lịch hẹn nào phù hợp với bộ lọc hiện tại.
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setActiveTab("all");
                  setDateScope("all");
                  setCurrentPage(1);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[#6B1F2E] text-white text-xs font-bold cursor-pointer hover:bg-[#581825]"
              >
                Xem tất cả lịch hẹn
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {paginatedBookings.map((b) => {
              const declaredKg = resolveDeclaredWeightKg(b);
              const vetKg = getLatestVetWeightForBooking(b);
              const violationInfo = evaluateCustomerViolationStatus(
                b.phone,
                bookings
              );
              const overdue15m = isBookingOverdue15Min(b);
              const graceState = evaluateCheckinGraceState(b);
              void rxSyncTick;
              const bookingPrescriptions = findPrescriptionsForBooking(b);
              const unpaidRx = bookingPrescriptions.find(
                (p) => !p.isPaidAtCounter
              );

              return (
                <CounterBookingRowCard
                  key={b.id}
                  booking={b}
                  declaredKg={declaredKg}
                  vetKg={vetKg}
                  violationInfo={violationInfo}
                  overdue15m={overdue15m}
                  graceState={graceState}
                  bookingPrescriptions={bookingPrescriptions}
                  unpaidRx={unpaidRx}
                  hideMoreMenu={activeTab === "unpaid"}
                  onCheckIn={handleCheckIn}
                  onDelay30m={handleDelay30Minutes}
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
                  onMarkNoShow={handleMarkNoShow}
                  onOpenWeightModal={handleOpenWeightModal}
                  onOpenCollectRx={(target, summary) => {
                    setRxTarget({ booking: target, summary });
                    setRxPaymentMethod("cash");
                    setRxNote(INVOICE_QUICK_NOTE_OPTIONS[0].value);
                  }}
                  onOpenCollectPayment={(target) => {
                    setCollectTarget(target);
                    setCollectMethod("cash");
                    setCollectNote(
                      target.paymentTiming === "postpaid"
                        ? INVOICE_QUICK_NOTE_OPTIONS[1].value
                        : INVOICE_QUICK_NOTE_OPTIONS[0].value
                    );
                  }}
                  onOpenManualLedger={(target) => {
                    setManualLedgerTarget(target);
                    setManualKind(
                      (target.differenceAmount || 0) > 0
                        ? "surcharge"
                        : "refund"
                    );
                    setManualAmount(
                      String(Math.abs(target.differenceAmount || 100000))
                    );
                    setManualReason("");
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
        undoNoShowTarget={null}
        undoNoShowReason=""
        onChangeUndoReason={() => {}}
        onCloseUndoNoShow={() => {}}
        onConfirmUndoNoShow={() => {}}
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
        onApplyWeightDecision={handleApplyWeightDecision}
        collectTarget={collectTarget}
        collectMethod={collectMethod}
        collectNote={collectNote}
        onChangeCollectMethod={setCollectMethod}
        onChangeCollectNote={setCollectNote}
        onCloseCollect={() => setCollectTarget(null)}
        onConfirmCollect={handleConfirmCollectPayment}
        manualLedgerTarget={manualLedgerTarget}
        manualKind={manualKind}
        manualAmount={manualAmount}
        manualMethod={manualMethod}
        manualReason={manualReason}
        onChangeManualKind={setManualKind}
        onChangeManualAmount={setManualAmount}
        onChangeManualMethod={setManualMethod}
        onChangeManualReason={setManualReason}
        onCloseManualLedger={() => setManualLedgerTarget(null)}
        onConfirmManualLedger={handleConfirmManualLedger}
        previewInvoice={previewInvoice}
        onCloseInvoice={() => setPreviewInvoice(null)}
      />

      <CounterV15ActionModals
        rxTarget={rxTarget}
        rxPaymentMethod={rxPaymentMethod}
        rxNote={rxNote}
        onChangeRxPaymentMethod={setRxPaymentMethod}
        onChangeRxNote={setRxNote}
        onCloseRx={() => setRxTarget(null)}
        onConfirmCollectRx={handleConfirmCollectRx}
        rescheduleTarget={rescheduleTarget}
        rescheduleDate={rescheduleDate}
        rescheduleTime={rescheduleTime}
        rescheduleReason={rescheduleReason}
        onChangeRescheduleDate={setRescheduleDate}
        onChangeRescheduleTime={setRescheduleTime}
        onChangeRescheduleReason={setRescheduleReason}
        onCloseReschedule={() => setRescheduleTarget(null)}
        onConfirmReschedule={handleConfirmReschedule}
        cancelTarget={cancelTarget}
        cancelReason={cancelReason}
        cancelWaivePenalty={cancelWaivePenalty}
        onChangeCancelReason={setCancelReason}
        onChangeCancelWaivePenalty={setCancelWaivePenalty}
        onCloseCancel={() => setCancelTarget(null)}
        onConfirmCancel={handleConfirmCancel}
      />
    </div>
  );
}
