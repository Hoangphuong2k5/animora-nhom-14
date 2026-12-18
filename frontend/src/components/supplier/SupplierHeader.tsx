"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  ClipboardCheck,
  Package,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { devLogoutAction } from "@/actions/auth.action";
import { ROUTES } from "@/constants/config.constant";
import { PortalHeader, PortalUserMenu } from "@/components/shared/portal";
import {
  fetchSupplierProfileApi,
  type SupplierProfileRow,
} from "@/services/animora/supplierApi";

export default function SupplierHeader() {
  const router = useRouter();
  const [profile, setProfile] = useState<SupplierProfileRow | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const data = await fetchSupplierProfileApi();
        if (active) setProfile(data);
      } catch {
        // Header degrades gracefully if session is not yet hydrated
      }
    };
    void loadProfile();
    const onRefresh = () => {
      void loadProfile();
    };
    window.addEventListener("animora_supplier_profile_updated", onRefresh);
    return () => {
      active = false;
      window.removeEventListener("animora_supplier_profile_updated", onRefresh);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await devLogoutAction();
      window.dispatchEvent(new Event("animora_user_sync"));
      toast.success("Đã đăng xuất khỏi Cổng Nhà Cung Cấp!");
      router.push(ROUTES.LOGIN);
      router.refresh();
    } catch {
      toast.error("Có lỗi khi đăng xuất.");
    }
  };

  const displayName = profile?.supplier_name || "Đối tác Nhà cung cấp Animora";
  const displayEmail = profile?.email || "supplier@animora.vn";

  return (
    <PortalHeader
      searchSlot={
        <div className="flex items-center gap-2.5 max-w-md w-full">
          <span className="text-xs font-semibold text-zinc-500 dark:text-muted-foreground whitespace-nowrap hidden sm:inline">
            Đối tác NCC:
          </span>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-muted/60 border border-zinc-200 dark:border-border text-xs font-bold text-zinc-800 dark:text-foreground truncate">
            <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="truncate">{displayName}</span>
            {profile?.supplier_code && (
              <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono text-[10px] shrink-0">
                {profile.supplier_code}
              </span>
            )}
          </div>
        </div>
      }
      showThemeToggle={true}
      userSlot={
        <PortalUserMenu
          name={displayName}
          subtitle={displayEmail}
          initials="SUP"
          avatarFallbackClassName="bg-linear-to-br from-teal-600 to-teal-700 text-white font-bold text-[11px]"
          avatarRingClassName="ring-teal-500/15 dark:ring-teal-400/25"
          triggerHoverClassName="hover:border-teal-400/60 dark:hover:border-teal-400/50"
          roleBadge={{
            label: "Supplier",
            icon: Truck,
            className:
              "bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300",
          }}
          menuItems={[
            {
              label: "Đơn đặt hàng",
              icon: ClipboardCheck,
              iconClassName: "text-teal-600 dark:text-teal-400",
              onClick: () => router.push("/supplier"),
            },
            {
              label: "Danh mục & Giá cung ứng",
              icon: Package,
              iconClassName: "text-teal-600 dark:text-teal-400",
              onClick: () => router.push("/supplier/catalog"),
            },
            {
              label: "Hồ sơ Nhà cung cấp",
              icon: Building2,
              iconClassName: "text-teal-600 dark:text-teal-400",
              onClick: () => router.push("/supplier/profile"),
            },
          ]}
          logoutLabel="Đăng xuất Nhà cung cấp"
          onLogout={handleLogout}
        />
      }
    />
  );
}
