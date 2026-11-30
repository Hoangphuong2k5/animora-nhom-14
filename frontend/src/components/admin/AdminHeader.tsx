"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CalendarCheck,
  Clock,
  Dog,
  ExternalLink,
  LayoutDashboard,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { devLogoutAction } from "@/actions/auth.action";
import { ROUTES } from "@/constants/config.constant";
import { toast } from "sonner";
import {
  PortalHeader,
  PortalNotificationItem,
  PortalNotificationPopover,
  PortalQuickSearch,
  PortalSearchResultItem,
  PortalUserMenu,
} from "@/components/shared/portal";
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import {
  MANAGER_NOTIF_STORAGE_KEY,
  MANAGER_NOTIF_SYNC_EVENT,
  readManagerNotifications,
  type ManagerNotificationRecord,
} from "@/utils/clinicalSync";
import { useLiveDashboardSnapshot } from "@/hooks/portal/useLiveDashboardSnapshot";
import {
  ADMIN_NOTIF_READ_IDS_KEY,
  remapPortalHrefForAdmin,
  searchPortalEntities,
  type PortalEntitySearchHit,
} from "@/utils/dashboardPolicy";

function getAdminNotifIcon(type: ManagerNotificationRecord["type"]) {
  switch (type) {
    case "booking":
      return <Clock className="size-4 text-sky-500" />;
    case "stock":
      return <Package className="size-4 text-amber-500" />;
    case "staff":
      return <UserCheck className="size-4 text-indigo-500" />;
  }
}

function getEntityIcon(category: PortalEntitySearchHit["category"]) {
  switch (category) {
    case "Lịch hẹn":
      return CalendarCheck;
    case "Đơn hàng":
      return ShoppingBag;
    case "Đơn nhập NCC":
      return Package;
    case "Voucher":
      return Ticket;
    case "Khách hàng":
      return Users;
    case "Thú cưng":
      return Dog;
    case "Nhân sự":
      return UserCheck;
    default:
      return LayoutDashboard;
  }
}

