import { SEED_EXPERTS, SEED_OWNERS, SEED_PETS } from "@/data/expertPortalData";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import type {
  Booking,
  BookingLineItemStatus,
  BookingReview,
} from "@/types/animora.type";
import type {
  CareServiceStage,
  ExpertAppointment,
  ExpertNotification,
  ExpertReview,
} from "@/types/expert.type";
import {
  ADMIN_BOOKINGS_STORAGE_KEY,
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_IDS,
  createSyncEntityId,
  readExpertPetsRegistry,
  readExpertStore,
  readExpertStoreByKey,
  resolveExpertStoreKey,
  upsertExpertOwnerRegistry,
  writeExpertStore,
  writeExpertStoreByKey,
} from "./expertStorage";
import { syncCustomerPetToExpertRegistry } from "./customerClinicalBridge";

function mapBookingServiceToExpertServiceId(
  serviceSlug?: string,
  serviceName?: string
): string {
  const key = `${serviceSlug || ""} ${serviceName || ""}`.toLowerCase();
  if (key.includes("cắt tỉa") || key.includes("tạo kiểu")) return "srv-spa-02";
  if (key.includes("vệ sinh") || key.includes("móng")) return "srv-spa-03";
  if (key.includes("spa") || key.includes("tắm")) return "srv-spa-01";
  if (key.includes("tiêm") || key.includes("vaccine")) return "srv-vet-03";
  if (key.includes("nha khoa") || key.includes("dental")) return "srv-vet-02";
  return "srv-vet-01";
}

function resolveOrSyncBookingExpertOwnerId(booking: Booking): string {
  const cleanName = (booking.fullName || "").trim();
  const cleanPhone = (booking.phone || "").trim();
  if (cleanName || cleanPhone) {
    const synced = upsertExpertOwnerRegistry({
      fullName: cleanName || "Khách vãng lai",
      phone: cleanPhone,
      email: booking.email || "",
    });
    return synced.id;
  }
  return SEED_OWNERS[0]?.id || "own-001";
}

function resolveOrSyncBookingExpertPetId(
  booking: Booking,
  ownerId: string
): string {
  const cleanName = (booking.petName || "").trim().toLowerCase();
  const registry = readExpertPetsRegistry();
  const bookingPetId =
    booking.petId ||
    (booking as Booking & { selectedPetId?: string }).selectedPetId;

  // 1. Chỉ dùng lại petId nếu đúng chủ nuôi để chống trộn hồ sơ thú cưng giữa 2 khách khác nhau
  if (bookingPetId) {
    const byIdSameOwner = registry.find(
      (p) => p.id === bookingPetId && p.ownerId === ownerId
    );
    if (byIdSameOwner) return byIdSameOwner.id;
  }

  if (cleanName) {
    // 2. Bắt buộc khớp đồng thời (ownerId + tên thú cưng)
    const bySameOwnerRegistry = registry.find(
      (p) => p.ownerId === ownerId && p.name.trim().toLowerCase() === cleanName
    );
    if (bySameOwnerRegistry) return bySameOwnerRegistry.id;

    const bySameOwnerSeed = SEED_PETS.find(
      (p) => p.ownerId === ownerId && p.name.trim().toLowerCase() === cleanName
    );
    if (bySameOwnerSeed) return bySameOwnerSeed.id;

    // 3. Thú cưng chưa tồn tại dưới chủ nuôi này -> tạo hồ sơ mới gắn chặt với đúng chủ nuôi
    const generatedId =
      bookingPetId && !registry.some((p) => p.id === bookingPetId)
        ? bookingPetId
        : `pet-bk-${booking.id}`;
    return syncCustomerPetToExpertRegistry({
      id: generatedId,
      name: booking.petName!.trim(),
      species: booking.petType,
      breed: booking.petBreed,
      weight: booking.actualWeightKg ?? booking.petWeight,
      ownerId,
      ownerName: booking.fullName,
      ownerPhone: booking.phone,
      ownerEmail: booking.email,
      notes: booking.note,
    });
  }
  return SEED_PETS[0]?.id || "pet-001";
}

