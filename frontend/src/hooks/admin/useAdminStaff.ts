import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { getTodayLocalIso } from "@/utils/dateFormat";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_IDS,
  EXPERT_SYNC_EVENT,
  SALARY_SYNC_EVENT,
  readExpertStore,
  readStaffSalaries,
  type StaffSalaryRecord,
} from "@/utils/clinicalSync";
import {
  RECEPTIONIST_SYNC_EVENT,
  readReceptionistLeaveRequests,
  type ReceptionistLeaveRequest,
} from "@/data/receptionistOpsData";
import { evaluateMonthlyLeaveQuota } from "@/utils/expertPolicy";
import type { EmploymentType, ExpertStoreState } from "@/types/expert.type";
import { INITIAL_STAFF, StaffItem } from "@/components/admin/staff/staffData";
import {
  ADMIN_USERS_SYNC_EVENT,
  readDynamicStaffProfiles,
} from "@/utils/userAccountPolicy";

/**
 * Quản lý đồng bộ danh bạ 6 nhân sự chuẩn v1.5, trạng thái trực realtime,
 * quỹ nghỉ phép 4 nhóm và lương cơ bản tham chiếu cho StaffWorkspace (Manager & Admin).
 */
export function useAdminStaff() {
  const [activeTab, setActiveTab] = useState<"directory" | "absences" | "accounts">(
    "directory"
  );
  const [staffList, setStaffList] = useState<StaffItem[]>(INITIAL_STAFF);
  const [selectedStaff, setSelectedStaff] = useState<StaffItem | null>(null);
  const [expertStores, setExpertStores] = useState<Record<string, ExpertStoreState>>(
    {}
  );
  const [recLeaveReqs, setRecLeaveReqs] = useState<ReceptionistLeaveRequest[]>([]);
  const [salaries, setSalaries] = useState<StaffSalaryRecord[]>(() =>
    readStaffSalaries()
  );

  // Account Creation Form State (giữ tương thích ngược nếu được dùng)
  const [newAccName, setNewAccName] = useState("");
  const [newAccEmail, setNewAccEmail] = useState("");
  const [newAccPhone, setNewAccPhone] = useState("");
  const [newAccType, setNewAccType] = useState<"staff" | "supplier">("staff");
  const [newAccEmployment, setNewAccEmployment] =
    useState<EmploymentType>("full_time");
  const [newAccSpecialty, setNewAccSpecialty] = useState("");
  const [newSupplierCompany, setNewSupplierCompany] = useState("");

  const refreshExpertStores = useCallback(() => {
    const dynamicStaff = readDynamicStaffProfiles();
    const mergedStaff: StaffItem[] = [...INITIAL_STAFF];
    for (const ds of dynamicStaff) {
      if (!mergedStaff.some((s) => s.id === ds.id)) {
        mergedStaff.push(ds);
      }
    }
    setStaffList(mergedStaff);

    const next: Record<string, ExpertStoreState> = {};
    for (const id of EXPERT_IDS) {
      next[id] = readExpertStore(id);
    }
    for (const ds of dynamicStaff) {
      if (ds.linkedExpertId && !next[ds.linkedExpertId]) {
        next[ds.linkedExpertId] = readExpertStore(ds.linkedExpertId);
      }
    }
    setExpertStores(next);
    setRecLeaveReqs(readReceptionistLeaveRequests());
    setSalaries(readStaffSalaries());
  }, []);

  useEffect(() => {
    queueMicrotask(refreshExpertStores);
    window.addEventListener(EXPERT_SYNC_EVENT, refreshExpertStores);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, refreshExpertStores);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, refreshExpertStores);
    window.addEventListener(SALARY_SYNC_EVENT, refreshExpertStores);
    window.addEventListener(ADMIN_USERS_SYNC_EVENT, refreshExpertStores);
    window.addEventListener("storage", refreshExpertStores);
    return () => {
      window.removeEventListener(EXPERT_SYNC_EVENT, refreshExpertStores);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, refreshExpertStores);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, refreshExpertStores);
      window.removeEventListener(SALARY_SYNC_EVENT, refreshExpertStores);
      window.removeEventListener(ADMIN_USERS_SYNC_EVENT, refreshExpertStores);
      window.removeEventListener("storage", refreshExpertStores);
    };
  }, [refreshExpertStores]);

  // Luôn dùng ngày địa phương UTC+7 (EC-STF-07)
  const todayIso = useMemo(() => getTodayLocalIso(), []);

  const absenceRows = useMemo(() => {
    return EXPERT_IDS.map((id) => {
      const st = expertStores[id] || readExpertStore(id);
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

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName || !newAccEmail) {
      toast.error("Vui lòng điền đủ họ tên và email!");
      return;
    }

    if (newAccType === "staff") {
      const createdStaff: StaffItem = {
        id: `st-${Date.now()}`,
        name: newAccName,
        avatar:
          "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
        roleGroup: "care",
        roleType: "NV Chăm sóc thú cưng",
        employmentType: newAccEmployment,
        specialty: newAccSpecialty || "Chăm sóc thú cưng tổng quát",
        experience: "1 năm kinh nghiệm",
        rating: 5.0,
        reviewCount: 0,
        monthlyCases: 0,
        status: "active",
        phone: newAccPhone || "0900 000 000",
        email: newAccEmail,
        certificates: ["Hồ sơ chuyên môn đã xác minh thủ công khi cấp tài khoản"],
        scheduleShifts: [
          "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
        ],
        recentReviews: [],
      };
      setStaffList((prev) => [createdStaff, ...prev]);
      toast.success(
        `Đã cấp tài khoản NV Chăm sóc (Full-time) cho ${newAccName}!`
      );
    } else {
      toast.success(
        `Đã tạo tài khoản Nhà cung cấp cho đối tác: ${
          newSupplierCompany || newAccName
        }!`
      );
    }

    setNewAccName("");
    setNewAccEmail("");
    setNewAccPhone("");
    setNewAccSpecialty("");
    setNewSupplierCompany("");
  };

  return {
    activeTab,
    setActiveTab,
    staffList,
    selectedStaff,
    setSelectedStaff,
    expertStores,
    recLeaveReqs,
    salaries,
    todayIso,
    absenceRows,
    newAccName,
    setNewAccName,
    newAccEmail,
    setNewAccEmail,
    newAccPhone,
    setNewAccPhone,
    newAccType,
    setNewAccType,
    newAccEmployment,
    setNewAccEmployment,
    newAccSpecialty,
    setNewAccSpecialty,
    newSupplierCompany,
    setNewSupplierCompany,
    handleCreateAccount,
  };
}