export default function AdminHeader() {
  const router = useRouter();
  const { entities } = useLiveDashboardSnapshot("30d");

  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [rawNotifs, setRawNotifs] = useState<ManagerNotificationRecord[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => {
      setRawNotifs(readManagerNotifications());
      const storedRead = safeGetStorage<string[]>(ADMIN_NOTIF_READ_IDS_KEY, []);
      setReadIds(Array.isArray(storedRead) ? storedRead : []);
    };
    sync();
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === MANAGER_NOTIF_STORAGE_KEY ||
        e.key === ADMIN_NOTIF_READ_IDS_KEY
      ) {
        sync();
      }
    };
    window.addEventListener(MANAGER_NOTIF_SYNC_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(MANAGER_NOTIF_SYNC_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const adminQuickLinks: PortalSearchResultItem[] = useMemo(
    () => [
      { id: "ql-users", title: "Quản trị Tài khoản", href: ROUTES.ADMIN_USERS, icon: ShieldCheck },
      { id: "ql-bookings", title: "Lịch hẹn (Chỉ xem)", href: ROUTES.ADMIN_BOOKINGS, icon: CalendarCheck },
      { id: "ql-customers", title: "Khách hàng & Khóa TK", href: ROUTES.ADMIN_CUSTOMERS, icon: Users },
      { id: "ql-pets", title: "Hồ sơ Thú cưng", href: ROUTES.ADMIN_PETS, icon: Dog },
      { id: "ql-schedule", title: "Lịch làm việc", href: ROUTES.ADMIN_SCHEDULE, icon: Calendar },
      { id: "ql-staff", title: "Nhân sự & Audit Lương", href: ROUTES.ADMIN_STAFF, icon: UserCheck },
      { id: "ql-finance", title: "Doanh thu & Dòng tiền", href: ROUTES.ADMIN_FINANCE, icon: TrendingUp },
      { id: "ql-shop", title: "Cửa hàng & Kho", href: ROUTES.ADMIN_SHOP, icon: ShoppingBag },
      { id: "ql-settings", title: "Cài đặt hệ thống", href: ROUTES.ADMIN_SETTINGS, icon: Settings },
    ],
    []
  );

  const staticPages = useMemo(
    () => [
      {
        id: "m-overview",
        title: "Bảng điều khiển Quản trị (Admin Dashboard)",
        subtitle: "Tài khoản 7 Role, chỉ số hệ sinh thái & Audit Log toàn hệ thống",
        href: ROUTES.ADMIN,
      },
      {
        id: "m-users",
        title: "Quản lý Tài khoản & Phân quyền (7 Role)",
        subtitle: "Cấp tài khoản, đổi vai trò, khóa/mở tài khoản & cấp quyền NCC",
        href: ROUTES.ADMIN_USERS,
        badge: "Độc quyền AD",
      },
      {
        id: "m-bookings",
        title: "Tra cứu Lịch hẹn & Dịch vụ (Chỉ xem)",
        subtitle: "Theo dõi lịch hẹn, bảng giá 4 loài & tiến độ điều phối nghỉ đột xuất",
        href: ROUTES.ADMIN_BOOKINGS,
      },
      {
        id: "m-customers",
        title: "Khách hàng 360° & Khóa tài khoản Web",
        subtitle: "Tra cứu khách Web/vãng lai, vi phạm 90N & khóa/mở tài khoản Web có lý do",
        href: ROUTES.ADMIN_CUSTOMERS,
      },
      {
        id: "m-pets",
        title: "Hồ sơ Thú cưng & Sổ Sức Khỏe (Chỉ xem)",
        subtitle: "4 loài chuẩn (Chó, Mèo, Chuột, Thỏ), khóa 4 trường y tế BS, xuất PDF & Audit y tế",
        href: ROUTES.ADMIN_PETS,
      },
      {
        id: "m-staff",
        title: "Nhân sự, Quỹ nghỉ & Audit Lương (Chỉ xem)",
        subtitle: "Giám sát đội ngũ 6 nhân sự, hạn mức 4N/tháng & nhật ký sửa lương",
        href: ROUTES.ADMIN_STAFF,
      },
      {
        id: "m-schedule",
        title: "Lịch làm việc & Độ phủ trực (Chỉ xem)",
        subtitle: "Lịch cố định T2–T7 (08:00–17:00), nghỉ phép & ca bổ sung",
        href: ROUTES.ADMIN_SCHEDULE,
      },
      {
        id: "m-shop",
        title: "Cửa hàng, Kho thuốc chung & PO (Chỉ xem)",
        subtitle: "Giám sát tồn kho, đơn Shop, đổi trả, đơn nhập 5 mốc & lịch sử kho",
        href: ROUTES.ADMIN_SHOP,
      },
      {
        id: "m-finance",
        title: "Báo cáo Doanh thu & Dòng tiền (Chỉ xem)",
        subtitle: "Thực thu dịch vụ/Shop, hóa đơn quầy LT, hiệu suất & xuất CSV/PDF",
        href: ROUTES.ADMIN_FINANCE,
      },
      {
        id: "m-vouchers",
        title: "Mã giảm giá & Voucher PA2 15% (Chỉ xem)",
        subtitle: "Tra cứu 3 phạm vi Voucher, lịch sử hoàn lượt & Audit Log",
        href: ROUTES.ADMIN_VOUCHERS,
      },
      {
        id: "m-settings",
        title: "Cài đặt hệ thống & Thông tin trung tâm",
        subtitle: "Cấu hình thông tin liên hệ và quy chuẩn hệ thống",
        href: ROUTES.ADMIN_SETTINGS,
      },
    ],
    []
  );

  const searchResults: PortalSearchResultItem[] = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchPortalEntities({
      query: searchQuery,
      portal: "admin",
      staticPages,
      bookings: entities.bookings,
      orders: entities.orders,
      purchaseOrders: entities.purchaseOrders,
      vouchers: entities.vouchers,
      customers: entities.customers,
      pets: entities.pets,
    }).map((hit) => ({
      id: hit.id,
      title: hit.title,
      subtitle: hit.subtitle,
      category: hit.category,
      badge: hit.badge,
      href: hit.href,
      icon: getEntityIcon(hit.category),
    }));
  }, [searchQuery, staticPages, entities]);

  const handleAdminLogout = async () => {
    try {
      await devLogoutAction();
      localStorage.removeItem("animora_current_user");
      window.dispatchEvent(new Event("animora_user_sync"));
      toast.info("Đã đăng xuất khỏi tài khoản Quản trị viên!");
      router.push(ROUTES.LOGIN);
      router.refresh();
    } catch {
      window.location.href = ROUTES.LOGIN;
    }
  };

  const popoverItems: PortalNotificationItem[] = useMemo(() => {
    const readSet = new Set(readIds);
    return rawNotifs.map((n) => ({
      id: n.id,
      title: n.title,
      description: n.desc,
      time: n.time,
      unread: n.unread && !readSet.has(n.id),
      icon: getAdminNotifIcon(n.type),
      href: remapPortalHrefForAdmin(n.href),
    }));
  }, [rawNotifs, readIds]);

  const unreadCount = popoverItems.filter((n) => n.unread).length;

  const markAllAsRead = () => {
    const allIds = Array.from(new Set([...readIds, ...rawNotifs.map((n) => n.id)]));
    setReadIds(allIds);
    safeSetStorage(ADMIN_NOTIF_READ_IDS_KEY, allIds);
    toast.success("Đã đánh dấu tất cả thông báo hệ thống là đã đọc!");
  };

  const handleSelectNotification = (item: PortalNotificationItem) => {
    if (!readIds.includes(item.id)) {
      const next = [...readIds, item.id];
      setReadIds(next);
      safeSetStorage(ADMIN_NOTIF_READ_IDS_KEY, next);
    }
    if (item.href) {
      setShowNotifications(false);
      router.push(item.href);
    }
  };

  return (
    <PortalHeader
      searchSlot={
        <PortalQuickSearch
          id="admin-quick-search"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="Tìm mã DL-, ORD-, PO-, SĐT khách, thú cưng... (Ctrl+K)"
          results={searchResults}
          quickLinks={adminQuickLinks}
          onSelectResult={(item) => {
            if (item.href) {
              router.push(item.href);
            }
          }}
        />
      }
      notificationSlot={
        <PortalNotificationPopover
          items={popoverItems}
          unreadCount={unreadCount}
          open={showNotifications}
          onOpenChange={setShowNotifications}
          title="Thông báo hệ thống (Chỉ xem)"
          markAllReadLabel="Đọc tất cả"
          emptyLabel="Không có thông báo mới."
          tooltipLabel="Thông báo hệ thống"
          onMarkAllRead={markAllAsRead}
          onSelectItem={handleSelectNotification}
        />
      }
      showThemeToggle={true}
      userSlot={
        <PortalUserMenu
          name="Quản trị viên"
          subtitle="admin@animora.vn"
          menuTitle="Quản trị viên Animora"
          initials="AD"
          roleBadge={{
            label: "Super Admin",
            icon: ShieldCheck,
          }}
          menuItems={[
            {
              label: "Bảng điều khiển tổng quan",
              icon: LayoutDashboard,
              onClick: () => router.push(ROUTES.ADMIN),
            },
            {
              label: "Quản lý Tài khoản (7 Role)",
              icon: Users,
              onClick: () => router.push(ROUTES.ADMIN_USERS),
            },
            {
              label: "Cài đặt hệ thống",
              icon: Settings,
              onClick: () => router.push(ROUTES.ADMIN_SETTINGS),
            },
            {
              label: "Về trang khách hàng",
              icon: ExternalLink,
              onClick: () => router.push(ROUTES.HOME),
            },
          ]}
          onLogout={handleAdminLogout}
        />
      }
    />
  );
}
