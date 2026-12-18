"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  ChevronUp,
  ConciergeBell,
  Loader2,
  LogOut,
  Scissors,
  Shield,
  Stethoscope,
  Truck,
  User,
  UserCheck,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { loginUser, logoutUser } from "@/services/animora/authApi";
import { ROUTES } from "@/constants/config.constant";
import { QUERY_KEYS } from "@/constants/query-keys.constant";

interface DevQuickAccount {
  id: string;
  label: string;
  sub: string;
  email: string;
  password: string;
  targetPath: string;
  badge?: string;
  group?: "expert";
  Icon: React.ComponentType<{ className?: string }>;
  activeCls: string;
  iconCls: string;
  checkCls: string;
  badgeCls?: string;
}

const PRIMARY_ACCOUNTS: readonly DevQuickAccount[] = [
  {
    id: "admin",
    label: "Admin",
    sub: "admin@animora.vn",
    email: "admin@animora.vn",
    password: "Admin@123",
    targetPath: ROUTES.ADMIN,
    Icon: Shield,
    activeCls:
      "bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/45 text-red-700 dark:text-red-200",
    iconCls: "bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-300",
    checkCls: "text-red-600 dark:text-red-400",
  },
  {
    id: "manager",
    label: "Manager",
    sub: "manager@animora.vn",
    email: "manager@animora.vn",
    password: "Manager@123",
    targetPath: ROUTES.MANAGER,
    Icon: UserCheck,
    activeCls:
      "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-400/45 text-indigo-700 dark:text-indigo-200",
    iconCls:
      "bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300",
    checkCls: "text-indigo-600 dark:text-indigo-400",
  },
  {
    id: "supplier",
    label: "Nhà cung cấp",
    sub: "supplier@animora.vn",
    email: "supplier@animora.vn",
    password: "Supplier@123",
    targetPath: "/supplier",
    Icon: Truck,
    activeCls:
      "bg-teal-50 dark:bg-teal-500/15 border-teal-200 dark:border-teal-400/45 text-teal-700 dark:text-teal-200",
    iconCls: "bg-teal-100 dark:bg-teal-500/20 text-teal-600 dark:text-teal-300",
    checkCls: "text-teal-600 dark:text-teal-400",
  },
];

const EXPERT_ACCOUNTS: readonly DevQuickAccount[] = [
  {
    id: "expert-vet",
    label: "Bác sĩ thú y",
    sub: "vet.thuy@animora.vn",
    email: "vet.thuy@animora.vn",
    password: "Vet@123",
    targetPath: ROUTES.EXPERT,
    group: "expert",
    Icon: Stethoscope,
    activeCls:
      "bg-cyan-50 dark:bg-cyan-500/15 border-cyan-200 dark:border-cyan-400/45 text-cyan-700 dark:text-cyan-200",
    iconCls: "bg-cyan-100 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300",
    checkCls: "text-cyan-600 dark:text-cyan-400",
    badgeCls:
      "bg-cyan-100/80 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300",
  },
  {
    id: "expert-spa",
    label: "NV Chăm sóc thú cưng",
    sub: "spa@animora.vn",
    email: "spa@animora.vn",
    password: "Spa@123",
    targetPath: ROUTES.EXPERT,
    group: "expert",
    Icon: Scissors,
    activeCls:
      "bg-[#6B1F2E]/10 dark:bg-[#FF8573]/15 border-[#6B1F2E]/30 dark:border-[#FF8573]/45 text-[#6B1F2E] dark:text-[#F4B6C2]",
    iconCls:
      "bg-[#6B1F2E]/10 dark:bg-[#FF8573]/20 text-[#6B1F2E] dark:text-[#FF8573]",
    checkCls: "text-[#6B1F2E] dark:text-[#FF8573]",
    badgeCls:
      "bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF8573]/20 dark:text-[#FF8573]",
  },
];

