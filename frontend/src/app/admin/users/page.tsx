"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  Download,
  FileSearch,
  Filter,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Shield,
  ShieldCheck,
  Stethoscope,
  Unlock,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import { triggerTextDownload } from "@/utils/downloadFile";
import {
  formatAuditActionLabel,
  formatAuditDiffPair,
  safeParseAuditJson,
} from "@/utils/auditLogFormatter";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import {
  createAdminUserApi,
  fetchAdminAuditLogsApi,
  fetchAdminUsersApi,
  resetAdminUserPasswordApi,
  updateAdminUserApi,
  updateAdminUserStatusApi,
  type AdminAuditLogRow,
  type AdminUserRow,
} from "@/services/animora/adminApi";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
  INTERNAL_STAFF_ROLES,
  ROLE_META_V15,
  VALID_V15_SYSTEM_ROLES,
  buildUsersListCsv,
  type NewAccountFormInput,
  type SystemRole,
  type SystemUserAccount,
  type UserAccountAuditLogEntry,
  type UserAuditCategory,
} from "@/policies/userAccountPolicy";
import {
  UserKpiStrip,
  type UserKpiQuickFilter,
  type UserKpiStats,
} from "@/components/admin/users/UserKpiStrip";
import { CreateAccountDialog } from "@/components/admin/users/CreateAccountDialog";
import { AccountActionModals } from "@/components/admin/users/AccountActionModals";
import { UserDetailDrawer } from "@/components/admin/users/UserDetailDrawer";
import { UserAuditLogDrawer } from "@/components/admin/users/UserAuditLogDrawer";

const ROLE_VISUALS: Record<
  SystemRole,
  { badgeClass: string; avatarClass: string; Icon: React.ElementType }
> = {
  admin: {
    badgeClass:
      "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-900",
    avatarClass: "bg-red-500 text-white",
    Icon: Shield,
  },
  manager: {
    badgeClass:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900",
    avatarClass: "bg-indigo-600 text-white",
    Icon: UserCheck,
  },
  vet: {
    badgeClass:
      "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-900",
    avatarClass: "bg-sky-600 text-white",
    Icon: Stethoscope,
  },
  care_staff: {
    badgeClass:
      "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-900",
    avatarClass: "bg-amber-600 text-white",
    Icon: Scissors,
  },
  receptionist: {
    badgeClass:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900",
    avatarClass: "bg-rose-600 text-white",
    Icon: UserCheck,
  },
  user: {
    badgeClass:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900",
    avatarClass: "bg-[#6B1F2E] text-white",
    Icon: Users,
  },
  supplier: {
    badgeClass:
      "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-900",
    avatarClass: "bg-purple-600 text-white",
    Icon: Building2,
  },
};

function sqlRoleToSystemRole(code: string): SystemRole {
  switch (String(code || "").toUpperCase()) {
    case "AD":
      return "admin";
    case "QL":
      return "manager";
    case "BS":
      return "vet";
    case "NVCS":
      return "care_staff";
    case "LT":
      return "receptionist";
    case "SUP":
      return "supplier";
    default:
      return "user";
  }
}

function systemRoleToSqlRole(
  role: SystemRole
): "KH" | "BS" | "NVCS" | "LT" | "QL" | "AD" | "SUP" {
  switch (role) {
    case "admin":
      return "AD";
    case "manager":
      return "QL";
    case "vet":
      return "BS";
    case "care_staff":
      return "NVCS";
    case "receptionist":
      return "LT";
    case "supplier":
      return "SUP";
    default:
      return "KH";
  }
}

function mapAdminUserRow(row: AdminUserRow): SystemUserAccount {
  const role = sqlRoleToSystemRole(row.role_code);
  const status: "active" | "locked" =
    String(row.account_status || "").toUpperCase() === "LOCKED"
      ? "locked"
      : "active";
  const specStr = row.specialization || "";
  const parsedLicenseMatch = specStr.match(/(CCHN-[A-Z0-9-]+)/i);
  const licenseNumber = row.license_number || parsedLicenseMatch?.[1] || undefined;
  return {
    id: String(row.user_id),
    fullName: row.full_name || row.user_code,
    email: row.email || `${row.user_code.toLowerCase()}@walkin.animora.local`,
    phone: row.phone_number || undefined,
    role,
    status,
    createdAt: (row.created_at || "").slice(0, 10),
    source: row.is_walk_in ? "walk_in_upgraded" : "system",
    supplierCode: row.supplier_code || undefined,
    specialty: row.specialization || undefined,
    licenseNumber,
    licenseVerifiedExternally: Boolean(row.license_verified || licenseNumber),
    linkedStaffId: row.staff_code || undefined,
    baseSalary:
      row.current_salary !== null && row.current_salary !== undefined
        ? Number(row.current_salary)
        : undefined,
  };
}