export function syncCustomerBookingToExpertStore(
  booking: Booking,
  sourceLabel: string = "khách hàng",
  options?: { appointmentIdOverride?: string }
): void {
  if (typeof window === "undefined") return;
  const { expertId, storageKey } = resolveExpertStoreKey(
    booking.doctorId,
    booking.doctorName
  );
  const store = readExpertStoreByKey(expertId, storageKey);
  const code = booking.code || booking.id;
  const cleanStartTime = (booking.startTime || booking.timeSlot || "09:00")
    .split(" - ")[0]
    .trim()
    .slice(0, 5);
  const startAt = `${booking.date}T${cleanStartTime}`;
  const targetApptId = options?.appointmentIdOverride || `apt-cust-${booking.id}`;
  const resolvedOwnerId = resolveOrSyncBookingExpertOwnerId(booking);
  const resolvedServiceId = mapBookingServiceToExpertServiceId(
    booking.serviceSlug,
    booking.service
  );
  const resolvedCustomerNote = [
    booking.petName ? `Bé ${booking.petName}` : "",
    booking.fullName ? `Khách: ${booking.fullName} (${booking.phone})` : "",
    booking.note || "",
  ]
    .filter(Boolean)
    .join(" • ");

  const existing = options?.appointmentIdOverride
    ? store.appointments.find((a) => a.id === targetApptId)
    : store.appointments.find(
        (a) => a.code === code || a.id === booking.id || a.id === targetApptId
      );
  const mappedStatus: ExpertAppointment["status"] =
    booking.status === "Đã xác nhận" || booking.status === "Đã đến"
      ? "upcoming"
      : booking.status === "Đang làm"
      ? "in_progress"
      : booking.status === "Hoàn thành"
      ? "completed"
      : booking.status === "Đã hủy" ||
        booking.status === "Không đến" ||
        booking.status === "Hết hạn giữ chỗ"
      ? "cancelled"
      : "pending";
  const nowShort = new Date().toISOString().slice(0, 16);
  const resolvedCheckedInAt =
    booking.status === "Đã đến"
      ? booking.checkedInAt || existing?.checkedInAt || nowShort
      : booking.checkedInAt || existing?.checkedInAt;
  const isRestoredActive = mappedStatus !== "cancelled";
  const resolvedCancelReason = isRestoredActive
    ? undefined
    : booking.status === "Không đến"
    ? booking.cancelReason || "Khách không đến (quá 15 phút sau giờ hẹn)"
    : booking.cancelReason ?? existing?.cancelReason;
  const resolvedCancelledBy = isRestoredActive
    ? undefined
    : booking.status === "Không đến"
    ? ("no_show" as const)
    : booking.status === "Đã hủy"
    ? sourceLabel === "Quản lý"
      ? ("admin" as const)
      : ("customer" as const)
    : existing?.cancelledBy;
  const resolvedCancelledAt = isRestoredActive
    ? undefined
    : booking.status === "Không đến"
    ? booking.cancelledAt || nowShort
    : booking.cancelledAt ?? existing?.cancelledAt;

  const nextAppointments: ExpertAppointment[] = existing
    ? store.appointments.map((a) =>
        a.id === existing.id
          ? {
              ...a,
              ownerId: resolvedOwnerId,
              serviceId: resolvedServiceId,
              startAt,
              status: mappedStatus,
              checkedInAt: resolvedCheckedInAt,
              actualWeightKg: booking.actualWeightKg ?? a.actualWeightKg,
              adjustedPrice: booking.estimatedPrice ?? a.adjustedPrice,
              isPreferredStaff:
                booking.isPreferredStaff ?? a.isPreferredStaff,
              preferredStaffSurcharge:
                booking.preferredStaffSurcharge ?? a.preferredStaffSurcharge,
              paymentTiming: booking.paymentTiming ?? a.paymentTiming,
              paymentState: booking.paymentState ?? a.paymentState,
              customerNote: resolvedCustomerNote || a.customerNote,
              cancelledAt: resolvedCancelledAt,
              cancelledBy: resolvedCancelledBy,
              cancelReason: resolvedCancelReason,
              history: [
                ...a.history,
                {
                  at: nowShort.replace("T", " "),
                  status: mappedStatus,
                  note: {
                    vi:
                      booking.status === "Đã đến"
                        ? `Lễ tân (${sourceLabel}) xác nhận khách đã đến quầy (Check-in)`
                        : booking.status === "Không đến"
                        ? `Lễ tân (${sourceLabel}) đánh dấu khách không đến (No-show)`
                        : booking.status === "Đã hủy"
                        ? `${sourceLabel === "Quản lý" ? "Quản lý" : "Khách hàng"} hủy lịch${booking.cancellationFee ? ` (phí ${booking.cancellationFee.toLocaleString("vi-VN")}đ)` : ""}`
                        : `Đồng bộ cập nhật từ ${sourceLabel}`,
                    en:
                      booking.status === "Đã đến"
                        ? "Receptionist checked in customer"
                        : booking.status === "Không đến"
                        ? "Customer marked no-show"
                        : sourceLabel === "Quản lý"
                        ? "Synced update from manager"
                        : "Synced update from customer",
                  },
                },
              ],
            }
          : a
      )
    : [
        {
          id: targetApptId,
          code,
          expertId,
          petId: resolveOrSyncBookingExpertPetId(booking, resolvedOwnerId),
          ownerId: resolvedOwnerId,
          serviceId: resolvedServiceId,
          startAt,
          status: mappedStatus,
          checkedInAt: resolvedCheckedInAt,
          actualWeightKg: booking.actualWeightKg,
          adjustedPrice: booking.estimatedPrice,
          isPreferredStaff: Boolean(booking.isPreferredStaff),
          preferredStaffSurcharge: booking.preferredStaffSurcharge,
          paymentTiming: booking.paymentTiming ?? "postpaid",
          paymentState: booking.paymentState ?? "unpaid",
          cancelledBy: resolvedCancelledBy,
          cancelReason: resolvedCancelReason,
          customerNote: resolvedCustomerNote,
          createdAt: booking.createdAt.slice(0, 16).replace("T", " "),
          history: [
            {
              at: nowShort.replace("T", " "),
              status: mappedStatus,
              note: {
                vi:
                  booking.status === "Đã đến"
                    ? `Khách đến trực tiếp tại quầy (${sourceLabel} đã Check-in)`
                    : "Lịch hẹn mới từ hệ thống đặt lịch Animora",
                en: "New booking from Animora",
              },
            },
          ],
        },
        ...store.appointments,
      ];

  const notif: ExpertNotification = {
    id: `notif-cust-${Date.now()}`,
    expertId,
    type: booking.status === "Đã hủy" ? "booking_cancelled" : existing ? "booking_changed" : "new_booking",
    title: {
      vi: booking.status === "Đã hủy" ? `Lịch ${code} đã hủy` : existing ? `Cập nhật lịch ${code}` : `Lịch hẹn mới ${code}`,
      en: booking.status === "Đã hủy" ? `Booking ${code} cancelled` : existing ? `Booking ${code} updated` : `New booking ${code}`,
    },
    body: {
      vi: `${booking.fullName} · ${booking.service} (${formatDateDdMmYyyy(booking.date)} ${booking.timeSlot || ""})`,
      en: `${booking.fullName} · ${booking.service} (${formatDateDdMmYyyy(booking.date)} ${booking.timeSlot || ""})`,
    },
    at: "Vừa xong",
    unread: true,
    href: "/expert/appointments",
  };

  writeExpertStoreByKey(storageKey, {
    ...store,
    appointments: nextAppointments,
    notifications: [notif, ...store.notifications],
  });
}