const SECONDARY_ACCOUNTS: readonly DevQuickAccount[] = [
  {
    id: "receptionist",
    label: "Lễ tân",
    sub: "receptionist@animora.vn",
    email: "receptionist@animora.vn",
    password: "Reception@123",
    targetPath: "/receptionist",
    Icon: ConciergeBell,
    activeCls:
      "bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/45 text-amber-700 dark:text-amber-200",
    iconCls:
      "bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300",
    checkCls: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "customer",
    label: "User",
    sub: "user@animora.vn",
    email: "user@animora.vn",
    password: "Customer@123",
    targetPath: ROUTES.HOME,
    Icon: User,
    activeCls:
      "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/45 text-emerald-700 dark:text-emerald-200",
    iconCls:
      "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300",
    checkCls: "text-emerald-600 dark:text-emerald-400",
  },
];

const INACTIVE_CARD_CLS =
  "bg-white dark:bg-[#222735]/80 hover:bg-neutral-50 dark:hover:bg-[#293042] border-neutral-200 dark:border-[#2E3548] text-neutral-800 dark:text-[#F4F5F8]";

/**
 * Dev Mode Role Switcher (chỉ hiển thị trong môi trường development).
 * Giữ nguyên giao diện Light/Dark dễ nhìn gốc, đồng thời gọi API thật
 * `POST /api/v1/auth/login` để nhận HttpOnly Cookie JWT từ SQL Server (`AnimoraDB`).
 */
