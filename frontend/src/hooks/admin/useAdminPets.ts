"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { PetSpecies } from "@/types/animora.type";
import { useAuth } from "@/hooks/useAuth";
import {
  canRestorePetInDirectory,
  computePetDirectoryKpiStats,
  filterUnifiedPets,
  type PetCareItemRecord,
  type PetDirectoryAuditEntry,
  type PetDirectoryFilterState,
  type PetDirectoryMode,
  type PetMedicalExamEntry,
  type PetPrescriptionEntry,
  type PetWeightHistoryPoint,
  type UnifiedPetRecord,
} from "@/policies/petDirectoryPolicy";
import { evaluateCareRecordDue } from "@/data/petProfilesData";
import {
  fetchPetDetailApi,
  mapBackendPetClinicalData,
  mapBackendPetToProfileEntity,
  type BackendPetDTO,
} from "@/services/animora/petApi";
import {
  fetchManagerAuditLogsApi,
  fetchManagerBookingsApi,
  fetchManagerPetsApi,
  restoreManagerPetApi,
  type ManagerAuditLogRow,
  type ManagerBookingRow,
  type ManagerPetRow,
} from "@/services/animora/managerApi";
import { fetchAdminAuditLogsApi, type AdminAuditLogRow } from "@/services/animora/adminApi";
import type {
  PetBookingHistoryEntry,
  PetDirectoryAuditCategory,
} from "@/policies/petDirectoryPolicy";
import type { BookingStatus } from "@/types";
import {
  formatAuditActionLabel,
  formatAuditActorName,
  formatAuditDiffPair,
  isPetAuditRow,
  safeParseAuditJson,
} from "@/utils/auditLogFormatter";

export interface UseAdminPetsOptions {
  mode?: PetDirectoryMode;
  initialPetId?: string | null;
  initialOwnerPhone?: string | null;
  initialVisibility?: string | null;
}

function mapSpeciesCode(code?: string): PetSpecies {
  const c = String(code || "").toUpperCase();
  if (c === "CAT") return "Mèo";
  if (c === "RABBIT") return "Thỏ";
  if (c === "RODENT") return "Chuột";
  return "Chó";
}

function mapSqlBookingStatus(st: string): BookingStatus {
  switch (String(st || "").toUpperCase()) {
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
    case "EXPIRED":
    case "HOLD_EXPIRED":
      return "Đã hủy";
    case "NO_SHOW":
      return "Không đến";
    default:
      return "Mới";
  }
}