/**
 * Hàm SSOT đồng bộ đơn đặt lịch (kể cả đơn 2+ dịch vụ BS + NVCS hoặc nhiều BS)
 * tới từng dòng dịch vụ trong lịch làm việc của đúng Bác sĩ / NVCS đã được đặt.
 */
export function syncMultiServiceBookingToAllExperts(
  booking: Booking,
  actorName: string = "Hệ thống"
): void {
  const items = booking.items;
  if (!items || items.length === 0) {
    syncCustomerBookingToExpertStore(booking, actorName);
    return;
  }

  items.forEach((item, idx) => {
    const targetDocId = item.doctorId || booking.doctorId;
    const targetDocName = item.staffName || booking.doctorName;
    if (!targetDocId && !targetDocName) return;

    const lineStart = item.startTime || booking.startTime || "09:00";
    const lineEnd = item.endTime || booking.endTime || lineStart;
    const lineStatus: Booking["status"] =
      item.status === "cancelled"
        ? "Đã hủy"
        : item.status === "done"
        ? "Hoàn thành"
        : item.status === "in_progress"
        ? "Đang làm"
        : booking.status;

    syncCustomerBookingToExpertStore(
      {
        ...booking,
        status: lineStatus,
        doctorId: targetDocId,
        doctorName: targetDocName,
        service: item.serviceName,
        serviceSlug: item.serviceSlug || booking.serviceSlug,
        startTime: lineStart,
        endTime: lineEnd,
        timeSlot: `${lineStart} - ${lineEnd}`,
        isPreferredStaff: item.isPreferredStaff ?? booking.isPreferredStaff,
        preferredStaffSurcharge:
          item.preferredStaffSurcharge ?? booking.preferredStaffSurcharge,
        estimatedPrice:
          item.finalPrice || item.basePrice || booking.estimatedPrice,
      },
      actorName,
      {
        appointmentIdOverride:
          items.length > 1
            ? `apt-cust-${booking.id}-line-${idx}`
            : `apt-cust-${booking.id}`,
      }
    );
  });
}

