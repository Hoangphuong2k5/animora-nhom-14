import { useCallback, useEffect, useMemo, useState } from "react";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { resolveStaffAvatarFallback } from "@/utils/mediaFallbacks";
import type { StaffSalaryRecord } from "@/sync/clinicalSync";
import type { ReceptionistLeaveRequest } from "@/data/receptionistOpsData";
import { evaluateMonthlyLeaveQuota } from "@/policies/expertPolicy";
import type {
  ExpertProfile,
  ExpertStoreState,
  ShiftRequest,
} from "@/types/expert.type";
import type { StaffItem } from "@/components/admin/staff/staffData";
import {
  fetchManagerBookingsApi,
  fetchManagerLeavesApi,
  fetchManagerStaffApi,
  fetchStaffReviewsApi,
  type ManagerLeaveRow,
  type StaffServiceReviewRow,
  type SubordinateStaffRow,
} from "@/services/animora/managerApi";

function mapStaffRowToStaffItem(
  row: SubordinateStaffRow,
  staffReviews: StaffServiceReviewRow[]
): StaffItem {
  const roleGroup: StaffItem["roleGroup"] =
    row.staff_role === "BS"
      ? "vet"
      : row.staff_role === "LT"
        ? "receptionist"
        : "care";
  const roleType: StaffItem["roleType"] =
    row.staff_role === "BS"
      ? "Bác sĩ thú y"
      : row.staff_role === "LT"
        ? "Lễ tân"
        : "NV Chăm sóc thú cưng";

  const publishedReviews = staffReviews.filter(
    (r) => String(r.review_status || "PUBLISHED").toUpperCase() !== "HIDDEN"
  );
  const reviewCount = publishedReviews.length;
  const rating =
    reviewCount > 0
      ? Number(
          (
            publishedReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
            reviewCount
          ).toFixed(1)
        )
      : 0;

  const cleanLicense = row.license_number?.trim() || undefined;
  const certificates: string[] = [];
  if (cleanLicense) {
    certificates.push(
      `Chứng chỉ hành nghề thú y: ${cleanLicense}${
        row.license_verified ? " (Đã xác minh)" : ""
      }`
    );
  }
  if (row.specialization?.trim()) {
    certificates.push(`Chuyên môn phụ trách: ${row.specialization.trim()}`);
  }
  if (certificates.length === 0) {
    certificates.push("Hồ sơ nhân sự đã được xác minh khi cấp tài khoản");
  }

  return {
    id: String(row.user_id),
    linkedExpertId: String(row.user_id),
    name: row.full_name,
    avatar:
      row.avatar_url?.trim() ||
      resolveStaffAvatarFallback({
        role: roleGroup,
        staffCode: row.staff_code,
        staffId: row.staff_id,
        userId: row.user_id,
        fullName: row.full_name,
      }),
    roleGroup,
    roleType,
    employmentType: "full_time",
    specialty: row.specialization || roleType,
    experience: "Full-time T2–T7",
    licenseNumber: cleanLicense,
    rating,
    reviewCount,
    monthlyCases: Number(row.current_month_completed_shifts ?? 0),
    status: row.is_active ? "active" : "leave",
    phone: row.phone_number || "",
    email: row.email || "",
    certificates,
    scheduleShifts: [
      "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
    ],
    recentReviews: publishedReviews.slice(0, 5).map((r) => ({
      customerName: r.customer_name || "Khách hàng Animora",
      rating: Number(r.rating || 5),
      comment: r.comment || "Đánh giá dịch vụ tích cực.",
      date: String(r.created_at || "").slice(0, 10),
    })),
  };
}

