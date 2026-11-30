"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Download,
  FileSearch,
  Filter,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Plus,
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
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import { triggerTextDownload } from "@/utils/downloadFile";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import { loadReceptionistBookings } from "@/data/receptionistOpsData";
import {
  MANAGER_STORAGE_KEYS,
  SEED_PURCHASE_ORDERS,
  type PurchaseOrder,
} from "@/data/managerOpsData";
import {
  SUPPLIER_PROFILES_STORAGE_KEY,
  SUPPLIER_SYNC_EVENT,
  SEED_SUPPLIER_PROFILES,
  type SupplierProfile,
} from "@/data/supplierPortalData";
import {
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  readCustomerLockMetaMap,
} from "@/utils/clinicalSync";
import type { UserAccount } from "@/types/animora.type";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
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
  ADMIN_USERS_STORAGE_KEY,
  ADMIN_USERS_SYNC_EVENT,
  INTERNAL_STAFF_ROLES,
  ROLE_META_V15,
  USER_ACCOUNT_AUDIT_SYNC_EVENT,
  VALID_V15_SYSTEM_ROLES,
  buildUnifiedSystemUsers,
  buildUsersListCsv,
  changeSystemAccountRoleWithAudit,
  provisionNewSystemAccount,
  readUserAccountAuditLogs,
  resetSystemAccountPasswordWithAudit,
  toggleSystemAccountLockWithAudit,
  type NewAccountFormInput,
  type SystemRole,
  type SystemUserAccount,
  type UserAccountAuditLogEntry,
} from "@/utils/userAccountPolicy";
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