export function syncCustomerReviewToExpertStore(
  booking: Booking,
  review: BookingReview
): void {
  if (typeof window === "undefined") return;

  const isSpaFallback =
    review.staffRole === "care_staff" ||
    `${booking.serviceSlug || ""} ${booking.service || ""}`
      .toLowerCase()
      .includes("spa") ||
    `${booking.serviceSlug || ""} ${booking.service || ""}`
      .toLowerCase()
      .includes("tắm");

  const entries =
    Array.isArray(review.staffReviews) && review.staffReviews.length > 0
      ? review.staffReviews
      : [
          {
            staffId:
              review.staffId ||
              booking.doctorId ||
              (isSpaFallback ? "exp-spa-01" : "exp-vet-01"),
            staffName: review.staffName || booking.doctorName || "",
            staffRole: review.staffRole || (isSpaFallback ? "care_staff" : "vet"),
            serviceName: booking.service,
            rating: review.rating,
          },
        ];

  const tagSuffix =
    review.tags && review.tags.length > 0 ? ` [${review.tags.join(", ")}]` : "";

  for (const entry of entries) {
    const { expertId, storageKey } = resolveExpertStoreKey(entry.staffId);
    const store = readExpertStoreByKey(expertId, storageKey);
    const reviewId = `rev-cust-${booking.code || booking.id}`;
    const serviceLabel = entry.serviceName || booking.service;

    const newReview: ExpertReview = {
      id: reviewId,
      expertId,
      appointmentId: booking.id,
      ownerId: SEED_OWNERS[0]?.id || "own-001",
      serviceId: mapBookingServiceToExpertServiceId(
        booking.serviceSlug,
        serviceLabel
      ),
      rating: entry.rating,
      comment: `${booking.fullName} (${serviceLabel}): ${review.comment}${tagSuffix}`,
      createdAt: review.createdAt.slice(0, 10),
    };

    const notif: ExpertNotification = {
      id: createSyncEntityId("notif-rev"),
      expertId,
      type: "new_review",
      title: {
        vi: `Đánh giá ${entry.rating}★ mới từ khách hàng`,
        en: `New ${entry.rating}-Star Customer Review`,
      },
      body: {
        vi: `${booking.fullName}: "${review.comment}"`,
        en: `${booking.fullName}: "${review.comment}"`,
      },
      at: "Vừa xong",
      unread: true,
      href: "/expert/reviews",
    };

    writeExpertStoreByKey(storageKey, {
      ...store,
      reviews: [newReview, ...store.reviews.filter((r) => r.id !== reviewId)],
      notifications: [notif, ...store.notifications],
    });
  }
}

