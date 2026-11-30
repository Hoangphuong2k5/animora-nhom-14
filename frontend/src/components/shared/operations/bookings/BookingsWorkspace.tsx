"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  RotateCcw,
  Scale,
} from "lucide-react";
import { toast } from "sonner";
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  removeBookingFromExpertStore,
  syncCustomerBookingToExpertStore,
} from "@/utils/clinicalSync";
import {
  autoExpireAndMarkNoShowBookings,
  computePa1PriceBreakdown,
  generateEmergencyVoucherCode,
  normalizePa1BookingPricing,
  pushCrossPortalBookingNotification,
} from "@/utils/bookingPolicy";
import { appendManagerBookingAuditLog } from "@/utils/servicePricingSync";
import {
  issueEmergencyCompensationVoucher,
  revertVoucherUsageInStorage,
} from "@/utils/voucherSync";
import {
  getDayIndexFromIso,
  getIsoDateLocal,
  isPastDateIso,
} from "@/components/admin/schedule/scheduleData";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ServiceConfigTab } from "@/components/manager/bookings/ServiceConfigTab";
import { PolicyReferenceModal } from "@/components/shared/portal/PolicyReferenceModal";
import {
  ASSIGNABLE_STAFF_OPTIONS,
  BOOKINGS_SEED_VERSION,
  buildDefaultBookings,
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

/** Shared Bookings & Services Operations Workspace (Manager interactive + Admin read-only). */
export function BookingsWorkspace({ mode = "manager" }: BookingsWorkspaceProps) {
  const isReadOnly = mode === "readonly";
  const [activeTopTab, setActiveTopTab] = useState<
    "bookings" | "services" | "audit"
  >("bookings");
  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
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
  const PAGE_SIZE = 6;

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

  // Hydrate an toàn sau mount + hỗ trợ deep-link ?code=... và ?status=...
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const nowDt = new Date();
      setNow(nowDt);
      const params = new URLSearchParams(window.location.search);
      if (params.get("status") === "pending") {
        setFilterStatus("upcoming");
      } else if (params.get("status") === "emergency") {
        setFilterStatus("emergency");
      }
      const deepLinkCode = params.get("code")?.trim();
      const deepLinkQuery = params.get("q")?.trim();

      const seedVer = safeGetStorage<string>("animora_bookings_seed_version_v2", "");
      const saved = safeGetStorage<ExtendedBooking[]>("animora_bookings_v2", []);
      let resolvedList: ExtendedBooking[];
      if (
        Array.isArray(saved) &&
        saved.length > 0 &&
        seedVer === BOOKINGS_SEED_VERSION
      ) {
        const migrated = saved.map((b) =>
          normalizePa1BookingPricing({
            ...b,
            staffName: b.staffName?.replace(/BS\.\s*Phan Thị Đình Thùy/g, "BS. Lê Huy Hoàng"),
            doctorName: b.doctorName?.replace(/BS\.\s*Phan Thị Đình Thùy/g, "BS. Lê Huy Hoàng"),
          })
        );
        const autoChecked = autoExpireAndMarkNoShowBookings(migrated, nowDt);
        resolvedList = sortBookingsByNearestTime(autoChecked.updatedBookings);
        if (autoChecked.changed || JSON.stringify(migrated) !== JSON.stringify(saved)) {
          safeSetStorage("animora_bookings_v2", resolvedList);
          for (const b of autoChecked.autoNoShows) {
            syncCustomerBookingToExpertStore(b, "Hệ thống tự động");
          }
        }
      } else {
        const seededRaw = buildDefaultBookings(nowDt);
        const autoChecked = autoExpireAndMarkNoShowBookings(seededRaw, nowDt);
        resolvedList = sortBookingsByNearestTime(autoChecked.updatedBookings);
        safeSetStorage("animora_bookings_v2", resolvedList);
        safeSetStorage("animora_bookings_seed_version_v2", BOOKINGS_SEED_VERSION);
      }
      setBookings(resolvedList);

      if (deepLinkCode) {
        const matched = resolvedList.find(
          (b) =>
            (b.code && b.code.toLowerCase() === deepLinkCode.toLowerCase()) ||
            b.id.toLowerCase() === deepLinkCode.toLowerCase()
        );
        if (matched) {
          setSelectedBooking(matched);
          setSearchQuery(deepLinkCode);
        } else {
          setSearchQuery(deepLinkCode);
        }
      } else if (deepLinkQuery) {
        setSearchQuery(deepLinkQuery);
      }
    });

    const handleExternalSync = () => {
      const latest = safeGetStorage<ExtendedBooking[]>("animora_bookings_v2", []);
      if (!Array.isArray(latest) || latest.length === 0) return;
      const sorted = sortBookingsByNearestTime(latest);
      setBookings(sorted);
      setSelectedBooking((prev) =>
        prev ? sorted.find((b) => b.id === prev.id) || prev : null
      );
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === "animora_bookings_v2") handleExternalSync();
    };

    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, handleExternalSync);
    window.addEventListener("storage", handleStorageEvent);
    return () => {
      cancelled = true;
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, handleExternalSync);
      window.removeEventListener("storage", handleStorageEvent);
    };
  }, []);

  const hasActiveHold = useMemo(
    () => bookings.some((b) => b.status === "Giữ chỗ"),
    [bookings]
  );

  // Đồng hồ live: tự hết hạn Giữ chỗ (10p) & tự chuyển Không đến (quá 15p chưa Check-in) chuẩn v1.5
  useEffect(() => {
    const tickMs = hasActiveHold ? 1000 : 15_000;
    const timer = window.setInterval(() => {
      const current = new Date();
      setNow(current);

      setBookings((prev) => {
        const result = autoExpireAndMarkNoShowBookings(prev, current);
        if (!result.changed) return prev;

        for (const b of result.expiredHolds) {
          appendManagerBookingAuditLog({
            category: "counter_ops",
            actionLabel: "Hết hạn giữ chỗ Online 10 phút",
            actorName: "Hệ thống tự động",
            targetCode: b.code || b.id,
            beforeState: "Giữ chỗ (chờ thanh toán Online)",
            afterState: "Hết hạn giữ chỗ · Đã nhả slot (0 violation)",
            reason: "Quá 10 phút khách chưa hoàn tất thanh toán trả trước",
          });
        }

        for (const b of result.autoNoShows) {
          const isPrepaid = b.paymentState === "partial_fee";
          appendManagerBookingAuditLog({
            category: "counter_ops",
            actionLabel: "Tự động chuyển Không đến (> 15 phút ân hạn)",
            actorName: "Hệ thống tự động",
            targetCode: b.code || b.id,
            beforeState: "Đã xác nhận (chưa Check-in & chưa Dời 30p)",
            afterState: isPrepaid
              ? `Không đến · Nhả slot · Giữ 100% tiền trả trước (${(b.cancellationFee || 0).toLocaleString("vi-VN")}₫)`
              : "Không đến · Nhả slot · 0đ (+1 Violation)",
            reason: "Quá 15 phút sau giờ hẹn chưa Check-in (LT có thể Hoàn tác Không đến nếu có lý do)",
          });
          syncCustomerBookingToExpertStore(b, "Hệ thống tự động");
        }

        const sorted = sortBookingsByNearestTime(result.updatedBookings);
        safeSetStorage("animora_bookings_v2", sorted);
        window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
        return sorted;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [hasActiveHold]);

  const saveBookings = (updated: ExtendedBooking[]) => {
    if (isReadOnly) return;
    const sorted = sortBookingsByNearestTime(updated);
    setBookings(sorted);
    safeSetStorage("animora_bookings_v2", sorted);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
    }
  };

  const handleResetData = () => {
    if (isReadOnly) return;
    const seeded = buildDefaultBookings();
    saveBookings(seeded);
    safeSetStorage("animora_bookings_seed_version_v2", BOOKINGS_SEED_VERSION);
    toast.info("Đã khôi phục dữ liệu mẫu mặc định.");
  };

  // Điều phối Nghỉ đột xuất (PA1 / PA2 / Hủy miễn phí + Mốc 24h + Thông báo đa cổng)
  const handleEmergencyResolve = (payload: EmergencyResolvePayload) => {
    if (isReadOnly) return;
    const targetBooking = bookings.find((b) => b.id === payload.id);
    if (!targetBooking) return;

    const nowIso = new Date().toISOString();
    const bookingCode = targetBooking.code || targetBooking.id;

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

    let targetUpdated: ExtendedBooking | undefined;

    if (payload.resolution === "pa1_reassigned") {
      const replacement = ASSIGNABLE_STAFF_OPTIONS.find(
        (s) => s.id === payload.replacementStaffId
      );
      if (!replacement) {
        toast.error("Không tìm thấy nhân sự thay thế hợp lệ.");
        return;
      }

      const prevTotal =
        targetBooking.price || targetBooking.estimatedPrice || 350000;
      const breakdown = computePa1PriceBreakdown({
        totalPrice: prevTotal,
        isPreferredStaff: targetBooking.isPreferredStaff,
        preferredStaffSurcharge: targetBooking.preferredStaffSurcharge,
      });
      const prevDoctorId = targetBooking.doctorId;
      const prevStaffName = targetBooking.staffName || targetBooking.doctorName || "NV cũ";
      const wasPaidPrepaid =
        getCanonicalPaymentStatus(targetBooking) === "paid" &&
        (targetBooking.paymentTiming === "prepaid" ||
          targetBooking.paymentMethod === "online");

      const updatedItems = targetBooking.items?.map((li) => {
        const liBase = Math.max(0, Math.round(li.basePrice || 0));
        const liDiscount = Math.round(liBase * 0.15);
        return {
          ...li,
          doctorId: replacement.id,
          staffName: replacement.name,
          isPreferredStaff: false,
          preferredStaffSurcharge: 0,
          pa1DiscountAmount: liDiscount,
          finalPrice: Math.max(0, liBase - liDiscount),
        };
      });

      const resolvedFinalPrice =
        updatedItems && updatedItems.length > 0
          ? updatedItems.reduce((sum, li) => sum + li.finalPrice, 0)
          : breakdown.finalPrice;
      const resolvedBasePrice =
        updatedItems && updatedItems.length > 0
          ? updatedItems.reduce((sum, li) => sum + li.basePrice, 0)
          : breakdown.basePrice;
      const resolvedDiscount15 = Math.max(0, resolvedBasePrice - resolvedFinalPrice);
      const resolvedRefundedPreferred =
        updatedItems && updatedItems.length > 0
          ? Math.max(0, prevTotal - resolvedBasePrice)
          : breakdown.refundedPreferredSurcharge;
      const resolvedPa1RefundAmount = wasPaidPrepaid
        ? resolvedRefundedPreferred + resolvedDiscount15
        : 0;

      targetUpdated = {
        ...targetBooking,
        status: "Đã xác nhận",
        doctorId: replacement.id,
        doctorName: replacement.name,
        staffName: replacement.name,
        isPreferredStaff: false,
        preferredStaffSurcharge: 0,
        originalEstimatedPrice: targetBooking.originalEstimatedPrice || prevTotal,
        price: resolvedFinalPrice,
        estimatedPrice: resolvedFinalPrice,
        ...(typeof targetBooking.adjustedPrice === "number"
          ? { adjustedPrice: resolvedFinalPrice }
          : {}),
        pa1OriginalBasePrice: resolvedBasePrice,
        pa1OriginalTotalPrice: prevTotal,
        pa1RefundedPreferredSurcharge: resolvedRefundedPreferred,
        pa1CompensationDiscount15: resolvedDiscount15,
        ...(resolvedPa1RefundAmount > 0
          ? { refundAmount: resolvedPa1RefundAmount }
          : { refundAmount: 0 }),
        needsEmergencyReassign: false,
        emergencyResolution: "pa1_reassigned",
        items: updatedItems,
        serviceChanges: [
          ...(targetBooking.serviceChanges || []),
          {
            action: "changed",
            fromService: `${targetBooking.service} (${prevStaffName})`,
            toService: `${targetBooking.service} (${replacement.name})`,
            priceDiff: resolvedFinalPrice - prevTotal,
            updatedBy: payload.isAutoDefault24h
              ? "Quản lý (Mặc định sau 24h)"
              : "Quản lý phòng khám",
            updatedAt: nowIso,
            note: `PA1 Nghỉ đột xuất: đổi sang ${replacement.name}, giữ nguyên giờ${
              resolvedRefundedPreferred > 0
                ? `, hủy +10% đích danh (-${resolvedRefundedPreferred.toLocaleString("vi-VN")}₫)`
                : ""
            } & giảm thêm 15% (-${resolvedDiscount15.toLocaleString("vi-VN")}₫)${
              resolvedPa1RefundAmount > 0
                ? ` · Hoàn lại khách: ${resolvedPa1RefundAmount.toLocaleString("vi-VN")}₫`
                : ""
            }.`,
          },
        ],
      };

      // EC-BKG-10: Gỡ lịch khỏi Expert cũ và đồng bộ sang Expert mới
      if (prevDoctorId && prevDoctorId !== replacement.id) {
        removeBookingFromExpertStore(
          prevDoctorId,
          bookingCode,
          `Quản lý đã chuyển ca ${bookingCode} sang ${replacement.name} (PA1 nghỉ đột xuất).`
        );
      }
      syncCustomerBookingToExpertStore(targetUpdated, "Quản lý (Điều phối PA1)");

      const summaryAfter = `PA1: ${prevStaffName} → ${replacement.name} · Giá mới ${breakdown.finalPrice.toLocaleString("vi-VN")}₫`;
      appendManagerBookingAuditLog({
        category: "emergency_coordination",
        actionLabel: payload.isAutoDefault24h
          ? "Áp mặc định 24h (PA1 đổi nhân sự)"
          : "Điều phối Nghỉ đột xuất PA1",
        actorName: "Quản lý phòng khám",
        targetCode: bookingCode,
        beforeState: `Cần điều phối · ${prevStaffName} · ${(targetBooking.price || 0).toLocaleString("vi-VN")}₫`,
        afterState: summaryAfter,
        reason: targetBooking.emergencyNote,
      });

      pushCrossPortalBookingNotification({
        bookingCode,
        customerName: targetBooking.fullName,
        customerPhone: targetBooking.phone,
        title: `Lịch ${bookingCode} đã được điều phối sang ${replacement.name}`,
        body: `Giữ nguyên giờ ${formatDateDdMmYyyy(targetBooking.date)} (${targetBooking.timeSlot || ""}), đã áp giảm 15% bồi thường${
          breakdown.refundedPreferredSurcharge > 0 ? " & hoàn phụ phí +10% đích danh" : ""
        }.`,
      });
    } else if (payload.resolution === "pa2_rescheduled") {
      const nextDate = payload.pa2Date!;
      const nextSlot = payload.pa2Slot || targetBooking.timeSlot || "09:00 - 11:00";
      const nextStart = nextSlot.split(" - ")[0].trim();
      const nextEnd = nextSlot.split(" - ")[1]?.trim() || targetBooking.endTime;
      const voucherCode = generateEmergencyVoucherCode(bookingCode);
      // BR-VCH-03: Tự động phát hành Voucher đền bù 15% thật vào kho chung, khóa đích danh SĐT khách
      issueEmergencyCompensationVoucher({
        voucherCode,
        customerName: targetBooking.fullName,
        customerPhone: targetBooking.phone,
        sourceBookingCode: bookingCode,
        actorLabel: "Quản lý phòng khám",
      });

      targetUpdated = {
        ...targetBooking,
        status: "Đã xác nhận",
        date: nextDate,
        timeSlot: nextSlot,
        startTime: nextStart,
        endTime: nextEnd,
        needsEmergencyReassign: false,
        emergencyResolution: "pa2_rescheduled",
        voucherCodeIssued: voucherCode,
        rescheduledFrom: [
          ...(targetBooking.rescheduledFrom || []),
          {
            fromDate: targetBooking.date,
            fromTimeSlot: targetBooking.timeSlot,
            toDate: nextDate,
            toTimeSlot: nextSlot,
            changedAt: nowIso,
          },
        ],
        serviceChanges: [
          ...(targetBooking.serviceChanges || []),
          {
            action: "changed",
            fromService: `${formatDateDdMmYyyy(targetBooking.date)} (${targetBooking.timeSlot || ""})`,
            toService: `${formatDateDdMmYyyy(nextDate)} (${nextSlot}) + Voucher 15% (${voucherCode})`,
            priceDiff: 0,
            updatedBy: "Quản lý phòng khám",
            updatedAt: nowIso,
            note: `PA2 Nghỉ đột xuất: dời lịch sang ngày nhân sự quay lại & tặng Voucher 15% (${voucherCode}).`,
          },
        ],
      };

      syncCustomerBookingToExpertStore(targetUpdated, "Quản lý (Điều phối PA2)");

      appendManagerBookingAuditLog({
        category: "emergency_coordination",
        actionLabel: "Điều phối Nghỉ đột xuất PA2 (Dời lịch + Voucher 15%)",
        actorName: "Quản lý phòng khám",
        targetCode: bookingCode,
        beforeState: `${formatDateDdMmYyyy(targetBooking.date)} (${targetBooking.timeSlot || ""})`,
        afterState: `${formatDateDdMmYyyy(nextDate)} (${nextSlot}) · Tặng ${voucherCode}`,
        reason: targetBooking.emergencyNote,
      });

      pushCrossPortalBookingNotification({
        bookingCode,
        customerName: targetBooking.fullName,
        customerPhone: targetBooking.phone,
        title: `Lịch ${bookingCode} đã dời sang ${formatDateDdMmYyyy(nextDate)} + Tặng Voucher 15%`,
        body: `Khung giờ mới: ${nextSlot}. Mã voucher 15% của bạn: ${voucherCode}.`,
        kind: "voucher_issued",
      });
    } else {
      const wasPaid = getCanonicalPaymentStatus(targetBooking) === "paid";
      const refundAmt = wasPaid
        ? targetBooking.price || targetBooking.estimatedPrice || 0
        : 0;
      if (targetBooking.voucherCode) {
        revertVoucherUsageInStorage(
          bookingCode,
          "Hủy lịch miễn phí do phòng khám / Nghỉ đột xuất",
          "Quản lý phòng khám"
        );
      }

      targetUpdated = {
        ...targetBooking,
        status: "Đã hủy",
        cancelledAt: nowIso,
        cancelReason:
          "Nghỉ đột xuất không có người thay / Khách chọn hủy — Miễn phí, hoàn 100%, 0 violation",
        cancelWithoutPenalty: true,
        cancellationFee: 0,
        refundAmount: refundAmt,
        paymentStatus: wasPaid ? "refunded" : "unpaid",
        paymentState: wasPaid ? "refunded" : "unpaid",
        needsEmergencyReassign: false,
        emergencyResolution: "cancelled_refund",
      };

      syncCustomerBookingToExpertStore(targetUpdated, "Quản lý");

      appendManagerBookingAuditLog({
        category: "emergency_coordination",
        actionLabel: "Hủy miễn phí do Nghỉ đột xuất (Hoàn 100%, 0 violation)",
        actorName: "Quản lý phòng khám",
        targetCode: bookingCode,
        beforeState: `Cần điều phối · ${targetBooking.staffName || ""}`,
        afterState: `Đã hủy · ${
          wasPaid ? `Đã hoàn đủ ${refundAmt.toLocaleString("vi-VN")}₫` : "0đ"
        } · 0 violation`,
        reason: targetBooking.emergencyNote,
      });

      pushCrossPortalBookingNotification({
        bookingCode,
        customerName: targetBooking.fullName,
        customerPhone: targetBooking.phone,
        title: `Lịch ${bookingCode} đã được hủy miễn phí do nhân sự nghỉ đột xuất`,
        body: wasPaid
          ? `Đã ghi nhận hoàn 100% (${refundAmt.toLocaleString("vi-VN")}₫), không tính vi phạm.`
          : "Miễn phí 0đ và không tính vi phạm.",
      });
    }

    if (!targetUpdated) return;
    const updatedList = bookings.map((b) =>
      b.id === payload.id ? targetUpdated! : b
    );
    saveBookings(updatedList);
    setSelectedBooking(targetUpdated);

    toast.success(
      payload.resolution === "pa1_reassigned"
        ? "Đã áp dụng PA1, chuyển ca sang chuyên viên mới & gửi thông báo tới Khách hàng + Lễ tân!"
        : payload.resolution === "pa2_rescheduled"
        ? `Đã dời lịch PA2 & cấp mã Voucher 15% (${targetUpdated.voucherCodeIssued})!`
        : "Đã hủy lịch miễn phí (hoàn 100% refunded, 0 violation) & thông báo đa cổng!"
    );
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
      ...ASSIGNABLE_STAFF_OPTIONS.map((s) => s.name),
      ...bookings.map((b) => (b.staffName || b.doctorName || "").trim()).filter(Boolean),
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
      {/* Header + Top Tabs + Reset */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <CalendarCheck className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            {isReadOnly ? "Tra Cứu Lịch Hẹn & Dịch Vụ" : "Quản Lý Lịch Hẹn & Dịch Vụ"}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {isReadOnly
              ? "Tra cứu toàn trình lịch hẹn, bảng giá 4 loài × hạng cân và nhật ký Audit Log (chỉ xem)"
              : "Giám sát lịch hẹn liên cổng, điều phối nghỉ đột xuất PA1/PA2 và tra cứu bảng giá 4 loài × hạng cân"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={activeTopTab}
            onValueChange={(val) => {
              if (val === "bookings" || val === "services" || val === "audit") {
                setActiveTopTab(val);
              }
            }}
          >
            <TabsList className="h-auto! flex-wrap gap-1.5 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-2xl">
              <TabsTrigger
                value="bookings"
                className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>Danh sách Lịch hẹn</span>
              </TabsTrigger>
              <TabsTrigger
                value="services"
                className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Bảng giá &amp; Dịch vụ</span>
              </TabsTrigger>
              <TabsTrigger
                value="audit"
                className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Nhật ký Audit Log</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {!isReadOnly && activeTopTab === "bookings" && (
            <button
              type="button"
              onClick={handleResetData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted transition-colors text-zinc-600 dark:text-muted-foreground cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset dữ liệu mẫu</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab 1: Danh sách Lịch hẹn (chỉ hiển thị 4 KPI lịch hẹn ở tab này) */}
      {activeTopTab === "bookings" && (
        <>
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
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsPolicyModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-xs font-bold text-zinc-700 dark:text-foreground inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Scale className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Xem 19 quy chuẩn chính sách hiện hành</span>
            </button>
          </div>
          <ServiceConfigTab
            readOnly={true}
            portalMode={isReadOnly ? "readonly" : "manager"}
          />
        </div>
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
        selectedBooking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onEmergencyResolve={!isReadOnly ? handleEmergencyResolve : undefined}
      />
    </div>
  );
}
