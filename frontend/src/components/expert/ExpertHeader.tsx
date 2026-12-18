"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CalendarCheck,
  Dog,
  FileHeart,
  Pill,
  Scissors,
  Star,
  Stethoscope,
  User,
} from "lucide-react";
import { devLogoutAction } from "@/actions/auth.action";
import { ROUTES } from "@/constants/config.constant";
import { toast } from "sonner";
import { useExpert } from "./ExpertProvider";
import { useExpertT } from "./expertI18n";
import { HeaderNotificationDropdown } from "./header/HeaderNotificationDropdown";
import { HeaderUserMenu } from "./header/HeaderUserMenu";
import {
  PortalHeader,
  PortalQuickSearch,
  PortalSearchResultItem,
} from "@/components/shared/portal";

export function ExpertHeader() {
  const router = useRouter();
  const {
    profile,
    isVet,
    store,
    allPets,
    allOwners,
    allServices,
    markNotificationAsRead,
    markAllNotificationsRead,
    isRefreshingNotifications,
    refreshNotifications,
  } = useExpert();
  const { t, lang } = useExpertT();

  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);

  // Quick links when search input is empty
  const expertQuickLinks: PortalSearchResultItem[] = useMemo(() => {
    const links: PortalSearchResultItem[] = [
      { id: "eq-app", title: t.menu.appointments, href: ROUTES.EXPERT_APPOINTMENTS, icon: CalendarCheck },
      { id: "eq-sch", title: t.menu.schedule, href: ROUTES.EXPERT_SCHEDULE, icon: Calendar },
      { id: "eq-cli", title: t.menu.clients, href: ROUTES.EXPERT_CLIENTS, icon: Dog },
      { id: "eq-rev", title: t.menu.reviews, href: ROUTES.EXPERT_REVIEWS, icon: Star },
      { id: "eq-pro", title: t.menu.profile, href: ROUTES.EXPERT_PROFILE, icon: User },
    ];
    if (isVet) {
      links.splice(
        3,
        0,
        { id: "eq-rec", title: t.menu.healthRecords, href: ROUTES.EXPERT_HEALTH_RECORDS, icon: FileHeart },
        { id: "eq-rx", title: "Kê đơn thuốc", href: ROUTES.EXPERT_PRESCRIPTIONS, icon: Pill }
      );
    }
    return links;
  }, [t, isVet]);

  // Search results from current expert appointments and clients
  const searchResults: PortalSearchResultItem[] = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();

    return store.appointments
      .filter((a) => {
        const pet = allPets.find((p) => p.id === a.petId);
        const owner = allOwners.find((o) => o.id === a.ownerId);
        const srv = allServices.find((s) => s.id === a.serviceId);

        return (
          a.code.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q) ||
          a.customerNote?.toLowerCase().includes(q) ||
          (pet && (pet.name.toLowerCase().includes(q) || pet.breed.toLowerCase().includes(q))) ||
          (owner && owner.fullName.toLowerCase().includes(q)) ||
          (srv && srv.name.vi.toLowerCase().includes(q))
        );
      })
      .slice(0, 8)
      .map((a) => {
        const pet = allPets.find((p) => p.id === a.petId);
        const owner = allOwners.find((o) => o.id === a.ownerId);
        const srv = allServices.find((s) => s.id === a.serviceId);

        const petInfo = pet ? `${pet.name} (${pet.breed})` : "Thú cưng";
        const ownerName = owner ? owner.fullName : "Khách";
        const srvName = srv ? srv.name[lang] || srv.name.vi : "Dịch vụ";

        return {
          id: a.id,
          title: `${a.code} • ${petInfo}`,
          subtitle: `${ownerName} • ${srvName} • ${a.startAt.replace("T", " ")}`,
          category: isVet ? "Ca khám" : "Ca spa",
          badge:
            a.status === "in_progress"
              ? "Đang phục vụ"
              : a.status === "upcoming"
              ? "Sắp tới"
              : a.status === "completed"
              ? "Hoàn tất"
              : a.status === "cancelled"
              ? "Đã hủy"
              : "Chờ tiếp nhận",
          icon: isVet ? Stethoscope : Scissors,
          href: `/expert/appointments?code=${a.code}`,
        };
      });
  }, [searchQuery, store.appointments, allPets, allOwners, allServices, isVet, lang]);

  const handleLogout = async () => {
    try {
      await devLogoutAction();
      localStorage.removeItem("animora_current_user");
      window.dispatchEvent(new Event("animora_user_sync"));
      toast.info("Đã đăng xuất khỏi hệ thống!");
      router.push(ROUTES.LOGIN);
      router.refresh();
    } catch {
      window.location.href = ROUTES.LOGIN;
    }
  };

  const unreadCount = store.notifications.filter((n) => n.unread).length;

  const roleLabel = isVet ? t.vetRoleLabel : t.groomerRoleLabel;

  return (
    <PortalHeader
      searchSlot={
        <PortalQuickSearch
          id="expert-quick-search"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="Tìm nhanh lịch hẹn, khách hàng, thú cưng... (Ctrl+K)"
          results={searchResults}
          quickLinks={expertQuickLinks}
          onSelectResult={(item) => {
            if (item.href) {
              router.push(item.href);
            }
          }}
        />
      }
      notificationSlot={
        <HeaderNotificationDropdown
          notifications={store.notifications}
          unreadCount={unreadCount}
          isOpen={showNotifications}
          onToggle={() => {
            setShowNotifications((prev) => {
              const next = !prev;
              if (next) void refreshNotifications(false);
              return next;
            });
          }}
          onClose={() => setShowNotifications(false)}
          onMarkAllRead={markAllNotificationsRead}
          onRefresh={() => void refreshNotifications(true)}
          isRefreshing={isRefreshingNotifications}
          onSelectNotification={(id, href) => {
            markNotificationAsRead(id);
            if (href) {
              setShowNotifications(false);
              router.push(href);
            }
          }}
          title={t.notifications}
          markAllReadLabel={t.markAllRead}
          noNotificationsLabel={t.noNotifications}
          lang={lang}
        />
      }
      showThemeToggle={true}
      userSlot={
        <HeaderUserMenu
          profile={profile}
          isVet={isVet}
          onLogout={handleLogout}
          roleLabel={roleLabel}
          profileLabel={t.menu.profile}
          logoutLabel={lang === "vi" ? "Đăng xuất" : "Log out"}
        />
      }
    />
  );
}
