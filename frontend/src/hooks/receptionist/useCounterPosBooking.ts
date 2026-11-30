"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getDoctorsWithLiveRatings } from "@/data/doctorsDirectory";
import type { ServiceEntity } from "@/data/servicesData";
import { useSyncedActiveServices } from "@/hooks/booking/useSyncedActiveServices";
import {
  addDaysToIso,
  calculateServiceEndTime,
  estimateServicePrice,
  getTimeSlotsForDate,
  mapPetSpeciesToBookingPetType,
  TIME_SLOT_CONFIG,
  validateBookingDate,
} from "@/data/serviceBookingData";
import { validateCouponCode } from "@/utils/cartLogic";
import { recordVoucherUsageInStorage } from "@/utils/voucherSync";
import { getTodayLocalIso } from "@/utils/dateFormat";
import {
  assignAvailableStaff,
  buildSequentialMultiServiceItems,
} from "@/utils/bookingPolicy";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
  appendCustomerAuditLog,
  readCustomerInternalNotesByPhone,
  readCustomerLockMetaMap,
} from "@/utils/clinicalSync";
import { printServiceInvoiceReceipt } from "@/components/receptionist/audit/auditHelpers";
import type {
  CustomerInternalNote,
  CustomerLockMetadata,
} from "@/utils/customerPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import {
  type AllowedV14Species,
  appendReceptionistAuditLog,
  appendServiceInvoice,
  buildCounterPosBookingAndInvoice,
  buildPosSequentialSchedulePreview,
  type CounterPosPaymentOption,
  createWalkInPetProfile,
  dispatchReceptionistSync,
  evaluateCustomerViolationStatus,
  findCustomerByPhone,
  findOrCreateWalkInCustomer,
  findPetScheduleConflict,
  getActivePetsForBooking,
  getPetWeightBounds,
  INITIAL_WALK_IN_CUSTOMERS,
  INITIAL_WALK_IN_PETS,
  isValidVietnamPhone,
  loadReceptionistBookings,
  loadUnifiedPosDirectory,
  loadWalkInCustomers,
  loadWalkInPets,
  mapValidatedWeightToRangeId,
  normalizeVietnamPhone,
  RECEPTIONIST_SYNC_EVENT,
  saveReceptionistBookings,
  saveWalkInCustomers,
  saveWalkInPets,
  syncMultiServiceBookingToAllExperts,
  syncWalkInPetToExpertRegistry,
  validatePetWeightForSpecies,
  type WalkInCustomerRecord,
  type WalkInPetRecord,
} from "@/data/receptionistOpsData";
import { useReceptionistActor } from "./useReceptionistActor";

