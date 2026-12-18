import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Booking, BookingStatus } from "@/types";
import {
  fetchManagerBookingsApi,
  type ManagerBookingRow,
} from "@/services/animora/managerApi";
import { cancelBookingApi, rescheduleBookingApi } from "@/services/animora/bookingApi";
import { formatBookingInternalNote } from "@/utils/auditLogFormatter";

export const ADMIN_RESCHEDULE_SLOTS = [
  "08:30 - 10:00",
  "10:00 - 11:30",
  "13:30 - 15:00",
  "15:00 - 16:30",
];

export interface ExtendedBooking extends Booking {
  staffName?: string;
  price?: number;
  paymentMethod?: "online" | "counter";
  paymentStatus?: "paid" | "unpaid";
  cancellationFee?: number;
  prescription?: string;
}

function mapSqlStatus(status: string): BookingStatus {
  switch (String(status || "").toUpperCase()) {
    case "HOLDING":
    case "PENDING_PAYMENT":
      return "Giữ chỗ";
    case "NEEDS_REASSIGNMENT":
      return "Cần điều phối";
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
    case "EXPIRED":
    case "HOLD_EXPIRED":
      return "Hết hạn giữ chỗ";
    case "NO_SHOW":
      return "Không đến";
    default:
      return "Mới";
  }
}

