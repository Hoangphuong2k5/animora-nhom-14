"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  canRestoreHiddenPet,
  canToggleCustomerAccountLock,
  computeCustomerDirectoryKpis,
  filterUnifiedCustomers,
  type CustomerAuditLogEntry,
  type CustomerInternalNote,
  type CustomerWorkspaceMode,
  type UnifiedCustomerFilterState,
  type UnifiedCustomerPet,
  type UnifiedCustomerProfile,
} from "@/policies/customerPolicy";
import {
  addManagerCustomerNoteApi,
  fetchManagerAuditLogsApi,
  fetchManagerBookingsApi,
  fetchManagerCustomersApi,
  fetchManagerOrdersApi,
  fetchManagerPetsApi,
  restoreManagerPetApi,
  type ManagerAuditLogRow,
  type ManagerBookingRow,
  type ManagerPetRow,
} from "@/services/animora/managerApi";
import {
  fetchAdminAuditLogsApi,
  updateAdminUserStatusApi,
  type AdminAuditLogRow,
} from "@/services/animora/adminApi";
import type { BookingStatus } from "@/types";
import {
  formatAuditActionLabel,
  formatAuditActorName,
  formatAuditDiffPair,
  safeParseAuditJson,
} from "@/utils/auditLogFormatter";

export interface RestorePetModalTarget {
  customer: UnifiedCustomerProfile;
  pet: UnifiedCustomerPet;
}

interface RawManagerCustomer {
  customer_id?: number;
  user_id?: number;
  id?: number;
  full_name?: string;
  fullName?: string;
  avatar?: string | null;
  avatar_url?: string | null;
  phone_number?: string;
  phone?: string;
  email?: string | null;
  account_status?: string;
  status?: string;
  is_walk_in?: boolean | number;
  is_postpaid_locked?: boolean | number;
  activeViolations?: number;
  active_violations?: number;
  violation_count?: number;
  registeredDate?: string;
  created_at?: string;
}