function mapPetRowToUnified(
  row: ManagerPetRow,
  bookings: ManagerBookingRow[]
): UnifiedPetRecord {
  const petBookings: PetBookingHistoryEntry[] = bookings
    .filter((b) => b.pet_id === row.pet_id)
    .map((b) => ({
      id: String(b.appointment_id),
      code: b.appointment_code || `DL-${b.appointment_id}`,
      date: String(b.scheduled_date || "").slice(0, 10),
      timeSlot: `${String(b.start_time || "").slice(0, 5)} - ${String(b.end_time || "").slice(0, 5)}`,
      service: b.service_name || "Dịch vụ Animora",
      staffName: b.staff_name || "Chuyên viên Animora",
      channel: b.booking_channel === "COUNTER" ? "counter" : "online",
      status: mapSqlBookingStatus(b.appointment_status),
      paymentState:
        String(b.payment_status || "").toUpperCase() === "PAID" ? "paid" : "unpaid",
      paymentTiming:
        String(b.payment_timing || "").toUpperCase() === "POSTPAID"
          ? "postpaid"
          : "prepaid",
      estimatedPrice: Number(b.final_total_amount ?? 0),
    }));

  const isLocked = Boolean(row.medical_locked);
  const weightKg = Number(row.weight_kg ?? 0);
  const species = mapSpeciesCode(row.species_code);
  const gender: "Đực" | "Cái" = row.gender === "FEMALE" ? "Cái" : "Đực";
  const breed = row.breed_name || row.custom_breed_name || "Chưa rõ giống";
  const age = row.estimated_age_months
    ? `${row.estimated_age_months} tháng`
    : "Đang theo dõi";
  const birthDate = (row.created_at || "2024-01-01").slice(0, 10);
  const allergies = row.allergies || "Không ghi nhận";
  const behaviorNotes = row.special_behaviors || "Chưa có ghi chú hành vi";

  return {
    id: String(row.pet_id),
    name: row.pet_name,
    photo: "",
    species,
    breed,
    age,
    birthDate,
    gender,
    neutered: row.neutered_status === "NEUTERED",
    ownerName: row.customer_name,
    ownerPhone: row.customer_phone || "",
    ownerEmail: row.customer_email || undefined,
    sourceChannel: row.is_walk_in ? "walk_in" : "web",
    allergies,
    behaviorNotes,
    medicalLocked: isLocked,
    medicalLockedBy: isLocked ? "Bác sĩ thú y" : undefined,
    isHidden: Boolean(row.is_hidden),
    hiddenAt: row.hidden_at || undefined,
    hiddenReason: row.hidden_reason || undefined,
    customerNotes: [],
    unconfirmedCustomerNotesCount: 0,
    weight: weightKg,
    weightComparison: {
      declaredWeightKg: isLocked ? null : weightKg || null,
      vetLockedWeightKg: isLocked ? weightKg || null : null,
      counterActualWeightKg: null,
      displayWeightKg: weightKg,
      history: [],
    },
    vaccines: [],
    deworms: [],
    upcomingReminders: [],
    overdueCareCount: 0,
    dueSoonCareCount: 0,
    medicalHistory: [],
    prescriptions: [],
    bookings: petBookings,
    medicalAuditLogs: [],
    lastVisit: petBookings[0]?.date || "Chưa khám",
    pdfPayload: {
      profile: {
        id: String(row.pet_id),
        name: row.pet_name,
        species,
        breed,
        age,
        gender,
        birthDate,
        weight: weightKg ? `${weightKg} kg` : "0 kg",
        photo: "",
        coatColor: "Chưa rõ",
        coatColorEn: "Unknown",
        allergies,
        allergiesEn: allergies,
        specialBehavior: behaviorNotes,
        neutered: row.neutered_status === "NEUTERED",
        owner: row.customer_name,
        ownerPhone: row.customer_phone || "",
        nextCheckupDate: "",
        medicalLocked: isLocked,
      },
      weightLogs: [],
      careRecords: [],
      medicalRecords: [],
      prescriptions: [],
    },
  };
}