function mapLeaveRowToShiftRequest(row: ManagerLeaveRow): ShiftRequest {
  const st = String(row.leave_status || "").toUpperCase();
  const status: ShiftRequest["status"] =
    st === "APPROVED" ? "approved" : st === "REJECTED" || st === "CANCELLED" ? "rejected" : "pending";
  return {
    id: String(row.leave_request_id),
    expertId: String(row.staff_user_id),
    kind: "leave",
    date: String(row.leave_date || "").slice(0, 10),
    reason: row.reason_detail || row.leave_reason_group,
    leaveType:
      String(row.leave_category || "").toUpperCase() === "EMERGENCY"
        ? "emergency"
        : "rotational",
    status,
    exceedsMonthlyLeaveLimit: Boolean(row.is_over_quota_unpaid),
    adminNote: row.review_note || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapLeaveRowToRecLeave(row: ManagerLeaveRow): ReceptionistLeaveRequest {
  const st = String(row.leave_status || "").toUpperCase();
  return {
    id: String(row.leave_request_id),
    staffId: String(row.staff_user_id),
    staffName: row.staff_name,
    staffEmail: row.staff_email || "",
    date: String(row.leave_date || "").slice(0, 10),
    reason: row.reason_detail || row.leave_reason_group,
    leaveType:
      String(row.leave_category || "").toUpperCase() === "EMERGENCY"
        ? "emergency"
        : "rotational",
    status:
      st === "APPROVED" ? "approved" : st === "REJECTED" || st === "CANCELLED" ? "rejected" : "pending",
    managerNote: row.review_note || undefined,
    coverStaffName: row.replacement_staff_note || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

/**
 * Live SQL-backed staff directory, leave quotas, and salary state for Manager & Admin StaffWorkspace.
 */
export function useAdminStaff() {
  const [activeTab, setActiveTab] = useState<"directory" | "absences">(
    "directory"
  );
  const [staffList, setStaffList] = useState<StaffItem[]>([]);
  const [selectedStaff, setSelectedStaff] = useState<StaffItem | null>(null);
  const [expertStores, setExpertStores] = useState<Record<string, ExpertStoreState>>({});
  const [recLeaveReqs, setRecLeaveReqs] = useState<ReceptionistLeaveRequest[]>([]);
  const [salaries, setSalaries] = useState<StaffSalaryRecord[]>([]);
  const [serviceReviews, setServiceReviews] = useState<StaffServiceReviewRow[]>([]);
  const [servingTodayStaffIds, setServingTodayStaffIds] = useState<Set<string>>(
    () => new Set()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshExpertStores = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const todayKey = getTodayLocalIso();
      const [staffRows, leaveRows, reviewRows, bookingRows] = await Promise.all([
        fetchManagerStaffApi(),
        fetchManagerLeavesApi(),
        fetchStaffReviewsApi().catch(() => [] as StaffServiceReviewRow[]),
        fetchManagerBookingsApi({ fromDate: todayKey, toDate: todayKey }).catch(
          () => []
        ),
      ]);

      setServiceReviews(reviewRows);

      const servingIds = new Set<string>();
      for (const b of bookingRows) {
        const stUpper = String(b.appointment_status || "").toUpperCase();
        if (
          b.staff_user_id &&
          (stUpper === "CHECKED_IN" || stUpper === "IN_PROGRESS")
        ) {
          servingIds.add(String(b.staff_user_id));
        }
      }
      setServingTodayStaffIds(servingIds);

      const reviewsByStaff = new Map<string, StaffServiceReviewRow[]>();
      for (const rev of reviewRows) {
        if (!rev.staff_user_id) continue;
        const key = String(rev.staff_user_id);
        const list = reviewsByStaff.get(key) || [];
        list.push(rev);
        reviewsByStaff.set(key, list);
      }

      const mappedStaff = staffRows.map((row) =>
        mapStaffRowToStaffItem(row, reviewsByStaff.get(String(row.user_id)) || [])
      );
      setStaffList(mappedStaff);
      setSelectedStaff((prev) =>
        prev ? mappedStaff.find((s) => s.id === prev.id) || null : null
      );

      const mappedSalaries: StaffSalaryRecord[] = staffRows.map((s) => ({
        userId: String(s.user_id),
        fullName: s.full_name,
        role:
          s.staff_role === "BS"
            ? "vet"
            : s.staff_role === "LT"
              ? "receptionist"
              : "care",
        roleLabel:
          s.staff_role === "BS"
            ? "Bác sĩ thú y"
            : s.staff_role === "LT"
              ? "Lễ tân"
              : "NV Chăm sóc thú cưng",
        baseSalary: Number(s.current_salary ?? 0),
        updatedAt: s.created_at || new Date().toISOString(),
        updatedBy: "AnimoraDB",
      }));
      setSalaries(mappedSalaries);

      const storesMap: Record<string, ExpertStoreState> = {};
      for (const s of staffRows) {
        if (s.staff_role === "LT") continue;
        const uid = String(s.user_id);
        const profile: ExpertProfile = {
          id: uid,
          fullName: s.full_name,
          email: s.email,
          phone: s.phone_number || "",
          avatar:
            s.avatar_url?.trim() ||
            resolveStaffAvatarFallback({
              role: s.staff_role === "BS" ? "vet" : "care_staff",
              staffCode: s.staff_code,
              staffId: s.staff_id,
              userId: s.user_id,
              fullName: s.full_name,
            }),
          expertType: s.staff_role === "BS" ? "vet" : "groomer",
          employmentType: "full_time",
          bio: s.specialization || "",
          yearsOfExperience: 3,
          specialties: s.specialization ? [s.specialization] : [],
          certificates: [],
          joinedAt: (s.created_at || "2026-01-01").slice(0, 10),
        };
        storesMap[uid] = {
          version: 1,
          profile,
          appointments: [],
          prescriptions: [],
          medicalRecords: [],
          healthEntries: [],
          weightLogs: [],
          shifts: [],
          shiftRequests: leaveRows
            .filter((l) => String(l.staff_user_id) === uid)
            .map(mapLeaveRowToShiftRequest),
          reviews: [],
          notifications: [],
        };
      }
      setExpertStores(storesMap);
      setRecLeaveReqs(
        leaveRows
          .filter((l) => l.staff_role === "LT")
          .map(mapLeaveRowToRecLeave)
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách nhân sự từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void refreshExpertStores();
    });
    return () => {
      cancelled = true;
    };
  }, [refreshExpertStores]);

  const todayIso = useMemo(() => getTodayLocalIso(), []);

  const absenceRows = useMemo(() => {
    return Object.entries(expertStores).map(([id, st]) => {
      const quota = evaluateMonthlyLeaveQuota(
        st.shiftRequests,
        st.shifts,
        id,
        todayIso
      );
      return {
        expertId: id,
        profile: st.profile,
        quota,
        overLimitDays: Math.max(0, quota.usedDays - quota.maxDays),
      };
    });
  }, [expertStores, todayIso]);

  return {
    activeTab,
    setActiveTab,
    staffList,
    selectedStaff,
    setSelectedStaff,
    expertStores,
    recLeaveReqs,
    salaries,
    serviceReviews,
    servingTodayStaffIds,
    todayIso,
    absenceRows,
    loading,
    error,
    reload: refreshExpertStores,
  };
}