function mapManagerBookingRow(row: ManagerBookingRow): ExtendedBooking {
  const start = String(row.start_time || "09:00").slice(0, 5);
  const end = String(row.end_time || "10:00").slice(0, 5);
  const isPaid = String(row.payment_status || "").toUpperCase() === "PAID";
  const amount = Number(row.final_total_amount ?? row.subtotal_amount ?? 0);
  return {
    id: String(row.appointment_id),
    code: row.appointment_code || `DL-${row.appointment_id}`,
    fullName: row.customer_name || "Khách hàng",
    phone: row.customer_phone || "",
    email: row.customer_email || "",
    petId: String(row.pet_id),
    petName: row.pet_name || "Thú cưng",
    petType: row.species_name || row.species_code || "Chó",
    service: row.service_name || "Dịch vụ Animora",
    date: String(row.scheduled_date || "").slice(0, 10),
    timeSlot: `${start} - ${end}`,
    startTime: start,
    endTime: end,
    durationMinutes: Number(row.total_duration_minutes ?? 45),
    status: mapSqlStatus(row.appointment_status),
    bookingChannel: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentTiming:
      String(row.payment_timing || "").toUpperCase() === "POSTPAID"
        ? "postpaid"
        : "prepaid",
    paymentMethod: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentStatus: isPaid ? "paid" : "unpaid",
    paymentState: isPaid ? "paid" : "unpaid",
    estimatedPrice: amount,
    price: amount,
    cancellationFee: Number(row.cancellation_fee ?? 0) || undefined,
    cancelReason: row.cancel_reason || undefined,
    doctorId: row.staff_user_id ? String(row.staff_user_id) : undefined,
    doctorName: row.staff_name || undefined,
    staffName: row.staff_name || undefined,
    note: row.customer_note || undefined,
    internalNote: formatBookingInternalNote(row.internal_note),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export function useAdminBookings() {
  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterService, setFilterService] = useState<string>("all");
  const [filterStaff, setFilterStaff] = useState<string>("all");
  const [filterPayment, setFilterPayment] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [selectedBooking, setSelectedBooking] = useState<ExtendedBooking | null>(null);
  const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [applyHalfFee, setApplyHalfFee] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchManagerBookingsApi();
      const mapped = rows.map(mapManagerBookingRow);
      setBookings(mapped);
      setSelectedBooking((prev) =>
        prev ? mapped.find((b) => b.id === prev.id) || null : null
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách lịch hẹn từ máy chủ."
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
    return () => {
      cancelled = true;
    };
  }, [loadBookings]);

  const handleUpdateStatus = (
    id: string,
    newStatus: BookingStatus,
    extra?: Partial<ExtendedBooking>
  ) => {
    if (newStatus === "Đã hủy") {
      void (async () => {
        try {
          await cancelBookingApi(
            Number(id),
            extra?.cancelReason || "Hủy lịch hẹn từ cổng Quản lý"
          );
          toast.success("Đã hủy lịch hẹn!");
          await loadBookings();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Không thể hủy lịch hẹn.");
        }
      })();
      return;
    }
    toast.info(
      "Theo quy tắc phân quyền v1.5, Check-in / thực hiện ca được thao tác trực tiếp tại Quầy Lễ tân và Cổng Bác sĩ/NVCS."
    );
  };

  const handleConfirmCancel = () => {
    if (!selectedBooking) return;
    handleUpdateStatus(selectedBooking.id, "Đã hủy", {
      cancelReason:
        cancelReason ||
        (applyHalfFee
          ? "Hủy sát giờ hẹn (dưới 3h) - Áp dụng chính sách phí giữ chỗ"
          : "Khách yêu cầu hủy"),
    });
    setCancelModalOpen(false);
    setCancelReason("");
    setApplyHalfFee(false);
  };

  const handleReschedule = () => {
    if (!selectedBooking || !newDate) {
      toast.error("Vui lòng chọn ngày mới!");
      return;
    }
    const rawSlot = newTime || selectedBooking.timeSlot || "08:30 - 10:00";
    const startPart = rawSlot.split("-")[0]?.trim() || "08:30";
    const scheduledAtIso = `${newDate}T${startPart.length === 5 ? startPart : "08:30"}:00+07:00`;

    void (async () => {
      try {
        await rescheduleBookingApi(
          Number(selectedBooking.id),
          scheduledAtIso,
          "Đổi lịch hẹn từ cổng Quản lý"
        );
        setIsRescheduleModalOpen(false);
        toast.success("Đã đổi lịch hẹn thành công!");
        await loadBookings();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể đổi lịch hẹn.");
      }
    })();
  };

  const handleConfirmCareService = (_id: string, _note?: string) => {
    void _id;
    void _note;
    toast.success("Trạng thái dịch vụ đã được đồng bộ từ Cổng Chăm sóc.");
    void loadBookings();
  };

  const handleResetData = () => {
    void loadBookings();
    toast.success("Đã tải lại dữ liệu lịch hẹn mới nhất!");
  };

  const openRescheduleForSelected = () => {
    if (!selectedBooking) return;
    setNewDate(selectedBooking.date);
    setNewTime(selectedBooking.timeSlot || "09:00 - 10:30");
    setIsRescheduleModalOpen(true);
  };

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const matchStatus =
        filterStatus === "all"
          ? true
          : filterStatus === "Mới"
            ? b.status === "Mới" || !b.status
            : b.status === filterStatus;

      const matchService =
        filterService === "all"
          ? true
          : b.service.toLowerCase().includes(filterService.toLowerCase());

      const matchStaff =
        filterStaff === "all"
          ? true
          : (b.staffName || "").toLowerCase().includes(filterStaff.toLowerCase());

      const matchPayment =
        filterPayment === "all" ? true : b.paymentMethod === filterPayment;

      const query = searchQuery.toLowerCase().trim();
      const matchSearch =
        !query ||
        b.fullName.toLowerCase().includes(query) ||
        b.phone.includes(query) ||
        (b.petName && b.petName.toLowerCase().includes(query)) ||
        (b.code && b.code.toLowerCase().includes(query)) ||
        b.service.toLowerCase().includes(query);

      return (
        matchStatus &&
        matchService &&
        matchStaff &&
        matchPayment &&
        matchSearch
      );
    });
  }, [
    bookings,
    filterStatus,
    filterService,
    filterStaff,
    filterPayment,
    searchQuery,
  ]);

  return {
    bookings,
    loading,
    error,
    reload: loadBookings,
    filteredBookings,
    filterStatus,
    setFilterStatus,
    filterService,
    setFilterService,
    filterStaff,
    setFilterStaff,
    filterPayment,
    setFilterPayment,
    searchQuery,
    setSearchQuery,
    selectedBooking,
    setSelectedBooking,
    isRescheduleModalOpen,
    setIsRescheduleModalOpen,
    newDate,
    setNewDate,
    newTime,
    setNewTime,
    cancelModalOpen,
    setCancelModalOpen,
    cancelReason,
    setCancelReason,
    applyHalfFee,
    setApplyHalfFee,
    handleUpdateStatus,
    handleConfirmCancel,
    handleReschedule,
    handleConfirmCareService,
    handleResetData,
    openRescheduleForSelected,
  };
}