function parseHhMmToMinutes(raw?: string): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatMinutesToHhMm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function preserveOrShiftTimeSlot(
  existingTimeSlot: string | undefined,
  syncedTime: string | undefined,
  fallbackDurationMinutes: number
): string | undefined {
  if (!syncedTime) return existingTimeSlot;
  const syncedStart = syncedTime.slice(0, 5);
  if (existingTimeSlot && existingTimeSlot.includes(" - ")) {
    const [oldStartRaw, oldEndRaw] = existingTimeSlot.split(" - ");
    const oldStart = oldStartRaw.trim().slice(0, 5);
    if (oldStart === syncedStart) {
      return existingTimeSlot;
    }
    const oldStartMin = parseHhMmToMinutes(oldStartRaw);
    const oldEndMin = parseHhMmToMinutes(oldEndRaw);
    const syncedStartMin = parseHhMmToMinutes(syncedStart);
    if (syncedStartMin !== null) {
      const duration =
        oldStartMin !== null && oldEndMin !== null && oldEndMin > oldStartMin
          ? oldEndMin - oldStartMin
          : fallbackDurationMinutes;
      return `${syncedStart} - ${formatMinutesToHhMm(syncedStartMin + duration)}`;
    }
  }
  return existingTimeSlot && existingTimeSlot.startsWith(syncedStart)
    ? existingTimeSlot
    : syncedStart;
}

/**
 * Đồng bộ tiến trình & trạng thái ca khám/chăm sóc từ cổng Bác sĩ/NVCS sang danh sách đặt lịch Quản lý/Khách.
 * Bảo toàn từng dòng dịch vụ trong đơn nhiều DV (items[]), bảo toàn timeSlot dạng khoảng và đẩy trạng thái "Cần điều phối" cho Quản lý.
 */