function enrichUnifiedPetWithDetail(
  base: UnifiedPetRecord,
  detail: BackendPetDTO
): UnifiedPetRecord {
  const mapped = mapBackendPetToProfileEntity(detail, base.ownerName);
  const clinical = mapBackendPetClinicalData(detail);
  const now = new Date();

  const customerNotes = Array.isArray(detail.customer_notes)
    ? detail.customer_notes.map((n) => ({
        id: String(n.note_id),
        content: n.content,
        text: n.content,
        createdAt: n.created_at,
        confirmedByExpert: Boolean(n.is_confirmed_by_doctor),
        confirmedTarget:
          n.merged_target_field === "ALLERGY"
            ? ("allergies" as const)
            : n.merged_target_field === "BEHAVIOR"
              ? ("behaviors" as const)
              : undefined,
        confirmedAt: n.confirmed_at || undefined,
        confirmedByName: n.confirmed_by_doctor_name || undefined,
      }))
    : base.customerNotes;

  const weightHistory: PetWeightHistoryPoint[] = Array.isArray(detail.weight_logs)
    ? detail.weight_logs.map((w) => {
        const srcRaw = String(w.measurement_source || "").toUpperCase();
        const source: PetWeightHistoryPoint["source"] =
          srcRaw === "COUNTER_WEIGHING"
            ? "counter"
            : srcRaw === "SOAP_EXAM" || srcRaw === "DOCTOR_UPDATE"
              ? "vet"
              : "customer";
        return {
          id: String(w.weight_log_id),
          date: String(w.recorded_at || "").slice(0, 10),
          kg: Number(w.weight_kg),
          source,
          note: w.note || undefined,
        };
      })
    : base.weightComparison.history;

  const declaredLog = weightHistory.find((w) => w.source === "customer");
  const vetLog = weightHistory.find((w) => w.source === "vet");
  const counterLog = weightHistory.find((w) => w.source === "counter");

  const careItems: PetCareItemRecord[] = Array.isArray(detail.health_schedules)
    ? detail.health_schedules.map((s) => {
        const sType = String(s.schedule_type || "").toUpperCase();
        const type: PetCareItemRecord["type"] = sType.includes("VACCIN")
          ? "vaccine"
          : sType.includes("DEWORM")
            ? "deworm"
            : sType.includes("GROOM") || sType.includes("SPA")
              ? "spa"
              : "checkup";
        const dateStr = String(
          s.performed_date || s.next_due_date || s.created_at || ""
        ).slice(0, 10);
        const nextDueStr = s.next_due_date
          ? String(s.next_due_date).slice(0, 10)
          : undefined;
        const dueEval = evaluateCareRecordDue(
          {
            id: String(s.health_schedule_id),
            pet: base.id,
            type,
            name: s.title,
            date: dateStr,
            nextDueDate: nextDueStr,
            notes: s.notes || undefined,
            status: s.performed_date ? "done" : "upcoming",
          },
          now
        );
        return {
          id: String(s.health_schedule_id),
          name: s.title,
          type,
          date: dateStr,
          nextDueDate: nextDueStr,
          doctor: s.created_by_name || "Bác sĩ Thú y",
          notes: s.notes || undefined,
          computedStatus: dueEval.status,
          daysDiff: dueEval.daysDiff,
        };
      })
    : [];

  const vaccines = careItems.filter((c) => c.type === "vaccine");
  const deworms = careItems.filter((c) => c.type === "deworm");
  const upcomingReminders = careItems.filter(
    (c) => c.computedStatus === "upcoming" || c.computedStatus === "overdue"
  );
  const overdueCareCount = careItems.filter(
    (c) => c.computedStatus === "overdue"
  ).length;
  const dueSoonCareCount = careItems.filter(
    (c) =>
      c.computedStatus === "upcoming" &&
      c.daysDiff !== null &&
      c.daysDiff >= 0 &&
      c.daysDiff <= 7
  ).length;

  const medicalHistory: PetMedicalExamEntry[] = Array.isArray(detail.medical_records)
    ? detail.medical_records.map((m) => ({
        id: String(m.medical_record_id),
        date: String(m.visit_date || m.created_at || "").slice(0, 10),
        doctorName: m.doctor_name || "Bác sĩ Thú y",
        appointmentCode: m.appointment_code || undefined,
        symptoms: m.subjective_symptoms || "",
        diagnosis: m.assessment_diagnosis || "",
        severity: String(m.severity_level || "").toUpperCase() === "SEVERE" ? "severe" : "mild",
        weightKg: Number(m.actual_weight_kg ?? base.weight),
        temperatureC: Number(m.temperature_c ?? 38.5),
        note: m.doctor_advice || m.plan_treatment || m.care_notes_for_staff || undefined,
        revisitDate: m.follow_up_date ? String(m.follow_up_date).slice(0, 10) : undefined,
      }))
    : [];

  const prescriptions: PetPrescriptionEntry[] = Array.isArray(detail.prescriptions)
    ? detail.prescriptions.map((rx) => ({
        id: String(rx.prescription_id),
        code: rx.prescription_code || `RX-${rx.prescription_id}`,
        issuedAt: String(rx.prescribed_date || rx.created_at || "").slice(0, 10),
        doctorName: rx.doctor_name || "Bác sĩ Thú y",
        diagnosis: rx.diagnosis || rx.notes || "Đơn thuốc chỉ định điều trị",
        severity: String(rx.severity_level || "").toUpperCase() === "SEVERE" ? "severe" : "mild",
        refillsAllowed: Number(rx.max_refills ?? 0),
        refillsUsed: Number(rx.used_refills ?? 0),
        note: rx.notes || undefined,
        lines: Array.isArray(rx.items)
          ? rx.items.map((it) => ({
              medicineId: String(it.product_id),
              medicineName:
                it.quantity > 1 ? `${it.product_name} (×${it.quantity})` : it.product_name,
              dosage: it.dosage || "Theo chỉ định",
              days: Number(it.duration_days ?? 5) || 5,
              instruction: it.instructions || "Theo hướng dẫn của bác sĩ",
            }))
          : [],
      }))
    : [];

  return {
    ...base,
    photo: detail.avatar_url || detail.avatar || base.photo,
    birthDate: detail.birth_date
      ? String(detail.birth_date).slice(0, 10)
      : base.birthDate,
    allergies: detail.allergies || base.allergies,
    behaviorNotes: detail.special_behaviors || base.behaviorNotes,
    medicalLocked: Boolean(detail.medical_locked),
    medicalLockedBy:
      detail.medical_locked_by_name || base.medicalLockedBy,
    customerNotes,
    unconfirmedCustomerNotesCount: customerNotes.filter((n) => !n.confirmedByExpert)
      .length,
    weight: Number(detail.weight_kg ?? base.weight),
    weightComparison: {
      declaredWeightKg: declaredLog?.kg ?? base.weightComparison.declaredWeightKg,
      vetLockedWeightKg: vetLog?.kg ?? base.weightComparison.vetLockedWeightKg,
      counterActualWeightKg: counterLog?.kg ?? null,
      counterWeighedAt: counterLog?.date,
      displayWeightKg: Number(detail.weight_kg ?? base.weight),
      history: weightHistory,
    },
    vaccines,
    deworms,
    upcomingReminders,
    overdueCareCount,
    dueSoonCareCount,
    medicalHistory,
    prescriptions,
    pdfPayload: {
      profile: {
        ...base.pdfPayload.profile,
        photo: detail.avatar_url || detail.avatar || base.pdfPayload.profile.photo,
        birthDate: detail.birth_date
          ? String(detail.birth_date).slice(0, 10)
          : base.pdfPayload.profile.birthDate,
        coatColor: detail.coat_color || base.pdfPayload.profile.coatColor,
        allergies: detail.allergies || base.pdfPayload.profile.allergies,
        specialBehavior: detail.special_behaviors || base.pdfPayload.profile.specialBehavior,
        medicalLocked: Boolean(detail.medical_locked),
      },
      weightLogs: mapped.weightLogs,
      careRecords: mapped.careRecords,
      medicalRecords: clinical.medicalRecords,
      prescriptions: clinical.prescriptions,
    },
  };
}