function mapAuditCategory(actionType: string): UserAuditCategory {
  const a = String(actionType || "").toUpperCase();
  if (a.includes("CREATE")) return "create_account";
  if (a.includes("LOCK") || a.includes("STATUS")) return "account_lock";
  if (a.includes("ROLE")) return "role_change";
  if (a.includes("PASSWORD")) return "reset_password";
  return "profile_sync";
}

function mapAdminAuditLogRow(
  row: AdminAuditLogRow,
  usersById: Map<string, SystemUserAccount>
): UserAccountAuditLogEntry {
  const oldObj = safeParseAuditJson(row.old_values);
  const newObj = safeParseAuditJson(row.new_values);
  const eid = String(row.entity_id || "").trim();
  const matchedUser = usersById.get(eid);

  const extractedName = String(
    matchedUser?.fullName ??
      newObj?.fullName ??
      newObj?.full_name ??
      oldObj?.fullName ??
      oldObj?.full_name ??
      ""
  ).trim();
  const extractedEmail = String(
    matchedUser?.email ?? newObj?.email ?? oldObj?.email ?? ""
  ).trim();

  const { before, after } = formatAuditDiffPair(row.old_values, row.new_values, {
    entityName: row.entity_name,
    entityId: row.entity_id,
    actionType: row.action_type,
  });

  const isCreate = String(row.action_type || "").toUpperCase().includes("CREATE");

  return {
    id: String(row.audit_log_id),
    category: mapAuditCategory(row.action_type),
    actionLabel: formatAuditActionLabel(row.action_type, oldObj, newObj),
    actorId: String(row.actor_user_id ?? "system"),
    actorName: row.actor_name || row.actor_role || "Admin",
    targetUserId: eid,
    targetUserName: extractedName || `Tài khoản #${eid}`,
    targetEmail: extractedEmail,
    beforeState: isCreate && before === "—" ? "Chưa có tài khoản" : before,
    afterState: after,
    reason: row.reason || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export default function AdminUsersPage() {
  const { currentUser: authUser } = useAuth();
  const [users, setUsers] = useState<SystemUserAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<UserAccountAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "locked">("all");
  const [quickFilter, setQuickFilter] = useState<UserKpiQuickFilter>("all");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<SystemUserAccount | null>(null);
  const [lockTarget, setLockTarget] = useState<SystemUserAccount | null>(null);
  const [roleTarget, setRoleTarget] = useState<SystemUserAccount | null>(null);
  const [resetTarget, setResetTarget] = useState<SystemUserAccount | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userRes, logRes] = await Promise.all([
        fetchAdminUsersApi({ limit: 200 }),
        fetchAdminAuditLogsApi({ limit: 100 }),
      ]);
      const mappedUsers = (userRes.users || []).map(mapAdminUserRow);
      const usersById = new Map<string, SystemUserAccount>(
        mappedUsers.map((u) => [u.id, u])
      );
      const userAccountLogs = (logRes.logs || []).filter((log) => {
        const ent = String(log.entity_name || "").toLowerCase();
        const act = String(log.action_type || "").toUpperCase();
        return (
          ent.includes("user") ||
          act.includes("USER") ||
          act.includes("PASSWORD") ||
          act.includes("ROLE")
        );
      });
      setUsers(mappedUsers);
      setAuditLogs(
        userAccountLogs.map((row) => mapAdminAuditLogRow(row, usersById))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách người dùng từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const params = new URLSearchParams(window.location.search);
      const qRole = params.get("role");
      const qStatus = params.get("status");
      const qText = params.get("q");
      if (qRole && (VALID_V15_SYSTEM_ROLES as readonly string[]).includes(qRole)) {
        setSelectedRoleFilter(qRole);
      }
      if (qStatus === "active" || qStatus === "locked") {
        setStatusFilter(qStatus);
        if (qStatus === "locked") setQuickFilter("locked");
      }
      if (qText) setSearchQuery(qText);
      void loadData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const currentActor = useMemo(() => {
    return {
      id: authUser?.id || "",
      email: authUser?.email || "admin@animora.vn",
      name: authUser?.fullName || "Animora Administrator",
    };
  }, [authUser]);

  const kpiStats: UserKpiStats = useMemo(() => {
    const internalCount = users.filter((u) =>
      INTERNAL_STAFF_ROLES.includes(u.role)
    ).length;
    const vetAndCareCount = users.filter(
      (u) => u.role === "vet" || u.role === "care_staff"
    ).length;
    const externalCount = users.filter(
      (u) => u.role === "user" || u.role === "supplier"
    ).length;
    const supplierCount = users.filter((u) => u.role === "supplier").length;
    const lockedCount = users.filter((u) => u.status === "locked").length;
    return {
      total: users.length,
      active: users.length - lockedCount,
      internalCount,
      vetAndCareCount,
      externalCount,
      supplierCount,
      lockedCount,
    };
  }, [users]);

  const handleSelectQuickFilter = (next: UserKpiQuickFilter) => {
    setQuickFilter(next);
    setSelectedRoleFilter("all");
    setStatusFilter(next === "locked" ? "locked" : "all");
    setCurrentPage(1);
  };

  const filteredUsers = useMemo(() => {
    const qRaw = searchQuery.trim();
    const q = qRaw.toLowerCase();
    const qPhoneNorm = normalizeVietnamPhone(qRaw);
    const qDigits = qRaw.replace(/\D/g, "");

    return users.filter((u) => {
      if (quickFilter === "internal" && !INTERNAL_STAFF_ROLES.includes(u.role)) {
        return false;
      }
      if (
        quickFilter === "external" &&
        u.role !== "user" &&
        u.role !== "supplier"
      ) {
        return false;
      }
      if (quickFilter === "locked" && u.status !== "locked") {
        return false;
      }
      if (selectedRoleFilter !== "all" && u.role !== selectedRoleFilter) {
        return false;
      }
      if (statusFilter !== "all" && u.status !== statusFilter) {
        return false;
      }
      if (!q) return true;

      const uPhoneNorm = normalizeVietnamPhone(u.phone || "");
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.supplierCode && u.supplierCode.toLowerCase().includes(q)) ||
        (u.licenseNumber && u.licenseNumber.toLowerCase().includes(q)) ||
        (qPhoneNorm.length >= 6 && uPhoneNorm.includes(qPhoneNorm)) ||
        (qDigits.length >= 4 && uPhoneNorm.includes(qDigits))
      );
    });
  }, [users, quickFilter, selectedRoleFilter, statusFilter, searchQuery]);

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedUsers,
  } = usePagination(filteredUsers, 5);

  const handleProvisionAccount = async (input: NewAccountFormInput) => {
    if (!input.fullName.trim()) {
      return { ok: false, error: "Vui lòng nhập họ tên / tên đối tác.", field: "fullName" as const };
    }
    if (!input.email.trim()) {
      return { ok: false, error: "Vui lòng nhập email đăng nhập.", field: "email" as const };
    }
    const rawPhoneDigits = (input.phone || "").trim().replace(/[\s.-]/g, "");
    const normalizedPhone = normalizeVietnamPhone(rawPhoneDigits) || rawPhoneDigits;
    if (!/^(0|\+84)[235789]\d{8,9}$/.test(normalizedPhone)) {
      return {
        ok: false,
        error: "Vui lòng nhập số điện thoại Việt Nam hợp lệ (10 số di động hoặc số bàn 02x...).",
        field: "phone" as const,
      };
    }
    if (input.role === "vet" && (!input.licenseNumber?.trim() || !input.licenseVerifiedExternally)) {
      return {
        ok: false,
        error: "Bác sĩ thú y bắt buộc nhập số CCHN và xác nhận đã xác minh bản gốc thủ công.",
        field: "licenseNumber" as const,
      };
    }

    try {
      const roleCode = systemRoleToSqlRole(input.role);
      const cleanLicense = input.licenseNumber?.trim().toUpperCase() || undefined;
      const created = await createAdminUserApi({
        fullName: input.fullName.trim(),
        email: input.email.trim().toLowerCase(),
        phoneNumber: normalizedPhone,
        password: input.password || "Animora@123",
        roleCode,
        specialization:
          input.role === "vet"
            ? [input.specialty?.trim(), cleanLicense ? `(${cleanLicense})` : ""]
                .filter(Boolean)
                .join(" ") || undefined
            : input.specialty?.trim() || undefined,
        licenseNumber: input.role === "vet" ? cleanLicense : undefined,
        licenseVerifiedExternally:
          input.role === "vet" ? Boolean(input.licenseVerifiedExternally) : undefined,
        currentSalary:
          input.role === "vet" ||
          input.role === "care_staff" ||
          input.role === "receptionist"
            ? input.baseSalary || 10000000
            : undefined,
        supplierName: input.role === "supplier" ? input.fullName.trim() : undefined,
        supplierCode:
          input.role === "supplier" && input.supplierCode?.trim()
            ? input.supplierCode.trim().toUpperCase()
            : undefined,
      });
      toast.success(
        `Đã cấp tài khoản ${ROLE_META_V15[input.role].label} cho ${created.full_name}!`
      );
      await loadData();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Không thể cấp tài khoản mới.",
      };
    }
  };

  const handleConfirmLock = async (target: SystemUserAccount, reason: string) => {
    if (reason.trim().length < 5) {
      return { ok: false, error: "Lý do bắt buộc phải từ 5 ký tự trở lên." };
    }
    try {
      const nextStatus = target.status === "active" ? "LOCKED" : "ACTIVE";
      await updateAdminUserStatusApi(target.id, {
        accountStatus: nextStatus,
        reason: reason.trim(),
      });
      toast.success(
        nextStatus === "LOCKED"
          ? `Đã khóa tài khoản ${target.fullName} & ghi Audit Log!`
          : `Đã mở khóa tài khoản ${target.fullName} & ghi Audit Log!`
      );
      await loadData();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Không thể cập nhật trạng thái tài khoản.",
      };
    }
  };

  const handleConfirmRole = async (
    target: SystemUserAccount,
    newRole: SystemRole,
    reason: string
  ) => {
    if (reason.trim().length < 5) {
      return { ok: false, error: "Lý do đổi vai trò bắt buộc từ 5 ký tự trở lên." };
    }
    try {
      await updateAdminUserApi(target.id, {
        roleCode: systemRoleToSqlRole(newRole),
        reason: reason.trim(),
      });
      toast.success(
        `Đã cập nhật vai trò của ${target.fullName} sang ${ROLE_META_V15[newRole].label}!`
      );
      await loadData();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Không thể đổi vai trò người dùng.",
      };
    }
  };

  const handleConfirmResetPassword = async (
    target: SystemUserAccount,
    newPassword: string,
    reason: string
  ) => {
    const cleanPwd = newPassword.trim();
    if (cleanPwd.length < 6) {
      return { ok: false, error: "Mật khẩu tạm mới bắt buộc phải từ 6 ký tự trở lên." };
    }
    if (reason.trim().length < 5) {
      return { ok: false, error: "Vui lòng nhập lý do đặt lại mật khẩu (≥ 5 ký tự)." };
    }
    try {
      await resetAdminUserPasswordApi(target.id, {
        newPassword: cleanPwd,
        reason: reason.trim(),
      });
      toast.success(
        `Đã đặt lại mật khẩu (bcrypt) & thu hồi phiên đăng nhập cũ cho ${target.email}!`
      );
      await loadData();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Không thể đặt lại mật khẩu tài khoản.",
      };
    }
  };

  const handleExportUsersCsv = () => {
    if (filteredUsers.length === 0) {
      toast.info("Không có tài khoản nào phù hợp để xuất CSV.");
      return;
    }
    const csv = buildUsersListCsv(filteredUsers);
    const filename = `animora_tai_khoan_he_thong_${getTodayLocalIso()}.csv`;
    triggerTextDownload(filename, csv, "text/csv;charset=utf-8");
    toast.success(`Đã xuất ${filteredUsers.length} tài khoản ra file ${filename}`);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* 1. Header chuẩn Portal */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
              <Users className="w-6 h-6 shrink-0 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Người Dùng &amp; Phân Quyền Hệ Thống</span>
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Admin · Độc quyền Phân quyền</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Quản trị trực tiếp 7 vai trò trên SQL Server: Khách hàng (KH), Bác sĩ thú y (BS), NV Chăm sóc (NVCS), Lễ tân (LT), Quản lý (QL), Admin (AD) &amp; Nhà cung cấp (SUP).
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="p-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground cursor-pointer transition-colors"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsAuditOpen(true)}
            className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FileSearch className="w-4 h-4 shrink-0 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Nhật ký ({auditLogs.length})</span>
          </button>

          <button
            type="button"
            onClick={handleExportUsersCsv}
            className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Xuất CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2.5 rounded-2xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer shadow-md"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Cấp tài khoản</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 2. KPI */}
      <UserKpiStrip
        stats={kpiStats}
        activeQuickFilter={quickFilter}
        onSelectQuickFilter={handleSelectQuickFilter}
      />

      {/* 3. Thanh lọc */}
      <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm tên, email, SĐT, mã NCC..."
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
            />
          </div>

          <Select
            value={selectedRoleFilter}
            onValueChange={(val) => {
              if (val) {
                setSelectedRoleFilter(val);
                setQuickFilter("all");
                setCurrentPage(1);
              }
            }}
            items={{
              all: "Tất cả 7 vai trò",
              ...Object.fromEntries(
                VALID_V15_SYSTEM_ROLES.map((r) => [r, ROLE_META_V15[r].label])
              ),
            }}
          >
            <SelectTrigger className="w-full sm:w-[205px] h-9 rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <div className="flex items-center gap-2 truncate">
                <Filter className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <SelectValue />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả 7 vai trò</SelectItem>
              {VALID_V15_SYSTEM_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_META_V15[r].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val === "all" || val === "active" || val === "locked") {
                setStatusFilter(val);
                if (val === "locked") setQuickFilter("locked");
                else if (quickFilter === "locked") setQuickFilter("all");
                setCurrentPage(1);
              }
            }}
            items={{
              all: "Mọi trạng thái",
              active: "Đang hoạt động",
              locked: "Đã khóa",
            }}
          >
            <SelectTrigger className="w-full sm:w-[165px] h-9 rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi trạng thái</SelectItem>
              <SelectItem value="active">Đang hoạt động</SelectItem>
              <SelectItem value="locked">Đã khóa</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="text-xs text-zinc-500 shrink-0">
          Hiển thị <strong>{filteredUsers.length}</strong> / {users.length} tài khoản
        </div>
      </div>

      {/* 4. Bảng tài khoản */}
      <div className="rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
        <Table className="w-full text-left text-xs">
          <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200/80 dark:border-border">
            <TableRow className="hover:bg-transparent border-zinc-200/80 dark:border-border">
              <TableHead className="py-3 px-4 text-zinc-500 dark:text-muted-foreground font-bold uppercase tracking-wider text-[11px]">
                Tài Khoản / Định Danh
              </TableHead>
              <TableHead className="py-3 px-4 text-zinc-500 dark:text-muted-foreground font-bold uppercase tracking-wider text-[11px]">
                Số Điện Thoại
              </TableHead>
              <TableHead className="py-3 px-4 text-center text-zinc-500 dark:text-muted-foreground font-bold uppercase tracking-wider text-[11px]">
                Vai Trò
              </TableHead>
              <TableHead className="py-3 px-4 text-center text-zinc-500 dark:text-muted-foreground font-bold uppercase tracking-wider text-[11px]">
                Trạng Thái
              </TableHead>
              <TableHead className="py-3 px-4 text-zinc-500 dark:text-muted-foreground font-bold uppercase tracking-wider text-[11px]">
                Ngày Tạo
              </TableHead>
              <TableHead className="py-3 px-4 text-center text-zinc-500 dark:text-muted-foreground font-bold uppercase tracking-wider text-[11px]">
                Thao Tác Admin
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-100 dark:divide-border">
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-zinc-400">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
                    Đang tải danh sách tài khoản từ SQL Server...
                  </span>
                </TableCell>
              </TableRow>
            ) : filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-zinc-400">
                  Không tìm thấy tài khoản nào phù hợp với bộ lọc hiện tại.
                </TableCell>
              </TableRow>
            ) : (
              paginatedUsers.map((u) => {
                const roleMeta = ROLE_META_V15[u.role];
                const vis = ROLE_VISUALS[u.role];
                const RoleIcon = vis.Icon;
                const isSelf =
                  u.id === currentActor.id ||
                  u.email.toLowerCase() === currentActor.email.toLowerCase();

                return (
                  <TableRow
                    key={u.id}
                    onClick={() => setDetailUser(u)}
                    className="hover:bg-zinc-50/80 dark:hover:bg-muted/40 border-zinc-100 dark:border-border transition-colors cursor-pointer"
                  >
                    <TableCell className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${vis.avatarClass}`}
                        >
                          {u.fullName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-zinc-800 dark:text-foreground flex items-center gap-1.5 flex-wrap">
                            <span>{u.fullName}</span>
                            {u.supplierCode && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                                {u.supplierCode}
                              </span>
                            )}
                            {u.linkedStaffId && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                                {u.linkedStaffId}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                            <Mail className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span className="truncate">{u.email}</span>
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-zinc-600 dark:text-foreground/80 whitespace-nowrap">
                      {u.phone ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          <Phone className="w-3 h-3 text-zinc-400" />
                          {u.phone}
                        </span>
                      ) : (
                        <span className="text-zinc-400 italic">Chưa cập nhật</span>
                      )}
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${vis.badgeClass}`}
                      >
                        <RoleIcon className="w-3 h-3" />
                        <span>{roleMeta.label}</span>
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          u.status === "active"
                            ? "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900"
                            : "text-red-700 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.status === "active" ? "bg-emerald-500" : "bg-red-500"
                          }`}
                        />
                        {u.status === "active" ? "Đang hoạt động" : "Đã khóa"}
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-zinc-400 text-[11px] font-mono whitespace-nowrap">
                      {formatDateDdMmYyyy(u.createdAt)}
                    </TableCell>

                    <TableCell
                      className="py-3.5 px-4 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-center gap-1.5">
                        {u.role !== "admin" &&
                          u.role !== "manager" &&
                          u.role !== "user" &&
                          !isSelf && (
                          <button
                            type="button"
                            onClick={() => setRoleTarget(u)}
                            title="Đổi phân quyền người dùng (có Guard & Lý do)"
                            className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted text-[11px] font-bold text-zinc-700 dark:text-foreground cursor-pointer transition-colors"
                          >
                            Đổi vai trò
                          </button>
                        )}

                        {!isSelf && u.role !== "admin" && (
                          <button
                            type="button"
                            onClick={() => setLockTarget(u)}
                            title={
                              u.status === "active"
                                ? "Khóa tài khoản (bắt buộc lý do)"
                                : "Mở khóa tài khoản (bắt buộc lý do)"
                            }
                            className={`p-1.5 rounded-lg border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer ${
                              u.status === "locked"
                                ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"
                                : "text-zinc-500"
                            }`}
                          >
                            {u.status === "active" ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setResetTarget(u)}
                          title="Gửi yêu cầu đặt lại mật khẩu an toàn"
                          className="p-1.5 rounded-lg border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted text-zinc-500 cursor-pointer transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          tone="manager"
          className="px-4 pb-4 mt-0"
        />
      </div>

      <CreateAccountDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSubmitAccount={handleProvisionAccount}
      />

      <AccountActionModals
        lockTarget={lockTarget}
        onCloseLock={() => setLockTarget(null)}
        onConfirmLock={handleConfirmLock}
        roleTarget={roleTarget}
        onCloseRole={() => setRoleTarget(null)}
        onConfirmRole={handleConfirmRole}
        resetTarget={resetTarget}
        onCloseReset={() => setResetTarget(null)}
        onConfirmReset={handleConfirmResetPassword}
      />

      <UserDetailDrawer
        user={detailUser}
        onClose={() => setDetailUser(null)}
        auditLogs={auditLogs}
      />

      <UserAuditLogDrawer
        open={isAuditOpen}
        onOpenChange={setIsAuditOpen}
        logs={auditLogs}
      />
    </div>
  );
}
