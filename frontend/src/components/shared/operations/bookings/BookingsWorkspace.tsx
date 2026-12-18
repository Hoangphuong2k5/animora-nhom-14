"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Loader2,
  RefreshCw,
  Scale,
} from "lucide-react";
import { toast } from "sonner";
import { formatBookingInternalNote } from "@/utils/auditLogFormatter";
import type { BookingStatus } from "@/types";
import {
  getDayIndexFromIso,
  getIsoDateLocal,
  isPastDateIso,
} from "@/components/admin/schedule/scheduleData";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ServiceConfigTab } from "@/components/manager/bookings/ServiceConfigTab";
import { PolicyReferenceModal } from "@/components/shared/portal/PolicyReferenceModal";
import {
  fetchManagerBookingsApi,
  fetchManagerStaffApi,
  resolveManagerEmergencyReassignmentApi,
  type ManagerBookingRow,
  type SubordinateStaffRow,
} from "@/services/animora/managerApi";
import { cancelBookingApi } from "@/services/animora/bookingApi";
import {
  type ExtendedBooking,
  getCanonicalPaymentStatus,
  getDisplayBookingStatus,
  isBookingChanged,
  isStatusInGroupTab,
  matchesBookingWeekFilter,
  sortBookingsByNearestTime,
} from "./bookingsTypesAndData";
import { BookingsFilterBar } from "./BookingsFilterBar";
import { BookingsTable, type BookingSortKey } from "./BookingsTable";
import {
  BookingDetailDrawer,
  type EmergencyResolvePayload,
} from "./BookingDetailDrawer";
import { BookingsAuditLogPanel } from "./BookingsAuditLogPanel";

export type { ExtendedBooking };

export interface BookingsWorkspaceProps {
  mode?: "manager" | "readonly";
}

function mapSqlBookingStatus(status: string): BookingStatus {
  switch (String(status || "").toUpperCase()) {
    case "PENDING_PAYMENT":
    case "HOLDING":
      return "Giữ chỗ";
    case "EXPIRED":
    case "HOLD_EXPIRED":
      return "Hết hạn giữ chỗ";
    case "CONFIRMED":
      return "Đã xác nhận";
    case "CHECKED_IN":
      return "Đã đến";
    case "IN_PROGRESS":
      return "Đang làm";
    case "COMPLETED":
      return "Hoàn thành";
    case "CANCELLED":
      return "Đã hủy";
    case "NO_SHOW":
      return "Không đến";
    case "NEEDS_REASSIGNMENT":
      return "Cần điều phối";
    default:
      return "Mới";
  }
}