export function DevRoleSwitcher() {
  const [isOpen, setIsOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const { currentUser } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  const handleSwitchAccount = async (account: DevQuickAccount) => {
    if (pendingId) return;
    setPendingId(account.id);
    try {
      await loginUser(account.email, account.password);
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.auth.all });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cart.all });
      window.dispatchEvent(new Event("animora_user_sync"));
      toast.success(`Đã đăng nhập ${account.label} (${account.email})`);
      setIsOpen(false);
      window.location.assign(account.targetPath);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? `Đăng nhập nhanh thất bại: ${err.message}`
          : "Không thể đăng nhập nhanh qua API Backend."
      );
      setPendingId(null);
    }
  };

  const handleLogout = async () => {
    if (pendingId) return;
    setPendingId("logout");
    try {
      await logoutUser();
    } catch {
      // Ignore network errors when clearing dev session
    }
    queryClient.setQueryData(QUERY_KEYS.auth.me, null);
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cart.all });
    window.dispatchEvent(new Event("animora_user_sync"));
    toast.info("Đã đăng xuất về trạng thái Khách (Guest)");
    setIsOpen(false);
    window.location.assign(ROUTES.HOME);
  };

  const roleBadgeConfig = (() => {
    switch (currentUser?.role) {
      case "admin":
        return { label: "Admin", pillClass: "bg-red-500 text-white" };
      case "manager":
        return { label: "Manager", pillClass: "bg-indigo-600 text-white" };
      case "receptionist":
        return { label: "Lễ tân", pillClass: "bg-amber-600 text-white" };
      case "vet":
        return { label: "Bác sĩ", pillClass: "bg-cyan-600 text-white" };
      case "care_staff":
        return { label: "NV Chăm sóc", pillClass: "bg-[#6B1F2E] text-white" };
      case "supplier":
        return { label: "Supplier", pillClass: "bg-teal-600 text-white" };
      case "owner":
        return { label: "User", pillClass: "bg-emerald-600 text-white" };
      default:
        return { label: "Khách", pillClass: "bg-neutral-600 text-white" };
    }
  })();

  const isAccountActive = (account: DevQuickAccount) => {
    if (!currentUser) return false;
    if (currentUser.email?.toLowerCase() === account.email.toLowerCase()) {
      return true;
    }
    if (account.id === "expert-vet" && currentUser.role === "vet") return true;
    if (account.id === "expert-spa" && currentUser.role === "care_staff") {
      return true;
    }
    if (account.id === "customer" && currentUser.role === "owner") return true;
    return currentUser.role === account.id;
  };

  const renderAccountButton = (account: DevQuickAccount) => {
    const { Icon } = account;
    const active = isAccountActive(account);
    const isLoading = pendingId === account.id;

    return (
      <button
        key={account.id}
        type="button"
        disabled={Boolean(pendingId)}
        onClick={() => void handleSwitchAccount(account)}
        className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-150 cursor-pointer disabled:opacity-60 ${
          active ? account.activeCls : INACTIVE_CARD_CLS
        }`}
      >
        <div className="flex items-center gap-2.5 text-left min-w-0">
          <span className={`p-1.5 rounded-lg shrink-0 ${account.iconCls}`}>
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Icon className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <div className="font-bold flex items-center gap-1.5">
              <span className="truncate">{account.label}</span>
              {account.badge && account.badgeCls && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide shrink-0 ${account.badgeCls}`}
                >
                  {account.badge}
                </span>
              )}
              {active && (
                <Check className={`w-3.5 h-3.5 shrink-0 ${account.checkCls}`} />
              )}
            </div>
            <div className="text-[10px] text-neutral-500 dark:text-[#A8B0C2] truncate">
              {account.sub}
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      ref={popoverRef}
      data-testid="dev-role-switcher"
      className={`fixed bottom-5 right-5 ${isOpen ? "z-[9999]" : "z-40"} flex flex-col items-end select-none font-sans`}
    >
      {/* Popover Menu (Expanded upwards) */}
      {isOpen && (
        <div className="mb-2.5 w-80 max-h-[calc(100vh-5.5rem)] overflow-y-auto scrollbar-thin bg-white/95 dark:bg-[#181C26]/95 backdrop-blur-md rounded-2xl border border-neutral-200 dark:border-[#2B3142] shadow-2xl p-3 transition-all duration-200 animate-in fade-in slide-in-from-bottom-2">
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-[#2B3142]">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[#FF7F6B]/15 text-[#FF7F6B]">
                <Wrench className="w-4 h-4" />
              </span>
              <div>
                <h4 className="text-sm font-bold text-neutral-900 dark:text-[#F4F5F8] leading-tight">
                  Dev Mode Role Switcher
                </h4>
                <p className="text-[11px] text-neutral-500 dark:text-[#9CA3B4]">
                  Đăng nhập nhanh 1-click (API thật)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng Dev Mode"
              className="p-1 rounded-full text-neutral-400 dark:text-[#9CA3B4] hover:text-neutral-600 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#222735] cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Role Switcher Actions */}
          <div className="mt-2 space-y-1.5">
            {PRIMARY_ACCOUNTS.map(renderAccountButton)}

            <div className="pt-1 pb-0.5 space-y-1.5">
              <div className="px-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-[#9CA3B4]">
                <span>Cổng Chuyên viên (/expert)</span>
              </div>
              {EXPERT_ACCOUNTS.map(renderAccountButton)}
            </div>

            {SECONDARY_ACCOUNTS.map(renderAccountButton)}

            {currentUser && (
              <button
                type="button"
                disabled={Boolean(pendingId)}
                onClick={() => void handleLogout()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-[#C5CBD8] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 border border-transparent dark:border-[#2B3142]/70 transition-all cursor-pointer disabled:opacity-60"
              >
                {pendingId === "logout" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
                <span>Đăng xuất về Khách (Guest)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Floating Pill Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        title="Bấm để mở công cụ chuyển đổi nhanh vai trò Dev Mode"
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all duration-200 border shadow-lg hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#FF7F6B] cursor-pointer bg-white/95 dark:bg-[#181C26]/95 backdrop-blur-md border-neutral-200 dark:border-[#2B3142] text-neutral-800 dark:text-[#F4F5F8]"
      >
        <Wrench className="w-3.5 h-3.5 text-[#FF7F6B]" />
        <span>Dev Mode</span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${roleBadgeConfig.pillClass}`}
        >
          {roleBadgeConfig.label}
        </span>
        <ChevronUp
          className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
    </div>
  );
}
