"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { ServiceEntity } from "@/data/servicesData";
import {
  usePublicServicesCatalog,
} from "@/hooks/booking/useSyncedActiveServices";
import type { LiveServiceEntity } from "@/services/animora/serviceApi";
import {
  fetchPublicDoctors,
  type LiveDoctorDirectoryItem,
} from "@/services/animora/doctorApi";
import { fetchBookingAvailabilityApi } from "@/services/animora/bookingApi";
import { validateVoucherApi } from "@/services/animora/orderApi";
import {
  collectCashPaymentApi,
  createCounterBookingApi,
  createCounterPayosQrApi,
  createWalkInCustomerApi,
  fetchCounterAppointmentsApi,
  fetchCounterCustomersApi,
  lookupCustomerByPhoneApi,
  quickCreatePetApi,
  type CounterAppointmentRow,
  type CounterCustomerRow,
} from "@/services/animora/receptionistApi";
import {
  addDaysToIso,
  calculateServiceEndTime,
  getTimeSlotsForDate,
  mapPetSpeciesToBookingPetType,
  TIME_SLOT_CONFIG,
  validateBookingDate,
} from "@/data/serviceBookingData";
import { getTodayLocalIso } from "@/utils/dateFormat";
import type {
  CustomerInternalNote,
  CustomerLockMetadata,
} from "@/policies/customerPolicy";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import {
  mapCounterItemsToBookingLineItems,
  mapSqlAppointmentStatus,
  resolveCounterServiceDisplayName,
} from "@/data/receptionist/counterAppointmentMapper";
import {
  type AllowedV14Species,
  buildPosSequentialSchedulePreview,
  type CounterPosPaymentOption,
  evaluateCustomerViolationStatus,
  evaluatePosTimeSlotsWithStaff,
  extractExactVietnamPhoneDigits,
  findCustomerByPhone,
  findPetScheduleConflict,
  getPetWeightBounds,
  isValidVietnamPhone,
  mapValidatedWeightToRangeId,
  normalizeVietnamPhone,
  validatePetWeightForSpecies,
  validateWalkInCustomerName,
  validateWalkInCustomerPhone,
  type WalkInCustomerRecord,
  type WalkInPetRecord,
} from "@/data/receptionistOpsData";

function mapSpeciesToCode(sp: AllowedV14Species): "DOG" | "CAT" | "RODENT" | "RABBIT" {
  if (sp === "Mèo") return "CAT";
  if (sp === "Thỏ") return "RABBIT";
  if (sp === "Chuột") return "RODENT";
  return "DOG";
}

function mapSpeciesCodeToVi(code?: string): AllowedV14Species {
  const c = String(code || "").toUpperCase();
  if (c === "CAT") return "Mèo";
  if (c === "RABBIT") return "Thỏ";
  if (c === "RODENT") return "Chuột";
  return "Chó";
}