function mapManagerBookingToExtended(row: ManagerBookingRow): ExtendedBooking {
  const start = String(row.start_time || "09:00").slice(0, 5);
  const end = String(row.end_time || "10:00").slice(0, 5);
  const payUpper = String(row.payment_status || "").toUpperCase();
  const isPaid = payUpper === "PAID" || payUpper === "PREPAID_PAID";
  const isRefunded = payUpper === "REFUNDED";
  const isPartialFee = payUpper === "PARTIAL_FEE";
  const paymentStatusNorm: "paid" | "unpaid" | "partial_fee" | "refunded" =
    isRefunded
      ? "refunded"
      : isPartialFee
        ? "partial_fee"
        : isPaid
          ? "paid"
          : "unpaid";
  const amount = Number(row.final_total_amount ?? row.subtotal_amount ?? 0);
  const st = mapSqlBookingStatus(row.appointment_status);
  const resOpt = String(row.emergency_resolution_option || "").toUpperCase();
  const emergencyResolution: ExtendedBooking["emergencyResolution"] =
    resOpt === "PA1_REPLACE_STAFF"
      ? "pa1_reassigned"
      : resOpt === "PA2_RESCHEDULE_VOUCHER"
        ? "pa2_rescheduled"
        : resOpt === "CANCELLED_FULL_REFUND"
          ? "cancelled_refund"
          : undefined;
  return {
    id: String(row.appointment_id),
    code: row.appointment_code || `DL-${row.appointment_id}`,
    fullName: row.customer_name || "Khách hàng",
    phone: row.customer_phone || "",
    email: row.customer_email || "",
    petId: String(row.pet_id),
    petName: row.pet_name || "Thú cưng",
    petType: row.species_name || row.species_code || "Chó",
    declaredWeightKg:
      row.booked_weight_kg !== null && row.booked_weight_kg !== undefined
        ? Number(row.booked_weight_kg)
        : row.pet_weight_kg !== null && row.pet_weight_kg !== undefined
          ? Number(row.pet_weight_kg)
          : undefined,
    actualWeightKg:
      row.counter_actual_weight_kg !== null &&
      row.counter_actual_weight_kg !== undefined
        ? Number(row.counter_actual_weight_kg)
        : undefined,
    medicalWeightKg:
      row.medical_weight_kg !== null && row.medical_weight_kg !== undefined
        ? Number(row.medical_weight_kg)
        : undefined,
    service: row.service_name || "Dịch vụ Animora",
    date: String(row.scheduled_date || "").slice(0, 10),
    timeSlot: `${start} - ${end}`,
    startTime: start,
    endTime: end,
    durationMinutes: Number(row.total_duration_minutes ?? 45),
    status: st,
    needsEmergencyReassign:
      st === "Cần điều phối" || Boolean(row.pending_reassignment_id),
    reassignmentId: row.pending_reassignment_id
      ? String(row.pending_reassignment_id)
      : undefined,
    emergencyDeadlineAt: row.customer_deadline_at || undefined,
    emergencyResolution,
    voucherCodeIssued: row.compensation_voucher_code || undefined,
    isPreferredStaff:
      Boolean(row.is_preferred_staff) ||
      Number(row.preferred_surcharge_total ?? 0) > 0,
    preferredStaffSurcharge:
      Number(row.preferred_surcharge_total ?? 0) || undefined,
    subtotalBeforeVoucher:
      Number(row.subtotal_amount ?? 0) || undefined,
    surcharge:
      Number(row.weight_adjustment_delta ?? 0) || undefined,
    pa1CompensationDiscount15:
      Number(row.emergency_discount_amount ?? 0) || undefined,
    voucherDiscountAmount:
      Number(row.voucher_discount_amount ?? 0) || undefined,
    bookingChannel: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentTiming:
      String(row.payment_timing || "").toUpperCase() === "POSTPAID"
        ? "postpaid"
        : "prepaid",
    paymentMethod: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentStatus: paymentStatusNorm,
    paymentState: paymentStatusNorm,
    estimatedPrice: amount,
    price: amount,
    cancellationFee: Number(row.cancellation_fee ?? 0) || undefined,
    refundAmount: Number(row.refunded_amount ?? 0) || undefined,
    holdExpiresAt: row.hold_expires_at || undefined,
    checkedInAt: row.checked_in_at || undefined,
    startedAt: row.started_at || undefined,
    completedAt: row.completed_at || undefined,
    cancelledAt: row.cancelled_at || undefined,
    cancelSource: row.cancel_source || undefined,
    cancelReason: row.cancel_reason || undefined,
    noShowMarkedAt: row.no_show_marked_at || undefined,
    noShowRevertedAt: row.no_show_reverted_at || undefined,
    noShowRevertReason: row.no_show_revert_reason || undefined,
    delayed30mCount: Number(row.delayed_30m_count ?? 0) || undefined,
    delayed30mAt: row.delayed_30m_at || undefined,
    counterWeighedAt: row.counter_weighed_at || undefined,
    weightAdjustmentDelta: Number(row.weight_adjustment_delta ?? 0) || undefined,
    careStepStage:
      row.care_step_stage !== null && row.care_step_stage !== undefined
        ? Number(row.care_step_stage)
        : undefined,
    updatedAt: row.updated_at || undefined,
    doctorId: row.staff_user_id ? String(row.staff_user_id) : undefined,
    doctorName: row.staff_name || undefined,
    staffName: row.staff_name || undefined,
    staffRole: row.staff_role || undefined,
    note: row.customer_note || undefined,
    internalNote: formatBookingInternalNote(row.internal_note),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

/** Shared Bookings & Services Operations Workspace (Manager interactive + Admin read-only) backed 100% by SQL Server. */
export function BookingsWorkspace({ mode = "manager" }: BookingsWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const [activeTopTab, setActiveTopTab] = useState<
    "bookings" | "services" | "audit"
  >("bookings");
  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [staffRows, setStaffRows] = useState<SubordinateStaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  // Tầng 1 & Tầng 2 Bộ lọc
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterChannel, setFilterChannel] = useState<"all" | "online" | "counter">("all");
  const [filterPreferredOnly, setFilterPreferredOnly] = useState(false);
  const [filterChangedOnly, setFilterChangedOnly] = useState(false);
  const [filterService, setFilterService] = useState<string>("all");
  const [filterStaff, setFilterStaff] = useState<string>("all");
  const [filterTimeSlot, setFilterTimeSlot] = useState<string>("all");
  const [filterPayment, setFilterPayment] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortKey, setSortKey] = useState<BookingSortKey | null>(null);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 5;

  const [selectedBooking, setSelectedBooking] = useState<ExtendedBooking | null>(null);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);

  const handleToggleSort = (key: BookingSortKey) => {
    if (sortKey === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortOrder("asc");
    }
  };

  const loadBookingsFromServer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bookingRows, staffList] = await Promise.all([
        fetchManagerBookingsApi(),
        fetchManagerStaffApi().catch(() => [] as SubordinateStaffRow[]),
      ]);
      const sorted = sortBookingsByNearestTime(
        bookingRows.map(mapManagerBookingToExtended)
      );
      setBookings(sorted);
      setStaffRows(staffList);
      setNow(new Date());
      setSelectedBooking((prev) =>
        prev ? sorted.find((b) => b.id === prev.id) || null : null
      );
      return sorted;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách lịch hẹn từ máy chủ."
      );
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get("status") === "pending") {
        setFilterStatus("upcoming");
      } else if (params.get("status") === "emergency") {
        setFilterStatus("emergency");
      }
      const deepLinkCode = params.get("code")?.trim();
      const deepLinkQuery = params.get("q")?.trim();
      if (deepLinkCode) {
        setSearchQuery(deepLinkCode);
      } else if (deepLinkQuery) {
        setSearchQuery(deepLinkQuery);
      }
      void loadBookingsFromServer().then((loaded) => {
        if (cancelled || !deepLinkCode) return;
        const matched = loaded.find(
          (b) =>
            (b.code && b.code.toLowerCase() === deepLinkCode.toLowerCase()) ||
            b.id.toLowerCase() === deepLinkCode.toLowerCase()
        );
        if (matched) setSelectedBooking(matched);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [loadBookingsFromServer]);

  // Điều phối Nghỉ đột xuất (PA1 / PA2 / Hủy miễn phí) qua Backend SQL Server
  const handleEmergencyResolve = (payload: EmergencyResolvePayload) => {
    if (isReadOnly) return;
    const targetBooking = bookings.find((b) => b.id === payload.id);
    if (!targetBooking) return;

    if (payload.resolution === "pa2_rescheduled") {
      if (!payload.pa2Date) {
        toast.error("Vui lòng chọn ngày dời lịch mới cho PA2.");
        return;
      }
      if (isPastDateIso(payload.pa2Date, now)) {
        toast.error("Không thể dời lịch về ngày đã qua.");
        return;
      }
      if (getDayIndexFromIso(payload.pa2Date) === 6) {
        toast.error("Chủ Nhật là ngày nghỉ cố định toàn trung tâm (T2–T7).");
        return;
      }
    }

    void (async () => {
      const targetResolveId = targetBooking.reassignmentId || payload.id;
      try {
        if (payload.resolution === "pa1_reassigned") {
          const replacementId = Number(payload.replacementStaffId);
          if (!Number.isFinite(replacementId) || replacementId <= 0) {
            toast.error("Vui lòng chọn nhân sự thay thế hợp lệ.");
            return;
          }
          await resolveManagerEmergencyReassignmentApi(targetResolveId, {
            resolutionOption: "PA1_REPLACE_STAFF",
            replacementStaffId: replacementId,
            notes: "Điều phối PA1 đổi nhân sự & áp giảm 15% từ cổng Quản lý",
          });
          toast.success(
            "Đã áp dụng PA1, chuyển ca sang chuyên viên mới!"
          );
        } else if (payload.resolution === "pa2_rescheduled") {
          const nextStart = (payload.pa2Slot || targetBooking.timeSlot || "09:00")
            .split(" - ")[0]
            .trim()
            .slice(0, 5);
          await resolveManagerEmergencyReassignmentApi(targetResolveId, {
            resolutionOption: "PA2_RESCHEDULE_VOUCHER",
            rescheduleDate: payload.pa2Date!,
            rescheduleStartTime: nextStart,
            notes: "Điều phối PA2 dời lịch & cấp voucher 15% từ cổng Quản lý",
          });
          toast.success("Đã dời lịch PA2 & cấp mã Voucher 15%!");
        } else {
          try {
            await resolveManagerEmergencyReassignmentApi(targetResolveId, {
              resolutionOption: "CANCELLED_FULL_REFUND",
              notes: "Hủy miễn phí do nhân sự nghỉ đột xuất",
            });
          } catch {
            await cancelBookingApi(
              Number(payload.id),
              "Hủy miễn phí do nhân sự nghỉ đột xuất"
            );
          }
          toast.success(
            "Đã hủy lịch miễn phí (hoàn 100%, 0 violation)!"
          );
        }
        await loadBookingsFromServer();
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Không thể thực hiện điều phối lịch hẹn trên máy chủ."
        );
      }
    })();
  };

  // KPIs đầu trang
  const kpis = useMemo(() => {
    const todayIso = getIsoDateLocal(now ?? new Date());
    const todayCount = bookings.filter(
      (b) =>
        b.date === todayIso &&
        getDisplayBookingStatus(b) !== "Đã hủy" &&
        getDisplayBookingStatus(b) !== "Hết hạn giữ chỗ"
    ).length;
    const inServiceCount = bookings.filter((b) => {
      const st = getDisplayBookingStatus(b);
      return st === "Đã đến" || st === "Đang làm";
    }).length;
    const emergencyCount = bookings.filter(
      (b) => getDisplayBookingStatus(b) === "Cần điều phối"
    ).length;
    const completedCount = bookings.filter(
      (b) => getDisplayBookingStatus(b) === "Hoàn thành"
    ).length;
    const cancelledNoShowCount = bookings.filter((b) => {
      const st = getDisplayBookingStatus(b);
      return st === "Đã hủy" || st === "Không đến";
    }).length;
    return {
      todayCount,
      inServiceCount,
      emergencyCount,
      completedCount,
      cancelledNoShowCount,
    };
  }, [bookings, now]);

  const serviceOptions = Array.from(
    new Set(bookings.map((b) => (b.service || "").trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "vi"));

  const staffOptions = Array.from(
    new Set([
      ...staffRows.map((s) => s.full_name).filter(Boolean),
      ...bookings
        .map((b) => (b.staffName || b.doctorName || "").trim())
        .filter(Boolean),
    ])
  ).sort((a, b) => a.localeCompare(b, "vi"));

  const hasActiveFilters =
    filterChannel !== "all" ||
    filterPreferredOnly ||
    filterChangedOnly ||
    filterService !== "all" ||
    filterStaff !== "all" ||
    filterTimeSlot !== "all" ||
    filterPayment !== "all";

  const bookingsMatchingBaseFilters = bookings.filter((b) => {
    const isOnline =
      b.bookingChannel === "online" ||
      b.paymentMethod === "online" ||
      b.paymentTiming === "prepaid";
    const matchChannel =
      filterChannel === "all"
        ? true
        : filterChannel === "online"
        ? isOnline
        : !isOnline;

    const matchPreferred = !filterPreferredOnly || Boolean(b.isPreferredStaff);
    const matchChanged = !filterChangedOnly || isBookingChanged(b);

    const matchService =
      filterService === "all"
        ? true
        : (b.service || "").trim().toLowerCase() === filterService.toLowerCase();

    const staffName = (b.staffName || b.doctorName || "").trim().toLowerCase();
    const matchStaff =
      filterStaff === "all" ? true : staffName === filterStaff.toLowerCase();

    const matchTimeSlot = matchesBookingWeekFilter(
      b.date,
      filterTimeSlot,
      now ?? new Date()
    );

    const paymentState = getCanonicalPaymentStatus(b);
    const matchPayment =
      filterPayment === "all" ? true : paymentState === filterPayment;

    const query = searchQuery.toLowerCase().trim();
    const matchSearch =
      !query ||
      b.fullName.toLowerCase().includes(query) ||
      b.phone.includes(query) ||
      (b.petName && b.petName.toLowerCase().includes(query)) ||
      (b.code && b.code.toLowerCase().includes(query)) ||
      staffName.includes(query) ||
      b.service.toLowerCase().includes(query);

    return (
      matchChannel &&
      matchPreferred &&
      matchChanged &&
      matchService &&
      matchStaff &&
      matchTimeSlot &&
      matchPayment &&
      matchSearch
    );
  });

  const baseFilteredBookings = sortBookingsByNearestTime(
    bookingsMatchingBaseFilters.filter((b) =>
      isStatusInGroupTab(getDisplayBookingStatus(b), filterStatus)
    )
  );

  const filteredBookings = sortKey
    ? [...baseFilteredBookings].sort((a, b) => {
        const dir = sortOrder === "asc" ? 1 : -1;
        const valA =
          sortKey === "code"
            ? a.code || a.id || ""
            : sortKey === "client"
            ? a.fullName || ""
            : sortKey === "pet"
            ? a.petName || ""
            : `${a.date || ""}T${(a.startTime || a.timeSlot || "00:00").slice(0, 5)}`;
        const valB =
          sortKey === "code"
            ? b.code || b.id || ""
            : sortKey === "client"
            ? b.fullName || ""
            : sortKey === "pet"
            ? b.petName || ""
            : `${b.date || ""}T${(b.startTime || b.timeSlot || "00:00").slice(0, 5)}`;
        return valA.localeCompare(valB, "vi") * dir;
      })
    : baseFilteredBookings;

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBookings = filteredBookings.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div
      className={`animate-fade-in ${
        activeTopTab === "audit" ? "space-y-4 pb-0" : "space-y-6 pb-12"
      }`}
    >
      {/* Header + Top Tabs + Refresh (cố định vị trí tuyệt đối khi chuyển tab) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <CalendarCheck className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
            <span>
              {isReadOnly ? "Tra Cứu Lịch Hẹn & Dịch Vụ" : "Quản Lý Lịch Hẹn & Dịch Vụ"}
            </span>
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {isReadOnly
              ? "Tra cứu toàn trình lịch hẹn, bảng giá 4 loài × hạng cân và nhật ký Audit Log (chỉ xem)"
              : "Giám sát lịch hẹn liên cổng, điều phối nghỉ đột xuất PA1/PA2 và tra cứu bảng giá 4 loài × hạng cân"}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start xl:self-center">
          <Tabs
            value={activeTopTab}
            onValueChange={(val) => {
              if (val === "bookings" || val === "services" || val === "audit") {
                setActiveTopTab(val);
              }
            }}
          >
            <TabsList className="h-auto! flex-wrap sm:flex-nowrap gap-1 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-2xl">
              <TabsTrigger
                value="bookings"
                className="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
              >
                <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Danh sách Lịch hẹn</span>
              </TabsTrigger>
              <TabsTrigger
                value="services"
                className="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
              >
                <Scale className="w-3.5 h-3.5 shrink-0" />
                <span>Bảng giá &amp; Dịch vụ</span>
              </TabsTrigger>
              <TabsTrigger
                value="audit"
                className="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
              >
                <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                <span>Nhật ký Audit Log</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <button
            type="button"
            onClick={() => setIsPolicyModalOpen(true)}
            title="Xem 19 quy chuẩn chính sách hiện hành"
            className="h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted transition-colors text-xs font-bold text-zinc-700 dark:text-foreground inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>19 quy chuẩn</span>
          </button>

          <button
            type="button"
            onClick={() => void loadBookingsFromServer()}
            title="Làm mới dữ liệu"
            aria-label="Làm mới dữ liệu"
            className="w-9 h-9 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted transition-colors text-zinc-600 dark:text-muted-foreground inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Tab 1: Danh sách Lịch hẹn (chỉ hiển thị 4 KPI lịch hẹn ở tab này) */}
      {activeTopTab === "bookings" && (
        <>
          {loading && bookings.length === 0 && (
            <div className="p-8 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card flex items-center justify-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
              <span>Đang tải danh sách lịch hẹn từ SQL Server...</span>
            </div>
          )}

          {!loading && error && (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
              <span className="inline-flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </span>
              <button
                type="button"
                onClick={() => void loadBookingsFromServer()}
                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold cursor-pointer shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-zinc-500">Lịch hẹn hôm nay</div>
                <div className="text-xl font-extrabold text-zinc-900 dark:text-foreground mt-0.5">
                  {kpis.todayCount}
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <CalendarCheck className="w-4 h-4" />
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-zinc-500">
                  Đang phục vụ (Đã đến / Đang làm)
                </div>
                <div className="text-xl font-extrabold text-violet-600 dark:text-violet-400 mt-0.5">
                  {kpis.inServiceCount}
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setFilterStatus(kpis.emergencyCount > 0 ? "emergency" : "all");
                setCurrentPage(1);
              }}
              className={`p-4 rounded-2xl border shadow-xs flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
                kpis.emergencyCount > 0
                  ? "border-rose-300 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/25 hover:border-rose-400"
                  : "border-zinc-200/80 dark:border-border bg-white dark:bg-card"
              }`}
            >
              <div>
                <div className="text-[11px] font-semibold text-zinc-500">
                  Cần điều phối đột xuất
                </div>
                <div
                  className={`text-xl font-extrabold mt-0.5 ${
                    kpis.emergencyCount > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {kpis.emergencyCount}
                </div>
              </div>
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  kpis.emergencyCount > 0
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
            </button>

            <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-zinc-500">
                  Hoàn thành · Hủy / Không đến
                </div>
                <div className="text-xl font-extrabold text-zinc-900 dark:text-foreground mt-0.5">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {kpis.completedCount}
                  </span>
                  <span className="text-zinc-300 dark:text-zinc-600 mx-1.5">/</span>
                  <span className="text-rose-600 dark:text-rose-400">
                    {kpis.cancelledNoShowCount}
                  </span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
          </div>

          <BookingsFilterBar
            bookingsMatchingBaseFilters={bookingsMatchingBaseFilters}
            searchQuery={searchQuery}
            onChangeSearch={(q) => {
              setSearchQuery(q);
              setCurrentPage(1);
            }}
            filterStatus={filterStatus}
            onChangeStatus={(s) => {
              setFilterStatus(s);
              setCurrentPage(1);
            }}
            filterChannel={filterChannel}
            onChangeChannel={(ch) => {
              setFilterChannel(ch);
              setCurrentPage(1);
            }}
            filterPreferredOnly={filterPreferredOnly}
            onTogglePreferredOnly={() => {
              setFilterPreferredOnly((p) => !p);
              setCurrentPage(1);
            }}
            filterChangedOnly={filterChangedOnly}
            onToggleChangedOnly={() => {
              setFilterChangedOnly((p) => !p);
              setCurrentPage(1);
            }}
            filterService={filterService}
            onChangeService={(s) => {
              setFilterService(s);
              setCurrentPage(1);
            }}
            filterStaff={filterStaff}
            onChangeStaff={(s) => {
              setFilterStaff(s);
              setCurrentPage(1);
            }}
            filterTimeSlot={filterTimeSlot}
            onChangeTimeSlot={(slot) => {
              setFilterTimeSlot(slot);
              setCurrentPage(1);
            }}
            filterPayment={filterPayment}
            onChangePayment={(p) => {
              setFilterPayment(p);
              setCurrentPage(1);
            }}
            serviceOptions={serviceOptions}
            staffOptions={staffOptions}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={() => {
              setFilterChannel("all");
              setFilterPreferredOnly(false);
              setFilterChangedOnly(false);
              setFilterService("all");
              setFilterStaff("all");
              setFilterTimeSlot("all");
              setFilterPayment("all");
              setCurrentPage(1);
            }}
          />

          <BookingsTable
            readOnly={isReadOnly}
            now={now}
            totalFilteredCount={filteredBookings.length}
            bookings={paginatedBookings}
            sortKey={sortKey}
            sortOrder={sortOrder}
            onToggleSort={handleToggleSort}
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            onSelectBooking={setSelectedBooking}
          />
        </>
      )}

      {/* Tab 2: Bảng giá & Dịch vụ (4 loài × 4 hạng cân — Quản lý & Admin tra cứu chỉ xem; cấu hình tại /admin/settings) */}
      {activeTopTab === "services" && (
        <ServiceConfigTab
          readOnly={true}
          portalMode={isReadOnly ? "readonly" : "manager"}
        />
      )}

      <PolicyReferenceModal
        open={isPolicyModalOpen}
        onOpenChange={setIsPolicyModalOpen}
      />

      {/* Tab 3: Nhật ký Audit Log tổng hợp */}
      {activeTopTab === "audit" && <BookingsAuditLogPanel />}

      {/* Drawer 360° */}
      <BookingDetailDrawer
        readOnly={isReadOnly}
        canCoordinateEmergency={!isReadOnly}
        now={now}
        allBookings={bookings}
        liveStaffRows={staffRows}
        selectedBooking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onEmergencyResolve={!isReadOnly ? handleEmergencyResolve : undefined}
      />
    </div>
  );
}