export function useCounterPosBooking() {
  const searchParams = useSearchParams();
  const { actorId, actorName } = useReceptionistActor();
  const rawServices = useSyncedActiveServices();
  // v1.5 BR-BKG-02: Chỉ giữ 2 danh mục chuẩn (Thú y & Lâm sàng, Chăm sóc & Spa)
  const services = useMemo(
    () => rawServices.filter((s) => s.category === "vet" || s.category === "spa"),
    [rawServices]
  );
  const [referenceNow, setReferenceNow] = useState<Date>(() => new Date());
  const todayIso = useMemo(() => getTodayLocalIso(referenceNow), [referenceNow]);
  const maxDateIso = useMemo(
    () => addDaysToIso(todayIso, TIME_SLOT_CONFIG.maxAdvanceDays),
    [todayIso]
  );

  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [customers, setCustomers] = useState<WalkInCustomerRecord[]>(
    INITIAL_WALK_IN_CUSTOMERS
  );
  const [walkInPets, setWalkInPets] = useState<WalkInPetRecord[]>(
    INITIAL_WALK_IN_PETS
  );

  // Customer & Pet state (mặc định trống — không tự điền sẵn tên khách cũ)
  const [phoneSearch, setPhoneSearch] = useState("");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [selectedCustomer, setSelectedCustomer] =
    useState<WalkInCustomerRecord | null>(null);
  const [selectedPetId, setSelectedPetId] = useState<string>("");

  const [showQuickPetForm, setShowQuickPetForm] = useState(false);
  const [quickPetName, setQuickPetName] = useState("");
  const [quickPetSpecies, setQuickPetSpecies] =
    useState<AllowedV14Species>("Chó");
  const [quickPetWeight, setQuickPetWeight] = useState("5.0");
  const [quickPetAllergies, setQuickPetAllergies] = useState("");

  const handleChangeQuickPetSpecies = (nextSpecies: AllowedV14Species) => {
    setQuickPetSpecies(nextSpecies);
    const check = validatePetWeightForSpecies(nextSpecies, quickPetWeight);
    if (!check.valid) {
      setQuickPetWeight(String(getPetWeightBounds(nextSpecies).defaultKg));
    }
  };

  // Service, Schedule & Payment POS state
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [preferredStaffByServiceId, setPreferredStaffByServiceId] = useState<
    Record<string, string>
  >({});
  const [bookingMode, setBookingMode] = useState<"walk_in_now" | "scheduled">(
    "walk_in_now"
  );
  const [date, setDate] = useState<string>(todayIso);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>("");
  const [paymentOption, setPaymentOption] =
    useState<CounterPosPaymentOption>("postpaid_cash");
  const [note, setNote] = useState<string>("");
  const [voucherEntry, setVoucherEntry] = useState<{
    code: string;
    customerPhone: string;
  }>({ code: "", customerPhone: "" });
  const [lastCreatedBooking, setLastCreatedBooking] =
    useState<ExtendedBooking | null>(null);
  const [formResetKey, setFormResetKey] = useState(0);
  const [directorySyncTick, setDirectorySyncTick] = useState(0);

  useEffect(() => {
    const syncLivePosData = () => {
      const loadedBookings = loadReceptionistBookings();
      setBookings(loadedBookings);
      const unified = loadUnifiedPosDirectory(loadedBookings);
      setCustomers(unified.customers);
      setWalkInPets(unified.pets);
      setDirectorySyncTick((t) => t + 1);
    };

    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, syncLivePosData);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, syncLivePosData);
    window.addEventListener(EXPERT_SYNC_EVENT, syncLivePosData);
    window.addEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, syncLivePosData);
    window.addEventListener("storage", syncLivePosData);
    return () => {
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, syncLivePosData);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, syncLivePosData);
      window.removeEventListener(EXPERT_SYNC_EVENT, syncLivePosData);
      window.removeEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, syncLivePosData);
      window.removeEventListener("storage", syncLivePosData);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const realNow = new Date();
      setReferenceNow(realNow);
      const realTodayIso = getTodayLocalIso(realNow);
      setDate((prev) => (!prev || prev < realTodayIso ? realTodayIso : prev));

      const loadedBookings = loadReceptionistBookings();
      setBookings(loadedBookings);
      const unified = loadUnifiedPosDirectory(loadedBookings);
      setCustomers(unified.customers);
      setWalkInPets(unified.pets);

      const urlPhone = searchParams?.get("phone");
      if (urlPhone) {
        const matched = findCustomerByPhone(urlPhone, unified.customers);
        if (matched) {
          setSelectedCustomer(matched);
          setPhoneSearch(matched.phone);
        } else {
          setPhoneSearch(normalizeVietnamPhone(urlPhone));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Customer active pets (hides soft-deleted pets)
  const customerPets = useMemo(() => {
    if (!selectedCustomer) return [];
    const targetPhone = normalizeVietnamPhone(selectedCustomer.phone);
    return getActivePetsForBooking(walkInPets).filter(
      (p) =>
        p.customerId === selectedCustomer.id ||
        normalizeVietnamPhone(p.ownerPhone) === targetPhone
    );
  }, [walkInPets, selectedCustomer]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (customerPets.length === 0) {
        setSelectedPetId("");
        return;
      }
      if (!customerPets.some((p) => p.id === selectedPetId)) {
        setSelectedPetId(customerPets[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [customerPets, selectedPetId]);

  const selectedPet = useMemo(
    () => customerPets.find((p) => p.id === selectedPetId) || null,
    [customerPets, selectedPetId]
  );

  const weightRange = useMemo(
    () =>
      selectedPet
        ? mapValidatedWeightToRangeId(selectedPet.species, selectedPet.weightKg)
        : "under_5",
    [selectedPet]
  );

  const selectedPetWeightValidation = useMemo(
    () =>
      selectedPet
        ? validatePetWeightForSpecies(selectedPet.species, selectedPet.weightKg)
        : null,
    [selectedPet]
  );

  const selectedPetSpecies: AllowedV14Species = selectedPet?.species || "Chó";

  const selectedPetType = useMemo(
    () =>
      selectedPet
        ? mapPetSpeciesToBookingPetType(selectedPet.species)
        : "Chó",
    [selectedPet]
  );

  const violationAssessment = useMemo(() => {
    if (!selectedCustomer) return null;
    return evaluateCustomerViolationStatus(selectedCustomer.phone, bookings);
  }, [selectedCustomer, bookings]);

  const selectedCustomerNotes = useMemo<CustomerInternalNote[]>(() => {
    if (!selectedCustomer) return [];
    void directorySyncTick;
    return readCustomerInternalNotesByPhone(selectedCustomer.phone);
  }, [selectedCustomer, directorySyncTick]);

  const selectedCustomerLockMeta = useMemo<CustomerLockMetadata | null>(() => {
    if (!selectedCustomer) return null;
    void directorySyncTick;
    const norm = normalizeVietnamPhone(selectedCustomer.phone);
    return readCustomerLockMetaMap()[norm] || null;
  }, [selectedCustomer, directorySyncTick]);

  useEffect(() => {
    if (
      violationAssessment?.isPostpaidLocked &&
      paymentOption === "postpaid_cash"
    ) {
      queueMicrotask(() => setPaymentOption("prepaid_cash"));
    }
  }, [violationAssessment?.isPostpaidLocked, paymentOption]);

  // Giữ đúng thứ tự Lễ tân chọn (#1, #2...) để xếp lộ trình nối tiếp chuẩn xác
  const selectedServices = useMemo<ServiceEntity[]>(
    () =>
      selectedServiceIds
        .map((id) => services.find((s) => s.id === id))
        .filter((s): s is ServiceEntity => Boolean(s)),
    [services, selectedServiceIds]
  );

  const totalDurationMinutes = useMemo(
    () =>
      selectedServices.reduce((sum, s) => sum + (s.durationMinutes || 45), 0),
    [selectedServices]
  );

  useEffect(() => {
    if (bookingMode === "walk_in_now" && date !== todayIso) {
      queueMicrotask(() => setDate(todayIso));
    }
  }, [bookingMode, date, todayIso]);

  const dateValidationError = useMemo(() => {
    const check = validateBookingDate(date, todayIso);
    if (!check.valid) {
      if (check.reason === "past") return "Không thể đặt lịch cho ngày đã qua.";
      if (check.reason === "closed")
        return "Ngày này phòng khám đóng cửa / khử khuẩn định kỳ.";
      if (check.reason === "too_far")
        return "Ngày đặt vượt quá giới hạn cho phép.";
      return "Vui lòng chọn ngày hợp lệ.";
    }
    const dow = new Date(`${date}T00:00:00`).getDay();
    if (dow === 0) {
      return "Phòng khám nghỉ Chủ Nhật (chỉ làm Thứ 2 – Thứ 7, 08:00–17:00).";
    }
    return null;
  }, [date, todayIso]);

  const allDoctors = useMemo(
    () => getDoctorsWithLiveRatings(bookings),
    [bookings]
  );

  const firstServiceId = selectedServices[0]?.id || "";
  const selectedStaffId = firstServiceId
    ? preferredStaffByServiceId[firstServiceId] || ""
    : "";

  const setSelectedStaffId = (staffId: string) => {
    if (!firstServiceId) return;
    setPreferredStaffByServiceId((prev) => ({
      ...prev,
      [firstServiceId]: staffId,
    }));
  };

  const handleSelectStaffForService = (serviceId: string, staffId: string) => {
    setPreferredStaffByServiceId((prev) => ({
      ...prev,
      [serviceId]: staffId,
    }));
  };

  const handleMoveService = (serviceId: string, direction: "up" | "down") => {
    setSelectedServiceIds((prev) => {
      const idx = prev.indexOf(serviceId);
      if (idx < 0) return prev;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const isAfterClinicHoursWalkIn =
    bookingMode === "walk_in_now" &&
    date === todayIso &&
    referenceNow.getHours() >= 17;

  // Khi Lễ tân thao tác "Làm ngay tại quầy" sau 17:00 (ngoài giờ hành chính / kiểm thử),
  // giữ mốc 08:00 của đúng ngày hôm nay để vẫn chọn được khung giờ ngày hiện tại.
  const slotReferenceNow = useMemo(() => {
    if (isAfterClinicHoursWalkIn) {
      return new Date(
        referenceNow.getFullYear(),
        referenceNow.getMonth(),
        referenceNow.getDate(),
        8,
        0,
        0,
        0
      );
    }
    return referenceNow;
  }, [isAfterClinicHoursWalkIn, referenceNow]);

  const rawTimeSlots = useMemo(
    () =>
      getTimeSlotsForDate(date, bookings, slotReferenceNow, undefined, {
        isCounterChannel: true,
        isWalkInImmediate: bookingMode === "walk_in_now",
        ignoreSlotCapacity: true,
        durationMinutes: totalDurationMinutes || 45,
        petId: selectedPet?.id,
        petName: selectedPet?.name,
        customerPhone: selectedCustomer?.phone,
        // Chỉ lọc slot theo 1 bác sĩ khi đơn 1 dịch vụ (đơn 2+ dịch vụ để lộ trình nối tiếp kiểm tra riêng từng dòng)
        doctorId:
          selectedServices.length === 1 && selectedStaffId
            ? selectedStaffId
            : undefined,
      }),
    [
      date,
      bookings,
      slotReferenceNow,
      bookingMode,
      totalDurationMinutes,
      selectedPet?.id,
      selectedPet?.name,
      selectedCustomer?.phone,
      selectedServices.length,
      selectedStaffId,
    ]
  );

  // Ẩn luôn các khung giờ đã hết nhân sự rảnh phù hợp & gắn nhãn sức chứa theo số nhân sự thực tế rảnh
  const { timeSlots, freeStaffLabelsBySlot } = useMemo(() => {
    const labels: Record<string, string> = {};
    const filtered = rawTimeSlots.filter((slot) => {
      if (slot.time === "12:00") return true;
      const [hh, mm] = slot.time.split(":").map(Number);
      if (Number.isNaN(hh)) return true;
      const startMin = hh * 60 + (mm || 0);
      const dur = Math.max(15, totalDurationMinutes || 45);
      const endMin = startMin + dur;
      const overlapsLunch = startMin < 13 * 60 && endMin > 12 * 60;
      const exceedsClosing = endMin > 17 * 60;

      // Giữ các mốc cố định (đã qua / tràn trưa / quá 17:00) theo trạng thái disable chuẩn
      if (slot.isPastToday || overlapsLunch || exceedsClosing) {
        return true;
      }

      if (selectedServices.length > 0) {
        const preview = buildPosSequentialSchedulePreview({
          selectedServices,
          allDoctors,
          bookings,
          dateIso: date,
          firstStartTime: slot.time,
          weightRange,
          petType: selectedPetSpecies,
          preferredStaffByServiceId: {},
        });
        const hasLineWithoutStaff = preview.lines.some(
          (line) => line.availableStaffPool.length === 0
        );
        if (hasLineWithoutStaff) return false;

        if (preview.lines.length === 1) {
          const line = preview.lines[0];
          const count = line.availableStaffPool.length;
          labels[slot.time] =
            line.category === "vet" ? `Còn ${count} BS` : `Còn ${count} NVCS`;
        } else {
          const minPool = Math.min(
            ...preview.lines.map((l) => l.availableStaffPool.length)
          );
          labels[slot.time] = `Còn ${minPool} lượt`;
        }
        return true;
      }

      // Chưa chọn dịch vụ: chỉ ẩn giờ nếu cả BS lẫn NVCS đều đã kín lịch / nghỉ phép
      const endTime = calculateServiceEndTime(slot.time, dur);
      const vetAlloc = assignAvailableStaff({
        category: "vet",
        dateIso: date,
        startTime: slot.time,
        endTime,
        allBookings: bookings,
      });
      const spaAlloc = assignAvailableStaff({
        category: "spa",
        dateIso: date,
        startTime: slot.time,
        endTime,
        allBookings: bookings,
      });
      const vetCount = vetAlloc.availablePool.length;
      const spaCount = spaAlloc.availablePool.length;
      if (vetCount === 0 && spaCount === 0) return false;
      labels[slot.time] = `${vetCount} BS • ${spaCount} NVCS`;
      return true;
    });

    return { timeSlots: filtered, freeStaffLabelsBySlot: labels };
  }, [
    rawTimeSlots,
    totalDurationMinutes,
    selectedServices,
    allDoctors,
    bookings,
    date,
    weightRange,
    selectedPetSpecies,
  ]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const validSlots = timeSlots.filter((s) => {
        const hr = parseInt(s.time.split(":")[0], 10);
        return hr >= 8 && hr <= 17 && !s.disabled;
      });
      if (validSlots.length === 0) {
        setSelectedTimeSlot("");
        return;
      }
      if (!validSlots.some((s) => s.time === selectedTimeSlot)) {
        setSelectedTimeSlot(validSlots[0].time);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [timeSlots, selectedTimeSlot]);

  // Xem trước lộ trình nối tiếp realtime (tính riêng từng dòng #1, #2... theo đúng chuyên môn & khung giờ)
  const sequentialSchedule = useMemo(
    () =>
      buildPosSequentialSchedulePreview({
        selectedServices,
        allDoctors,
        bookings,
        dateIso: date,
        firstStartTime: selectedTimeSlot,
        weightRange,
        petType: selectedPetSpecies,
        preferredStaffByServiceId,
      }),
    [
      selectedServices,
      allDoctors,
      bookings,
      date,
      selectedTimeSlot,
      weightRange,
      selectedPetSpecies,
      preferredStaffByServiceId,
    ]
  );

  const petScheduleConflict = useMemo(() => {
    if (
      !selectedCustomer ||
      !selectedPet ||
      !selectedTimeSlot ||
      selectedServices.length === 0
    ) {
      return null;
    }
    return findPetScheduleConflict({
      bookings,
      dateIso: date,
      startTime: selectedTimeSlot,
      durationMinutes: totalDurationMinutes || 45,
      customerPhone: selectedCustomer.phone,
      petId: selectedPet.id,
      petName: selectedPet.name,
    });
  }, [
    selectedCustomer,
    selectedPet,
    selectedTimeSlot,
    selectedServices.length,
    bookings,
    date,
    totalDurationMinutes,
  ]);

  const effectiveSequentialError = petScheduleConflict
    ? `Bé ${selectedPet?.name || "này"} đã có lịch hẹn ${
        petScheduleConflict.code || petScheduleConflict.id
      } (${petScheduleConflict.timeSlot || petScheduleConflict.startTime || "trùng khung giờ"}) trong ngày ${date}. Vui lòng chọn khung giờ khác.`
    : sequentialSchedule.firstError;

  const firstLine = sequentialSchedule.lines[0] || null;
  const availableStaffForSlot = firstLine?.availableStaffPool || [];
  const autoAssignedStaff = firstLine?.autoAssignedStaff || null;
  const resolvedStaff = firstLine?.assignedStaff || null;

  const basePrice = sequentialSchedule.totalBasePrice;
  const preferredStaffSurcharge = sequentialSchedule.totalPreferredSurcharge;
  const totalPrice = sequentialSchedule.grandTotal;
  const hasAnyPreferredStaff = sequentialSchedule.lines.some(
    (l) => l.isPreferredStaff
  );

  // Tự vô hiệu voucher đang chọn khi đổi khách hàng (derived, không cần useEffect)
  const selectedCustomerPhone = selectedCustomer?.phone || "";
  const appliedVoucherCode =
    voucherEntry.customerPhone === selectedCustomerPhone
      ? voucherEntry.code
      : "";
  const setAppliedVoucherCode = (code: string) => {
    setVoucherEntry({ code, customerPhone: selectedCustomerPhone });
  };

  const voucherCheck = useMemo(() => {
    const clean = appliedVoucherCode.trim().toUpperCase();
    if (!clean || totalPrice <= 0) {
      return { validCode: "", discountAmount: 0 };
    }
    const res = validateCouponCode(clean, totalPrice, "vi", {
      customerPhone: selectedCustomerPhone,
      onBehalfOfCustomer: true,
      scope: "service",
      todayIso,
    });
    return res.valid
      ? { validCode: res.normalizedCode, discountAmount: res.discountAmount }
      : { validCode: "", discountAmount: 0 };
  }, [appliedVoucherCode, totalPrice, selectedCustomerPhone, todayIso]);

  const voucherDiscountAmount = voucherCheck.discountAmount;
  const finalTotalPrice = Math.max(0, totalPrice - voucherDiscountAmount);

  const handleLookupPhone = (): boolean => {
    const normalized = normalizeVietnamPhone(phoneSearch);
    if (!normalized) {
      toast.error("Vui lòng nhập số điện thoại khách hàng để tìm kiếm.");
      return false;
    }
    const matched = findCustomerByPhone(normalized, customers);
    if (matched) {
      setSelectedCustomer(matched);
      toast.success(
        `Đã chọn khách ${matched.hasWebAccount ? "(Tài khoản Web)" : "(Vãng lai)"}: ${matched.fullName} (${matched.phone})`
      );
      return true;
    }
    if (!isValidVietnamPhone(normalized)) {
      toast.error("Số điện thoại chưa đúng định dạng 10 số Việt Nam.");
      return false;
    }
    toast.info(
      "Chưa có SĐT này trên hệ thống — đã mở sẵn form tạo Khách vãng lai mới."
    );
    return false;
  };

  const handleCreateWalkInCustomer = (): boolean => {
    try {
      const normalized = normalizeVietnamPhone(phoneSearch);
      const existingUnified = findCustomerByPhone(normalized, customers);
      if (existingUnified) {
        setSelectedCustomer(existingUnified);
        setNewCustomerName("");
        toast.success(
          `SĐT đã tồn tại (${existingUnified.hasWebAccount ? "Tài khoản Web" : "Vãng lai"}) — đã chọn khách ${existingUnified.fullName}`
        );
        return true;
      }

      const res = findOrCreateWalkInCustomer({
        fullName: newCustomerName,
        phone: phoneSearch,
        existingCustomers: loadWalkInCustomers(),
        actorId,
        actorName,
      });
      saveWalkInCustomers(res.customers);
      const unified = loadUnifiedPosDirectory(bookings);
      setCustomers(unified.customers);
      setWalkInPets(unified.pets);
      setSelectedCustomer(
        findCustomerByPhone(res.customer.phone, unified.customers) ||
          res.customer
      );
      setNewCustomerName("");
      if (res.auditLog) appendReceptionistAuditLog(res.auditLog);
      if (res.created) {
        appendCustomerAuditLog({
          category: "walk_in_ops",
          actionLabel: "Tạo hồ sơ khách vãng lai tại quầy (POS)",
          actorId,
          actorName,
          actorRole: "receptionist",
          customerPhone: res.customer.phone,
          customerName: res.customer.fullName,
          targetRef: res.customer.id,
          beforeState: "Chưa có hồ sơ trên hệ thống",
          afterState: `Khách vãng lai (${res.customer.phone}) — tạo nhanh tại quầy POS`,
        });
      }
      dispatchReceptionistSync();
      toast.success(
        res.created
          ? `Đã tạo khách vãng lai: ${res.customer.fullName} (${res.customer.phone})`
          : `SĐT đã tồn tại — đã chọn khách ${res.customer.fullName}`
      );
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tạo khách vãng lai."
      );
      return false;
    }
  };

  const handleCreateQuickPet = () => {
    if (!selectedCustomer) {
      toast.error("Vui lòng chọn hoặc tạo khách hàng trước khi thêm thú cưng.");
      return;
    }
    const trimmedPetName = quickPetName.trim();
    const isDuplicatePet = customerPets.some(
      (p) =>
        p.name.trim().toLowerCase() === trimmedPetName.toLowerCase() &&
        p.species === quickPetSpecies
    );
    if (isDuplicatePet) {
      toast.error(
        `Khách ${selectedCustomer.fullName} đã có bé "${trimmedPetName}" (${quickPetSpecies}) trong hồ sơ. Vui lòng chọn bé có sẵn.`
      );
      return;
    }
    try {
      const parsedWeight = parseFloat(quickPetWeight.trim().replace(",", "."));
      const res = createWalkInPetProfile({
        customerId: selectedCustomer.id,
        ownerName: selectedCustomer.fullName,
        ownerPhone: selectedCustomer.phone,
        name: trimmedPetName,
        species: quickPetSpecies,
        weightKg: parsedWeight,
        allergies:
          quickPetAllergies.trim() || "Không có dị ứng (Do khách khai)",
        existingPets: loadWalkInPets(),
        actorId,
        actorName,
      });
      saveWalkInPets(res.pets);
      const unified = loadUnifiedPosDirectory(bookings);
      setCustomers(unified.customers);
      setWalkInPets(unified.pets);
      syncWalkInPetToExpertRegistry(res.pet);
      appendReceptionistAuditLog(res.auditLog);
      appendCustomerAuditLog({
        category: "walk_in_ops",
        actionLabel: "Tạo hồ sơ thú cưng nhanh tại quầy (POS)",
        actorId,
        actorName,
        actorRole: "receptionist",
        customerPhone: selectedCustomer.phone,
        customerName: selectedCustomer.fullName,
        targetRef: res.pet.id,
        beforeState: "Chưa có hồ sơ thú cưng này",
        afterState: `Bé ${res.pet.name} (${res.pet.species} • ${res.pet.weightKg}kg [Do khách khai])`,
      });
      dispatchReceptionistSync();
      setSelectedPetId(res.pet.id);
      setQuickPetName("");
      setQuickPetAllergies("");
      setShowQuickPetForm(false);
      toast.success(
        `Đã thêm bé ${res.pet.name} (${res.pet.species} • ${res.pet.weightKg}kg)!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tạo hồ sơ thú cưng."
      );
    }
  };

  const handleToggleService = (serviceId: string) => {
    setSelectedServiceIds((prev) => {
      if (prev.includes(serviceId)) {
        setPreferredStaffByServiceId((map) => {
          if (!(serviceId in map)) return map;
          const next = { ...map };
          delete next[serviceId];
          return next;
        });
        return prev.filter((id) => id !== serviceId);
      }
      return [...prev, serviceId];
    });
  };

  const resetPosForm = () => {
    setSelectedCustomer(null);
    setSelectedPetId("");
    setPhoneSearch("");
    setNewCustomerName("");
    setShowQuickPetForm(false);
    setQuickPetName("");
    setQuickPetSpecies("Chó");
    setQuickPetWeight("5.0");
    setQuickPetAllergies("");
    setSelectedServiceIds([]);
    setPreferredStaffByServiceId({});
    setBookingMode("walk_in_now");
    setDate(todayIso);
    setSelectedTimeSlot("");
    setPaymentOption("postpaid_cash");
    setNote("");
    setVoucherEntry({ code: "", customerPhone: "" });
    setLastCreatedBooking(null);
    setFormResetKey((k) => k + 1);
    if (typeof window !== "undefined") {
      if (window.location.search) {
        window.history.replaceState({}, "", window.location.pathname);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const canSubmit = Boolean(
    selectedCustomer &&
      selectedPet &&
      (!selectedPetWeightValidation || selectedPetWeightValidation.valid) &&
      selectedServices.length > 0 &&
      !dateValidationError &&
      selectedTimeSlot &&
      !petScheduleConflict &&
      sequentialSchedule.ok &&
      resolvedStaff
  );

  const handleSubmitCounterBooking = () => {
    if (!canSubmit || !selectedCustomer || !selectedPet || !resolvedStaff) {
      toast.error(
        effectiveSequentialError ||
          "Vui lòng kiểm tra đủ Khách hàng, Thú cưng, Dịch vụ, Khung giờ và Nhân sự rảnh."
      );
      return;
    }

    const latestBookings = loadReceptionistBookings();
    const conflict = findPetScheduleConflict({
      bookings: latestBookings,
      dateIso: date,
      startTime: selectedTimeSlot,
      durationMinutes: totalDurationMinutes || 45,
      customerPhone: selectedCustomer.phone,
      petId: selectedPet.id,
      petName: selectedPet.name,
    });
    if (conflict) {
      setBookings(latestBookings);
      toast.error(
        `Bé ${selectedPet.name} đã có lịch hẹn ${
          conflict.code || conflict.id
        } (${conflict.timeSlot || conflict.startTime || "trùng giờ"}) trong ngày ${date}. Vui lòng chọn khung giờ khác.`
      );
      return;
    }

    const seqResult = buildSequentialMultiServiceItems({
      dateIso: date,
      firstStartTime: selectedTimeSlot,
      services: selectedServices.map((s) => {
        const lineCategory: "vet" | "spa" =
          s.category === "vet" ? "vet" : "spa";
        const linePreferredId = (preferredStaffByServiceId[s.id] || "").trim();
        const applyPreferredToLine = Boolean(linePreferredId);
        return {
          serviceSlug: s.slug,
          serviceName: s.name.vi,
          category: lineCategory,
          durationMinutes: s.durationMinutes || 45,
          basePrice: estimateServicePrice(s, weightRange, selectedPetSpecies),
          weightBased: s.dependsOnWeight,
          isPreferredStaff: applyPreferredToLine,
          preferredStaffId: applyPreferredToLine ? linePreferredId : undefined,
        };
      }),
      allBookings: latestBookings,
    });

    if (!seqResult.ok) {
      setBookings(latestBookings);
      toast.error(
        seqResult.error ||
          "Không thể xếp nối tiếp các dịch vụ đã chọn trong khung giờ này."
      );
      return;
    }

    const { booking, auditLog, invoice } = buildCounterPosBookingAndInvoice({
      existingBookingsCount: latestBookings.length,
      customer: selectedCustomer,
      pet: selectedPet,
      weightRange,
      selectedServices,
      items: seqResult.items,
      totalDurationMinutes,
      basePrice: seqResult.totalBasePrice,
      isPreferredStaff: hasAnyPreferredStaff,
      preferredStaffSurcharge: seqResult.totalPreferredSurcharge,
      totalPrice: Math.max(0, seqResult.grandTotal - voucherDiscountAmount),
      voucherCode: voucherCheck.validCode || undefined,
      voucherDiscountAmount,
      subtotalBeforeVoucher: seqResult.grandTotal,
      bookingMode,
      date,
      startTime: selectedTimeSlot,
      assignedStaff: resolvedStaff,
      paymentOption,
      note,
      actorId,
      actorName,
    });

    if (voucherCheck.validCode && voucherDiscountAmount > 0) {
      recordVoucherUsageInStorage({
        voucherCode: voucherCheck.validCode,
        customerName: selectedCustomer.fullName,
        customerPhone: selectedCustomer.phone,
        orderCode: booking.code || booking.id,
        referenceType: "booking",
        discountAmount: voucherDiscountAmount,
      });
    }

    const nextBookings = saveReceptionistBookings([booking, ...latestBookings]);
    setBookings(nextBookings);
    const unifiedAfter = loadUnifiedPosDirectory(nextBookings);
    setCustomers(unifiedAfter.customers);
    setWalkInPets(unifiedAfter.pets);
    appendReceptionistAuditLog(auditLog);
    if (invoice) {
      appendServiceInvoice(invoice);
    }
    syncMultiServiceBookingToAllExperts(booking, actorName);
    dispatchReceptionistSync();

    const assignedNames = Array.from(
      new Set(
        (booking.items && booking.items.length > 0
          ? booking.items.map((it) => it.staffName).filter(Boolean)
          : [booking.doctorName].filter(Boolean)) as string[]
      )
    ).join(", ");

    // Reset lập tức toàn bộ form POS sang form mới hoàn toàn (bao gồm state cục bộ component con)
    resetPosForm();

    if (invoice) {
      toast.success(
        `Đã tạo phiếu ${booking.code} (${selectedServices.length} dịch vụ) & xuất HĐ ${invoice.invoiceCode}. Đã tự động điền lịch cho ${assignedNames || resolvedStaff.name}!`,
        {
          duration: 8000,
          action: {
            label: `In HĐ ${invoice.invoiceCode}`,
            onClick: () => {
              const opened = printServiceInvoiceReceipt(invoice);
              if (!opened) {
                toast.error(
                  "Trình duyệt đang chặn cửa sổ in. Bạn có thể in lại tại mục Hóa đơn & Nhật ký."
                );
              }
            },
          },
        }
      );
    } else {
      toast.success(
        `Đã tạo phiếu ${booking.code} (${selectedServices.length} dịch vụ). Đã tự động điền lịch cho ${assignedNames || resolvedStaff.name}!`
      );
    }
  };

  return {
    todayIso,
    maxDateIso,
    services,
    customers,
    selectedCustomer,
    customerPets,
    selectedPet,
    selectedPetId,
    selectedPetSpecies,
    selectedPetType,
    weightRange,
    violationAssessment,
    selectedCustomerNotes,
    selectedCustomerLockMeta,
    phoneSearch,
    newCustomerName,
    showQuickPetForm,
    quickPetName,
    quickPetSpecies,
    quickPetWeight,
    quickPetAllergies,
    selectedServiceIds,
    selectedServices,
    sequentialLines: sequentialSchedule.lines,
    sequentialError: effectiveSequentialError,
    preferredStaffByServiceId,
    totalDurationMinutes,
    basePrice,
    preferredStaffSurcharge,
    totalPrice,
    appliedVoucherCode: voucherCheck.validCode,
    voucherDiscountAmount,
    finalTotalPrice,
    bookingMode,
    date,
    dateValidationError,
    isAfterClinicHoursWalkIn,
    timeSlots,
    freeStaffLabelsBySlot,
    selectedTimeSlot,
    availableStaffForSlot,
    selectedStaffId,
    autoAssignedStaff,
    resolvedStaff,
    paymentOption,
    note,
    canSubmit,
    lastCreatedBooking,
    formResetKey,
    resetPosForm,
    setPhoneSearch,
    setNewCustomerName,
    setSelectedCustomer,
    setSelectedPetId,
    setShowQuickPetForm,
    setQuickPetName,
    setQuickPetSpecies: handleChangeQuickPetSpecies,
    setQuickPetWeight,
    setQuickPetAllergies,
    setBookingMode,
    setDate,
    setSelectedTimeSlot,
    setSelectedStaffId,
    handleSelectStaffForService,
    handleMoveService,
    setPaymentOption,
    setNote,
    setAppliedVoucherCode,
    setLastCreatedBooking,
    handleLookupPhone,
    handleCreateWalkInCustomer,
    handleCreateQuickPet,
    handleToggleService,
    handleSubmitCounterBooking,
  };
}