function mapSpeciesCode(code?: string): "Chó" | "Mèo" | "Chuột" | "Thỏ" {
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

export function useAdminCustomers(
  mode: CustomerWorkspaceMode = "manager",
  initialSearchQuery?: string | null
) {
  useAuth();
  const [customers, setCustomers] = useState<UnifiedCustomerProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<CustomerAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userIdByPhone, setUserIdByPhone] = useState<Record<string, number>>({});
  const [userIdByCustomerId, setUserIdByCustomerId] = useState<Record<string, number>>({});

  const [searchQuery, setSearchQuery] = useState(
    () => initialSearchQuery?.trim() || ""
  );
  const [accountTypeFilter, setAccountTypeFilter] = useState<
    "all" | "web" | "walk_in"
  >("all");
  const [violationFilter, setViolationFilter] = useState<
    "all" | "normal" | "warning" | "locked_postpaid"
  >("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "locked" | "has_hidden_pets"
  >("all");

  const [selectedCustomerPhone, setSelectedCustomerPhone] = useState<string | null>(
    null
  );
  const [lockModalCustomer, setLockModalCustomer] =
    useState<UnifiedCustomerProfile | null>(null);
  const [restorePetModalTarget, setRestorePetModalTarget] =
    useState<RestorePetModalTarget | null>(null);
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);

  const hydrateLiveDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cusRes, petRows, bookingRows, orderRows, profileAuditRows, hrAdminAuditRows] = await Promise.all([
        fetchManagerCustomersApi({ limit: 100 }),
        fetchManagerPetsApi().catch(() => []),
        fetchManagerBookingsApi().catch(() => []),
        fetchManagerOrdersApi().catch(() => []),
        mode === "admin"
          ? fetchAdminAuditLogsApi({ auditGroup: "PROFILE", limit: 100 })
              .then((res) => res.logs || ([] as AdminAuditLogRow[]))
              .catch(() => [] as AdminAuditLogRow[])
          : fetchManagerAuditLogsApi({ auditGroup: "PROFILE", limit: 100 }).catch(
              () => [] as ManagerAuditLogRow[]
            ),
        mode === "admin"
          ? fetchAdminAuditLogsApi({
              auditGroup: "HR_ADMIN",
              entityName: "dbo.users",
              limit: 100,
            })
              .then((res) => res.logs || ([] as AdminAuditLogRow[]))
              .catch(() => [] as AdminAuditLogRow[])
          : fetchManagerAuditLogsApi({
              auditGroup: "HR_ADMIN",
              entityName: "dbo.users",
              limit: 100,
            }).catch(() => [] as ManagerAuditLogRow[]),
      ]);

      const notesByCustomerId = new Map<string, CustomerInternalNote[]>();
      for (const log of profileAuditRows) {
        if (String(log.action_type || "").toUpperCase() !== "CUSTOMER_INTERNAL_NOTE") {
          continue;
        }
        const cidKey = String(log.entity_id || "").trim();
        if (!cidKey) continue;
        let noteContent = String(log.reason || "").trim();
        if (!noteContent && log.new_values) {
          try {
            const parsed = JSON.parse(log.new_values) as { note?: string };
            noteContent = String(parsed?.note || "").trim();
          } catch {
            noteContent = String(log.new_values);
          }
        }
        if (!noteContent) continue;
        const actorRoleRaw = String(log.actor_role || "").toUpperCase();
        const createdByRole: CustomerInternalNote["createdByRole"] =
          actorRoleRaw === "AD"
            ? "admin"
            : actorRoleRaw === "LT"
              ? "receptionist"
              : "manager";
        const existingNotes = notesByCustomerId.get(cidKey) || [];
        existingNotes.push({
          id: String(log.audit_log_id),
          customerPhone: "",
          customerName: "",
          content: noteContent,
          createdBy: log.actor_name || log.actor_role || "Quản lý",
          createdByRole,
          createdAt: log.created_at || new Date().toISOString(),
        });
        notesByCustomerId.set(cidKey, existingNotes);
      }

      const rawCustomers: RawManagerCustomer[] = Array.isArray(cusRes)
        ? (cusRes as unknown as RawManagerCustomer[])
        : Array.isArray(cusRes?.items)
          ? (cusRes.items as RawManagerCustomer[])
          : Array.isArray(cusRes?.customers)
            ? (cusRes.customers as RawManagerCustomer[])
            : [];

      const petsByCustomer = new Map<number, ManagerPetRow[]>();
      for (const p of petRows) {
        const list = petsByCustomer.get(p.customer_id) || [];
        list.push(p);
        petsByCustomer.set(p.customer_id, list);
      }

      const bookingsByCustomer = new Map<number, ManagerBookingRow[]>();
      for (const b of bookingRows) {
        const list = bookingsByCustomer.get(b.customer_id) || [];
        list.push(b);
        bookingsByCustomer.set(b.customer_id, list);
      }

      const uidMap: Record<string, number> = {};
      const uidByCidMap: Record<string, number> = {};
      const customerByUserId = new Map<string, { fullName: string; phone: string; email: string }>();
      const customerByCustomerId = new Map<string, { fullName: string; phone: string; email: string }>();
      const unified: UnifiedCustomerProfile[] = rawCustomers.map((c) => {
        const cid = Number(c.customer_id ?? c.id ?? 0);
        const uid = Number(c.user_id ?? 0);
        const phone = String(c.phone_number ?? c.phone ?? "").replace(/\s+/g, "");
        const cusNameRaw = c.full_name || c.fullName || "Khách hàng";
        const cusEmailRaw = c.email || "";
        if (phone && uid) uidMap[phone] = uid;
        if (cid && uid) uidByCidMap[String(cid)] = uid;
        if (uid) customerByUserId.set(String(uid), { fullName: cusNameRaw, phone, email: cusEmailRaw });
        if (cid) customerByCustomerId.set(String(cid), { fullName: cusNameRaw, phone, email: cusEmailRaw });

        const cusPets: UnifiedCustomerPet[] = (petsByCustomer.get(cid) || []).map((p) => ({
          id: String(p.pet_id),
          name: p.pet_name,
          species: mapSpeciesCode(p.species_code),
          breed: p.breed_name || p.custom_breed_name || "Chưa rõ giống",
          age: p.estimated_age_months ? `${p.estimated_age_months} tháng` : "Đang theo dõi",
          gender: p.gender === "FEMALE" ? "Cái" : "Đực",
          weightLabel: p.weight_kg ? `${p.weight_kg} kg` : undefined,
          weightSource: p.medical_locked ? "vet_locked" : "customer_declared",
          allergies: p.allergies || undefined,
          isHidden: Boolean(p.is_hidden),
          hiddenAt: p.hidden_at || undefined,
          hiddenReason: p.hidden_reason || undefined,
          sourceStore: p.is_walk_in ? "receptionist_pets" : "pet_profiles",
        }));

        const activePets = cusPets.filter((p) => !p.isHidden);
        const hiddenPets = cusPets.filter((p) => p.isHidden);

        const cusBookingItems = (bookingsByCustomer.get(cid) || []).map((b) => {
          const isPaid = String(b.payment_status || "").toUpperCase() === "PAID";
          return {
            id: String(b.appointment_id),
            code: b.appointment_code || `DL-${b.appointment_id}`,
            service: b.service_name || "Dịch vụ Animora",
            petName: b.pet_name,
            date: String(b.scheduled_date || "").slice(0, 10),
            timeSlot: `${String(b.start_time || "").slice(0, 5)} - ${String(b.end_time || "").slice(0, 5)}`,
            total: Number(b.final_total_amount ?? 0),
            status: mapSqlBookingStatus(b.appointment_status),
            paymentStatus: (isPaid ? "paid" : "unpaid") as "paid" | "unpaid",
            paymentTiming: (String(b.payment_timing || "").toUpperCase() === "POSTPAID"
              ? "postpaid"
              : "prepaid") as "prepaid" | "postpaid",
            channel: (b.booking_channel === "COUNTER" ? "counter" : "online") as
              | "online"
              | "counter",
            staffName: b.staff_name || undefined,
            isLiveBooking: true,
          };
        });

        const cusOrderRows = (
          orderRows as Array<Record<string, unknown>>
        ).filter((o) => Number(o.customer_id) === cid);

        const orderHistory = cusOrderRows.map((o, idx) => {
          const oid = o.shop_order_id ?? o.order_id ?? o.id ?? idx + 1;
          return {
            id: String(oid),
            code: String(o.order_code ?? o.orderCode ?? `ORD-${oid}`),
            items: "Đơn hàng cửa hàng Animora",
            date: String(o.created_at ?? "").slice(0, 10),
            total: Number(o.final_total_amount ?? o.total_amount ?? 0),
            status: String(o.order_status ?? "PENDING"),
            rawStatus: String(o.order_status ?? "PENDING"),
          };
        });

        const serviceSpent = cusBookingItems.reduce(
          (s, b) => s + (b.paymentStatus === "paid" ? b.total : 0),
          0
        );
        const shopSpent = orderHistory.reduce((s, o) => {
          const st = String(o.rawStatus || o.status || "").toUpperCase();
          if (st === "CANCELLED" || st === "RETURNED") return s;
          return s + o.total;
        }, 0);

        const isWalkIn = Boolean(c.is_walk_in);
        const isLocked =
          String(c.account_status ?? c.status ?? "").toUpperCase() === "LOCKED";
        const isPostpaidLocked = Boolean(c.is_postpaid_locked);
        const violationCount = Number(
          c.activeViolations ?? c.active_violations ?? c.violation_count ?? 0
        );

        const cusName = c.full_name || c.fullName || "Khách hàng";
        const cusInternalNotes = (notesByCustomerId.get(String(cid)) || []).map((n) => ({
          ...n,
          customerPhone: phone,
          customerName: cusName,
        }));

        return {
          id: String(cid),
          fullName: cusName,
          avatar: (c.avatar || c.avatar_url || "").trim(),
          email: c.email || "",
          phone,
          displayPhone: phone,
          accountType: isWalkIn ? "walk_in" : "web",
          hasWebAccount: !isWalkIn && Boolean(c.email),
          webAccountMethod: !isWalkIn ? "password" : undefined,
          isWalkInUpgraded: false,
          registeredDate:
            c.registeredDate || String(c.created_at || "").slice(0, 10),
          createdBy: isWalkIn ? "Quầy Lễ tân" : "Đăng ký Web",
          status: isLocked ? "locked" : "active",
          activePets,
          hiddenPets,
          allPets: cusPets,
          petCount: activePets.length,
          hiddenPetCount: hiddenPets.length,
          bookingsCount: cusBookingItems.length,
          serviceSpent,
          shopSpent,
          totalSpent: serviceSpent + shopSpent,
          bookingHistory: cusBookingItems,
          orderHistory,
          reviews: [],
          violation: {
            phone,
            violationCount,
            lateCancelCount: 0,
            noShowCount: violationCount,
            prepaidCompletedSinceLock: 0,
            isPostpaidLocked,
            hasWarning: violationCount > 0 && !isPostpaidLocked,
            warningMessage:
              violationCount > 0 && !isPostpaidLocked
                ? `Cảnh báo ${violationCount} lần vi phạm trong 90 ngày`
                : null,
            lockReasonMessage: isPostpaidLocked
              ? "Khóa Trả sau tự động do vi phạm ≥ 2 lần trong 90 ngày"
              : null,
          },
          violationLevel: isPostpaidLocked
            ? "locked_postpaid"
            : violationCount > 0
              ? "warning"
              : "normal",
          internalNotes: cusInternalNotes,
        };
      });

      const petById = new Map<string, { petName: string; customerId: string }>();
      for (const p of petRows) {
        petById.set(String(p.pet_id), {
          petName: p.pet_name,
          customerId: String(p.customer_id),
        });
      }

      // Merge PROFILE logs + HR_ADMIN USER_STATUS_CHANGE logs targeting customer user_ids
      const mergedAuditMap = new Map<string, AdminAuditLogRow | ManagerAuditLogRow>();
      for (const row of profileAuditRows) {
        mergedAuditMap.set(String(row.audit_log_id), row);
      }
      for (const row of hrAdminAuditRows) {
        const act = String(row.action_type || "").toUpperCase();
        const eid = String(row.entity_id || "").trim();
        const isLockOrStatus =
          act === "USER_STATUS_CHANGE" || act.includes("LOCK") || act.includes("STATUS");
        if (isLockOrStatus && customerByUserId.has(eid)) {
          mergedAuditMap.set(String(row.audit_log_id), row);
        }
      }
      const combinedAuditRows = Array.from(mergedAuditMap.values()).sort((a, b) => {
        const ta = new Date(a.created_at || 0).getTime();
        const tb = new Date(b.created_at || 0).getTime();
        return tb - ta;
      });

      setUserIdByPhone(uidMap);
      setUserIdByCustomerId(uidByCidMap);
      setCustomers(unified);
      setAuditLogs(
        combinedAuditRows.map((row) => {
          const act = String(row.action_type || "").toUpperCase();
          const roleUpper = String(row.actor_role || "").toUpperCase();
          const entityNameLower = String(row.entity_name || "").toLowerCase();
          const eid = String(row.entity_id || "").trim();
          const oldObj = safeParseAuditJson(row.old_values);
          const newObj = safeParseAuditJson(row.new_values);

          const actorRole: CustomerAuditLogEntry["actorRole"] =
            roleUpper === "AD"
              ? "admin"
              : roleUpper === "QL"
                ? "manager"
                : roleUpper === "LT"
                  ? "receptionist"
                  : "system";

          let matchedCus: { fullName: string; phone: string; email: string } | undefined;
          let targetRef: string | undefined;

          if (entityNameLower.includes("pet")) {
            const petInfo = petById.get(eid);
            if (petInfo) {
              targetRef = petInfo.petName;
              matchedCus = customerByCustomerId.get(petInfo.customerId);
            }
          } else if (entityNameLower.includes("user")) {
            matchedCus = customerByUserId.get(eid) || customerByCustomerId.get(eid);
          } else {
            matchedCus = customerByCustomerId.get(eid) || customerByUserId.get(eid);
          }

          const fallbackName = String(
            newObj?.full_name ?? newObj?.fullName ?? oldObj?.full_name ?? oldObj?.fullName ?? ""
          ).trim();
          const fallbackPhone = String(
            newObj?.phone_number ?? newObj?.phone ?? oldObj?.phone_number ?? oldObj?.phone ?? ""
          ).trim();

          const { before, after } = formatAuditDiffPair(row.old_values, row.new_values, {
            entityName: row.entity_name,
            entityId: row.entity_id,
            actionType: row.action_type,
          });

          const category: CustomerAuditLogEntry["category"] =
            act.includes("STATUS") || act.includes("LOCK")
              ? "account_lock"
              : act.includes("RESTORE")
                ? "pet_restore"
                : act.includes("NOTE")
                  ? "internal_note"
                  : act.includes("POSTPAID")
                    ? "postpaid_policy"
                    : "walk_in_ops";

          return {
            id: String(row.audit_log_id),
            category,
            actionLabel: formatAuditActionLabel(row.action_type, oldObj, newObj),
            actorId: String(row.actor_user_id ?? "system"),
            actorRole,
            actorName: formatAuditActorName(row.actor_name, row.actor_role),
            customerPhone: matchedCus?.phone || matchedCus?.email || fallbackPhone || "",
            customerName: matchedCus?.fullName || fallbackName || `Khách hàng #${eid}`,
            targetRef,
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
          : "Không thể tải danh bạ khách hàng từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void hydrateLiveDirectory();
    });
    return () => {
      cancelled = true;
    };
  }, [hydrateLiveDirectory]);

  const selectedCustomer = useMemo(() => {
    if (!selectedCustomerPhone) return null;
    return customers.find((c) => c.phone === selectedCustomerPhone) || null;
  }, [customers, selectedCustomerPhone]);

  const setSelectedCustomer = useCallback(
    (customer: UnifiedCustomerProfile | null) => {
      setSelectedCustomerPhone(customer ? customer.phone : null);
    },
    []
  );

  const filterState: UnifiedCustomerFilterState = useMemo(
    () => ({
      searchQuery,
      accountType: accountTypeFilter,
      violationFilter,
      statusFilter,
    }),
    [searchQuery, accountTypeFilter, violationFilter, statusFilter]
  );

  const filteredCustomers = useMemo(
    () => filterUnifiedCustomers(customers, filterState),
    [customers, filterState]
  );

  const kpis = useMemo(
    () => computeCustomerDirectoryKpis(customers),
    [customers]
  );

  const resetFilters = useCallback(() => {
    setSearchQuery("");
    setAccountTypeFilter("all");
    setViolationFilter("all");
    setStatusFilter("all");
  }, []);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    accountTypeFilter !== "all" ||
    violationFilter !== "all" ||
    statusFilter !== "all";

  const requestToggleWebAccountLock = useCallback(
    (customer: UnifiedCustomerProfile) => {
      const guard = canToggleCustomerAccountLock(mode, customer);
      if (!guard.allowed) {
        toast.error(guard.reason || "Bạn không có quyền thao tác này.");
        return;
      }
      setLockModalCustomer(customer);
    },
    [mode]
  );

  const confirmToggleWebAccountLock = useCallback(
    (reason: string): boolean => {
      if (!lockModalCustomer) return false;
      const uid =
        userIdByCustomerId[lockModalCustomer.id] ||
        userIdByPhone[lockModalCustomer.phone];
      if (!uid) {
        toast.error("Không tìm thấy user_id của tài khoản này.");
        return false;
      }
      const nextStatus = lockModalCustomer.status === "locked" ? "ACTIVE" : "LOCKED";
      void (async () => {
        try {
          await updateAdminUserStatusApi(uid, {
            accountStatus: nextStatus,
            reason: reason.trim(),
          });
          toast.success(
            nextStatus === "LOCKED"
              ? `Đã khóa tài khoản Web ${lockModalCustomer.fullName}!`
              : `Đã mở khóa tài khoản Web ${lockModalCustomer.fullName}!`
          );
          setLockModalCustomer(null);
          await hydrateLiveDirectory();
        } catch (err) {
          toast.error(
            err instanceof Error
              ? err.message
              : "Không thể cập nhật trạng thái tài khoản."
          );
        }
      })();
      return true;
    },
    [lockModalCustomer, userIdByCustomerId, userIdByPhone, hydrateLiveDirectory]
  );

  const requestRestoreHiddenPet = useCallback(
    (customer: UnifiedCustomerProfile, pet: UnifiedCustomerPet) => {
      const guard = canRestoreHiddenPet(mode, pet);
      if (!guard.allowed) {
        toast.error(guard.reason || "Bạn không có quyền khôi phục thú cưng.");
        return;
      }
      setRestorePetModalTarget({ customer, pet });
    },
    [mode]
  );

  const confirmRestoreHiddenPet = useCallback(
    (reason: string): boolean => {
      if (!restorePetModalTarget) return false;
      const trimmedReason = reason.trim();
      void (async () => {
        try {
          await restoreManagerPetApi(
            restorePetModalTarget.pet.id,
            trimmedReason || undefined
          );
          toast.success(
            `Đã khôi phục bé ${restorePetModalTarget.pet.name}!`
          );
          setRestorePetModalTarget(null);
          await hydrateLiveDirectory();
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Không thể khôi phục thú cưng."
          );
        }
      })();
      return true;
    },
    [restorePetModalTarget, hydrateLiveDirectory]
  );

  const handleAddInternalNote = useCallback(
    (customer: UnifiedCustomerProfile, content: string): boolean => {
      const trimmed = content.trim();
      if (trimmed.length < 3) {
        toast.error("Nội dung lưu ý nội bộ cần tối thiểu 3 ký tự.");
        return false;
      }
      void (async () => {
        try {
          await addManagerCustomerNoteApi(customer.id, trimmed);
          toast.success(
            `Đã lưu lưu ý chăm sóc cho khách ${customer.fullName}!`
          );
          await hydrateLiveDirectory();
        } catch (err) {
          toast.error(
            err instanceof Error
              ? err.message
              : "Không thể lưu lưu ý chăm sóc khách hàng."
          );
        }
      })();
      return true;
    },
    [hydrateLiveDirectory]
  );

  return {
    mode,
    customers,
    loading,
    error,
    reload: hydrateLiveDirectory,
    filteredCustomers,
    kpis,
    auditLogs,
    searchQuery,
    setSearchQuery,
    accountTypeFilter,
    setAccountTypeFilter,
    violationFilter,
    setViolationFilter,
    statusFilter,
    setStatusFilter,
    hasActiveFilters,
    resetFilters,
    selectedCustomer,
    setSelectedCustomer,
    lockModalCustomer,
    setLockModalCustomer,
    requestToggleWebAccountLock,
    confirmToggleWebAccountLock,
    restorePetModalTarget,
    setRestorePetModalTarget,
    requestRestoreHiddenPet,
    confirmRestoreHiddenPet,
    handleAddInternalNote,
    isAuditDrawerOpen,
    setIsAuditDrawerOpen,
  };
}