export function useAdminPets(options: UseAdminPetsOptions = {}) {
  const mode: PetDirectoryMode = options.mode ?? "readonly";
  useAuth();

  const [pets, setPets] = useState<UnifiedPetRecord[]>([]);
  const [petDetailsById, setPetDetailsById] = useState<Record<string, BackendPetDTO>>({});
  const [auditLogs, setAuditLogs] = useState<PetDirectoryAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(
    () => options.initialOwnerPhone?.trim() || ""
  );
  const [filterSpecies, setFilterSpecies] = useState<"all" | PetSpecies>("all");
  const [filterMedicalSource, setFilterMedicalSource] =
    useState<PetDirectoryFilterState["medicalSource"]>("all");
  const [filterStatusAlert, setFilterStatusAlert] =
    useState<PetDirectoryFilterState["statusAlert"]>(() =>
      options.initialVisibility === "hidden"
        ? "hidden"
        : options.initialVisibility === "active"
          ? "active"
          : "all"
    );

  const [selectedPetId, setSelectedPetId] = useState<string | null>(
    () => options.initialPetId || null
  );
  const [restoreModalPet, setRestoreModalPet] =
    useState<UnifiedPetRecord | null>(null);
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);

  const loadSyncedPets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [petRows, bookingRows, clinicalAuditRows, profileAuditRows] = await Promise.all([
        fetchManagerPetsApi(),
        fetchManagerBookingsApi().catch(() => []),
        mode === "readonly"
          ? fetchAdminAuditLogsApi({ auditGroup: "CLINICAL_CARE", limit: 100 })
              .then((res) => res.logs || ([] as AdminAuditLogRow[]))
              .catch(() => [] as AdminAuditLogRow[])
          : fetchManagerAuditLogsApi({
              auditGroup: "CLINICAL_CARE,PROFILE",
              entityName: "pet",
              limit: 100,
            }).catch(() => [] as ManagerAuditLogRow[]),
        mode === "readonly"
          ? fetchAdminAuditLogsApi({ auditGroup: "PROFILE", limit: 100 })
              .then((res) => res.logs || ([] as AdminAuditLogRow[]))
              .catch(() => [] as AdminAuditLogRow[])
          : Promise.resolve([] as ManagerAuditLogRow[]),
      ]);

      const petById = new Map<string, ManagerPetRow>(
        petRows.map((p) => [String(p.pet_id), p])
      );

      const mergedPetAuditMap = new Map<string, AdminAuditLogRow | ManagerAuditLogRow>();
      for (const row of [...clinicalAuditRows, ...profileAuditRows]) {
        if (isPetAuditRow(row)) {
          mergedPetAuditMap.set(String(row.audit_log_id), row);
        }
      }
      const combinedPetAudits = Array.from(mergedPetAuditMap.values()).sort((a, b) =>
        String(b.created_at || "").localeCompare(String(a.created_at || ""))
      );

      setPets(petRows.map((p) => mapPetRowToUnified(p, bookingRows)));
      setPetDetailsById({});
      setAuditLogs(
        combinedPetAudits.map((row): PetDirectoryAuditEntry => {
          const act = String(row.action_type || "").toUpperCase();
          const eid = String(row.entity_id || "").trim();
          const oldObj = safeParseAuditJson(row.old_values);
          const newObj = safeParseAuditJson(row.new_values);
          const matchedPet = petById.get(eid);

          const category: PetDirectoryAuditCategory = act.includes("RESTORE")
            ? "pet_restore"
            : act.includes("QUICK_CREATE") || act.includes("WALK_IN")
              ? "walkin_pet_create"
              : act.includes("CONFIRM") || act.includes("NOTE")
                ? "customer_note_confirm"
                : "medical_update";

          const roleUp = String(row.actor_role || "").toUpperCase();
          const actorRole: PetDirectoryAuditEntry["actorRole"] =
            roleUp === "BS"
              ? "vet"
              : roleUp === "QL"
                ? "manager"
                : roleUp === "LT"
                  ? "receptionist"
                  : "system";

          const { before, after } = formatAuditDiffPair(row.old_values, row.new_values, {
            entityName: row.entity_name,
            entityId: row.entity_id,
            actionType: row.action_type,
          });

          const petName =
            matchedPet?.pet_name ||
            String(newObj?.pet_name ?? oldObj?.pet_name ?? "").trim() ||
            `Thú cưng #${eid}`;

          return {
            id: String(row.audit_log_id),
            category,
            actionLabel: formatAuditActionLabel(row.action_type, oldObj, newObj),
            actorRole,
            actorName: formatAuditActorName(row.actor_name, row.actor_role),
            petId: eid,
            petName,
            ownerName: matchedPet?.customer_name || undefined,
            ownerPhone: matchedPet?.customer_phone || undefined,
            beforeState: before,
            afterState: after,
            reason: row.reason || undefined,
            createdAt: row.created_at || new Date().toISOString(),
          };
        })
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh bạ thú cưng từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadSyncedPets();
    });
    return () => {
      cancelled = true;
    };
  }, [loadSyncedPets]);

  useEffect(() => {
    if (!selectedPetId || petDetailsById[selectedPetId]) return;
    let cancelled = false;
    void fetchPetDetailApi(selectedPetId)
      .then((detail) => {
        if (cancelled || !detail) return;
        setPetDetailsById((prev) => ({ ...prev, [selectedPetId]: detail }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [petDetailsById, selectedPetId]);

  const selectedPet = useMemo(() => {
    if (!selectedPetId) return null;
    const base = pets.find((p) => p.id === selectedPetId) ?? null;
    if (!base) return null;
    const detail = petDetailsById[selectedPetId];
    return detail ? enrichUnifiedPetWithDetail(base, detail) : base;
  }, [petDetailsById, pets, selectedPetId]);

  const setSelectedPet = useCallback((pet: UnifiedPetRecord | null) => {
    setSelectedPetId(pet ? pet.id : null);
  }, []);

  const kpis = useMemo(() => computePetDirectoryKpiStats(pets), [pets]);

  const filterState: PetDirectoryFilterState = useMemo(
    () => ({
      searchQuery,
      species: filterSpecies,
      medicalSource: filterMedicalSource,
      statusAlert: filterStatusAlert,
    }),
    [searchQuery, filterSpecies, filterMedicalSource, filterStatusAlert]
  );

  const filteredPets = useMemo(
    () => filterUnifiedPets(pets, filterState),
    [pets, filterState]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    filterSpecies !== "all" ||
    filterMedicalSource !== "all" ||
    filterStatusAlert !== "all";

  const resetFilters = useCallback(() => {
    setSearchQuery("");
    setFilterSpecies("all");
    setFilterMedicalSource("all");
    setFilterStatusAlert("all");
  }, []);

  const requestRestorePet = useCallback(
    (pet: UnifiedPetRecord) => {
      const guard = canRestorePetInDirectory(mode, pet);
      if (!guard.allowed) {
        toast.error(guard.reason || "Không thể khôi phục hồ sơ thú cưng này.");
        return;
      }
      setRestoreModalPet(pet);
    },
    [mode]
  );

  const confirmRestorePet = useCallback(
    (pet: UnifiedPetRecord, reason: string) => {
      const trimmedReason = reason.trim();
      void (async () => {
        try {
          await restoreManagerPetApi(pet.id, trimmedReason || undefined);
          setRestoreModalPet(null);
          toast.success(
            `Đã khôi phục hồ sơ bé ${pet.name}!`
          );
          await loadSyncedPets();
        } catch (err) {
          toast.error(
            err instanceof Error
              ? err.message
              : "Không thể khôi phục hồ sơ thú cưng."
          );
        }
      })();
    },
    [loadSyncedPets]
  );

  return {
    pets,
    loading,
    error,
    reload: loadSyncedPets,
    filteredPets,
    kpis,
    auditLogs,
    searchQuery,
    setSearchQuery,
    filterSpecies,
    setFilterSpecies,
    filterMedicalSource,
    setFilterMedicalSource,
    filterStatusAlert,
    setFilterStatusAlert,
    hasActiveFilters,
    resetFilters,
    selectedPet,
    setSelectedPet,
    restoreModalPet,
    setRestoreModalPet,
    requestRestorePet,
    confirmRestorePet,
    isAuditDrawerOpen,
    setIsAuditDrawerOpen,
  };
}