function mapCounterAppointmentRow(row: CounterAppointmentRow): ExtendedBooking {
  const start = String(row.start_time || "09:00").slice(0, 5);
  const end = String(row.end_time || "10:00").slice(0, 5);
  return {
    id: String(row.appointment_id),
    code: row.appointment_code || `DL-${row.appointment_id}`,
    fullName: row.customer_name || "Khách hàng",
    phone: row.customer_phone || "",
    email: row.customer_email || "",
    petId: String(row.pet_id),
    petName: row.pet_name || "Thú cưng",
    petType: mapSpeciesCodeToVi(row.species_code),
    service: resolveCounterServiceDisplayName(row),
    items: mapCounterItemsToBookingLineItems(row.items),
    date: String(row.scheduled_date || "").slice(0, 10),
    timeSlot: `${start} - ${end}`,
    startTime: start,
    endTime: end,
    durationMinutes: Number(row.total_duration_minutes ?? 45),
    status: mapSqlAppointmentStatus(row.appointment_status),
    bookingChannel: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentTiming:
      String(row.payment_timing || "").toUpperCase() === "POSTPAID"
        ? "postpaid"
        : "prepaid",
    paymentMethod: row.booking_channel === "COUNTER" ? "counter" : "online",
    paymentStatus:
      String(row.payment_status || "").toUpperCase() === "PAID" ? "paid" : "unpaid",
    estimatedPrice: Number(row.final_total_amount ?? 0),
    price: Number(row.final_total_amount ?? 0),
    doctorId: row.primary_staff_user_id ? String(row.primary_staff_user_id) : undefined,
    doctorName: row.primary_staff_name || undefined,
    staffName: row.primary_staff_name || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapCounterCustomerRow(row: CounterCustomerRow): WalkInCustomerRecord {
  const isWalkIn = Boolean(row.is_walk_in);
  return {
    id: String(row.customer_id),
    fullName: row.full_name,
    phone: row.phone_number || "",
    email: row.email || undefined,
    isWalkInGuest: isWalkIn,
    hasWebAccount: !isWalkIn && Boolean(row.email),
    createdAt: row.created_at || new Date().toISOString(),
    createdBy: isWalkIn ? "Quầy Lễ tân" : "Đăng ký Web",
  };
}

function mapCustomerPetsFromRow(row: CounterCustomerRow): WalkInPetRecord[] {
  return (row.pets || []).map((p) => ({
    id: String(p.pet_id),
    customerId: String(row.customer_id),
    ownerName: row.full_name,
    ownerPhone: row.phone_number || "",
    name: p.pet_name,
    species: mapSpeciesCodeToVi(p.species_code),
    breed: p.breed_name || p.custom_breed_name || "Chưa rõ giống",
    gender: p.gender === "FEMALE" ? "Cái" : "Đực",
    age: "Đang theo dõi",
    weightKg: Number(p.weight_kg ?? 4),
    allergies: p.allergies || "Không ghi nhận",
    declarationSource: p.medical_locked ? "vet_locked" : "customer_declared",
    lockedByVet: Boolean(p.medical_locked),
    createdAt: p.created_at || new Date().toISOString(),
    createdBy: "AnimoraDB",
  }));
}

export function useCounterPosBooking() {
  const searchParams = useSearchParams();
  const { services: liveServices } = usePublicServicesCatalog();
  const services = useMemo<ServiceEntity[]>(
    () => liveServices.filter((s) => s.category === "vet" || s.category === "spa"),
    [liveServices]
  );

  const [referenceNow] = useState<Date>(() => new Date());
  const todayIso = useMemo(() => getTodayLocalIso(referenceNow), [referenceNow]);
  const maxDateIso = useMemo(
    () => addDaysToIso(todayIso, TIME_SLOT_CONFIG.maxAdvanceDays),
    [todayIso]
  );

  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [allDoctors, setAllDoctors] = useState<LiveDoctorDirectoryItem[]>([]);
  const [customers, setCustomers] = useState<WalkInCustomerRecord[]>([]);
  const [customerPetsMap, setCustomerPetsMap] = useState<Record<string, WalkInPetRecord[]>>({});
  const [leaveBlockedStaffIds, setLeaveBlockedStaffIds] = useState<number[]>([]);
  const [blockedShifts, setBlockedShifts] = useState<
    Array<{ staffId: number; startTime: string; endTime: string }>
  >([]);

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
    customerId: string;
  }>({ code: "", customerId: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastCreatedBooking, setLastCreatedBooking] =
    useState<ExtendedBooking | null>(null);
  const [formResetKey, setFormResetKey] = useState(0);

  const hydrateCustomerPetsByPhone = useCallback(async (phone: string) => {
    const clean = normalizeVietnamPhone(phone);
    if (!clean) return null;
    try {
      const lookup = await lookupCustomerByPhoneApi(clean);
      if (lookup.found && lookup.data) {
        const d = lookup.data;
        const rec: WalkInCustomerRecord = {
          id: String(d.customerId),
          fullName: d.fullName,
          phone: d.phoneNumber,
          email: d.email || undefined,
          isWalkInGuest: Boolean(d.isWalkIn),
          hasWebAccount: !d.isWalkIn && Boolean(d.email),
          createdAt: new Date().toISOString(),
          createdBy: d.isWalkIn ? "Quầy Lễ tân" : "Đăng ký Web",
        };
        const pets: WalkInPetRecord[] = (d.pets || []).map((p) => ({
          id: String(p.petId),
          customerId: String(d.customerId),
          ownerName: d.fullName,
          ownerPhone: d.phoneNumber,
          name: p.petName,
          species: mapSpeciesCodeToVi(p.speciesCode),
          breed: p.breedName || p.customBreedName || "Chưa rõ giống",
          gender: p.gender === "FEMALE" ? "Cái" : "Đực",
          age: "Đang theo dõi",
          weightKg: Number(p.weightKg ?? 4),
          allergies: "Không ghi nhận",
          declarationSource: p.medicalLocked ? "vet_locked" : "customer_declared",
          lockedByVet: Boolean(p.medicalLocked),
          createdAt: new Date().toISOString(),
          createdBy: "AnimoraDB",
        }));
        setCustomerPetsMap((prev) => ({ ...prev, [String(d.customerId)]: pets }));
        return { customer: rec, pets };
      }
    } catch {
      // handled by caller
    }
    return null;
  }, []);

  const loadPosBootstrap = useCallback(async () => {
    try {
      const [apptRows, cusRows, docs] = await Promise.all([
        fetchCounterAppointmentsApi(),
        fetchCounterCustomersApi(),
        fetchPublicDoctors(),
      ]);
      const customerOnlyRows = cusRows.filter(
        (c) => !c.role_code || String(c.role_code).toUpperCase() === "KH"
      );
      setBookings(apptRows.map(mapCounterAppointmentRow));
      const mappedCus = customerOnlyRows.map(mapCounterCustomerRow);
      setCustomers(mappedCus);
      setAllDoctors(docs);

      const initialPetsMap: Record<string, WalkInPetRecord[]> = {};
      for (const row of customerOnlyRows) {
        initialPetsMap[String(row.customer_id)] = mapCustomerPetsFromRow(row);
      }
      setCustomerPetsMap(initialPetsMap);

      const urlCustomerId = searchParams?.get("customerId");
      const urlPhone = searchParams?.get("phone");
      if (urlCustomerId) {
        const matchedById = mappedCus.find((c) => c.id === urlCustomerId);
        if (matchedById) {
          setSelectedCustomer(matchedById);
          setPhoneSearch(
            matchedById.phone || matchedById.email || matchedById.fullName
          );
          const preloadedPets = initialPetsMap[matchedById.id] || [];
          if (preloadedPets[0]) {
            setSelectedPetId(preloadedPets[0].id);
          } else if (matchedById.phone) {
            const res = await hydrateCustomerPetsByPhone(matchedById.phone);
            if (res?.pets[0]) setSelectedPetId(res.pets[0].id);
          }
        }
      } else if (urlPhone) {
        const cleanUrlPhone = normalizeVietnamPhone(urlPhone);
        const matchedLocal = cleanUrlPhone
          ? findCustomerByPhone(cleanUrlPhone, mappedCus)
          : null;
        if (matchedLocal) {
          setSelectedCustomer(matchedLocal);
          setPhoneSearch(matchedLocal.phone);
          const preloadedPets = initialPetsMap[matchedLocal.id] || [];
          if (preloadedPets[0]) {
            setSelectedPetId(preloadedPets[0].id);
          } else {
            const res = await hydrateCustomerPetsByPhone(urlPhone);
            if (res?.pets[0]) setSelectedPetId(res.pets[0].id);
          }
        } else {
          const res = await hydrateCustomerPetsByPhone(urlPhone);
          if (res) {
            setSelectedCustomer(res.customer);
            setPhoneSearch(res.customer.phone);
            if (res.pets[0]) setSelectedPetId(res.pets[0].id);
          } else {
            setPhoneSearch(cleanUrlPhone);
          }
        }
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể tải dữ liệu đặt lịch tại quầy từ máy chủ."
      );
    }
  }, [hydrateCustomerPetsByPhone, searchParams]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadPosBootstrap();
    });
    return () => {
      cancelled = true;
    };
  }, [loadPosBootstrap]);

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    fetchBookingAvailabilityApi({ date })
      .then((res) => {
        if (cancelled) return;
        setLeaveBlockedStaffIds(
          Array.isArray(res?.leave_blocked_staff_ids)
            ? res.leave_blocked_staff_ids
            : []
        );
        setBlockedShifts(
          Array.isArray(res?.staff_locked_shifts)
            ? res.staff_locked_shifts.map((s) => ({
                staffId: Number(s.staff_user_id),
                startTime: s.start_time,
                endTime: s.end_time,
              }))
            : []
        );
      })
      .catch(() => {
        if (!cancelled) {
          setLeaveBlockedStaffIds([]);
          setBlockedShifts([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const handleSelectCustomer = useCallback(
    (cus: WalkInCustomerRecord | null) => {
      setSelectedCustomer(cus);
      if (cus?.phone) {
        void hydrateCustomerPetsByPhone(cus.phone);
      }
    },
    [hydrateCustomerPetsByPhone]
  );

  const customerPets = useMemo(() => {
    if (!selectedCustomer) return [];
    return customerPetsMap[selectedCustomer.id] || [];
  }, [customerPetsMap, selectedCustomer]);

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

  const handleChangeQuickPetSpecies = (nextSpecies: AllowedV14Species) => {
    setQuickPetSpecies(nextSpecies);
    const check = validatePetWeightForSpecies(nextSpecies, quickPetWeight);
    if (!check.valid) {
      setQuickPetWeight(String(getPetWeightBounds(nextSpecies).defaultKg));
    }
  };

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
      selectedPet ? mapPetSpeciesToBookingPetType(selectedPet.species) : "Chó",
    [selectedPet]
  );

  const violationAssessment = useMemo(() => {
    if (!selectedCustomer) return null;
    return evaluateCustomerViolationStatus(selectedCustomer.phone, bookings);
  }, [selectedCustomer, bookings]);

  const selectedCustomerNotes: CustomerInternalNote[] = [];
  const selectedCustomerLockMeta: CustomerLockMetadata | null = null;

  useEffect(() => {
    if (
      violationAssessment?.isPostpaidLocked &&
      paymentOption.startsWith("postpaid_")
    ) {
      queueMicrotask(() =>
        setPaymentOption(
          paymentOption === "postpaid_bank" ? "prepaid_bank" : "prepaid_cash"
        )
      );
    }
  }, [violationAssessment?.isPostpaidLocked, paymentOption]);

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

  const selectedStaffUserId = useMemo(() => {
    if (!selectedStaffId) return "";
    const matched = allDoctors.find(
      (d) => d.id === selectedStaffId || String(d.userId) === selectedStaffId
    );
    return matched && matched.userId > 0
      ? String(matched.userId)
      : selectedStaffId;
  }, [allDoctors, selectedStaffId]);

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
        doctorId:
          selectedServices.length === 1 && selectedStaffUserId
            ? selectedStaffUserId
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
      selectedStaffUserId,
    ]
  );

  const { timeSlots, freeStaffLabelsBySlot } = useMemo(
    () =>
      evaluatePosTimeSlotsWithStaff({
        rawTimeSlots,
        allDoctors,
        bookings,
        dateIso: date,
        selectedServices,
        weightRange,
        petType: selectedPetSpecies,
        weightKg: selectedPet?.weightKg,
        preferredStaffByServiceId,
        leaveBlockedStaffIds,
        blockedShifts,
      }),
    [
      rawTimeSlots,
      allDoctors,
      bookings,
      date,
      selectedServices,
      weightRange,
      selectedPetSpecies,
      selectedPet?.weightKg,
      preferredStaffByServiceId,
      leaveBlockedStaffIds,
      blockedShifts,
    ]
  );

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
        weightKg: selectedPet?.weightKg,
        preferredStaffByServiceId,
        leaveBlockedStaffIds,
        blockedShifts,
      }),
    [
      selectedServices,
      allDoctors,
      bookings,
      date,
      selectedTimeSlot,
      weightRange,
      selectedPetSpecies,
      selectedPet?.weightKg,
      preferredStaffByServiceId,
      leaveBlockedStaffIds,
      blockedShifts,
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
  const availableStaffForSlot = firstLine?.availableStaffPool || allDoctors;
  const autoAssignedStaff = firstLine?.autoAssignedStaff || allDoctors[0] || null;
  const resolvedStaff = firstLine?.assignedStaff || allDoctors[0] || null;

  const basePrice = sequentialSchedule.totalBasePrice;
  const preferredStaffSurcharge = sequentialSchedule.totalPreferredSurcharge;
  const totalPrice = sequentialSchedule.grandTotal;

  const selectedCustomerId = selectedCustomer?.id || "";
  const selectedCustomerPhone = selectedCustomer?.phone || "";
  const appliedVoucherCode =
    selectedCustomerId && voucherEntry.customerId === selectedCustomerId
      ? voucherEntry.code
      : "";
  const setAppliedVoucherCode = (code: string) => {
    setVoucherEntry({ code, customerId: selectedCustomerId });
  };

  const [liveVoucherDiscount, setLiveVoucherDiscount] = useState<{
    key: string;
    amount: number;
  }>({ key: "", amount: 0 });

  const normalizedPosVoucher = appliedVoucherCode.trim().toUpperCase();
  const posVoucherKey = `${normalizedPosVoucher}|${totalPrice}|${selectedCustomerId}|${selectedCustomerPhone}`;

  useEffect(() => {
    if (!normalizedPosVoucher || totalPrice <= 0) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await validateVoucherApi({
          code: normalizedPosVoucher,
          subtotal: totalPrice,
          scope: "service",
          customerPhone: selectedCustomerPhone || null,
        });
        if (cancelled) return;
        setLiveVoucherDiscount({
          key: posVoucherKey,
          amount: Number(res.discountAmount || 0),
        });
      } catch {
        if (cancelled) return;
        setLiveVoucherDiscount({ key: posVoucherKey, amount: 0 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [normalizedPosVoucher, posVoucherKey, selectedCustomerPhone, totalPrice]);

  const voucherDiscountAmount =
    normalizedPosVoucher && liveVoucherDiscount.key === posVoucherKey
      ? liveVoucherDiscount.amount
      : 0;
  const finalTotalPrice = Math.max(0, totalPrice - voucherDiscountAmount);

  const handleLookupPhone = (): boolean => {
    const rawQuery = phoneSearch.trim();
    const normalized = normalizeVietnamPhone(rawQuery);
    if (!rawQuery) {
      toast.error("Vui lòng nhập SĐT, tên hoặc email khách hàng để tìm kiếm.");
      return false;
    }
    const matchedByPhone = normalized
      ? findCustomerByPhone(normalized, customers)
      : null;
    const lowerQ = rawQuery.toLowerCase();
    const matchedLocal =
      matchedByPhone ||
      customers.find(
        (c) =>
          c.fullName.toLowerCase().includes(lowerQ) ||
          (c.email && c.email.toLowerCase().includes(lowerQ))
      );
    if (matchedLocal) {
      handleSelectCustomer(matchedLocal);
      const contactLabel =
        matchedLocal.phone || matchedLocal.email || "Chưa cập nhật SĐT";
      toast.success(
        `Đã chọn khách ${matchedLocal.hasWebAccount ? "(Tài khoản Web)" : "(Vãng lai)"}: ${matchedLocal.fullName} (${contactLabel})`
      );
      return true;
    }
    if (!isValidVietnamPhone(normalized)) {
      toast.error(
        "Không tìm thấy khách hàng theo tên/email này, hoặc SĐT chưa đúng định dạng 10 số Việt Nam."
      );
      return false;
    }
    void (async () => {
      const res = await hydrateCustomerPetsByPhone(normalized);
      if (res) {
        setSelectedCustomer(res.customer);
        if (res.pets[0]) setSelectedPetId(res.pets[0].id);
        toast.success(`Đã tìm thấy khách hàng ${res.customer.fullName}!`);
      } else {
        toast.info("Chưa có SĐT này trên hệ thống — hãy tạo Khách vãng lai mới.");
      }
    })();
    return false;
  };

  const handleCreateWalkInCustomer = async (): Promise<boolean> => {
    const phoneErr = validateWalkInCustomerPhone(phoneSearch);
    if (phoneErr) {
      toast.error(phoneErr);
      return false;
    }
    const nameErr = validateWalkInCustomerName(newCustomerName);
    if (nameErr) {
      toast.error(nameErr);
      return false;
    }
    const normalized =
      extractExactVietnamPhoneDigits(phoneSearch) ??
      normalizeVietnamPhone(phoneSearch);
    try {
      const created = await createWalkInCustomerApi({
        fullName: newCustomerName.trim().replace(/\s+/g, " "),
        phoneNumber: normalized,
      });
      const rec: WalkInCustomerRecord = {
        id: String(created.customer_id),
        fullName: created.full_name,
        phone: created.phone_number,
        isWalkInGuest: true,
        hasWebAccount: false,
        createdAt: new Date().toISOString(),
        createdBy: "Quầy Lễ tân",
      };
      setCustomers((prev) => [rec, ...prev]);
      setSelectedCustomer(rec);
      setNewCustomerName("");
      toast.success(`Đã tạo khách vãng lai ${created.full_name}!`);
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
    if (!trimmedPetName) {
      toast.error("Vui lòng nhập tên thú cưng.");
      return;
    }
    const parsedWeight = parseFloat(quickPetWeight.trim().replace(",", "."));
    void (async () => {
      try {
        const created = await quickCreatePetApi({
          customerId: Number(selectedCustomer.id),
          petName: trimmedPetName,
          speciesCode: mapSpeciesToCode(quickPetSpecies),
          weightKg: Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 4.0,
          allergies: quickPetAllergies.trim() || undefined,
        });
        const newPetRec: WalkInPetRecord = {
          id: String(created.pet_id),
          customerId: selectedCustomer.id,
          ownerName: selectedCustomer.fullName,
          ownerPhone: selectedCustomer.phone || "",
          name: created.pet_name || trimmedPetName,
          species: quickPetSpecies,
          breed: "Chưa rõ giống",
          gender: "Đực",
          age: "Đang theo dõi",
          weightKg: Number(
            created.weight_kg ??
              (Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 4.0)
          ),
          allergies: quickPetAllergies.trim() || "Không ghi nhận",
          declarationSource: "customer_declared",
          lockedByVet: false,
          createdAt: new Date().toISOString(),
          createdBy: "Quầy Lễ tân",
        };
        setCustomerPetsMap((prev) => {
          const existing = prev[selectedCustomer.id] || [];
          if (existing.some((p) => p.id === newPetRec.id)) return prev;
          return {
            ...prev,
            [selectedCustomer.id]: [...existing, newPetRec],
          };
        });
        if (selectedCustomer.phone) {
          await hydrateCustomerPetsByPhone(selectedCustomer.phone);
        } else {
          try {
            const refreshedRows = await fetchCounterCustomersApi();
            const refreshedCus = refreshedRows.find(
              (r) => String(r.customer_id) === selectedCustomer.id
            );
            if (refreshedCus) {
              setCustomerPetsMap((prev) => ({
                ...prev,
                [selectedCustomer.id]: mapCustomerPetsFromRow(refreshedCus),
              }));
            }
          } catch {
            // optimistic newPetRec is already in state
          }
        }
        setSelectedPetId(String(created.pet_id));
        setQuickPetName("");
        setQuickPetAllergies("");
        setShowQuickPetForm(false);
        toast.success(
          `Đã thêm bé ${created.pet_name} (${quickPetSpecies} • ${created.weight_kg}kg)!`
        );
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể tạo hồ sơ thú cưng."
        );
      }
    })();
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
    setVoucherEntry({ code: "", customerId: "" });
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
    !isSubmitting &&
      selectedCustomer &&
      selectedPet &&
      (!selectedPetWeightValidation || selectedPetWeightValidation.valid) &&
      selectedServices.length > 0 &&
      !dateValidationError &&
      selectedTimeSlot &&
      !effectiveSequentialError
  );

  const handleSubmitCounterBooking = () => {
    if (isSubmitting) return;
    if (!canSubmit || !selectedCustomer || !selectedPet) {
      toast.error(
        effectiveSequentialError ||
          "Vui lòng kiểm tra đủ Khách hàng, Thú cưng, Dịch vụ và Khung giờ."
      );
      return;
    }

    const mappedServices = selectedServices.map((s) => {
      const liveSvc = s as LiveServiceEntity;
      const prefId = (preferredStaffByServiceId[s.id] || "").trim();
      const matchedDoc = prefId
        ? allDoctors.find((d) => d.id === prefId || String(d.userId) === prefId)
        : undefined;
      return {
        serviceId: Number(liveSvc.serviceId || s.id),
        isPreferredStaff: Boolean(matchedDoc),
        preferredStaffUserId: matchedDoc ? matchedDoc.userId : null,
      };
    });

    setIsSubmitting(true);
    void (async () => {
      try {
        const isPrepaid = paymentOption.startsWith("prepaid_");
        const preferredPaymentMethod = paymentOption.endsWith("_bank")
          ? "BANK_TRANSFER"
          : "CASH";
        const created = (await createCounterBookingApi({
          customerId: Number(selectedCustomer.id),
          petId: Number(selectedPet.id),
          counterMode: bookingMode === "walk_in_now" ? "WALK_IN_NOW" : "SCHEDULED",
          paymentTiming: isPrepaid ? "PREPAID" : "POSTPAID",
          paymentMethod: preferredPaymentMethod,
          scheduledDate: date,
          startTime: selectedTimeSlot,
          services: mappedServices,
          customerNote: note.trim() || undefined,
          voucherCode: appliedVoucherCode || null,
        })) as { appointment_id?: number; appointment_code?: string };

        const apptId = created?.appointment_id;
        if (apptId && paymentOption === "prepaid_cash") {
          await collectCashPaymentApi(apptId, {
            paymentMethod: "CASH",
            collectMode: "SERVICE_ONLY",
            includePrescription: false,
            notes: "Thu tiền mặt trả trước dịch vụ tại quầy",
          });
        } else if (apptId && paymentOption === "prepaid_bank") {
          const qr = await createCounterPayosQrApi(apptId, {
            collectMode: "SERVICE_ONLY",
            includePrescription: false,
          });
          if (qr?.checkoutUrl) {
            window.open(qr.checkoutUrl, "_blank", "noopener,noreferrer");
          }
        }

        const endTime = calculateServiceEndTime(
          selectedTimeSlot,
          totalDurationMinutes || 45
        );
        toast.success(
          `Đã tạo phiếu ${created?.appointment_code || `#${apptId}`} (${selectedTimeSlot}–${endTime})!`
        );
        resetPosForm();
        await loadPosBootstrap();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Không thể tạo lịch hẹn tại quầy."
        );
      } finally {
        setIsSubmitting(false);
      }
    })();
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
    appliedVoucherCode,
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
    isSubmitting,
    lastCreatedBooking,
    formResetKey,
    resetPosForm,
    setPhoneSearch,
    setNewCustomerName,
    setSelectedCustomer: handleSelectCustomer,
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