export function syncExpertAppointmentToAdminBookings(
  appt: ExpertAppointment,
  meta?: {
    petName?: string;
    petSpecies?: string;
    petBreed?: string;
    ownerName?: string;
    ownerPhone?: string;
    serviceName?: string;
    servicePrice?: number;
    expertName?: string;
  }
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(ADMIN_BOOKINGS_STORAGE_KEY);
    type StoredBooking = Booking & {
      staffName?: string;
      price?: number;
      needsEmergencyReassign?: boolean;
      emergencyNote?: string;
    };
    const list: StoredBooking[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return;

    const hasPendingCoordination =
      appt.cancelRequest?.status === "pending_admin";

    const mappedStatus: Booking["status"] = hasPendingCoordination
      ? "Cần điều phối"
      : appt.status === "completed"
      ? "Hoàn thành"
      : appt.status === "cancelled"
      ? appt.cancelledBy === "no_show"
        ? "Không đến"
        : "Đã hủy"
      : appt.status === "in_progress"
      ? "Đang làm"
      : appt.status === "upcoming"
      ? appt.checkedInAt
        ? "Đã đến"
        : "Đã xác nhận"
      : "Mới";

    const mappedLineStatus: BookingLineItemStatus =
      appt.status === "completed"
        ? "done"
        : appt.status === "in_progress"
        ? "in_progress"
        : appt.status === "cancelled"
        ? "cancelled"
        : "pending";

    const idx = list.findIndex(
      (b) =>
        b.code === appt.code ||
        b.id === appt.id ||
        `apt-cust-${b.id}` === appt.id ||
        appt.id.startsWith(`apt-cust-${b.id}-line-`)
    );

    const [syncedDate, syncedTime] = appt.startAt.split("T");
    const syncedStartHhMm = syncedTime?.slice(0, 5);

    let nextList: StoredBooking[];
    if (idx >= 0) {
      const existing = list[idx];
      const hasMultiItems =
        Array.isArray(existing.items) && existing.items.length > 0;

      let nextItems = existing.items;
      let resolvedBookingStatus: Booking["status"] = mappedStatus;

      if (hasMultiItems && existing.items) {
        const lineSuffixMatch = appt.id.match(/-line-(\d+)$/);
        let lineIdx =
          lineSuffixMatch &&
          Number(lineSuffixMatch[1]) < existing.items.length
            ? Number(lineSuffixMatch[1])
            : -1;

        if (lineIdx < 0) {
          lineIdx = existing.items.findIndex(
            (item) =>
              item.doctorId === appt.expertId &&
              (!syncedStartHhMm || item.startTime === syncedStartHhMm)
          );
        }
        if (lineIdx < 0) {
          lineIdx = existing.items.findIndex(
            (item) => item.doctorId === appt.expertId
          );
        }

        if (lineIdx >= 0) {
          nextItems = existing.items.map((item, i) =>
            i === lineIdx ? { ...item, status: mappedLineStatus } : item
          );
        }

        if (hasPendingCoordination) {
          resolvedBookingStatus = "Cần điều phối";
        } else if (nextItems) {
          const activeLines = nextItems.filter((l) => l.status !== "cancelled");
          if (activeLines.length === 0) {
            resolvedBookingStatus =
              appt.cancelledBy === "no_show" ? "Không đến" : "Đã hủy";
          } else if (activeLines.every((l) => l.status === "done")) {
            resolvedBookingStatus = "Hoàn thành";
          } else if (
            activeLines.some(
              (l) => l.status === "in_progress" || l.status === "done"
            )
          ) {
            resolvedBookingStatus = "Đang làm";
          } else {
            resolvedBookingStatus = mappedStatus;
          }
        }
      }

      const resolvedTimeSlot = hasMultiItems
        ? existing.timeSlot
        : preserveOrShiftTimeSlot(
            existing.timeSlot,
            syncedTime,
            existing.durationMinutes || 60
          );

      const coordinationPatch = hasPendingCoordination
        ? {
            needsEmergencyReassign: true,
            emergencyDeadlineAt:
              existing.emergencyDeadlineAt ||
              new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            emergencyNote: appt.cancelRequest!.reason,
          }
        : {};

      const mergedPatch: Partial<StoredBooking> = {
        status: resolvedBookingStatus,
        ...(nextItems ? { items: nextItems } : {}),
        ...(syncedDate ? { date: syncedDate } : {}),
        ...(resolvedTimeSlot ? { timeSlot: resolvedTimeSlot } : {}),
        careStage: appt.careStage ?? existing.careStage,
        careProgressLog: appt.careProgressLog ?? existing.careProgressLog,
        managerConfirmedAt:
          appt.managerConfirmedAt ?? existing.managerConfirmedAt,
        managerConfirmedBy:
          appt.managerConfirmedBy ?? existing.managerConfirmedBy,
        managerConfirmNote:
          appt.managerConfirmNote ?? existing.managerConfirmNote,
        ...(appt.cancelReason || appt.rejectReason
          ? { cancelReason: appt.cancelReason || appt.rejectReason }
          : {}),
        ...(appt.proposedStartAt
          ? {
              internalNote: `Chuyên viên đề xuất đổi lịch sang ${appt.proposedStartAt.replace("T", " ")}`,
            }
          : {}),
        ...(resolvedBookingStatus === "Hoàn thành" && appt.completedAt
          ? { completedAt: appt.completedAt }
          : {}),
        ...(appt.status === "upcoming" && !existing.confirmedAt
          ? { confirmedAt: new Date().toISOString() }
          : {}),
        ...(appt.completionNote ? { internalNote: appt.completionNote } : {}),
        ...coordinationPatch,
      };

      nextList = list.map((b, i) => (i === idx ? { ...b, ...mergedPatch } : b));
    } else {
      const [datePart, timePart] = appt.startAt.split("T");
      const created: StoredBooking = {
        id: appt.id,
        code: appt.code,
        service: meta?.serviceName || "Dịch vụ chăm sóc thú cưng",
        doctorId: appt.expertId,
        doctorName: meta?.expertName || SEED_EXPERTS[appt.expertId]?.fullName,
        staffName: meta?.expertName || SEED_EXPERTS[appt.expertId]?.fullName,
        petType: meta?.petSpecies || "Chó",
        petName: meta?.petName || "Bé cưng",
        petBreed: meta?.petBreed,
        date: datePart,
        timeSlot: timePart?.slice(0, 5) || "09:00",
        fullName: meta?.ownerName || "Khách hàng Animora",
        phone: meta?.ownerPhone || "0900 000 000",
        price: meta?.servicePrice || 300000,
        estimatedPrice: meta?.servicePrice || 300000,
        isPreferredStaff: appt.isPreferredStaff,
        preferredStaffSurcharge: appt.preferredStaffSurcharge,
        paymentTiming: appt.paymentTiming,
        paymentState: appt.paymentState,
        createdAt: appt.createdAt,
        status: mappedStatus,
        careStage: appt.careStage,
        careProgressLog: appt.careProgressLog,
        ...(hasPendingCoordination
          ? {
              needsEmergencyReassign: true,
              emergencyDeadlineAt: new Date(
                Date.now() + 30 * 60 * 1000
              ).toISOString(),
              emergencyNote: appt.cancelRequest!.reason,
            }
          : {}),
        ...(appt.status === "completed" && appt.completedAt
          ? { completedAt: appt.completedAt }
          : {}),
        ...(appt.completionNote ? { internalNote: appt.completionNote } : {}),
      };
      nextList = [created, ...list];
    }

    window.localStorage.setItem(ADMIN_BOOKINGS_STORAGE_KEY, JSON.stringify(nextList));
    window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
  } catch {
    // ignore storage errors
  }
}

