"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CalendarCheck,
  Clock,
  Dog,
  LayoutDashboard,
  Package,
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
import {
  MANAGER_NOTIF_STORAGE_KEY,
  MANAGER_NOTIF_SYNC_EVENT,
  markAllManagerNotificationsRead,
  markManagerNotificationRead,
  readManagerNotifications,
  type ManagerNotificationRecord,
} from "@/utils/clinicalSync";
import { useLiveDashboardSnapshot } from "@/hooks/portal/useLiveDashboardSnapshot";
import {
  searchPortalEntities,
  type PortalEntitySearchHit,
} from "@/utils/dashboardPolicy";

function getManagerNotifIcon(type: ManagerNotificationRecord["type"]) {
  switch (type) {
    case "staff":
      return <UserCheck className="size-4 text-indigo-500" />;
    case "booking":
      return <Clock className="size-4 text-sky-500" />;
    case "stock":
      return <Package className="size-4 text-amber-500" />;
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

export default function ManagerHeader() {
  const router = useRouter();
  const { entities } = useLiveDashboardSnapshot("30d");

  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<
    ManagerNotificationRecord[]
  >([]);

  useEffect(() => {
    const sync = () => setNotifications(readManagerNotifications());
    sync();
    const handleStorage = (e: StorageEvent) => {
      if (e.key === MANAGER_NOTIF_STORAGE_KEY) sync();
    };
    window.addEventListener(MANAGER_NOTIF_SYNC_EVENT, sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(MANAGER_NOTIF_SYNC_EVENT, sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const managerQuickLinks: PortalSearchResultItem[] = useMemo(
    () => [
      {
        id: "mql-bookings",
        title: "Lịch hẹn & Điều phối",
        href: ROUTES.MANAGER_BOOKINGS,
        icon: CalendarCheck,
      },
      {
        id: "mql-staff",
        title: "Nhân sự, Nghỉ phép & Lương",
        href: ROUTES.MANAGER_STAFF,
        icon: UserCheck,
      },
      {
        id: "mql-schedule",
        title: "Lịch làm việc & Ca trực",
        href: ROUTES.MANAGER_SCHEDULE,
        icon: Calendar,
      },
      {
        id: "mql-shop",
        title: "Cửa hàng, Kho & NCC",
        href: ROUTES.MANAGER_SHOP,
        icon: ShoppingBag,
      },
      {
        id: "mql-finance",
        title: "Doanh thu & Dòng tiền",
        href: ROUTES.MANAGER_FINANCE,
        icon: TrendingUp,
      },
    ],
    []
  );

  const staticPages = useMemo(
    () => [
      {
        id: "m-overview",
        title: "Tổng quan Vận hành (Manager Dashboard)",
        subtitle: "KPI thực thu, điều phối ca trực, lịch hẹn hôm nay & tồn kho SSOT",
        href: ROUTES.MANAGER,
      },
      {
        id: "m-bookings",
        title: "Quản lý Lịch hẹn & Điều phối dịch vụ",
        subtitle: "Theo dõi lịch hẹn, tra cứu bảng giá 4 loài & điều phối nghỉ đột xuất",
        href: ROUTES.MANAGER_BOOKINGS,
        badge: "Nghiệp vụ",
      },
      {
        id: "m-customers",
        title: "Quản lý Khách hàng 360°",
        subtitle: "Hồ sơ khách Web & vãng lai, giám sát vi phạm 90N & ghi chú nội bộ",
        href: ROUTES.MANAGER_CUSTOMERS,
      },
      {
        id: "m-pets",
        title: "Hồ sơ Thú cưng & Sổ Sức Khỏe",
        subtitle: "4 loài chuẩn (Chó, Mèo, Chuột, Thỏ), khóa y tế BS & khôi phục thú cưng ẩn",
        href: ROUTES.MANAGER_PETS,
      },
      {
        id: "m-staff",
        title: "Nhân sự, Nghỉ phép & Lương cấp dưới",
        subtitle: "Duyệt nghỉ phép BS/NVCS/LT, tạo nghỉ đột xuất & xem/sửa lương có Audit Log",
        href: ROUTES.MANAGER_STAFF,
      },
      {
        id: "m-schedule",
        title: "Ma trận Lịch làm việc & Ca bổ sung",
        subtitle: "Lịch chuẩn T2–T7 (08:00–17:00), khóa slot tạm & cảnh báo độ phủ trực",
        href: ROUTES.MANAGER_SCHEDULE,
      },
      {
        id: "m-shop",
        title: "Cửa hàng, Kho thuốc chung & NCC",
        subtitle: "Đơn Shop, đổi trả, đơn nhập 5 mốc, đề xuất BS & lịch sử kho",
        href: ROUTES.MANAGER_SHOP,
      },
      {
        id: "m-finance",
        title: "Báo cáo Doanh thu & Kế toán Dòng tiền",
        subtitle: "Thực thu dịch vụ/Shop, hóa đơn quầy LT, hiệu suất & gợi ý nhập kho",
        href: ROUTES.MANAGER_FINANCE,
      },
      {
        id: "m-vouchers",
        title: "Quản lý Mã giảm giá & Voucher PA2 15%",
        subtitle: "3 phạm vi Shop / Dịch vụ / Toàn hệ thống & lịch sử hoàn lượt tự động",
        href: ROUTES.MANAGER_VOUCHERS,
      },
    ],
    []
  );

  const searchResults: PortalSearchResultItem[] = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchPortalEntities({
      query: searchQuery,
      portal: "manager",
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

  const handleManagerLogout = async () => {
    try {
      await devLogoutAction();
      localStorage.removeItem("animora_current_user");
      window.dispatchEvent(new Event("animora_user_sync"));
      toast.info("Đã đăng xuất khỏi cổng Quản lý nghiệp vụ!");
      router.push(ROUTES.LOGIN);
      router.refresh();
    } catch {
      window.location.href = ROUTES.LOGIN;
    }
  };

  const markAllAsRead = () => {
    setNotifications(markAllManagerNotificationsRead());
    toast.success("Đã đánh dấu tất cả thông báo là đã đọc!");
  };

  const handleSelectNotification = (item: PortalNotificationItem) => {
    setNotifications(markManagerNotificationRead(item.id));
    if (item.href) {
      setShowNotifications(false);
      router.push(item.href);
    }
  };

  const unreadCount = notifications.filter((n) => n.unread).length;

  const popoverItems: PortalNotificationItem[] = useMemo(
    () =>
      notifications.map((n) => ({
        id: n.id,
        title: n.title,
        description: n.desc,
        time: n.time,
        unread: n.unread,
        icon: getManagerNotifIcon(n.type),
        href: n.href,
      })),
    [notifications]
  );

  return (
    <PortalHeader
      searchSlot={
        <PortalQuickSearch
          id="manager-quick-search"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="Tìm mã DL-, ORD-, PO-, SĐT khách, thú cưng... (Ctrl+K)"
          results={searchResults}
          quickLinks={managerQuickLinks}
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
          title="Thông báo vận hành"
          markAllReadLabel="Đọc tất cả"
          emptyLabel="Không có thông báo mới."
          tooltipLabel="Thông báo vận hành"
          onMarkAllRead={markAllAsRead}
          onSelectItem={handleSelectNotification}
        />
      }
      showThemeToggle={true}
      userSlot={
        <PortalUserMenu
          name="Animora Manager"
          subtitle="manager@animora.vn"
          initials="QL"
          avatarFallbackClassName="bg-linear-to-br from-indigo-600 to-indigo-700 text-white font-bold text-[11px]"
          avatarRingClassName="ring-indigo-500/15 dark:ring-indigo-400/25"
          triggerHoverClassName="hover:border-indigo-400/60 dark:hover:border-indigo-400/50"
          roleBadge={{
            label: "Manager",
            icon: UserCheck,
            className:
              "bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300",
          }}
          menuItems={[
            {
              label: "Tổng quan Vận hành",
              icon: LayoutDashboard,
              iconClassName: "text-indigo-600 dark:text-indigo-400",
              onClick: () => router.push(ROUTES.MANAGER),
            },
            {
              label: "Lịch Hẹn & Điều Phối",
              icon: CalendarCheck,
              iconClassName: "text-indigo-600 dark:text-indigo-400",
              onClick: () => router.push(ROUTES.MANAGER_BOOKINGS),
            },
            {
              label: "Nhân Sự & Nghỉ Phép",
              icon: UserCheck,
              iconClassName: "text-indigo-600 dark:text-indigo-400",
              onClick: () => router.push(ROUTES.MANAGER_STAFF),
            },
          ]}
          logoutLabel="Đăng xuất Quản lý"
          onLogout={handleManagerLogout}
        />
      }
    />
  );
}