export default function AdminUsersPage() {
  const [users, setUsers] = useState<SystemUserAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<UserAccountAuditLogEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "locked">("all");
  const [quickFilter, setQuickFilter] = useState<UserKpiQuickFilter>("all");

  // Modals & Drawers
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<SystemUserAccount | null>(null);
  const [lockTarget, setLockTarget] = useState<SystemUserAccount | null>(null);
  const [roleTarget, setRoleTarget] = useState<SystemUserAccount | null>(null);
  const [resetTarget, setResetTarget] = useState<SystemUserAccount | null>(null);

  const loadSyncedUsers = useCallback(() => {
    const rawStored = safeGetStorage<SystemUserAccount[]>(
      ADMIN_USERS_STORAGE_KEY,
      []
    );
    const webUsers = safeGetStorage<UserAccount[]>("animora_users_v2", []);
    const supplierProfiles = safeGetStorage<SupplierProfile[]>(
      SUPPLIER_PROFILES_STORAGE_KEY,
      SEED_SUPPLIER_PROFILES
    );
    const lockMap = readCustomerLockMetaMap();

    const unified = buildUnifiedSystemUsers({
      storedAdminUsers: rawStored,
      webUsers,
      supplierProfiles,
      customerLockMetaMap: lockMap,
    });
    safeSetStorage(ADMIN_USERS_STORAGE_KEY, unified);
    setUsers(unified);
    setAuditLogs(readUserAccountAuditLogs());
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
      loadSyncedUsers();
    });

    const handleSync = () => {
      if (!cancelled) loadSyncedUsers();
    };
    window.addEventListener(ADMIN_USERS_SYNC_EVENT, handleSync);
    window.addEventListener(USER_ACCOUNT_AUDIT_SYNC_EVENT, handleSync);
    window.addEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, handleSync);
    window.addEventListener(SUPPLIER_SYNC_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      cancelled = true;
      window.removeEventListener(ADMIN_USERS_SYNC_EVENT, handleSync);
      window.removeEventListener(USER_ACCOUNT_AUDIT_SYNC_EVENT, handleSync);
      window.removeEventListener(CUSTOMER_DIRECTORY_SYNC_EVENT, handleSync);
      window.removeEventListener(SUPPLIER_SYNC_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [loadSyncedUsers]);

  const currentActor = useMemo(() => {
    if (typeof window === "undefined") {
      return { id: "admin-root", email: "admin@animora.vn", name: "Animora Administrator" };
    }
    const cur = safeGetStorage<UserAccount | null>("animora_current_user", null);
    return {
      id: cur?.id || "admin-root",
      email: cur?.email || "admin@animora.vn",
      name: cur?.fullName || "Animora Administrator",
    };
  }, []);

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

  const handleProvisionAccount = (input: NewAccountFormInput) => {
    const res = provisionNewSystemAccount({
      input,
      existingUsers: users,
      actorId: currentActor.id,
      actorName: currentActor.name,
    });
    if (!res.ok) return res;
    if (res.updatedUsers) setUsers(res.updatedUsers);
    setAuditLogs(readUserAccountAuditLogs());
    toast.success(
      input.role === "supplier"
        ? `Đã cấp tài khoản Nhà cung cấp ${res.account?.fullName} & đồng bộ Cổng NCC!`
        : `Đã cấp tài khoản ${ROLE_META_V15[input.role].label} cho ${res.account?.fullName} & khởi tạo hồ sơ liên cổng!`
    );
    return { ok: true };
  };

  const handleConfirmLock = (target: SystemUserAccount, reason: string) => {
    const liveBookings = loadReceptionistBookings() as unknown as ExtendedBooking[];
    const livePos = safeGetStorage<PurchaseOrder[]>(
      MANAGER_STORAGE_KEYS.purchaseOrders,
      SEED_PURCHASE_ORDERS
    );
    const res = toggleSystemAccountLockWithAudit({
      target,
      allUsers: users,
      reason,
      actorId: currentActor.id,
      actorEmail: currentActor.email,
      actorName: currentActor.name,
      bookings: liveBookings,
      purchaseOrders: livePos,
    });
    if (!res.ok) return res;
    if (res.updatedUsers) setUsers(res.updatedUsers);
    setAuditLogs(readUserAccountAuditLogs());
    toast.success(
      res.nextStatus === "locked"
        ? `Đã khóa tài khoản ${target.fullName} & lưu Audit Log!`
        : `Đã mở khóa tài khoản ${target.fullName} & lưu Audit Log!`
    );
    return { ok: true };
  };

  const handleConfirmRole = (
    target: SystemUserAccount,
    newRole: SystemRole,
    reason: string
  ) => {
    const liveBookings = loadReceptionistBookings() as unknown as ExtendedBooking[];
    const livePos = safeGetStorage<PurchaseOrder[]>(
      MANAGER_STORAGE_KEYS.purchaseOrders,
      SEED_PURCHASE_ORDERS
    );
    const res = changeSystemAccountRoleWithAudit({
      target,
      newRole,
      allUsers: users,
      reason,
      actorId: currentActor.id,
      actorEmail: currentActor.email,
      actorName: currentActor.name,
      bookings: liveBookings,
      purchaseOrders: livePos,
    });
    if (!res.ok) return res;
    if (res.updatedUsers) setUsers(res.updatedUsers);
    setAuditLogs(readUserAccountAuditLogs());
    toast.success(
      `Đã cập nhật vai trò của ${target.fullName} sang ${ROLE_META_V15[newRole].label}!`
    );
    return { ok: true };
  };

  const handleConfirmResetPassword = (
    target: SystemUserAccount,
    newPassword: string,
    reason: string
  ) => {
    const res = resetSystemAccountPasswordWithAudit({
      target,
      newPassword,
      reason,
      actorId: currentActor.id,
      actorName: currentActor.name,
    });
    if (!res.ok) return res;
    setAuditLogs(readUserAccountAuditLogs());
    toast.success(
      `Đã đặt lại mật khẩu tạm cho ${target.email} & lưu Audit Log (đã ẩn giá trị mật khẩu).`
    );
    return { ok: true };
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
            Quản trị chuẩn 7 vai trò hệ thống: Khách hàng (KH), Bác sĩ thú y (BS), NV Chăm sóc (NVCS), Lễ tân (LT), Quản lý (QL), Admin (AD) &amp; Nhà cung cấp (SUP).
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-2 shrink-0">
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

      {/* 2. 4 Thẻ KPI bấm lọc 1 hàng ngang (lg:grid-cols-4) */}
      <UserKpiStrip
        stats={kpiStats}
        activeQuickFilter={quickFilter}
        onSelectQuickFilter={handleSelectQuickFilter}
      />

      {/* 3. Thanh lọc gọn 1 hàng */}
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
              placeholder="Tìm tên, email, SĐT (+84/dấu cách), mã NCC, CCHN..."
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

      {/* 4. Bảng tài khoản (5 dòng/trang, bấm dòng mở Drawer Chi tiết 2 Tab) */}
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
            {filteredUsers.length === 0 ? (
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
                            {u.licenseNumber && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                                {u.licenseNumber}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                            <Mail className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span className="truncate">{u.email}</span>
                          </div>
                          {u.status === "locked" && u.lockedReason && (
                            <div className="text-[10px] text-rose-600 dark:text-rose-400 font-medium truncate max-w-xs">
                              Lý do khóa: {u.lockedReason}
                            </div>
                          )}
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
                        {u.role !== "admin" && u.role !== "manager" && !isSelf && (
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
                          title="Đặt lại mật khẩu an toàn (có Audit Log)"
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

      {/* Modal Cấp tài khoản Đa vai trò */}
      <CreateAccountDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSubmitAccount={handleProvisionAccount}
      />

      {/* 3 Modal xác nhận hành động (Khóa/Mở, Đổi vai trò, Reset mật khẩu) */}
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

      {/* Drawer Chi tiết Tài khoản 2 Tab (Hồ sơ & Quyền hạn RBAC) */}
      <UserDetailDrawer
        user={detailUser}
        onClose={() => setDetailUser(null)}
        auditLogs={auditLogs}
      />

      {/* Drawer Nhật ký Audit Log Tài khoản & Phân quyền (5 nhóm + Xuất CSV) */}
      <UserAuditLogDrawer
        open={isAuditOpen}
        onOpenChange={setIsAuditOpen}
        logs={auditLogs}
      />
    </div>
  );
}