/**
 * Manager xác nhận trạng thái/kết quả dịch vụ chăm sóc đang thực hiện hoặc chờ bàn giao.
 */
export function confirmCareServiceResultInStores(
  bookingCodeOrId: string,
  managerName = "Manager",
  note = "Đã kiểm tra & xác nhận kết quả dịch vụ đạt chuẩn bàn giao."
): { updatedExpertId?: string } {
  const nowIso = new Date().toISOString().slice(0, 16);
  let updatedExpertId: string | undefined;

  for (const expertId of EXPERT_IDS) {
    const store = readExpertStore(expertId);
    const match = store.appointments.find(
      (a) =>
        a.code === bookingCodeOrId ||
        a.id === bookingCodeOrId ||
        a.id === `apt-cust-${bookingCodeOrId}`
    );
    if (!match) continue;

    updatedExpertId = expertId;
    const nextAppointments = store.appointments.map((a) => {
      if (a.id !== match.id) return a;
      const nextStage: CareServiceStage = a.careStage || "ready_handover";
      return {
        ...a,
        careStage: nextStage,
        managerConfirmedAt: nowIso,
        managerConfirmedBy: managerName,
        managerConfirmNote: note,
        history: [
          ...a.history,
          {
            at: nowIso,
            status: a.status,
            note: {
              vi: `${managerName} xác nhận kết quả dịch vụ: ${note}`,
              en: `${managerName} confirmed service result`,
            },
          },
        ],
      };
    });

    const notif: ExpertNotification = {
      id: createSyncEntityId("notif-mgr"),
      expertId,
      type: "booking_changed",
      title: {
        vi: `Quản lý đã xác nhận ca ${match.code}`,
        en: `Manager confirmed ${match.code}`,
      },
      body: { vi: note, en: note },
      at: "Vừa xong",
      unread: true,
      href: "/expert/appointments",
    };

    writeExpertStore(expertId, {
      ...store,
      appointments: nextAppointments,
      notifications: [notif, ...store.notifications],
    });
    break;
  }

  return { updatedExpertId };
}

/**
 * Gỡ lịch hẹn khỏi cổng Chuyên viên cũ khi Quản lý áp dụng PA1 chuyển ca sang nhân sự thay thế (EC-BKG-10).
 */
export function removeBookingFromExpertStore(
  previousExpertId: string,
  bookingCodeOrId: string,
  note = "Quản lý đã chuyển ca sang nhân sự thay thế do nghỉ đột xuất."
): void {
  if (typeof window === "undefined" || !previousExpertId) return;
  const { expertId, storageKey } = resolveExpertStoreKey(previousExpertId);
  const store = readExpertStoreByKey(expertId, storageKey);
  const exists = store.appointments.some(
    (a) =>
      a.code === bookingCodeOrId ||
      a.id === bookingCodeOrId ||
      a.id === `apt-cust-${bookingCodeOrId}`
  );
  if (!exists) return;

  const nextAppointments = store.appointments.filter(
    (a) =>
      a.code !== bookingCodeOrId &&
      a.id !== bookingCodeOrId &&
      a.id !== `apt-cust-${bookingCodeOrId}`
  );
  const notif: ExpertNotification = {
    id: createSyncEntityId("notif-reassigned"),
    expertId,
    type: "booking_changed",
    title: {
      vi: `Đã điều phối chuyển ca ${bookingCodeOrId}`,
      en: `Booking ${bookingCodeOrId} reassigned`,
    },
    body: { vi: note, en: note },
    at: "Vừa xong",
    unread: true,
    href: "/expert/appointments",
  };
  writeExpertStoreByKey(storageKey, {
    ...store,
    appointments: nextAppointments,
    notifications: [notif, ...store.notifications],
  });
}

